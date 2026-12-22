"""Shop and pump prices -> prices.json, plus world commodity prices -> commodities.json.

Each source quotes its own units and currency. Everything lands in US$ per kg, litre, dozen or kWh.
A country's figure is the median of its markets' latest quotes, so one odd stall cannot move it.
"""
import csv, datetime as dt, io, json, re, statistics as st, zipfile
import duckdb, openpyxl
from common import CACHE, countries, sig, write

LB, GAL = 0.45359237, 3.785411784
_, info = countries()

# key: label, unit, WFP commodity pattern, (FRED id, its unit in ours), (StatCan product, its size in ours)
ITEMS = {
    'rice': ('Rice', 'kg', r'Rice( \((imported|local|white|coarse|medium grain|low quality|high quality|long grain|ordinary, first quality|milled|regular, milled|well milled)\))?', ('APU0000701312', LB), ('White rice, 2 kilograms', 2)),
    'flour': ('Wheat flour', 'kg', r'Wheat flour( \((local|imported|first grade|high quality|low quality|white)\))?', ('APU0000701111', LB), ('Wheat flour, 2.5 kilograms', 2.5)),
    'bread': ('Bread', 'kg', r'Bread( \((first grade flour|high grade flour|common|wheat|shop|bakery|white|khoboz|brown|pita|rye)\))?', ('APU0000702111', LB), ('White bread, 675 grams', .675)),
    'maize': ('Maize', 'kg', r'Maize( \((white|yellow|local)\))?', None, None),
    'potato': ('Potatoes', 'kg', r'Potatoes( \(Irish\))?', ('APU0000712112', LB), ('Potatoes, per kilogram', 1)),
    'tomato': ('Tomatoes', 'kg', r'Tomatoes( \((local|navarotena|big)\))?', ('APU0000712311', LB), ('Tomatoes, per kilogram', 1)),
    'onion': ('Onions', 'kg', r'Onions( \((red|white|local|dry|imported)\))?', None, ('Onions, per kilogram', 1)),
    'banana': ('Bananas', 'kg', r'Bananas', ('APU0000711211', LB), ('Bananas, per kilogram', 1)),
    'beans': ('Dry beans', 'kg', r'Beans( \((white|red|black|dry|kidney|niebe|haricot|red kidney|sugar)\))?', None, ('Dry beans and legumes, 900 grams', .9)),
    'sugar': ('Sugar', 'kg', r'Sugar( \((white|brown|local|imported)\))?', ('APU0000715211', LB), ('White sugar, 2 kilograms', 2)),
    'salt': ('Salt', 'kg', r'Salt( \(iodised\))?', None, None),
    'oil': ('Cooking oil', 'litre', r'Oil( \((vegetable|palm|sunflower|cooking|soybean|mixed, imported|vegetable, imported|vegetable, local)\))?', None, ('Vegetable oil, 3 litres', 3)),
    'milk': ('Milk', 'litre', r'Milk( \((fresh|pasteurized|cow, fresh|non-pasteurized|cow, pasteurized|UHT)\))?', ('APU0000709112', GAL), ('Milk, 1 litre', 1)),
    'eggs': ('Eggs', 'dozen', r'Eggs( \((white|brown|local|imported|red)\))?', ('APU0000708111', 1), ('Eggs, 1 dozen', 1)),
    'chicken': ('Chicken', 'kg', r'Meat \(chicken(, (whole|whole, frozen|broiler|frozen|local|fresh))?\)', ('APU0000706111', LB), ('Whole chicken, per kilogram', 1)),
    'beef': ('Beef', 'kg', r'Meat \(beef(, (chops with bones|with bones|minced|canned|first quality|second quality|without bones))?\)', ('APU0000703112', LB), ('Ground beef, per kilogram', 1)),
    'petrol': ('Petrol', 'litre', r'Fuel \((petrol|petrol-gasoline|petrol-gasoline, 95 octane)\)', ('APU000074714', GAL), None),
    'diesel': ('Diesel', 'litre', r'Fuel \(diesel\)', ('APU000074717', GAL), None),
    'power': ('Household electricity', 'kWh', None, ('APU000072610', 1), None),
    'bigmac': ('Big Mac', 'burger', None, None, None),
}
out = {k: {} for k in ITEMS}        # item -> iso -> [usd, 'YYYY-MM', source, markets]
dots = {k: [] for k in ITEMS}


def fred(i):
    rows = [r for r in csv.reader(open(CACHE / f'fred/{i}.csv')) if len(r) == 2 and r[1] not in ('', '.', i)]
    return [(d, float(v)) for d, v in rows]


eurusd, cadusd = fred('DEXUSEU'), fred('DEXCAUS')
year_avg = lambda s: st.mean(v for d, v in s[-250:])


def per_unit(unit, want):
    """How many of `want` one quoted unit holds, or None if it can't be told (a heap, a bunch)."""
    u = unit.strip().lower()
    if want == 'dozen':
        if u in ('unit', '1 piece'):
            return 1 / 12
        if u == 'dozen':
            return 1
        m = re.fullmatch(r'(\d+) pcs', u)
        return int(m[1]) / 12 if m else None
    if u in ('pound', 'pounds', 'lb'):
        return LB if want == 'kg' else None
    if u == 'gallon':
        return GAL if want == 'litre' else None
    m = re.fullmatch(r'(?:tin \()?([\d.]*) ?(kg|g|l|ml|mt)\)?', u)
    if not m:
        return None
    n, base = float(m[1] or 1), m[2]
    size, kind = {'kg': (1, 'kg'), 'g': (.001, 'kg'), 'mt': (1000, 'kg'), 'l': (1, 'litre'), 'ml': (.001, 'litre')}[base]
    if kind != want:
        return n * size / .92 if (want == 'litre' and kind == 'kg' and base == 'kg') else None   # oil sold by weight
    return n * size


# ---- World Food Programme market survey
db = duckdb.connect(config={'threads': 4})
db.execute(f"""create table w as select countryiso3 c, date d, admin1, market, market_id::int id, latitude::double la, longitude::double lo,
    commodity k, unit u, currency cur, price::double lp, usdprice::double p from read_csv('{CACHE}/wfp/*.csv', all_varchar=true)
    where pricetype='Retail' and priceflag like '%a%' and try_cast(usdprice as double) > 0""")
# Where the official exchange rate is a fiction, a dollar price built on it is too (Sudan: 600 official, 11,300 on
# the street). WFP records the street rate in several countries; use it wherever it is over 10% weaker.
db.execute('''create table street as with u as (select c, cur, d, median(lp) r from w where k='Exchange rate (unofficial)' group by all),
    o as (select c, cur, d, median(lp/p) r from w where k not like 'Exchange%' and p>.05 group by all),
    f as (select u.c, u.cur, median(u.r / o.r) gap from u join o using (c, cur, d) where u.d >= (select max(d)::date - 200 from w)::text group by all)
    select c, cur, gap from f where gap > 1.1''')
STREET = dict(db.execute('select c, gap from street').fetchall())
print('street exchange rate used, gap to official:', {c: round(g, 2) for c, g in STREET.items()})
db.execute('update w set p = p / street.gap from street where street.c = w.c and street.cur = w.cur')
newest = db.execute('select max(d) from w').fetchone()[0]
since = str(dt.date.fromisoformat(newest) - dt.timedelta(days=365))
places, place_ix = [], {}
for key, (label, want, pat, *_r) in ITEMS.items():
    if not pat:
        continue
    q = db.execute("""select c, id, any_value(market), any_value(admin1), any_value(la), any_value(lo), k, u, max(d), arg_max(p, d) from w
        where regexp_full_match(k, ?) and d >= ? group by c, id, k, u""", [pat, since]).fetchall()
    per_market = {}
    for c, mid, name, adm, la, lo, k, u, d, p in q:
        f = per_unit(u, want)
        if f and c in info:
            per_market.setdefault((c, mid), [name, adm, la, lo, []])[4].append((d, p / f))
    by_c = {}
    for (c, mid), (name, adm, la, lo, qs) in per_market.items():
        by_c.setdefault(c, []).append((mid, name, adm, la, lo, max(d for d, _ in qs), st.median(p for _, p in qs)))
    for c, ms in by_c.items():
        med = st.median(m[6] for m in ms)
        # with enough markets to know better, a six-fold gap is a slipped decimal, not a price
        ok = [m for m in ms if med / 6 < m[6] < med * 6] if len(ms) >= 5 else ms
        out[key][c] = [sig(st.median_low(m[6] for m in ok)), max(m[5] for m in ok)[:7], 'WFP street rate' if c in STREET else 'WFP', len(ok)]
        for mid, name, adm, la, lo, d, p in ok:
            if la is None or lo is None:
                continue
            if mid not in place_ix:
                place_ix[mid] = len(places)
                places.append([name, adm or '', c, round(lo, 2), round(la, 2)])
            dots[key].append([place_ix[mid], sig(p), d[:7]])

# ---- the rich countries WFP has no reason to survey
for key, (_l, _u, _p, fr, sc) in ITEMS.items():
    if fr:
        d, v = fred(fr[0])[-1]
        out[key]['USA'] = [sig(v / fr[1]), d[:7], 'BLS', None]
z = zipfile.ZipFile(CACHE / 'statcan.zip')
rows = [r for r in csv.DictReader(io.TextIOWrapper(z.open('18100245.csv'), encoding='utf-8-sig')) if r['GEO'] == 'Canada' and r['VALUE']]
month = max(r['REF_DATE'] for r in rows)
can = {r['Products'].strip(): float(r['VALUE']) for r in rows if r['REF_DATE'] == month}
for key, (*_x, sc) in ITEMS.items():
    if sc:
        out[key]['CAN'] = [sig(can[sc[0]] / sc[1] / cadusd[-1][1]), month, 'StatCan', None]

EU = dict(p.split('=') for p in """Austria=AUT|Belgium=BEL|Bulgaria=BGR|Croatia=HRV|Cyprus=CYP|Czechia=CZE|Denmark=DNK|Estonia=EST|Finland=FIN|France=FRA
Germany=DEU|Greece=GRC|Hungary=HUN|Ireland=IRL|Italy=ITA|Latvia=LVA|Lithuania=LTU|Luxembourg=LUX|Malta=MLT|Netherlands=NLD|Poland=POL|Portugal=PRT
Romania=ROU|Slovakia=SVK|Slovenia=SVN|Spain=ESP|Sweden=SWE""".replace('\n', '|').split('|'))
ws = openpyxl.load_workbook(CACHE / 'eu_oil.xlsx', data_only=True).worksheets[0]
table = list(ws.iter_rows(values_only=True))
when = str(table[1][0])[:7]
for r in table[2:]:
    c = EU.get(str(r[0]).strip())
    for key, col in (('petrol', 1), ('diesel', 2)):
        if c and isinstance(r[col], (int, float)):
            out[key][c] = [sig(r[col] / 1000 * eurusd[-1][1]), when, 'EU', None]
print('EU pump prices matched', sum(1 for v in out['petrol'].values() if v[2] == 'EU'), 'of 27')

el = json.loads((CACHE / 'elec.json').read_text())
geo, tm = (el['dimension'][k]['category']['index'] for k in ('geo', 'time'))
A2 = {'EL': 'GRC', 'UK': 'GBR', 'XK': 'XKX'} | {r['iso2Code']: r['id'] for r in json.loads((CACHE / 'wb_countries.json').read_text())[1]}
for g, gi in geo.items():
    for t, ti in sorted(tm.items(), reverse=True):
        v = el['value'].get(str(gi * len(tm) + ti))
        if v is not None:
            if g in A2 and t >= '2024':
                out['power'][A2[g]] = [sig(v * year_avg(eurusd)), t[:4] + ('-03' if t.endswith('1') else '-09'), 'Eurostat', None]
            break

bm = list(csv.DictReader(open(CACHE / 'bigmac.csv')))
last = max(r['date'] for r in bm)
for r in bm:
    if r['date'] == last:
        out['bigmac'][r['iso_a3']] = [sig(float(r['dollar_price'])), last[:7], 'Economist', None]
E_BM = {}
for r in bm:                                        # history, for the countries still in the index
    E_BM.setdefault(r['iso_a3'], []).append([r['date'][:7], sig(float(r['dollar_price']))])

# A country eight times dearer than the middle, or fifty times cheaper, is a mislabelled unit (Mali quotes trays of
# eggs as "Unit"). Cheap fuel is real, hence the lopsided limits.
for key, d in out.items():
    med = st.median(v[0] for v in d.values())
    for c in [c for c, v in d.items() if v[0] > med * 8 or v[0] < med / 50]:
        print('dropped', key, c, d.pop(c))
        dots[key] = [m for m in dots[key] if places[m[0]][2] != c]

# anything still far from the world's middle gets printed, for a human to judge
for key, d in out.items():
    med = st.median(v[0] for v in d.values())
    odd = {c: v for c, v in d.items() if not med / 5 < v[0] < med * 5}
    print(f"{key:8} {len(d):3} countries {len(dots[key]):5} markets  median ${med:<6} {'ODD ' + str(odd) if odd else ''}")

print(write('prices.json', {'items': [[k, v[0], v[1]] for k, v in ITEMS.items()], 'd': out, 'bigmac': E_BM}))
print(write('markets.json', {'places': places, 'd': {k: v for k, v in dots.items() if v}}), len(places), 'markets')

# ---- commodity prices, monthly
GROUP = {'Energy': ['Crude oil, Brent', 'Coal, Australian', 'Natural gas, US', 'Natural gas, Europe', 'Liquefied natural gas, Japan'],
         'Food': ['Wheat, US HRW', 'Maize', 'Rice, Thai 5%', 'Soybeans', 'Palm oil', 'Sunflower oil', 'Sugar, world', 'Beef', 'Chicken', 'Banana, US', 'Orange'],
         'Drinks and leaf': ['Coffee, Arabica', 'Coffee, Robusta', 'Cocoa', 'Tea, avg 3 auctions', 'Tobacco, US import u.v.'],
         'Raw materials': ['Cotton, A Index', 'Rubber, TSR20', 'Logs, Malaysian', 'Urea', 'DAP', 'Phosphate rock'],
         'Metals': ['Iron ore, cfr spot', 'Copper', 'Aluminum', 'Nickel', 'Zinc', 'Tin', 'Lead', 'Gold', 'Silver', 'Platinum']}
R = list(openpyxl.load_workbook(CACHE / 'pink.xlsx', data_only=True, read_only=True)['Monthly Prices'].iter_rows(values_only=True))
hd = {re.sub(r'[\s*]+$', '', str(h)): (k, R[5][k]) for k, h in enumerate(R[4]) if h}
body = [r for r in R[6:] if r[0] and re.match(r'(199[5-9]|20\d\d)M', str(r[0]))]
com = [[g, n, str(hd[n][1]).strip('()'), [sig(r[hd[n][0]]) if isinstance(r[hd[n][0]], (int, float)) else None for r in body]] for g, ns in GROUP.items() for n in ns]
print(write('commodities.json', {'months': [r[0].replace('M', '-') for r in body], 'd': com}), body[-1][0], len(com), 'series')

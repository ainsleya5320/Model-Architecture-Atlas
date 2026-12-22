"""Trade tables -> trade.json (every relationship, 1995 on), c/*.json (a country's goods), p/*.json (a good's map).

Money is US$ million throughout. $/kg is value over weight, counting only shipments whose weight was reported.
"""
import collections, csv, json
import duckdb
from common import CACHE, DATA, YEARS, countries, good_file, sig, write

LAST = YEARS[-1]
T = CACHE / 'trade'
RENAME = {  # Harvard's short labels follow later HS revisions in places, or are just a mouthful
    '3823': 'Chemical products n.e.c.', '8525': 'Phones, radio and TV transmitters', '8541': 'Semiconductor devices, solar cells',
    '8542': 'Integrated circuits (chips)', '2709': 'Crude oil', '2710': 'Refined oil', '2711': 'Natural gas and petroleum gases',
    '3002': 'Vaccines, blood and serums', '3004': 'Packaged medicines', '8708': 'Car parts', '8704': 'Trucks and vans',
    '8473': 'Computer and office machine parts', '8481': 'Taps and valves', '8802': 'Aircraft', '8803': 'Aircraft parts',
    '9018': 'Medical instruments', '2933': 'Nitrogen heterocyclic compounds', '0402': 'Milk, concentrated'}
SECTION = {'1': 'Food, wood and paper', '0': 'Textiles, clothes and furniture', '2': 'Stone, glass and gold', '3': 'Fuels and minerals',
           '4': 'Metals', '5': 'Chemicals, medicines and plastics', '6': 'Vehicles', '7': 'Machinery and instruments',
           '8': 'Electronics', '9': 'Other', '10': 'Other'}
SEC_ORDER = ['8', '7', '6', '5', '4', '3', '2', '0', '1', '9']

db = duckdb.connect(config={'threads': 4})
code, info = countries()
db.execute('create table cc(code int, iso text)')
db.executemany('insert into cc values (?,?)', list(code.items()))
for t in ('pair', 'exp', 'imp'):
    src = f"read_parquet('{T}/{t}_*.parquet', filename=true)"
    yr = r"regexp_extract(filename, '_(\d{4})\.', 1)::int"
    if t == 'pair':
        db.execute(f'''create table pair as select a.iso i, b.iso j, {yr} y, sum(v)/1e3 v from {src} p
            join cc a on a.code=p.i join cc b on b.code=p.j where a.iso<>b.iso group by all''')
    else:
        db.execute(f'''create table {t} as select a.iso c, h, {yr} y, sum(v)/1e3 v, sum(vq)/1e3 vq, sum(q)/1e3 q
            from {src} p join cc a on a.code=p.c group by all''')
db.execute(f'''create table fl as select a.iso i, b.iso j, h, sum(v)/1e3 v, sum(vq)/1e3 vq, sum(q)/1e3 q from '{T}/full_{LAST}.parquet' p
    join cc a on a.code=p.i join cc b on b.code=p.j where a.iso<>b.iso group by all''')

# ---- countries, ordered by how much they trade
tot = collections.defaultdict(lambda: [[0] * len(YEARS), [0] * len(YEARS)])
for side, col in ((0, 'i'), (1, 'j')):
    for c, y, v in db.execute(f'select {col}, y, sum(v) from pair group by all').fetchall():
        tot[c][side][y - YEARS[0]] = sig(v, 4)
order = sorted(tot, key=lambda c: -(tot[c][0][-1] + tot[c][1][-1]))
ix = {c: k for k, c in enumerate(order)}

# ---- bilateral series: any pair that ranked in either side's top 15 in any year, or tops $250m now
rows = db.execute(f'''with r as (select *, rank() over (partition by i, y order by v desc) a, rank() over (partition by j, y order by v desc) b from pair),
    keep as (select distinct i, j from r where (a<=15 or b<=15) and v>=0.5 or (y={LAST} and v>=250))
    select i, j, y, v from pair semi join keep using (i, j) order by i, j, y''').fetchall()
flows = {}
for i, j, y, v in rows:
    flows.setdefault((i, j), [0] * len(YEARS))[y - YEARS[0]] = sig(v)

# ---- what each side declared, before CEPII reconciled it
decl = {}
num = dict(code)
num.update({757: 'CHE', 756: 'CHE'})
for f in (CACHE / 'comtrade').glob('*.json'):
    me = num.get(int(f.stem))
    for y, p, fl, v in json.loads(f.read_text()):
        other = num.get(p)
        if me and other and me != other and v:
            decl.setdefault((me, other) if fl == 'X' else (other, me), {})[fl] = [sig(v / 1e6), y]
mirror = [[ix[a], ix[b], d['X'][0], d['M'][0]] for (a, b), d in decl.items()
          if (a, b) in flows and len(d) == 2 and d['X'][1] == d['M'][1] and max(d['X'][0], d['M'][0]) >= 100]

# ---- goods
names, sec = {}, {}
for r in csv.DictReader(open(CACHE / 'hs92_names.csv', encoding='utf8')):
    if r['level'] == '4digit':
        names[r['code']], sec[r['code']] = RENAME.get(r['code'], r['name_short_en']), r['top_parent_id']
    elif r['level'] == '2digit':
        names['ch' + r['code']] = r['name_short_en'].replace('Diary', 'Dairy').replace('Manufactues', 'Manufactures')
world = collections.defaultdict(lambda: [[0] * len(YEARS), [None] * len(YEARS)])
for h, y, v, vq, q in db.execute('select h, y, sum(v), sum(vq), sum(q) from exp group by all').fetchall():
    world[h][0][y - YEARS[0]] = sig(v)
    world[h][1][y - YEARS[0]] = sig(vq / q) if q else None       # $m per million kg = $/kg
goods = sorted((h for h in world if world[h][0][-1]), key=lambda h: -world[h][0][-1])
S = {s: k for k, s in enumerate(SEC_ORDER)} | {'10': 9}


def top(sql, n):
    d = collections.defaultdict(list)
    for r in db.execute(sql).fetchall():
        if len(d[r[0]]) < n:
            d[r[0]].append(r[1:])
    return d


unit = lambda vq, q, v: sig(vq / q) if q and vq and vq > .3 * v else None     # too little weighed -> no price
by_exp = top(f'select h, c, v, vq, q from exp where y={LAST} order by v desc', 30)
by_imp = top(f'select h, c, v, vq, q from imp where y={LAST} order by v desc', 30)
by_flow = top('select h, i, j, v from fl order by v desc', 90)
chap = collections.defaultdict(dict)
for h in goods:
    chap[good_file(h)][h] = {'v': world[h][0], 'p': world[h][1],
                      'x': [[ix[c], sig(v), unit(vq, q, v)] for c, v, vq, q in by_exp[h]],
                      'm': [[ix[c], sig(v), unit(vq, q, v)] for c, v, vq, q in by_imp[h]],
                      'f': [[ix[i], ix[j], sig(v)] for i, j, v in by_flow[h] if v >= .05]}
for old in list((DATA / 'p').glob('*.json')) + list((DATA / 'c').glob('*.json')):
    old.unlink()
size = [write(c, d) for c, d in chap.items()]

# ---- each country's goods, and what flows between it and its main partners
det = {c: {'x': [], 'm': [], 'xp': {}, 'mp': {}, 'xs': [0] * 10, 'ms': [0] * 10} for c in order}
for side, t in (('x', 'exp'), ('m', 'imp')):
    for c, h, v, vq, q in db.execute(f'select c, h, v, vq, q from {t} where y={LAST} order by v desc').fetchall():
        if c not in det:
            continue
        det[c][side + 's'][S[sec[h]]] += v
        if len(det[c][side]) < 80 and v >= .01:
            det[c][side].append([h, sig(v), unit(vq, q, v)])
for side, me, other in (('xp', 'i', 'j'), ('mp', 'j', 'i')):
    for c, p, h, v in db.execute(f'''with t as (select {me} c, {other} p, h, v, sum(v) over (partition by {me}, {other}) pv from fl),
            r as (select *, dense_rank() over (partition by c order by pv desc, p) a, row_number() over (partition by c, p order by v desc) b from t)
            select c, p, h, v from r where a<=20 and b<=8 and v>=.01 order by c, a, b''').fetchall():
        det[c][side].setdefault(ix[p], []).append([h, sig(v)])
for d in det.values():
    d['xs'], d['ms'] = [sig(v) for v in d['xs']], [sig(v) for v in d['ms']]
# ---- services: who sells know-how, travel and transport to whom (WTO-OECD, balanced, 2005 on)
SERVICE = {'SA': 'Processing other firms’ goods', 'SB': 'Maintenance and repair', 'SC': 'Transport', 'SD': 'Travel and tourism',
           'SE': 'Construction', 'SF': 'Insurance and pensions', 'SG': 'Finance', 'SH': 'Patents, brands and licences',
           'SI': 'Telecoms, software and data', 'SJ': 'Business, legal and technical', 'SK': 'Culture and recreation', 'SL': 'Government'}
sk = {k: n for n, k in enumerate(SERVICE)}
two = {r['iso2Code']: r['id'] for r in json.loads((CACHE / 'wb_countries.json').read_text())[1]} | {'TW': 'TWN', 'PAL': 'PSE', 'AI': 'AIA', 'CK': 'COK', 'MS': 'MSR', 'AN': 'CUW'}
db.execute('create table t2(a text, iso text)')
db.executemany('insert into t2 values (?,?)', [(a, i) for a, i in two.items() if i in ix])
db.execute(f'''create table sv as select a.iso i, b.iso j, k, y, sum(v) v from '{T}/services.parquet' s join t2 a on a.a=s.i join t2 b on b.a=s.j
    where a.iso<>b.iso and y between {YEARS[0]} and {LAST} group by all''')
svt = [[[0] * len(YEARS) for _ in order] for _ in 'xm']
for side, col in ((0, 'i'), (1, 'j')):
    for c, y, v in db.execute(f"select {col}, y, sum(v) from sv where k='S' group by all").fetchall():
        svt[side][ix[c]][y - YEARS[0]] = sig(v, 4)
svf = {}
for i, j, y, v in db.execute(f'''with r as (select *, rank() over (partition by i, y order by v desc) a, rank() over (partition by j, y order by v desc) b from sv where k='S'),
        keep as (select distinct i, j from r where (a<=15 or b<=15) and v>=0.5 or (y={LAST} and v>=250))
        select i, j, y, v from sv semi join keep using (i, j) where k='S' ''').fetchall():
    svf.setdefault((i, j), [0] * len(YEARS))[y - YEARS[0]] = sig(v)
for c in order:
    det[c] |= {'sx': [0] * 12, 'sm': [0] * 12, 'spx': {}, 'spm': {}}
for side, me, other in (('x', 'i', 'j'), ('m', 'j', 'i')):
    for c, k, v in db.execute(f"select {me}, k, sum(v) from sv where y={LAST} and k<>'S' group by all").fetchall():
        det[c]['s' + side][sk[k]] = sig(v)
    for c, p, k, v in db.execute(f'''with t as (select {me} c, {other} p, k, v, sum(v) over (partition by {me}, {other}) pv from sv where y={LAST} and k<>'S'),
            r as (select *, dense_rank() over (partition by c order by pv desc, p) a, row_number() over (partition by c, p order by v desc) b from t)
            select c, p, k, v from r where a<=20 and b<=6 and v>=.05 order by c, a, b''').fetchall():
        det[c]['sp' + side].setdefault(ix[p], []).append([sk[k], sig(v)])

shard = collections.defaultdict(dict)
for c in order:
    shard[c[0]][c] = det[c]
size += [write(f'c/{k}.json', d) for k, d in shard.items()]

print(write('trade.json', {
    'years': YEARS, 'c': order, 'x': [tot[c][0] for c in order], 'm': [tot[c][1] for c in order],
    'f': [[ix[i], ix[j], *s] for (i, j), s in flows.items()], 'mirror': mirror,
    's': {'x': svt[0], 'm': svt[1], 'f': [[ix[i], ix[j], *s] for (i, j), s in svf.items()], 'names': list(SERVICE.values())},
    'sections': [SECTION[s] for s in SEC_ORDER],
    'goods': [[h, names.get(h, h), S[sec[h]], world[h][0][-1]] for h in goods],
    'chapters': {k[2:]: v for k, v in names.items() if k.startswith('ch')}}))
print(len(order), 'countries,', len(flows), 'relationships,', len(mirror), 'with both declarations,', len(goods), 'goods,', len(size), 'detail files')
covered = sum(s[-1] for s in flows.values()) / sum(t[0][-1] or 0 for t in tot.values())
print(f'relationships shown cover {covered:.1%} of {LAST} trade')

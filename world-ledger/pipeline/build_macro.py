"""World Bank, IMF and ICP -> macro.json: indicators by country, GDP by spending, sector balances, price levels."""
import csv, json
from common import CACHE, countries, sig, write

YRS = list(range(1995, 2026))
_, info = countries()
TODAY_LAST = 2025                      # IMF years after this are forecasts, so they are left out


def wdi(ind):
    out = {}
    for r in json.loads((CACHE / f'wdi/{ind}.json').read_text())[1]:
        if r['value'] is not None and r['countryiso3code']:
            out.setdefault({'XKX': 'XKX'}.get(r['countryiso3code'], r['countryiso3code']), {})[int(r['date'])] = r['value']
    return out


def imf(ind):
    d = json.loads((CACHE / f'imf/{ind}.json').read_text())['values'][ind]
    fix = {'UVK': 'XKX', 'WBG': 'PSE'}
    return {fix.get(c, c): {int(y): v for y, v in s.items() if v is not None and YRS[0] <= int(y) <= TODAY_LAST} for c, s in d.items()}


def series(d, n=3, scale=1):
    return {c: [sig(s[y] * scale, n) if y in s else None for y in YRS] for c, s in d.items() if s and c in keep}


meta = {}
for r in json.loads((CACHE / 'wb_countries.json').read_text())[1]:
    if r['region']['value'] != 'Aggregates':
        meta[r['id']] = {'r': r['region']['value'].strip(), 'inc': r['incomeLevel']['value'],
                         'll': [round(float(r['longitude']), 2), round(float(r['latitude']), 2)] if r['longitude'] else None}
info['XKX'] = {'n': 'Kosovo', 'm': 'XKX'}
info['PRI'] = {'n': 'Puerto Rico', 'm': '630'}
keep = set(info) | {'WLD'}

ca, gov = imf('BCA_NGDPD'), imf('GGXCNL_NGDP')
# Private balance = current account - government balance. An identity, not an estimate.
private = {c: {y: ca[c][y] - gov[c][y] for y in ca[c] if y in gov.get(c, {})} for c in ca}
gdp = imf('NGDPD')
for c, s in wdi('NY.GDP.MKTP.CD').items():       # places the IMF does not cover
    gdp.setdefault(c, {}) or gdp[c].update({y: v / 1e9 for y, v in s.items()})

I, G, K = wdi('NE.CON.PRVT.ZS'), wdi('NE.CON.GOVT.ZS'), wdi('NE.GDI.FTOT.ZS')
Kt, X, M = wdi('NE.GDI.TOTL.ZS'), wdi('NE.EXP.GNFS.ZS'), wdi('NE.IMP.GNFS.ZS')
spend = {}
for c in keep:
    rows = []
    for y in YRS:
        v = [d.get(c, {}).get(y) for d in (I, G, K, Kt, X, M)]
        if None in v:
            rows.append(None)
            continue
        p, g, k, kt, x, m = v
        parts = [p, g, k, kt - k, x, -m]
        rows.append([round(q, 1) for q in parts] + [round(100 - sum(parts), 1)])   # last = statistical discrepancy
    if any(rows):
        spend[c] = rows

svc_x, svc_m = wdi('BX.GSR.NFSV.CD'), wdi('BM.GSR.NFSV.CD')
ind = {
    'gdp': ('GDP', 'US$ billion', 'IMF WEO', series(gdp, 4)),
    'pop': ('Population', 'million', 'World Bank', series(wdi('SP.POP.TOTL'), 4, 1e-6)),
    'pc': ('GDP per person', 'US$', 'World Bank', series(wdi('NY.GDP.PCAP.CD'), 3)),
    'ppp': ('GDP per person at local prices', 'international $', 'World Bank', series(wdi('NY.GDP.PCAP.PP.CD'), 3)),
    'growth': ('Real GDP growth', '%', 'IMF WEO', series(imf('NGDP_RPCH'), 3)),
    'infl': ('Consumer price inflation', '%', 'IMF WEO', series(imf('PCPIPCH'), 3)),
    'unemp': ('Unemployment', '%', 'IMF WEO', series(imf('LUR'), 3)),
    'debt': ('Government debt', '% of GDP', 'IMF WEO', series(imf('GGXWDG_NGDP'), 3)),
    'ca': ('Current account', '% of GDP', 'IMF WEO', series(ca, 3)),
    'gov': ('Government balance', '% of GDP', 'IMF WEO', series(gov, 3)),
    'priv': ('Private sector balance', '% of GDP', 'current account less government balance', series(private, 3)),
    'remit': ('Remittances received', 'US$ billion', 'World Bank', series(wdi('BX.TRF.PWKR.CD.DT'), 3, 1e-9)),
    'sx': ('Services exports', 'US$ billion', 'World Bank', series(svc_x, 3, 1e-9)),
    'sm': ('Services imports', 'US$ billion', 'World Bank', series(svc_m, 3, 1e-9)),
    'agr': ('Farming', '% of GDP', 'World Bank', series(wdi('NV.AGR.TOTL.ZS'), 3)),
    'man': ('Manufacturing', '% of GDP', 'World Bank', series(wdi('NV.IND.MANF.ZS'), 3)),
    'ind': ('Industry', '% of GDP', 'World Bank', series(wdi('NV.IND.TOTL.ZS'), 3)),
    'srv': ('Services', '% of GDP', 'World Bank', series(wdi('NV.SRV.TOTL.ZS'), 3)),
}

# ---- ICP 2021: how dear each kind of thing is (world = 100), and what a person spends on it a year
HEAD = {'9020000': 'Everything people consume', '1101000': 'Food and soft drinks', '1101110': 'Bread and cereals', '1101120': 'Meat',
        '1101130': 'Fish', '1101140': 'Milk, cheese and eggs', '1101150': 'Oils and fats', '1101160': 'Fruit', '1101170': 'Vegetables',
        '1102100': 'Alcohol', '1102200': 'Tobacco', '1103000': 'Clothing and shoes', '9060000': 'Housing, water and energy',
        '1105000': 'Furnishings and household goods', '9080000': 'Health', '1107000': 'Transport', '1107100': 'Vehicles', '1107300': 'Transport services',
        '1108000': 'Communication', '9110000': 'Recreation and culture', '9120000': 'Education', '1111000': 'Restaurants and hotels',
        '1501100': 'Machinery and equipment', '1501200': 'Construction'}
icp = {}
for k, cls in ((0, 'PX.WL'), (1, 'PCAP.CD')):
    for r in json.loads((CACHE / f'icp/{cls}.json').read_text())['source']['data']:
        v = {x['concept']: x['id'] for x in r['variable']}
        c, h = v['Country'], v['Series']
        if r['value'] is not None and h in HEAD and c in keep:
            icp.setdefault(c, {}).setdefault(h, [None, None])[k] = sig(r['value'])
heads = list(HEAD)
print(write('macro.json', {
    'years': YRS, 'info': {c: {**v, **meta.get(c, {})} for c, v in info.items()},
    'ind': {k: {'l': l, 'u': u, 's': s, 'd': d} for k, (l, u, s, d) in ind.items()},
    'spend': spend,
    'icp': {'heads': [[h, HEAD[h]] for h in heads], 'd': {c: [d.get(h) for h in heads] for c, d in icp.items()}}}))
print({k: len(v[3]) for k, v in ind.items()}, 'spend', len(spend), 'icp', len(icp))
print('USA', spend['USA'][-3:], {k: v[3]['USA'][-3:] for k, v in ind.items()})
print('ICP food CHE/IND/USA', icp['CHE']['1101000'], icp['IND']['1101000'], icp['USA']['1101000'], 'WLD', icp.get('WLD', {}).get('1101000'))

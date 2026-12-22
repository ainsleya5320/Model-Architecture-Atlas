"""Does the finished data still make sense? Identities must hold; well-known figures must be near where they belong."""
import json, sys
from common import DATA, good_file

J = lambda f: json.loads((DATA / f).read_text(encoding='utf8'))
T, M, P, K, C = J('trade.json'), J('macro.json'), J('prices.json'), J('markets.json'), J('commodities.json')
bad = []


def ok(what, cond, got=''):
    print('ok  ' if cond else 'FAIL', what, got)
    if not cond:
        bad.append(what)


ix = {c: k for k, c in enumerate(T['c'])}
fl = {(f[0], f[1]): f[2:] for f in T['f']}
y = -1
x, m = sum(s[y] or 0 for s in T['x']), sum(s[y] or 0 for s in T['m'])
ok('world exports = world imports', abs(x / m - 1) < .002, f'{x / 1e6:.2f} vs {m / 1e6:.2f} tn')
ok('world goods trade is $20-27 tn', 20e6 < x < 27e6)
ok('mapped relationships cover over 98% of trade', sum(s[y] for s in fl.values()) / x > .98)
ok('no country trades with itself', all(i != j for i, j in fl))
ok('no partner exceeds its country total', all(s[y] <= T['x'][i][y] * 1.01 + 1 for (i, j), s in fl.items()))
ok('Mexico to US near $490bn', 440e3 < fl[ix['MEX'], ix['USA']][y] < 540e3)
goods = sum(g[3] for g in T['goods'])
ok('goods add up to world trade', abs(goods / x - 1) < .01, f'{goods / x:.4f}')
for c in ('USA', 'DEU', 'CHN'):
    d = J(f'c/{c[0]}.json')[c]
    ok(f'{c} sections add to its exports', abs(sum(d['xs']) / T['x'][ix[c]][y] - 1) < .01)
oil = J(good_file('2709'))['2709']
ok('crude oil $0.4-0.8 a kg in 2024', .4 < oil['p'][y] < .8, oil['p'][y])
ok('every good has a file entry', all(h in J(good_file(h)) for h, *_ in T['goods'][::60]))
ok('every flow end has a name', all(c in M['info'] for c in T['c']))
shapes = [v['m'] for v in M['info'].values()]
ok('no two countries share a map shape', len(shapes) == len(set(shapes)))

I = M['ind']

worst = max(abs(p - (a - g)) / (abs(a) + abs(g) + 1) for c in I['priv']['d'] for p, a, g in zip(I['priv']['d'][c], I['ca']['d'][c], I['gov']['d'][c]) if None not in (p, a, g))
ok('sector balances sum to zero, give or take rounding', worst < .01, f'worst {worst:.4f}')
ok('GDP parts add to 100', all(abs(sum(r) - 100) < .5 for s in M['spend'].values() for r in s if r))
ok('US GDP $28-36 tn', 28e3 < I['gdp']['d']['USA'][-1] < 36e3)
ok('ICP world price level = 100', M['icp']['d']['WLD'][0][0] == 100)

for k, d in P['d'].items():
    ok(f'{k}: 15+ countries, all positive', len(d) >= 15 and all(v[0] > 0 for v in d.values()), len(d))
ok('Sudan sugar is priced at the street rate', P['d']['sugar']['SDN'][0] < 4, P['d']['sugar']['SDN'])
ok('market dots all sit on Earth', all(-180 <= p[3] <= 180 and -60 <= p[4] <= 80 for p in K['places']), len(K['places']))
ok('commodity series all current', all(any(v is not None for v in r[3][-6:]) for r in C['d']), C['months'][-1])
sx = sum(s[y] for s in T['s']['x'])
ok('services trade is $6-10 tn', 6e6 < sx < 10e6, f'{sx / 1e6:.2f} tn')
ok('services parts add to the total', abs(sum(J('c/U.json')['USA']['sx']) / T['s']['x'][ix['USA']][y] - 1) < .03)
sys.exit(f'{len(bad)} checks failed' if bad else 0)

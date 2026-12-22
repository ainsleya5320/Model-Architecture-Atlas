// Everything the pipeline wrote, plus the few lookups the views share.
import { load, last } from './util.js'
export const D = { years: [], kind: 'goods' }      // kind: which ledger the trade lookups read, 'goods' or 'services'
const L = () => D.led[D.kind]
const seen = {}
/** Which file a good's details are in: four HS chapters to a file */
export const goodFile = h => `p/${String(Math.floor(h.slice(0, 2) / 4)).padStart(2, '0')}.json`
export const lazy = f => seen[f] ||= load('data/' + f)

export async function boot(onBytes) {
  const [trade, macro, prices, commodities, topo] = await Promise.all(['data/trade.json', 'data/macro.json', 'data/prices.json', 'data/commodities.json', 'vendor/countries-50m.json'].map(u => load(u, onBytes)))
  Object.assign(D, { trade, macro, prices, commodities, topo, years: trade.years, C: trade.c, ix: Object.fromEntries(trade.c.map((c, k) => [c, k])) })
  D.led = Object.fromEntries([['goods', trade], ['services', trade.s]].map(([k, t]) => {
    const out = trade.c.map(() => []), inn = trade.c.map(() => [])
    for (const [i, j, ...s] of t.f) { out[i].push([j, s]); inn[j].push([i, s]) }
    return [k, { x: t.x, m: t.m, f: t.f, out, in: inn }]
  }))
  D.mirror = new Map(trade.mirror.map(([i, j, x, m]) => [i + '>' + j, [x, m]]))
  D.good = Object.fromEntries(trade.goods.map(([h, n, s, v]) => [h, { h, n, s, v }]))
  D.item = Object.fromEntries(prices.items.map(([k, n, u]) => [k, { k, n, u }]))
  D.mid = Object.fromEntries(prices.items.map(([k]) => [k, d3.median(Object.values(prices.d[k]), v => v[0])]))
}
export const name = i => D.macro.info[i]?.n || i
const THE = new Set('USA GBR NLD PHL ARE CZE_ BHS GMB MDV COM SYC SLB MHL CAF DOM COD COG CYM TCA VGB FLK COK MNP'.split(' '))
/** The name as it reads inside a sentence: "the Netherlands" */
export const inline = i => (THE.has(i) ? 'the ' : '') + name(i)
export const Inline = i => { const s = inline(i); return s[0].toUpperCase() + s.slice(1) }
export const EU = new Set('AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split(' '))

/** An indicator for a country in a year; without a year, the latest there is -> [value, year] */
export function ind(key, iso, year) {
  const s = D.macro.ind[key].d[iso]; if (!s) return [null, null]
  const k = year ? year - D.macro.years[0] : last(s)
  return [s[k] ?? null, D.macro.years[k]]
}
export function partners(iso, y) {
  const k = D.ix[iso], m = new Map()
  if (k == null) return []
  const at = p => m.get(p) || m.set(p, { p: D.C[p], x: 0, m: 0 }).get(p)
  for (const [p, s] of L().out[k]) if (s[y]) at(p).x = s[y]
  for (const [p, s] of L().in[k]) if (s[y]) at(p).m = s[y]
  return [...m.values()].sort((a, b) => b.x + b.m - a.x - a.m)
}
export const between = (a, b) => L().out[D.ix[a]]?.find(([p]) => D.C[p] === b)?.[1] || null
export const total = (iso, side, y) => L()[side][D.ix[iso]]?.[y] ?? null
export const flows = () => L().f
export const overTime = (iso, side) => (L()[side][D.ix[iso]] || []).map(v => v || null)
export const worldTotal = y => ((worldTotal.c ||= {})[D.kind] ||= D.years.map((_, k) => d3.sum(L().x, s => s[k])))[y]

/** Each country's biggest supplier ('m') or customer ('x') in a year -> Map iso -> [iso, share of its total] */
export function leader(side, y) {
  const key = D.kind + side + y; leader.c ||= {}
  return leader.c[key] ||= new Map(D.C.flatMap((c, k) => {
    const b = d3.greatest(L()[side === 'm' ? 'in' : 'out'][k], r => r[1][y]); const t = L()[side][k][y]
    return b && b[1][y] && t ? [[c, [D.C[b[0]], b[1][y] / t]]] : []
  }))
}
/** A price as a percentage of GDP per person per day */
export const dayShare = (iso, p) => { const [g] = ind('pc', iso); return g ? p / (g / 365) * 100 : null }

// commodity benchmark -> the HS good it prices
export const BENCH = { 'Crude oil, Brent': '2709', 'Coal, Australian': '2701', 'Natural gas, US': '2711', 'Natural gas, Europe': '2711', 'Liquefied natural gas, Japan': '2711', 'Wheat, US HRW': '1001', Maize: '1005', 'Rice, Thai 5%': '1006', Soybeans: '1201', 'Palm oil': '1511', 'Sunflower oil': '1512', 'Sugar, world': '1701', Beef: '0202', Chicken: '0207', 'Banana, US': '0803', Orange: '0805', 'Coffee, Arabica': '0901', 'Coffee, Robusta': '0901', Cocoa: '1801', 'Tea, avg 3 auctions': '0902', 'Tobacco, US import u.v.': '2401', 'Cotton, A Index': '5201', 'Rubber, TSR20': '4001', 'Logs, Malaysian': '4403', Urea: '3102', DAP: '3105', 'Phosphate rock': '2510', 'Iron ore, cfr spot': '2601', Copper: '7403', Aluminum: '7601', Nickel: '7502', Zinc: '7901', Tin: '8001', Lead: '7801', Gold: '7108', Silver: '7106', Platinum: '7110' }

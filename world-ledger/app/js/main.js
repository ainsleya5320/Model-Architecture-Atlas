// State, map colouring, the year strip, search and links. Panels are in panel.js, drawing is in map.js.
import { $, esc, css, money, usd, num, month, showTip, hideTip } from './util.js'
import { D, EU, boot, name, inline, Inline, ind, partners, between, total, worldTotal, leader, dayShare, lazy, goodFile, flows, overTime } from './data.js'
import * as map from './map.js'
import * as panel from './panel.js'

const S = { mode: 'trade', kind: 'goods', y: 29, dir: 'both', lens: 'supplier', pin: null, pair: null, hover: null, good: null, item: 'bigmac', day: false, tab: 'partners', more: false }
const LENS = {
  supplier: ['Top supplier'], customer: ['Top customer'],
  bal: ['Trade balance', '% of GDP', 'div', (c, y) => { const [g] = ind('gdp', c, D.years[y]); return g ? (total(c, 'x', y) - total(c, 'm', y)) / g / 10 : null }],
  open: ['Trade in and out', '% of GDP', 'seq', (c, y) => { const [g] = ind('gdp', c, D.years[y]); return g ? (total(c, 'x', y) + total(c, 'm', y)) / g / 10 : null }],
  pc: ['GDP per person', 'US$', 'seq'], growth: ['Real GDP growth', '%', 'div'], infl: ['Inflation', '%', 'seq'], ca: ['Current account', '% of GDP', 'div'],
  gov: ['Government balance', '% of GDP', 'div'], priv: ['Private sector balance', '% of GDP', 'div'], debt: ['Government debt', '% of GDP', 'seq'] }
const SEQ = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'], DIV = ['--d1', '--d2', '--d3', '--d4', '--d5']
const legend = h => { $('#legend').innerHTML = h }
const kfmt = v => Math.abs(v) >= 1000 ? num(+(v / 1000).toPrecision(2)) + 'k' : num(+v.toPrecision(2))

/** Colour a set of numbers. Sequential cuts at equal counts, so outliers don't flatten everyone else. */
function scale(vals, kind, title, unit = '', f = kfmt) {
  const v = vals.filter(x => x != null && isFinite(x)); let cuts, cols
  if (kind === 'div') { const m = d3.quantile(v.map(Math.abs), .72) || 1, n = +m.toPrecision(1); cuts = [-n, -n / 5, n / 5, n]; cols = DIV.map(css) }
  else { cuts = d3.range(1, 6).map(k => +d3.quantile(v, k / 6).toPrecision(2)).filter((c, k, a) => !k || c > a[k - 1]); cols = SEQ.map(css).slice(0, cuts.length + 1) }
  const s = d3.scaleThreshold(cuts, cols)
  legend(`<b>${esc(title)}${unit ? `, ${esc(unit)}` : ''}</b><div class="ramp">${cols.map((c, k) => `<span><i style="background:${c}"></i>${k ? esc(f(cuts[k - 1])) : kind === 'div' ? 'less' : 'less'}</span>`).join('')}</div>`)
  return x => x == null || !isFinite(x) ? null : s(x)
}
function lens() {
  const [t, u, kind, fn] = LENS[S.lens]
  if (S.lens === 'supplier' || S.lens === 'customer') {
    const L = leader(S.lens === 'supplier' ? 'm' : 'x', S.y), c = { CHN: css('--x'), USA: css('--b'), eu: css('--m'), other: css('--s2') }
    legend(`<b>${t}, ${D.years[S.y]}</b><div class="key">${[['x', 'China'], ['b', 'United States'], ['m', 'An EU country'], ['s2', 'Anyone else']].map(([k, n]) => `<span><i class="sw" style="background:var(--${k})"></i>${n}</span>`).join('')}</div>`)
    return i => { const l = L.get(i)?.[0]; return l ? c[l] || (EU.has(l) ? c.eu : c.other) : null }
  }
  const val = fn || ((c, y) => ind(S.lens, c, D.years[y])[0]), all = Object.keys(D.macro.info), v = new Map(all.map(c => [c, val(c, S.y)]))
  const f = scale([...v.values()], kind, `${t}, ${D.years[S.y]}`, u); return i => f(v.get(i))
}

// ------------------------------------------------------------------ what the map shows
let dots = null
function draw(animate = true) {
  if (S.mode === 'trade') {
    const c = S.pin || S.hover
    if (c && D.ix[c] != null) return lines(c, animate)
    const top = flows().map(f => [f[0], f[1], f[2 + S.y]]).sort((a, b) => b[2] - a[2]).slice(0, 14), unit = map.niceUnit(top[0][2] * 1.6)
    map.set({ fill: lens(), unit, flows: top.map(([i, j, v]) => ({ i: D.C[i], j: D.C[j], v, k: 'ink' })), labels: ['CHN', 'USA', 'DEU', 'MEX', 'JPN', 'CAN'].map(iso => ({ iso, a: name(iso) })) }, animate)
    return $('#legend').insertAdjacentHTML('beforeend', `<div>The 14 biggest flows of ${S.kind}. One thread ≈ ${money(unit)}</div>`)
  }
  if (S.mode === 'goods') return drawGood(animate)
  drawPrices(animate)
}
function lines(c, animate) {
  const all = partners(c, S.y), on = k => S.dir === 'both' || S.dir === k, flows = []
  let show = d3.sort(all, p => -((on('x') ? p.x : 0) + (on('m') ? p.m : 0))).slice(0, 16)
  if (S.pair) show = all.filter(p => p.p === S.pair)
  for (const p of show) { if (on('x') && p.x) flows.push({ i: c, j: p.p, v: p.x, k: 'x' }); if (on('m') && p.m) flows.push({ i: p.p, j: c, v: p.m, k: 'm' }) }
  const mx = d3.max(flows, f => f.v) || 1, unit = map.niceUnit(mx), at = new Set(show.map(p => p.p)), land = css('--land'), tint = css('--s2'), ink = css('--s6')
  map.set({ fill: i => i === c ? ink : at.has(i) ? tint : land, unit, flows, focus: c, labels: [{ iso: c, a: name(c) }, ...show.slice(0, 12).map(p => ({ iso: p.p, a: name(p.p), b: money((on('x') ? p.x : 0) + (on('m') ? p.m : 0)) }))] }, animate)
  legend(`<b>${esc(name(c))}${S.pair ? ' and ' + esc(name(S.pair)) : `: ${show.length} biggest partners`} in ${S.kind}, ${D.years[S.y]}</b><div class="key">${on('x') ? '<span><i class="sw x"></i>Sells to</span>' : ''}${on('m') ? '<span><i class="sw m"></i>Buys from</span>' : ''}<span>One thread ≈ ${money(unit)}</span></div>${S.dir === 'both' ? '<div>Figures add both directions together</div>' : ''}`)
}
async function drawGood(animate) {
  if (!S.good) { S.showing = S.hint || '2709' }
  const h = S.good || S.showing, d = (await lazy(goodFile(h)))[h]; if (S.mode !== 'goods' || (S.good || S.showing) !== h) return
  const w = d.v[29], share = new Map(d.x.map(([i, v]) => [D.C[i], v / w * 100])), cols = SEQ.slice(1).map(css), s = d3.scaleThreshold([1, 3, 10, 25], cols), land = css('--land')
  const f = d.f.slice(0, 45), unit = map.niceUnit(f[0][2])
  const seen = new Set(), labels = []; for (const [i, v] of [...d.x.slice(0, 7), ...d.m.slice(0, 7)]) { const c = D.C[i]; if (!seen.has(c)) { seen.add(c); const sell = share.get(c) || 0, buy = d.m.find(r => r[0] === i)?.[1] || 0; labels.push({ iso: c, a: name(c), b: sell * w / 100 >= buy ? `sells ${money(sell * w / 100)}` : `buys ${money(buy)}` }) } }
  map.set({ fill: i => share.has(i) ? s(share.get(i)) : land, unit, flows: f.map(([i, j, v]) => ({ i: D.C[i], j: D.C[j], v, k: 'x' })), labels }, animate)
  legend(`<b>${esc(D.good[h].n)}, share of world sales, 2024</b><div class="ramp">${cols.map((c, k) => `<span><i style="background:${c}"></i>${['<1', '1', '3', '10', '25+'][k]}%</span>`).join('')}</div><div>The ${f.length} biggest flows. One thread ≈ ${money(unit)}</div>`)
}
async function drawPrices(animate) {
  const k = S.item, it = D.item[k], opt = { flows: [], unit: 1 }
  if (!it) {
    const h = D.macro.icp.heads.findIndex(x => x[0] === k), v = c => D.macro.icp.d[c]?.[h]?.[0], f = scale(D.C.map(v), 'seq', D.macro.icp.heads[h][1] + ', price level 2021', 'world = 100')
    return map.set({ ...opt, fill: i => f(v(i)) }, animate)
  }
  const P = D.prices.d[k], val = (c, p) => S.day ? dayShare(c, p) : p, f = scale(Object.keys(P).map(c => val(c, P[c][0])), 'seq', it.n, S.day ? '% of a day’s income' : `US$ a ${it.u}`, v => S.day ? num(v) : usd(v))
  const go = d => map.set({ ...opt, fill: i => P[i] ? f(val(i, P[i][0])) : null, dots: d }, animate)
  go([])
  dots ||= lazy('markets.json'); const M = await dots
  if (S.mode === 'prices' && S.item === k && M.d[k]) go(M.d[k].map(([m, p, w]) => { const [n, a, iso, x, y] = M.places[m]; return { iso, ll: [x, y], c: f(val(iso, p)), n, a, p, w } }))
}

// ------------------------------------------------------------------ pointing at things
function hoverText(h) {
  const c = h.iso, y = S.y, t = `<b>${esc(c ? name(c) : h.name)}</b>`
  if (!c) return t + 'No data'
  if (S.mode === 'prices') {
    const it = D.item[S.item]
    if (h.dot) return `<b>${esc(h.dot.n)}</b>${esc([h.dot.a, name(c)].filter(Boolean).join(', '))}<br>${it.n} ${usd(h.dot.p)} a ${it.u}, ${month(h.dot.w)}`
    if (!it) { const k = D.macro.icp.heads.findIndex(x => x[0] === S.item), v = D.macro.icp.d[c]?.[k]; return t + (v?.[0] ? `Price level ${Math.round(v[0])}, world 100` : 'Not in the 2021 round') }
    const p = D.prices.d[S.item][c]; if (!p) return t + `No open price for ${it.n.toLowerCase()}`
    const d = dayShare(c, p[0]); return t + `${it.n} ${usd(p[0])} a ${it.u}, ${month(p[1])}${d ? `<br>${num(+d.toPrecision(2))}% of a day’s average income` : ''}`
  }
  if (D.ix[c] == null) return t + 'No trade recorded separately'
  if (S.mode === 'goods') return t + 'Click to open'
  if (S.pin && S.pin !== c) { const a = between(S.pin, c)?.[y], b = between(c, S.pin)?.[y]; return t + (a || b ? `${esc(Inline(S.pin))} sells it ${money(a || 0)}<br>and buys ${money(b || 0)}` : `Little or no trade with ${esc(inline(S.pin))}`) }
  const L = leader('m', y).get(c), K = leader('x', y).get(c)
  let s = t + `Sells ${money(total(c, 'x', y))}, buys ${money(total(c, 'm', y))}`
  if (L) s += `<br>Top supplier ${esc(inline(L[0]))}, ${Math.round(L[1] * 100)}%`; if (K) s += `<br>Top customer ${esc(inline(K[0]))}, ${Math.round(K[1] * 100)}%`
  if (!S.pin && LENS[S.lens][1]) { const v = (LENS[S.lens][3] || ((c, y) => ind(S.lens, c, D.years[y])[0]))(c, y); s += `<br>${LENS[S.lens][0]} ${v == null ? 'n/a' : num(+v.toPrecision(3))} ${LENS[S.lens][1]}` }
  return s
}
function hover(h, e) {
  if (h) showTip(hoverText(h), e.clientX, e.clientY); else hideTip()
  const c = h?.iso || null; if (c === S.hover) return
  S.hover = c; panel.mark(c)
  if (S.mode === 'trade' && !S.pin) { clearTimeout(hover.t); hover.t = setTimeout(draw, c ? 40 : 260) }
}
function click(h, e) {
  hideTip()
  if (!h?.iso) return S.pin && go({ pin: null, pair: null })
  if (S.mode === 'prices') return go({ mode: 'trade', pin: h.iso, pair: null, tab: 'prices' })
  go({ mode: 'trade', pin: h.iso, pair: null, tab: S.mode === 'goods' ? 'goods' : S.tab })
}

// ------------------------------------------------------------------ state -> page
const slug = () => S.mode === 'goods' ? S.good ? 'good-' + S.good : 'goods' : S.mode === 'prices' ? 'price-' + S.item : S.pin || ''
function go(change, keep = false) {
  const was = { ...S }; Object.assign(S, { more: false }, change)
  if (S.mode !== 'trade') { S.pin = S.pair = null }
  if (S.mode !== 'trade' || S.pin) stop()
  if (S.pin !== was.pin || S.mode !== was.mode) map.centre(S.pin)
  S.hover = null
  render(keep); draw()
  if (slug() !== location.hash.slice(1)) history.replaceState(null, '', '#' + slug())
}
function render(keep) {
  const el = $('#panel'), top = el.scrollTop
  for (const b of document.querySelectorAll('#modes button')) b.setAttribute('aria-current', b.dataset.mode === S.mode)
  for (const b of document.querySelectorAll('#dir button')) b.setAttribute('aria-pressed', b.dataset.dir === S.dir)
  for (const b of document.querySelectorAll('#kind button')) b.setAttribute('aria-pressed', b.dataset.kind === S.kind)
  $('#strip').hidden = S.mode !== 'trade'; $('#lens').value = S.lens; $('#lens').parentNode.hidden = !!S.pin; $('#dir').hidden = !S.pin
  $('#year').textContent = D.years[S.y]; $('#yr').value = S.y; $('#yr').setAttribute('aria-valuetext', D.years[S.y])
  spark(); if (S.mode === 'trade') S.pin ? panel.country(S) : panel.world(S); else S.mode === 'goods' ? panel.goods(S) : panel.prices(S)
  el.scrollTop = keep ? top : 0
}
function spark() {
  const x = S.pin && overTime(S.pin, 'x'), m = S.pin && overTime(S.pin, 'm'), d = S.pin ? D.years.map((_, y) => (x[y] || 0) + (m[y] || 0)) : D.years.map((_, y) => worldTotal(y)), mx = d3.max(d) || 1
  $('#spark').setAttribute('viewBox', '0 0 290 34'); $('#spark').setAttribute('preserveAspectRatio', 'none')
  $('#spark').innerHTML = `<path d="M0 34L${d.map((v, i) => `${i * 10} ${(34 - v / mx * 32).toFixed(1)}`).join('L')}L290 34Z" style="fill:var(--s3);opacity:.55"/>`
}
let timer = 0
const stop = () => { clearInterval(timer); timer = 0; $('#play').textContent = 'Play' }
function setYear(y, anim) { S.y = y; render(true); draw(anim) }

$('#play').onclick = () => {
  if (timer) return stop()
  if (S.y === 29) setYear(first(), false)
  $('#play').textContent = 'Pause'; timer = setInterval(() => S.y >= 29 ? stop() : setYear(S.y + 1, false), 650)
}
const first = () => S.kind === 'services' ? 10 : 0        // services start in 2005
$('#yr').oninput = e => { stop(); setYear(Math.max(first(), +e.target.value), false) }
$('#kind').onclick = e => { const k = e.target.dataset.kind; if (!k) return; S.kind = D.kind = k; go({ y: Math.max(first(), S.y) }, true) }
$('#modes').onclick = e => { const m = e.target.dataset.mode; if (m) go({ mode: m, good: null, pin: null, pair: null }) }
$('#dir').onclick = e => { const b = e.target.closest('button'); if (b) go({ dir: b.dataset.dir }, true) }
$('#lens').onchange = e => go({ lens: e.target.value })
const P = $('#panel')
const act = {
  home: () => go(S.mode === 'goods' ? { good: null } : { pin: null, pair: null }), more: () => { S.more = true; render(true) },
  pair: d => go({ mode: 'trade', pin: d.a, pair: d.b, tab: 'partners' }), with: d => go({ pair: d.b }), unpair: () => go({ pair: null }),
  open: d => go({ mode: 'trade', pin: d.b, pair: null, tab: S.mode === 'goods' ? 'goods' : 'partners' }), good: d => go({ mode: 'goods', good: d.h }),
  item: d => go({ mode: 'prices', item: d.k }), icp: d => go({ mode: 'prices', item: d.k }), shop: d => go({ mode: 'trade', pin: d.b, pair: null, tab: 'prices' }),
  money: () => go({ day: false }), day: () => go({ day: true }) }
P.onclick = e => { const b = e.target.closest('button'); if (!b) return; hideTip(); if (b.dataset.tab) go({ tab: b.dataset.tab, pair: null }, true); else act[b.dataset.go]?.(b.dataset) }
P.onchange = e => { if (e.target.id === 'item') go({ item: e.target.value }) }

// ------------------------------------------------------------------ search
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
let index = [], hits = [], sel = 0
function find(q) {
  const t = plain(q.trim()); if (!t) return []
  return index.map(r => { const k = r.t.indexOf(t); return k < 0 ? null : [r, k === 0 ? 0 : r.t[k - 1] === ' ' ? 1 : 2] }).filter(Boolean).sort((a, b) => a[1] - b[1] || a[0].o - b[0].o).slice(0, 9).map(r => r[0])
}
function list() {
  const box = $('#hits'); box.hidden = !hits.length; $('#q').setAttribute('aria-expanded', !!hits.length)
  box.innerHTML = hits.map((h, k) => `<li role="option" data-k="${k}" aria-selected="${k === sel}"><span>${esc(h.n)}</span><small>${h.w}</small></li>`).join('')
}
const pick = k => { const h = hits[k]; if (!h) return; hits = []; list(); $('#q').value = ''; $('#q').blur(); go(h.go) }
$('#q').oninput = e => { hits = find(e.target.value); sel = 0; list() }
$('#q').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); list() }
  else if (e.key === 'Enter') pick(sel); else if (e.key === 'Escape') { hits = []; list() }
}
$('#hits').onpointerdown = e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(+li.dataset.k) } }
$('#q').onblur = () => { hits = []; list() }

function route() {
  const h = decodeURIComponent(location.hash.slice(1)); if (h === slug()) return
  if (h === 'goods') go({ mode: 'goods', good: null })
  else if (h.startsWith('good-') && D.good[h.slice(5)]) go({ mode: 'goods', good: h.slice(5) })
  else if (h.startsWith('price-') && (D.item[h.slice(6)] || D.macro.icp.heads.some(x => x[0] === h.slice(6)))) go({ mode: 'prices', item: h.slice(6) })
  else go({ mode: 'trade', pin: D.ix[h] != null ? h : null, pair: null })
}

try {
  let got = 0
  await boot(n => { got += n; $('#pct').textContent = (got / 1048576).toFixed(1) + ' MB' })
  index = [...D.C.map((c, o) => ({ n: name(c), t: plain(name(c)), w: 'country', o, go: { mode: 'trade', pin: c, pair: null, tab: 'partners' } })),
    ...D.prices.items.map(([k, n], o) => ({ n: n + ' prices', t: plain(n + ' prices'), w: 'price', o, go: { mode: 'prices', item: k } })),
    ...D.trade.goods.map(([h, n], o) => ({ n, t: plain(n + ' ' + h), w: 'good', o: o + 20, go: { mode: 'goods', good: h } }))]
  $('#lens').innerHTML = Object.entries(LENS).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('')
  $('#wait').remove()
  map.start(D.topo, D.macro.info, { hover, click, home: () => go(S.mode === 'trade' ? { pin: null, pair: null } : {}) })
  addEventListener('hashchange', route)
  if (location.hash.length > 1) route(); else go({})
} catch (err) {
  console.error(err); $('#wait') ? $('#wait').textContent = 'The data did not load. ' + (location.protocol === 'file:' ? 'Start it with: python3 serve.py' : err.message) : 0
}

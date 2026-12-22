// The map: four stacked canvases. sea (coast rings), land (fills), threads (trade lines, labels, dots), motes (moving specks).
//
// A trade line is a bundle of threads, like the engraving on a banknote. Every thread on screen is worth the
// same number of dollars, so a fat bundle really is more money. Lines join two countries; they are not shipping routes.
import { $, css } from './util.js'

const box = $('#map'), C = Object.fromEntries(['sea', 'land', 'threads', 'motes'].map(i => [i, $('#' + i)]))
const g = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.getContext('2d')]))
const proj = d3.geoEqualEarth(), still = matchMedia('(prefers-reduced-motion: reduce)').matches
const FRAME = { type: 'MultiPoint', coordinates: [[-180, 0], [180, 0], [0, 80], [0, -56]] }
// Where a line should land, when the middle of the biggest landmass is the wrong place
const SPOT = { RUS: [48, 56], CAN: [-93, 52], IDN: [108, -6.8], MYS: [102, 3.6], USA: [-95, 39], AUS: [146, -33], BRA: [-49, -17], CHN: [112, 32], NOR: [9, 61], SWE: [16, 60], CHL: [-71, -33.5], EGY: [31, 29.5], FRA: [2.5, 46.6], GRL: [-48, 65] }

let W = 0, H = 0, dpr = 1, T = d3.zoomIdentity, rot = -11, feats = [], coast, byIso = {}, col = {}, spec = { fill: () => null, flows: [], dots: [], labels: [] }
let bundles = [], born = 0, raf = 0, handlers = {}, turning = false

export function start(topo, info, on) {
  handlers = on
  const iso = Object.fromEntries(Object.entries(info).map(([k, v]) => [v.m, k]))
  feats = topojson.feature(topo, topo.objects.countries).features.filter(f => f.id !== '010').map(f => {
    const c = iso[f.id] || (f.properties.name === 'Kosovo' ? 'XKX' : f.properties.name === 'Somaliland' ? 'SOM' : f.properties.name === 'N. Cyprus' ? 'CYP' : null)
    return { geo: f, iso: c, name: f.properties.name, big: d3.geoArea(f) > 2e-3, bb: d3.geoBounds(f) }
  })
  coast = topojson.merge(topo, topo.objects.countries.geometries.filter(f => f.id !== '010'))
  for (const f of feats) if (f.iso && !byIso[f.iso]) {
    const poly = f.geo.geometry.type === 'Polygon' ? f.geo.geometry : { type: 'Polygon', coordinates: d3.greatest(f.geo.geometry.coordinates, p => d3.geoArea({ type: 'Polygon', coordinates: p })) }
    byIso[f.iso] = { ll: SPOT[f.iso] || d3.geoCentroid(poly), small: !f.big }
  }
  for (const [k, v] of Object.entries(info)) if (!byIso[k] && v.ll) byIso[k] = { ll: v.ll, small: true, dot: true }
  const top = d3.select(C.motes)
  top.call(zoom).on('dblclick.zoom', null)
    .on('pointermove', e => { if (e.pointerType !== 'touch') handlers.hover(hit(d3.pointer(e)), e) })
    .on('pointerleave', e => handlers.hover(null, e))
    .on('click', e => { const h = hit(d3.pointer(e)); handlers.click(h, e) })
  $('#zin').onclick = () => top.transition().duration(250).call(zoom.scaleBy, 1.7)
  $('#zout').onclick = () => top.transition().duration(250).call(zoom.scaleBy, 1 / 1.7)
  $('#zhome').onclick = () => { top.transition().duration(300).call(zoom.transform, d3.zoomIdentity); handlers.home() }
  const size = new ResizeObserver(resize); size.observe(box)
  const theme = () => { paint(); full() }
  const look = new MutationObserver(theme); look.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme)
  paint(); resize()
  document.fonts?.ready.then(threads)
}
const zoom = d3.zoom().scaleExtent([1, 14]).filter(e => e.type === 'wheel' || !e.button && (e.type !== 'touchstart' || e.touches.length > 1))
  .on('zoom', e => { T = e.transform; g.sea.clearRect(0, 0, W * dpr, H * dpr); land(); threads(false) }).on('end', () => { sea(); threads(false) })

const paint = () => { for (const k of ['sea', 'ring', 'land', 'none', 'edge', 'ink', 'soft', 'paper', 'x', 'm', 'b']) col[k] = css('--' + k) }
const full = () => { sea(); land(); threads(false) }

function resize() {
  W = box.clientWidth; H = box.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2)
  if (!W || !H) return
  for (const c of Object.values(C)) { c.width = W * dpr; c.height = H * dpr }
  zoom.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]])
  shape(); full()
}
function shape() {
  proj.rotate([rot, 0]).precision(.4)
  const save = proj.rotate(); proj.rotate([0, 0]).fitExtent([[6, 6], [W - 6, H - 6]], FRAME); proj.rotate(save)
  if (W > 700) { const [cx, cy] = [W / 2, H / 2], [tx, ty] = proj.translate(), z = Math.min(1.09, Math.max(1, H / W * 1.75)); proj.scale(proj.scale() * z).translate([cx + (tx - cx) * z, cy + (ty - cy) * z]) }   // a tall window trims a little empty Pacific
  const path = d3.geoPath(proj)
  for (const f of feats) f.p = new Path2D(path(f.geo) || '')
  shape.coast = new Path2D(path(coast) || '')
  for (const v of Object.values(byIso)) v.at = proj(v.ll)
}
/** Turn the world so this longitude sits in the middle: every partner is then reached the short way round. */
export function centre(isoCode) {
  const want = isoCode && byIso[isoCode] ? -byIso[isoCode].ll[0] : -11
  let d = ((want - rot + 540) % 360) - 180
  if (Math.abs(d) < 12) return
  const from = rot, t0 = performance.now(), ms = still ? 1 : 520
  turning = true; g.sea.clearRect(0, 0, W * dpr, H * dpr); g.threads.clearRect(0, 0, W * dpr, H * dpr); bundles = []
  const step = now => {
    const t = Math.max(0, Math.min(1, (now - t0) / ms)); rot = from + d * d3.easeCubicInOut(t); shape(); land()
    if (t < 1) requestAnimationFrame(step); else { turning = false; sea(); threads() }
  }
  requestAnimationFrame(step)
}

const world = c => c.setTransform(dpr * T.k, 0, 0, dpr * T.k, dpr * T.x, dpr * T.y)
const flat = c => c.setTransform(dpr, 0, 0, dpr, 0, 0)
const wipe = c => { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W * dpr, H * dpr) }
const at = i => { const p = byIso[i]?.at; return p && [p[0] * T.k + T.x, p[1] * T.k + T.y] }

function sea() {                             // lines echoing off the coast, the way old charts drew water
  const c = g.sea; wipe(c); world(c); c.lineJoin = 'round'
  for (const [w, k] of [[21, 'ring'], [19.6, 'sea'], [13, 'ring'], [11.4, 'sea'], [6.5, 'ring'], [4.6, 'sea']]) { c.strokeStyle = col[k]; c.lineWidth = w / T.k; c.stroke(shape.coast) }
}
function land() {
  const c = g.land; wipe(c); world(c); c.lineJoin = 'round'; c.lineWidth = .6 / T.k; c.strokeStyle = col.edge
  for (const f of feats) { c.fillStyle = (f.iso && spec.fill(f.iso)) || col.none; c.fill(f.p); c.stroke(f.p) }
  flat(c)
  for (const [k, v] of Object.entries(byIso)) if (v.dot || (v.small && T.k < 6)) {
    const p = at(k), f = spec.fill(k); if (!p || !f) continue
    c.beginPath(); c.arc(p[0], p[1], 2.6, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = .6; c.stroke()
  }
}

/** One line per flow: [{i, j, v, k: 'x'|'m'|'b', label}] ; unit = US$ million per thread */
export function set(next, animate = true) { spec = { flows: [], dots: [], labels: [], ...next }; if (!W) return; land(); if (!turning) threads(animate) }
export const niceUnit = max => { const r = max / 20, p = 10 ** Math.floor(Math.log10(r || 1)); return [1, 2, 5, 10].find(k => k * p >= r) * p }

function threads(animate = true) {
  cancelAnimationFrame(raf); bundles = []
  for (const f of spec.flows) {
    const a = at(f.i), b = at(f.j); if (!a || !b) continue
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d < 2) continue
    const n = Math.max(1, Math.round(f.v / spec.unit)), gap = Math.min(2.6, 46 / n + .5) * Math.min(1, d / 120 + .25), bow = Math.min(d * .2, 105) + n * gap * .12
    const nx = dy / d, ny = -dx / d, N = Math.max(10, Math.min(46, Math.round(d / 9))), lines = []
    const pt = (off, wave, t) => { const s = 4 * t * (1 - t), o = off * s + wave(t) * s; return [a[0] + dx * t + nx * o, a[1] + dy * t + ny * o] }
    for (let q = 0; q < n; q++) {
      const off = bow + (q - (n - 1) / 2) * gap, ph = q * 2.1, wave = n < 3 ? () => 0 : t => Math.sin(t * 9 + ph) * gap * .9
      lines.push(d3.range(N + 1).map(k => pt(off, wave, k / N)))
    }
    bundles.push({ f, lines, d, faint: f.v < spec.unit * .5, mid: d3.range(49).map(k => pt(bow, () => 0, k / 48)) })
  }
  born = performance.now()
  if (animate && !still && bundles.length) { const go = now => { const t = Math.max(0, Math.min(1, (now - born) / 420)); ink(d3.easeCubicOut(t)); raf = requestAnimationFrame(t < 1 ? go : drift) }; raf = requestAnimationFrame(go) }
  else { ink(1); if (!still) raf = requestAnimationFrame(drift); else wipe(g.motes) }
}
function ink(t) {
  const c = g.threads; wipe(c); flat(c); c.lineJoin = c.lineCap = 'round'
  for (const d of spec.dots) { const p = proj(d.ll); if (!p) continue; const x = p[0] * T.k + T.x, y = p[1] * T.k + T.y; if (x < -9 || y < -9 || x > W + 9 || y > H + 9) continue; c.beginPath(); c.arc(x, y, Math.min(5.5, 2 + T.k * .45), 0, 7); c.fillStyle = d.c; c.fill(); c.lineWidth = .7; c.strokeStyle = col.ink; c.stroke() }
  const hot = spec.hot
  for (const b of bundles) {
    c.strokeStyle = col[b.f.k]; c.lineWidth = b.lines.length > 5 ? .85 : 1.1
    c.globalAlpha = hot && hot !== b.f.i && hot !== b.f.j ? .1 : b.faint ? .5 : .85; c.beginPath()
    for (const l of b.lines) { const n = Math.max(1, Math.round(t * (l.length - 1))); c.moveTo(...l[0]); for (let k = 1; k <= n; k++) c.lineTo(...l[k]) }
    c.stroke()
  }
  c.globalAlpha = 1
  if (spec.focus) { const p = at(spec.focus); if (p) { c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fillStyle = col.ink; c.fill(); c.lineWidth = 2; c.strokeStyle = col.paper; c.stroke() } }
  if (t > .55) names(c)
}
function names(c) {                          // largest first; a name that would sit on another is left off
  const used = [], keep = W > 560 ? [[W - 80, 0, W, 158]] : [[W - 190, H - 50, W, H]]
  c.textBaseline = 'middle'; c.lineJoin = 'round'
  for (const l of spec.labels) {
    const p = at(l.iso); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue
    const big = l.iso === spec.focus; c.font = `${big ? 700 : 620} ${big ? 16 : 13.5}px Archivo, sans-serif`
    const w1 = c.measureText(l.a).width; c.font = '500 13px Archivo, sans-serif'; const w = Math.max(w1, l.b ? c.measureText(l.b).width : 0), h = l.b ? 32 : 18
    const spot = [[9, 0], [-w - 9, 0], [-w / 2, -h / 2 - 9], [-w / 2, h / 2 + 9]].map(([x, y]) => [p[0] + x, p[1] + y - h / 2, p[0] + x + w, p[1] + y + h / 2])
      .find(r => r[0] > 2 && r[2] < W - 2 && r[1] > 0 && r[3] < H && ![...used, ...keep].some(u => r[0] < u[2] + 3 && r[2] > u[0] - 3 && r[1] < u[3] && r[3] > u[1]))
    if (!spot) continue
    used.push(spot); c.strokeStyle = col.paper; c.lineWidth = 3.5; c.fillStyle = col.ink; c.globalAlpha = 1
    const put = (s, y) => { c.strokeText(s, spot[0], y); c.fillText(s, spot[0], y) }
    c.font = `${big ? 700 : 620} ${big ? 16 : 13.5}px Archivo, sans-serif`; put(l.a, spot[1] + 9)
    if (l.b) { c.font = '500 13px Archivo, sans-serif'; put(l.b, spot[1] + 24) }
  }
}
function drift(now) {                        // specks run the way the goods go
  const c = g.motes; wipe(c); flat(c)
  if (document.hidden || !bundles.length) { if (bundles.length) raf = requestAnimationFrame(drift); return }
  for (const b of bundles) {
    if (spec.hot && spec.hot !== b.f.i && spec.hot !== b.f.j) continue
    const n = Math.min(5, 1 + Math.floor(b.lines.length / 5)), run = Math.max(1400, b.d * 11); c.fillStyle = col.ink
    for (let q = 0; q < n; q++) {                // a frame can be stamped before its threads were born, hence the max
      const t = (Math.max(0, now - born) / run + q / n) % 1, k = t * 48,
        i = Math.min(47, k | 0), a = b.mid[i], z = b.mid[i + 1], r = k - i
      c.beginPath(); c.arc(a[0] + (z[0] - a[0]) * r, a[1] + (z[1] - a[1]) * r, 1.9, 0, 7); c.fill()
    }
  }
  raf = requestAnimationFrame(drift)
}

function hit([x, y]) {
  if (spec.dots.length && T.k > 1.6) {
    let best = null, bd = 8
    for (const d of spec.dots) { const p = proj(d.ll), r = Math.hypot(p[0] * T.k + T.x - x, p[1] * T.k + T.y - y); if (r < bd) { bd = r; best = d } }
    if (best) return { iso: best.iso, dot: best }
  }
  let near = null, nd = 7
  for (const [k, v] of Object.entries(byIso)) if (v.small && v.at) { const p = at(k), d = Math.hypot(p[0] - x, p[1] - y); if (d < nd) { nd = d; near = k } }
  if (near) return { iso: near }
  const ll = proj.invert([(x - T.x) / T.k, (y - T.y) / T.k]); if (!ll || Math.abs(ll[1]) > 90) return null
  for (const f of feats) { const [[a, b], [c, d]] = f.bb; if (ll[1] < b || ll[1] > d || (a <= c && (ll[0] < a || ll[0] > c))) continue; if (d3.geoContains(f.geo, ll)) return { iso: f.iso, name: f.name } }
  return null
}
export const known = i => !!byIso[i]

// Formatting, small DOM helpers and the one line chart every panel uses.
export const $ = s => document.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const css = v => { const p = css.p ||= document.body.appendChild(Object.assign(document.createElement('i'), { hidden: true })); p.style.color = `var(${v})`; return getComputedStyle(p).color }

const n3 = x => { const a = Math.abs(x); return a >= 100 ? Math.round(x).toLocaleString('en') : a >= 10 ? (+x.toFixed(1)).toString() : (+x.toFixed(2)).toString() }
/** US$ million -> "$1.3 tn" */
export const money = m => m == null ? 'n/a' : (m < 0 ? '−' : '') + '$' + (a => a >= 1e6 ? n3(a / 1e6) + ' tn' : a >= 1e3 ? n3(a / 1e3) + ' bn' : a >= .1 ? n3(a) + ' m' : a > 0 ? '<0.1 m' : '0')(Math.abs(m))
export const usd = p => p == null ? 'n/a' : '$' + (p >= 1000 ? Math.round(p).toLocaleString('en') : p >= 100 ? Math.round(p) : p >= 1 ? p.toFixed(2) : p.toFixed(p < .1 ? 3 : 2))
export const num = x => x == null ? 'n/a' : (x < 0 ? '−' : '') + n3(Math.abs(x))
export const month = s => { const [y, m] = s.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + y }
export const last = a => { if (a) for (let k = a.length - 1; k >= 0; k--) if (a[k] != null) return k; return -1 }
export const times = x => x >= 10 ? Math.round(x) + '×' : x.toFixed(1) + '×'

export async function load(url, onBytes) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  if (!onBytes || !r.body) return r.json()
  const rd = r.body.getReader(), parts = []
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes(value.length) }
  return JSON.parse(await new Blob(parts).text())
}

const tip = $('#tip')
export function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false
  const w = tip.offsetWidth, h = tip.offsetHeight
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 16 + w > innerWidth ? x - w - 12 : x + 16)) + 'px'
  tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, y + 14)) + 'px'
}
export const hideTip = () => { tip.hidden = true }

/** series: [{n, c: css colour, d: [numbers|null]}] sharing xs. Draws at its real width, with a crosshair. */
export function lineChart(box, { xs, series, fmt, zero = true, label = x => x, tick = x => String(x).slice(0, 4) }) {
  box.className = 'chart'
  box.innerHTML = (series.length > 1 ? `<div class="keys">${series.map(s => `<span><i class="sw" style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>` : '') + `<svg role="img" aria-label="${esc(series.map(s => s.n).join(', '))} over time"></svg>`
  const svg = d3.select(box).select('svg')
  const draw = () => {
    const W = svg.node().clientWidth, H = 170, L = 50, R = 8, T = 10, B = 24
    if (!W) return
    const all = series.flatMap(s => s.d).filter(v => v != null)
    if (!all.length) return
    const x = d3.scaleLinear([0, xs.length - 1], [L, W - R])
    const y = d3.scaleLinear([Math.min(zero ? 0 : Infinity, d3.min(all)), Math.max(zero ? 0 : -Infinity, d3.max(all))], [H - B, T]).nice(4)
    const ln = d3.line((_, k) => x(k), v => y(v)).defined(v => v != null)
    const ticks = y.ticks(4), room = Math.max(2, Math.floor((W - L) / 62)), marks = d3.range(xs.length).filter(k => String(xs[k]).length === 4 || xs[k].endsWith('-01')), every = Math.ceil(marks.length / room)
    svg.html(ticks.map(t => `<line class="${t === 0 ? 'z' : 'ax'}" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 7}" y="${y(t) + 4}" text-anchor="end">${esc(fmt(t, true))}</text>`).join('')
      + marks.filter((_, q) => q % every === 0).map(k => `<text x="${x(k)}" y="${H - 4}" text-anchor="${k > xs.length * .96 ? 'end' : 'middle'}">${esc(tick(xs[k]))}</text>`).join('')
      + series.map(s => `<path d="${ln(s.d) || ''}" style="stroke:${s.c}"/>`).join('') + '<g></g>')
    svg.on('pointermove', e => {
      const k = Math.max(0, Math.min(xs.length - 1, Math.round(x.invert(d3.pointer(e)[0]))))
      svg.select('g').html(`<line class="z" x1="${x(k)}" x2="${x(k)}" y1="${T}" y2="${H - B}"/>` + series.map(s => s.d[k] == null ? '' : `<circle cx="${x(k)}" cy="${y(s.d[k])}" r="4.5" style="fill:${s.c};stroke:var(--paper);stroke-width:2"/>`).join(''))
      showTip(`<b>${esc(label(xs[k]))}</b>` + series.map(s => `${series.length > 1 ? esc(s.n) + ' ' : ''}${s.d[k] == null ? 'no data' : esc(fmt(s.d[k]))}`).join('<br>'), e.clientX, e.clientY)
    }).on('pointerleave', () => { svg.select('g').html(''); hideTip() })
  }
  const watch = new ResizeObserver(draw); watch.observe(svg.node())
}
export const mini = d => {
  const v = d.filter(x => x != null), lo = Math.min(...v), hi = Math.max(...v), p = []
  d.forEach((x, k) => { if (x != null) p.push(`${(k / (d.length - 1) * 84).toFixed(1)},${(25 - (x - lo) / (hi - lo || 1) * 24).toFixed(1)}`) })
  return `<svg class="mini" aria-hidden="true"><path d="M${p.join('L')}"/></svg>`
}

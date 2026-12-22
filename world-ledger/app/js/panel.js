// The reading side of the app. Each function returns or fills HTML for one view; main.js owns the state.
import { $, esc, money, usd, num, month, last, times, lineChart, mini } from './util.js'
import { D, EU, BENCH, name, inline, Inline, ind, partners, between, total, worldTotal, leader, dayShare, lazy, goodFile, flows, overTime } from './data.js'

const panel = $('#panel'), LAST = 29
const bar = (v, max, c = '') => `<div class="bar ${c}"><i ${v ? '' : 'hidden'} style="width:${Math.max(0, Math.min(100, v / max * 100)).toFixed(1)}%"></i></div>`
const cell = (v, max, c) => `<span class="cell"><span class="v">${v ? money(v) : '–'}</span>${bar(v || 0, max, c)}</span>`
const back = t => `<button class="back" data-go="home">${t}</button>`
const slot = id => `<div id="${id}"></div>`
const pct = x => x == null ? 'n/a' : num(x) + '%'
const show = h => { panel.innerHTML = h }
const unitOf = u => ({ '$/bbl': 'a barrel', '$/mt': 'a tonne', '$/kg': 'a kg', '$/mmbtu': 'per million BTU', '$/dmtu': 'a tonne', '$/troy oz': 'an ounce', '$/cubic meter': 'a cubic metre' }[u] || u)

export function sources() {
  return `<details><summary>Where the numbers come from, and where they wobble</summary><ul>
  <li><b>The threads</b> join two countries. They are not shipping routes, and where they bend means nothing.</li>
  <li><b>Trade in goods, 1995–2024:</b> <a href="https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37">BACI, CEPII</a> (Etalab 2.0 licence), built on UN Comtrade. CEPII reconciles what seller and buyer each declared. Goods passing through hubs such as the Netherlands or Hong Kong are partly counted there.</li>
  <li><b>What each side declared:</b> <a href="https://comtradeplus.un.org">UN Comtrade</a>, unadjusted. Buyers usually include freight and insurance, which adds some 5–10%.</li>
  <li><b>Trade in services, 2005–2024:</b> <a href="https://www.wto.org/english/res_e/statis_e/gstdh_batis_e.htm">BaTIS, WTO and OECD</a>, November 2026. Services leave no customs form, so many of these pairs are the statisticians' estimates, above all for small countries.</li>
  <li><b>Price levels, 2021:</b> <a href="https://www.worldbank.org/en/programs/icp">International Comparison Program</a>, World Bank. The next full round will replace these.</li>
  <li><b>Shop and pump prices:</b> <a href="https://data.humdata.org/dataset/global-wfp-food-prices">World Food Programme</a> market surveys (CC BY-IGO), US Bureau of Labor Statistics via FRED, Statistics Canada, the EU Weekly Oil Bulletin, Eurostat, and <a href="https://github.com/TheEconomist/big-mac-data">The Economist's Big Mac index</a>. Quality and pack sizes differ, so read gaps of 20% as noise. Where the official exchange rate is a fiction (Sudan, Yemen, Malawi, Libya, South Sudan, Iraq), prices use the street rate WFP records. Burundi's petrol quotes run from about 4,000 to 22,600 francs a litre, which looks like pump and roadside prices mixed.</li>
  <li><b>Commodities:</b> <a href="https://www.worldbank.org/en/research/commodity-markets">World Bank Pink Sheet</a>, monthly.</li>
  <li><b>National accounts:</b> World Bank WDI and IMF World Economic Outlook. The latest IMF year is often an estimate.</li>
  <li><b>Map shapes and product names:</b> Natural Earth, which draws borders as controlled on the ground, and Harvard Growth Lab short names. “Taiwan” is the UN's “Other Asia, not elsewhere specified”.</li></ul></details>`
}

// ------------------------------------------------------------------ the world
export function world(S) {
  const y = S.y, yr = D.years[y], y0 = S.kind === 'services' ? 10 : 0, yr0 = D.years[y0], what = S.kind, who = S.lens === 'customer' ? 'x' : 'm', L = leader(who, y), n = c => d3.sum(L.values(), v => v[0] === c)
  const eu = d3.sum(L.values(), v => EU.has(v[0])), cn = n('CHN'), us = n('USA'), all = L.size, rest = all - cn - us - eu
  const role = who === 'm' ? 'supplier' : 'customer', lead = cn >= us ? ['China', cn] : ['The United States', us]
  const cn0 = d3.sum(leader(who, y0).values(), v => v[0] === 'CHN')
  const big = flows().map(f => [f[0], f[1], f[2 + y]]).sort((a, b) => b[2] - a[2]).slice(0, 10), mx = big[0][2]
  show(`<h2>${lead[0]} is the top ${role} ${what === 'services' ? 'of services ' : ''}to ${lead[1]} of ${all} economies</h2>
  <p class="lede">${yr === yr0 ? `That was ${yr0}, when China was top ${role} to ${cn0}. Press play to watch it change.` : lead[0] === 'China' ? `That was ${yr}. In ${yr0} it was top ${role} to just ${cn0}.` : `That was ${yr}, when China was top ${role} to ${cn}, against ${cn0} in ${yr0}.`} Point at a country to see who it trades with. Click to open it.</p>
  <ul class="rows r1" style="margin-top:14px">${[['China', cn, 'x'], ['United States', us, 'b'], ['An EU country', eu, 'm'], ['Anyone else', rest, 'o']].map(([t, v, c]) => `<li><div><span class="n">${t}</span>${bar(v, all / 2, c)}<span class="v">${v}</span></div></li>`).join('')}</ul>
  <h3>The biggest lines on the map</h3><ul class="rows r1">${big.map(([a, b, v]) => `<li><button data-go="pair" data-a="${D.C[a]}" data-b="${D.C[b]}"><span class="n">${esc(name(D.C[a]))} to ${esc(name(D.C[b]))}</span>${bar(v, mx)}<span class="v">${money(v)}</span></button></li>`).join('')}</ul>
  <h3>World trade in ${what}</h3><p><b>${money(worldTotal(y))}</b> crossed a border in ${yr}.</p>${slot('wt')}${sources()}`)
  lineChart($('#wt'), { xs: D.years, series: [{ n: `World trade in ${what}`, c: 'var(--s5)', d: D.years.map((_, k) => worldTotal(k) || null) }], fmt: (v, ax) => ax ? '$' + v / 1e6 + 'tn' : money(v) })
}

// ------------------------------------------------------------------ one country
export function country(S) {
  const c = S.pin, y = S.y, [gdp, gy] = ind('gdp', c), [pop] = ind('pop', c), [pc] = ind('pc', c)
  const meta = D.macro.info[c] || {}
  show(`${back('Whole world')}<h2>${esc(name(c))}</h2><p class="lede">${esc([meta.r, meta.inc].filter(Boolean).join(', '))}</p>
  <div class="figs"><div><b>${gdp ? money(gdp * 1e3) : 'n/a'}</b><small>GDP${gdp ? ', ' + gy : ''}</small></div><div><b>${pop ? (pop >= 1000 ? num(pop / 1000) + ' bn' : num(pop) + ' m') : 'n/a'}</b><small>people</small></div><div><b>${pc ? '$' + Math.round(pc).toLocaleString('en') : 'n/a'}</b><small>GDP per person</small></div></div>
  <div class="tabs" role="tablist">${[['partners', 'Partners'], ['goods', 'Goods'], ['prices', 'Prices'], ['economy', 'Economy']].map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${t}</button>`).join('')}</div>${slot('body')}${sources()}`)
  ;({ partners: tabPartners, goods: tabGoods, prices: tabPrices, economy: tabEconomy })[S.tab]($('#body'), c, S)
}

function tabPartners(el, c, S) {
  if (S.pair) return pair(el, c, S.pair, S)
  const y = S.y, x = total(c, 'x', y), m = total(c, 'm', y), ps = partners(c, y), key = S.dir === 'both' ? p => p.x + p.m : p => p[S.dir]
  if (!x && !m) { el.innerHTML = `<p class="note">No ${S.kind} trade recorded for ${D.years[y]}.</p>`; return }
  const list = ps.filter(key).sort((a, b) => key(b) - key(a)), mx = d3.max(list, p => Math.max(p.x, p.m)), n = S.more ? 60 : 14
  const row = p => `<li data-p="${p.p}"><button data-go="with" data-b="${p.p}"><span class="n">${esc(name(p.p))}</span>${cell(p.x, mx, 'x')}${cell(p.m, mx, 'm')}</button></li>`
  el.innerHTML = `<p style="margin:14px 0 12px">In ${D.years[y]} it sold <b>${money(x)}</b> of ${S.kind} abroad and bought <b>${money(m)}</b>, ${x >= m ? 'a surplus' : 'a deficit'} of ${money(Math.abs(x - m))}.</p>
  <div class="head r2"><span>Partner</span><span style="text-align:right"><i class="sw x"></i>Sells to</span><span><i class="sw m"></i>Buys from</span></div>
  <ul class="rows r2">${list.slice(0, n).map(row).join('')}</ul>${list.length > n ? `<button class="more" data-go="more">Show ${Math.min(60, list.length) - n} more partners</button>` : ''}${slot('tt')}`
  $('#tt').insertAdjacentHTML('beforebegin', `<h3>Trade in ${S.kind} over time</h3>`)
  lineChart($('#tt'), { xs: D.years, series: [{ n: 'Sold abroad', c: 'var(--x)', d: overTime(c, 'x') }, { n: 'Bought from abroad', c: 'var(--m)', d: overTime(c, 'm') }], fmt: v => money(v) })
}

async function pair(el, a, b, S) {
  const xs = between(a, b), ms = between(b, a), y = S.y, A = esc(inline(a)), B = esc(inline(b))
  el.innerHTML = `<button class="more" data-go="unpair">All partners of ${A}</button><h3 style="margin-top:4px">${esc(name(a))} and ${esc(name(b))}, ${S.kind}, ${D.years[y]}</h3>
  <p>${esc(Inline(a))} sold ${B} <b>${money(xs?.[y])}</b> and bought <b>${money(ms?.[y])}</b>.</p>${slot('pt')}${slot('decl')}${slot('pg')}<button class="more" data-go="open" data-b="${b}">Open ${B}</button>`
  lineChart($('#pt'), { xs: D.years, series: [{ n: `${name(a)} sells`, c: 'var(--x)', d: xs?.map(v => v || null) || D.years.map(() => null) }, { n: `${name(a)} buys`, c: 'var(--m)', d: ms?.map(v => v || null) || D.years.map(() => null) }], fmt: v => money(v) })
  const say = (i, j) => { const d = D.mirror.get(D.ix[i] + '>' + D.ix[j]); if (!d) return ''; const r = Math.max(...d) / Math.min(...d); return `<p>${esc(Inline(i))} says it sold <b>${money(d[0])}</b> to ${esc(inline(j))}. ${esc(Inline(j))} says it bought <b>${money(d[1])}</b>${r > 1.25 ? `, a ${times(r)} gap` : ''}.</p>` }
  const svc = S.kind === 'services', s = svc ? '' : say(a, b) + say(b, a)
  if (s) $('#decl').innerHTML = `<div class="aside"><b>What each side declared</b>${s}<p class="note">The lines above use CEPII's reconciled figure. Gaps come from freight costs, goods re-sold through hubs, and paperwork that stops at the wrong border.</p></div>`
  const d = (await lazy(`c/${a[0]}.json`))[a], box = $('#pg'); if (!box || !d) return
  const gl = (t, rows, c) => rows?.length ? `<h3>${t}</h3><ul class="rows r1">${rows.map(([h, v]) => `<li><button data-go="good" data-h="${h}"><span class="n">${esc(D.good[h]?.n || h)}</span>${bar(v, rows[0][1], c)}<span class="v">${money(v)}</span></button></li>`).join('')}</ul>` : ''
  const sl = (t, rows, c) => rows?.length ? `<h3>${t}</h3><ul class="rows r1">${rows.map(([k, v]) => `<li><div><span class="n">${esc(D.trade.s.names[k])}</span>${bar(v, rows[0][1], c)}<span class="v">${money(v)}</span></div></li>`).join('')}</ul>` : ''
  if (svc) return void (box.innerHTML = sl(`Services ${A} sells ${B}, 2024`, d.spx[D.ix[b]], 'x') + sl(`Services ${A} buys from ${B}, 2024`, d.spm[D.ix[b]], 'm') || '<p class="note">The breakdown covers each country’s 20 biggest partners.</p>')
  box.innerHTML = gl(`What ${A} sells ${B}, 2024`, d.xp[D.ix[b]], 'x') + gl(`What ${A} buys from ${B}, 2024`, d.mp[D.ix[b]], 'm') || `<p class="note">The goods breakdown covers each country's 20 biggest partners.</p>`
}

async function tabGoods(el, c, S) {
  el.innerHTML = '<p class="note">Fetching the manifest…</p>'
  const d = (await lazy(`c/${c[0]}.json`))[c]; if (!el.isConnected) return
  if (!d) { el.innerHTML = '<p class="note">No goods recorded.</p>'; return }
  const mx = Math.max(...d.xs, ...d.ms) || 1, n = S.more ? 80 : 12
  const list = (t, rows, cl, k) => `<h3>${t}</h3><div class="head r3"><span>Good</span><span>$ a kg</span><span>Value</span></div><ul class="rows r3">${rows.slice(0, n).map(([h, v, p]) => `<li><button data-go="good" data-h="${h}"><span class="n">${esc(D.good[h]?.n || h)}</span><span class="v">${p ? usd(p) : '–'}</span>${cell(v, rows[0][1], cl)}</button></li>`).join('')}</ul>`
  el.innerHTML = `<h3 style="margin-top:18px">Goods, 2024</h3><div class="head r2"><span></span><span style="text-align:right"><i class="sw x"></i>Sells</span><span><i class="sw m"></i>Buys</span></div>
  <ul class="rows r2">${D.trade.sections.map((s, k) => `<li><div><span class="n">${esc(s)}</span>${cell(d.xs[k], mx, 'x')}${cell(d.ms[k], mx, 'm')}</div></li>`).join('')}</ul>
  <h3>Services, 2024</h3><div class="head r2"><span></span><span style="text-align:right"><i class="sw x"></i>Sells</span><span><i class="sw m"></i>Buys</span></div>
  <ul class="rows r2">${d3.range(12).sort((a, b) => d.sx[b] + d.sm[b] - d.sx[a] - d.sm[a]).map(k => `<li><div><span class="n">${esc(D.trade.s.names[k])}</span>${cell(d.sx[k], Math.max(...d.sx, ...d.sm), 'x')}${cell(d.sm[k], Math.max(...d.sx, ...d.sm), 'm')}</div></li>`).join('')}</ul>
  ${list('Goods it sells most', d.x, 'x')}${list('Goods it buys most', d.m, 'm')}${S.more ? '' : '<button class="more" data-go="more">Show the top 80 of each</button>'}
  <p class="note">$ a kg is value over weight. It mixes grades and models, and is blank where little of the trade was weighed.</p>`
}

const HOWDEAR = 'Bars run from the middle: right is dearer, left is cheaper, and each end is four times.'
const lever = r => { const k = Math.max(-1, Math.min(1, Math.log(r) / Math.log(4))) * 50; return `<div class="lev"><i class="${k < 0 ? 'lo' : ''}" style="left:${k < 0 ? 50 + k : 50}%;width:${Math.abs(k)}%"></i></div>` }
function tabPrices(el, c) {
  const P = D.prices.d, have = D.prices.items.filter(([k]) => P[k][c]), icp = D.macro.icp.d[c], street = have.some(([k]) => P[k][c][2] === 'WFP street rate')
  el.innerHTML = (have.length ? `<h3 style="margin-top:18px">On the shelf and at the pump</h3><div class="head r1"><span>Item</span><span>Against the middle country</span><span>US$</span></div><ul class="rows r1">${have.map(([k, n, u]) => { const [p, w, s, m] = P[k][c]; return `<li><button data-go="item" data-k="${k}"><span class="n">${n}, ${u}<br><small>${month(w)}, ${m ? `${m} market${m > 1 ? 's' : ''}` : s}</small></span>${lever(p / D.mid[k])}<span class="v">${usd(p)}</span></button></li>` }).join('')}</ul><p class="note">${HOWDEAR}${street ? ' Converted at the street exchange rate, which is far weaker than the official one.' : ''}</p>` : `<p class="note" style="margin-top:16px">No shelf prices in the open sources used here${icp ? ', but its price levels are known' : ''}.</p>`)
  + (icp ? `<h3>How dear each kind of thing is, 2021</h3><div class="head r1"><span>World = 100</span><span>Against the world</span><span>Spent a year</span></div><ul class="rows r1">${D.macro.icp.heads.map(([h, n], k) => icp[k]?.[0] ? `<li><button data-go="icp" data-k="${h}"><span class="n">${esc(n)}<br><small>price level ${Math.round(icp[k][0])}</small></span>${lever(icp[k][0] / 100)}<span class="v">${icp[k][1] == null ? '–' : '$' + Math.round(icp[k][1]).toLocaleString('en')}</span></button></li>` : '').join('')}</ul><p class="note">${HOWDEAR} Spending is per person, in 2021 US$, and counts what government provides in kind.</p>` : '')
}

function tabEconomy(el, c) {
  const Y = D.macro.years, sp = D.macro.spend[c], k = last(sp), I = D.macro.ind
  const parts = ['Household spending', 'Government services', 'Fixed investment', 'Stock-building', 'Exports', 'Imports', 'Unexplained']
  const g = I.gov.d[c], p = I.priv.d[c], ca = I.ca.d[c]
  let h = ''
  if (sp) {
    const v = sp[k], old = k >= 10 ? sp[k - 10] : null, top = Math.max(...v.map(Math.abs))
    h += `<h3 style="margin-top:18px">GDP by who spends it, ${Y[k]}</h3><div class="head r1"><span>% of GDP</span><span></span><span>${old ? Y[k - 10] + ' → ' + Y[k] : Y[k]}</span></div><ul class="rows r1">${parts.map((n, q) => q === 6 && Math.abs(v[6]) < .15 ? '' : `<li><div><span class="n">${n}</span>${bar(Math.abs(v[q]), top, v[q] < 0 ? 'm' : '')}<span class="v">${old ? `<small>${num(old[q])} →</small> ` : ''}${num(v[q])}</span></div></li>`).join('')}</ul><p class="note">These add to 100. Imports are taken off because the other lines already include them.${Math.abs(v[6]) >= .15 ? ' “Unexplained” is the statistical discrepancy the national accounts could not close.' : ''}</p>`
  }
  const bal = p && last(p) >= 0
  if (bal) h += `<h3>Who saves, who borrows</h3>${slot('bal')}<p class="note">Per cent of GDP. Every surplus is someone else's deficit, so the three lines always add to zero.</p><div class="aside"><b>The first step to Kalecki–Levy</b><p>${levy(c, g, p, ca, Y)}</p><p class="note">Profits = investment + dividends − household saving + the government deficit + the current account. The private line here is retained profits and household saving, less private investment. Splitting it needs each country's sector accounts, the next layer to add.</p></div>`
  h += `<h3>Vital signs</h3><ul class="rows r1">${['growth', 'infl', 'unemp', 'debt', 'agr', 'man', 'srv', 'ppp', 'remit', 'sx', 'sm'].map(q => { const [v, y] = ind(q, c); if (v == null) return ''; const s = I[q], u = s.u; return `<li><div><span class="n">${s.l}<br><small>${y}${u === '% of GDP' ? ', % of GDP' : ''}</small></span>${mini(s.d[c])}<span class="v">${u[0] === '%' ? pct(v) : u === 'US$ billion' ? money(v * 1e3) : '$' + Math.round(v).toLocaleString('en')}</span></div></li>` }).join('')}</ul>`
  el.innerHTML = h || '<p class="note">No national accounts in the sources used here.</p>'
  if (bal) lineChart($('#bal'), { xs: Y, series: [{ n: 'Government', c: 'var(--b)', d: g }, { n: 'Private sector', c: 'var(--x)', d: p }, { n: 'Rest of the world', c: 'var(--m)', d: ca.map(v => v == null ? null : -v) }], fmt: v => num(v) + '%' })
}
function levy(c, g, p, ca, Y) {
  const k = last(p), n = esc(inline(c)), way = (v, a, b) => `${v >= 0 ? a : b} ${num(Math.abs(v))}% of GDP`
  return `In ${Y[k]}, the government of ${n} ${way(g[k], 'saved', 'ran a deficit of')} and the country ${way(ca[k], 'earned a surplus abroad of', 'ran a deficit abroad of')}. That leaves the private sector ${way(p[k], 'in surplus by', 'in deficit by')}${g[k] < 0 && p[k] > 0 ? ': public red ink is part of what keeps private books in the black' : ''}.`
}

// ------------------------------------------------------------------ one good
export function goods(S) {
  if (S.good) return good(S)
  const com = D.commodities, groups = d3.groups(com.d, d => d[0]), n = S.more ? 120 : 15
  show(`<h2>Pick a good and see where it goes</h2><p class="lede">All 1,217 traded goods are in the search box. Or start from a price: these are world benchmarks for ${month(com.months.at(-1))}.</p>
  ${groups.map(([g, rows]) => `<h3>${g}</h3><ul class="rows r3">${rows.map(([, nm, u, d]) => { const k = last(d), was = d[k - 12]; return `<li><button data-go="good" data-h="${BENCH[nm]}"><span class="n">${esc(nm)}<br><small>${unitOf(u)}</small></span>${mini(d.slice(-120))}<span class="v">${usd(d[k])}<br><small>${was ? (d[k] >= was ? '+' : '−') + Math.abs(Math.round((d[k] / was - 1) * 100)) + '% in a year' : ''}</small></span></button></li>` }).join('')}</ul>`).join('')}
  <h3>The most traded goods, 2024</h3><ul class="rows r1">${D.trade.goods.slice(0, n).map(([h, nm, , v]) => `<li><button data-go="good" data-h="${h}"><span class="n">${esc(nm)}</span>${bar(v, D.trade.goods[0][3])}<span class="v">${money(v)}</span></button></li>`).join('')}</ul>${S.more ? '' : '<button class="more" data-go="more">Show the top 120</button>'}${sources()}`)
}
async function good(S) {
  const h = S.good, G = D.good[h], d = (await lazy(goodFile(h)))[h]; if (S.good !== h || S.mode !== 'goods') return
  const w = d.v[LAST], top = d.x[0], bench = D.commodities.d.filter(r => BENCH[r[1]] === h), p = d.p[LAST], n = S.more ? 30 : 10
  const side = (rows, c) => `<ul class="rows r3">${rows.slice(0, n).map(([i, v, u]) => `<li data-p="${D.C[i]}"><button data-go="open" data-b="${D.C[i]}"><span class="n">${esc(name(D.C[i]))}<br><small>${num(v / w * 100)}% of the world's</small></span><span class="v">${u ? usd(u) : '–'}</span>${cell(v, rows[0][1], c)}</button></li>`).join('')}</ul>`
  const hd = t => `<h3>${t}</h3><div class="head r3"><span>Country</span><span>$ a kg</span><span>Value</span></div>`
  show(`${back('All goods')}<h2>${esc(G.n)}</h2><p class="lede">${esc(Inline(D.C[top[0]]))} sells ${num(top[1] / w * 100)}% of the ${money(w)} traded in 2024. ${esc(Inline(D.C[d.m[0][0]]))} buys the most.</p>
  ${bench.map((b, k) => `<h3>${esc(b[1])}, ${unitOf(b[2])}</h3>${slot('bn' + k)}`).join('')}<h3>World trade</h3>${slot('gv')}${p ? `<h3>Average value of a kilogram</h3>${slot('gp')}` : ''}
  ${hd('<i class="sw x"></i>Who sells it')}${side(d.x, 'x')}${hd('<i class="sw m"></i>Who buys it')}${side(d.m, 'm')}${S.more ? '' : '<button class="more" data-go="more">Show the top 30 of each</button>'}
  <p class="note">HS 1992 heading ${h}, in ${esc((D.trade.chapters[h.slice(0, 2)] || '').toLowerCase())}. $ a kg mixes grades and models: it separates watches from watch straps, less so good wine from bad.</p>${sources()}`)
  bench.forEach((b, k) => lineChart($('#bn' + k), { xs: D.commodities.months, series: [{ n: b[1], c: 'var(--s5)', d: b[3] }], fmt: (v, ax) => ax ? '$' + num(v) : usd(v), label: month }))
  lineChart($('#gv'), { xs: D.years, series: [{ n: 'World trade', c: 'var(--s5)', d: d.v }], fmt: v => money(v) })
  if (p) lineChart($('#gp'), { xs: D.years, series: [{ n: '$ a kg', c: 'var(--s5)', d: d.p }], fmt: (v, ax) => ax ? '$' + num(v) : usd(v) })
}

// ------------------------------------------------------------------ one price, everywhere
export function prices(S) {
  const opts = `<select id="item" aria-label="Price to show"><optgroup label="On the shelf and at the pump">${D.prices.items.map(([k, n, u]) => `<option value="${k}" ${S.item === k ? 'selected' : ''}>${n}, ${u}</option>`).join('')}</optgroup><optgroup label="Price level of a whole category, 2021">${D.macro.icp.heads.map(([h, n]) => `<option value="${h}" ${S.item === h ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup></select>`
  const it = D.item[S.item], n = S.more ? 999 : 24
  if (!it) {
    const k = D.macro.icp.heads.findIndex(([h]) => h === S.item), rows = Object.entries(D.macro.icp.d).filter(([c, v]) => c !== 'WLD' && v[k]?.[0]).map(([c, v]) => [c, v[k][0]]).sort((a, b) => b[1] - a[1]), t = D.macro.icp.heads[k][1]
    show(`${opts}<h2 style="margin-top:16px">${esc(t)}: dearest in ${esc(inline(rows[0][0]))}, cheapest in ${esc(inline(rows.at(-1)[0]))}</h2><p class="lede">The same basket costs ${times(rows[0][1] / rows.at(-1)[1])} as much. World average = 100, 2021.</p><ul class="rows r1" style="margin-top:14px">${rows.slice(0, n).map(([c, v]) => `<li data-p="${c}"><button data-go="shop" data-b="${c}"><span class="n">${esc(name(c))}</span>${bar(v, rows[0][1])}<span class="v">${Math.round(v)}</span></button></li>`).join('')}</ul>${S.more ? '' : `<button class="more" data-go="more">Show all ${rows.length} countries</button>`}${sources()}`)
    return
  }
  const P = D.prices.d[S.item], val = c => S.day ? dayShare(c, P[c][0]) : P[c][0]
  const rows = Object.keys(P).map(c => [c, val(c)]).filter(r => r[1] != null && D.macro.info[r[0]]).sort((a, b) => b[1] - a[1]), hi = rows[0], lo = rows.at(-1), f = S.day ? v => pct(+v.toPrecision(2)) : usd
  const hist = S.item === 'bigmac' && ['USA', 'CHE', 'CHN'].map(c => [c, D.prices.bigmac[c]]), mk = d3.sum(Object.values(P), v => v[3] || 0)
  show(`${opts}<h2 style="margin-top:16px">${it.n}: ${S.day ? 'hardest to afford' : 'dearest'} in ${esc(inline(hi[0]))}, ${S.day ? 'easiest' : 'cheapest'} in ${esc(inline(lo[0]))}</h2>
  <p class="lede">${S.day ? `One ${it.u} takes ${f(hi[1])} of a day's average income against ${f(lo[1])}.` : `${usd(hi[1])} a ${it.u} against ${usd(lo[1])}, ${times(hi[1] / lo[1])} as much.`}${mk ? ` The dots are ${mk.toLocaleString('en')} surveyed markets; zoom in and point at one.` : ''}</p>
  <div class="seg" role="group" aria-label="Measure"><button data-go="money" aria-pressed="${!S.day}">US dollars</button><button data-go="day" aria-pressed="${!!S.day}">Share of a day's income</button></div>
  <ul class="rows r1" style="margin-top:14px">${rows.slice(0, n).map(([c, v]) => { const [, w, s, m] = P[c]; return `<li data-p="${c}"><button data-go="shop" data-b="${c}"><span class="n">${esc(name(c))}<br><small>${month(w)}, ${m ? `${m} market${m > 1 ? 's' : ''}` : s}</small></span>${bar(v, hi[1])}<span class="v">${f(v)}</span></button></li>` }).join('')}</ul>${rows.length > n ? `<button class="more" data-go="more">Show all ${rows.length} countries</button>` : ''}
  <p class="note">${S.day ? 'A day’s income is GDP per person divided by 365. It overstates what most people take home, more so where income is very unequal.' : 'Converted at market exchange rates, or the street rate where the official one is a fiction. Coverage is what public sources allow: WFP surveys poorer countries, so much of Europe and East Asia shows only for fuel, power and burgers.'}</p>${hist ? `<h3>A Big Mac over time</h3>${slot('bm')}` : ''}${sources()}`)
  if (hist) { const xs = hist[0][1].map(r => r[0]); lineChart($('#bm'), { xs, series: hist.map(([c, r], k) => { const m = new Map(r); return { n: name(c), c: ['var(--b)', 'var(--m)', 'var(--x)'][k], d: xs.map(x => m.get(x) ?? null) } }), fmt: (v, ax) => ax ? '$' + v : usd(v), label: month }) }
}
export const mark = iso => { for (const li of panel.querySelectorAll('li[data-p]')) li.classList.toggle('on', li.dataset.p === iso) }

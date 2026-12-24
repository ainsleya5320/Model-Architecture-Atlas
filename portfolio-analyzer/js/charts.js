// Small SVG charts with a hover and keyboard readout. Values and labels are
// written with textContent; nothing from a file or a connector becomes markup.

'use strict';

const Charts = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs = {}, text) => { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; return n; };
  const tip = () => document.getElementById('tip');

  function showTip(x, y, build) {
    const t = tip();
    t.replaceChildren(); build(t); t.hidden = false;
    const r = t.getBoundingClientRect(), left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 14)), top = y + 16 + r.height > window.innerHeight ? y - r.height - 12 : y + 16;
    t.style.left = left + 'px'; t.style.top = Math.max(8, top) + 'px';
  }
  const hideTip = () => { tip().hidden = true; };

  const tipRow = (t, value, label, color) => {
    const row = document.createElement('div');
    if (color) { const k = document.createElement('span'); k.className = 'k'; k.style.borderColor = color; row.append(k); }
    const b = document.createElement('b'); b.textContent = value; row.append(b, ' ' + label);
    t.append(row);
  };

  // Lines over a shared date axis. series: [{ name, color, values, area? }], format: value → text.
  function line(host, { series, labels, format, title, zero = false, height = 250 }) {
    const W = Math.max(320, Math.round(host.clientWidth || 800)), H = height, L = 52, R = W < 480 ? 92 : 118, T = 12, B = 26;
    const values = series.flatMap((s) => s.values.filter(Number.isFinite));
    host.replaceChildren();
    if (values.length < 2) { host.textContent = 'Not enough observations to draw this.'; return; }
    let lo = Math.min(...values, zero ? 0 : Infinity), hi = Math.max(...values, zero ? 0 : -Infinity);
    if (hi - lo < 1e-9) { lo -= 0.01; hi += 0.01; }
    const pad = (hi - lo) * 0.06; lo -= zero && lo === 0 ? 0 : pad; hi += zero && hi === 0 ? 0 : pad;
    const n = labels.length, px = (i) => L + i / Math.max(1, n - 1) * (W - L - R), py = (v) => H - B - (v - lo) / (hi - lo) * (H - T - B);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: '0', 'aria-label': title });
    svg.append(el('title', {}, title + '. Use the arrow keys to read values by date.'));
    for (let i = 0; i <= 4; i++) {
      const v = lo + (hi - lo) * i / 4, y = py(v);
      svg.append(el('line', { class: 'gridline', x1: L, x2: W - R, y1: y, y2: y }), el('text', { x: L - 8, y: y + 4, 'text-anchor': 'end' }, format(v, true)));
    }
    if (lo < 0 && hi > 0) svg.append(el('line', { class: 'zero', x1: L, x2: W - R, y1: py(0), y2: py(0) }));
    [0, Math.floor((n - 1) / 2), n - 1].forEach((i, k) => svg.append(el('text', { x: px(i), y: H - 6, 'text-anchor': ['start', 'middle', 'end'][k] }, labels[i])));
    const ends = [];
    for (const s of series) {
      let d = '', live = false, last = -1;
      s.values.forEach((v, i) => { if (!Number.isFinite(v)) { live = false; return; } d += `${live ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`; live = true; last = i; });
      if (s.area) svg.append(el('path', { d: `${d}L${px(last).toFixed(1)},${py(0).toFixed(1)}L${px(0).toFixed(1)},${py(0).toFixed(1)}Z`, fill: s.color, opacity: '.12', stroke: 'none' }));
      svg.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      svg.append(el('circle', { cx: px(last), cy: py(s.values[last]), r: 4, fill: s.color, stroke: 'var(--card)', 'stroke-width': 2 }));
      ends.push({ y: py(s.values[last]), text: `${s.name} ${format(s.values[last])}` });
    }
    // Direct labels at the line ends, nudged apart so they never overlap.
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    for (const e of ends) svg.append(el('text', { class: 'end', x: W - R + 10, y: Math.min(H - B, Math.max(T + 8, e.y + 4)) }, e.text));
    const cursor = el('g', { visibility: 'hidden' });
    cursor.append(el('line', { class: 'cross', y1: T, y2: H - B }));
    const dots = series.map((s) => { const c = el('circle', { r: 4, fill: s.color, stroke: 'var(--card)', 'stroke-width': 2 }); cursor.append(c); return c; });
    svg.append(cursor);
    let index = n - 1;
    const show = (i, cx, cy) => {
      index = Math.max(0, Math.min(n - 1, i));
      cursor.setAttribute('visibility', 'visible');
      cursor.firstChild.setAttribute('x1', px(index)); cursor.firstChild.setAttribute('x2', px(index));
      dots.forEach((c, k) => { const v = series[k].values[index]; c.setAttribute('visibility', Number.isFinite(v) ? 'inherit' : 'hidden'); if (Number.isFinite(v)) { c.setAttribute('cx', px(index)); c.setAttribute('cy', py(v)); } });
      const box = svg.getBoundingClientRect();
      showTip(cx ?? box.left + px(index) / W * box.width, cy ?? box.top + 20, (t) => {
        const d = document.createElement('div'); d.className = 'd'; d.textContent = labels[index]; t.append(d);
        series.forEach((s) => { if (Number.isFinite(s.values[index])) tipRow(t, format(s.values[index]), s.name, s.color); });
      });
    };
    const leave = () => { cursor.setAttribute('visibility', 'hidden'); hideTip(); };
    svg.addEventListener('pointermove', (e) => { const box = svg.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * W; show(Math.round((x - L) / (W - L - R) * (n - 1)), e.clientX, e.clientY); });
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('blur', leave);
    svg.addEventListener('focus', () => show(index));
    svg.addEventListener('keydown', (e) => { const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -21, PageDown: 21 }[e.key]; if (e.key === 'Home') show(0); else if (e.key === 'End') show(n - 1); else if (step) show(index + step); else return; e.preventDefault(); });
    host.append(svg);
  }

  // Any element with data-tip shows it on hover and focus: bars, heat cells, table marks.
  function bindTips(root) {
    const over = (e) => {
      const target = e.target.closest?.('[data-tip]');
      if (!target || !root.contains(target)) return;
      const box = target.getBoundingClientRect(), [head, ...rest] = target.dataset.tip.split('|');
      showTip(e.clientX ?? box.left + box.width / 2, e.clientY ?? box.bottom, (t) => {
        const b = document.createElement('b'); b.textContent = head; const first = document.createElement('div'); first.append(b); t.append(first);
        rest.forEach((line) => { const d = document.createElement('div'); d.textContent = line; t.append(d); });
      });
    };
    root.addEventListener('pointermove', over);
    root.addEventListener('focusin', over);
    root.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-tip]')) hideTip(); });
    root.addEventListener('focusout', hideTip);
  }

  return { line, bindTips, hideTip };
})();

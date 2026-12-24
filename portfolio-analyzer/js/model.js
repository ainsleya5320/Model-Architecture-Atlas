// Portfolio calculations. Pure functions: no DOM, no network, no advice.
//
// Ported from the Research Database's portfolio workspace:
//   1. the returns-based factor risk model (after Paleologo, "Advanced Portfolio
//      Management"): market + five style spreads + idiosyncratic risk;
//   2. the historical allocation laboratory: a simulated track record of a set
//      of weights, with the usual performance and risk measures;
//   3. Kelly sizing: growth-optimal weights and what fractions of them do.
// What changed in the port: holdings arrive from an uploaded statement instead
// of a fixed positions file, cash is a first-class holding, and the calendar
// tolerates holdings that miss a few sessions.
//
// A price series is { dates: ['2026-01-02', ...], closes: [123.4, ...] }, oldest first.

'use strict';

const Model = (() => {
  const DAYS = 252, MIN_OBS = 120, EPS = 1e-12;
  const STYLES = [['MTUM', 'Momentum'], ['VLUE', 'Value'], ['QUAL', 'Quality'], ['USMV', 'Low volatility'], ['IWM', 'Small size']];
  const BENCHMARK = 'SPY';
  const BENCH_SYMBOLS = [BENCHMARK, ...STYLES.map((s) => s[0])];

  // ── small statistics and linear algebra ────────────────────────────────────
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const mean = (a) => (a.length ? sum(a) / a.length : 0);
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function cov(a, b) {
    if (a.length < 2) return 0;
    const ma = mean(a), mb = mean(b);
    let s = 0;
    for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb);
    return s / (a.length - 1);
  }
  const sd = (a) => Math.sqrt(Math.max(0, cov(a, a)));
  function quantile(a, p) {
    if (!a.length) return null;
    const s = Float64Array.from(a).sort(), i = (s.length - 1) * p, l = Math.floor(i);
    return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l);
  }
  const dayDiff = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;

  function solve(A, b) { // Gaussian elimination with partial pivoting
    const n = b.length, M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, i) => row[n] / row[i]);
  }

  // Ordinary least squares with an intercept. X is an array of rows.
  function ols(y, X) {
    const n = y.length, k = X[0].length + 1;
    const ZtZ = Array.from({ length: k }, () => new Array(k).fill(0)), Zty = new Array(k).fill(0);
    for (let t = 0; t < n; t++) {
      const z = [1, ...X[t]];
      for (let i = 0; i < k; i++) { Zty[i] += z[i] * y[t]; for (let j = 0; j < k; j++) ZtZ[i][j] += z[i] * z[j]; }
    }
    const coef = solve(ZtZ, Zty);
    if (!coef) return null;
    let ss = 0;
    for (let t = 0; t < n; t++) { let fit = coef[0]; for (let i = 1; i < k; i++) fit += coef[i] * X[t][i - 1]; ss += (y[t] - fit) ** 2; }
    const my = mean(y), tss = y.reduce((s, v) => s + (v - my) ** 2, 0);
    return { alpha: coef[0], beta: coef.slice(1), residVar: ss / Math.max(1, n - k), r2: tss ? 1 - ss / tss : 0 };
  }

  // ── return series ──────────────────────────────────────────────────────────
  function returnsOf(series) {
    const out = new Map();
    for (let i = 1; i < series.dates.length; i++) {
      const a = series.closes[i - 1], b = series.closes[i];
      if (a > 0 && b > 0) out.set(series.dates[i], b / a - 1);
    }
    return out;
  }

  // Factor returns on the market's calendar: SPY, then each style ETF less SPY.
  function factorSeries(bench, window = DAYS) {
    const spy = returnsOf(bench[BENCHMARK]);
    const styles = STYLES.filter(([sym]) => bench[sym]).map(([sym, label]) => ({ sym, label, r: returnsOf(bench[sym]) }));
    const dates = [...spy.keys()].filter((d) => styles.every((s) => s.r.has(d))).sort().slice(-window);
    return {
      dates, names: ['Market', ...styles.map((s) => s.label)], syms: [BENCHMARK, ...styles.map((s) => s.sym)],
      rows: dates.map((d) => [spy.get(d), ...styles.map((s) => s.r.get(d) - spy.get(d))]),
    };
  }

  // One holding against the factor set. A listing too young to estimate falls
  // back to the data provider's beta, no style tilt, and says so.
  function exposure(ticker, series, factors, fallbackBeta) {
    const r = series ? returnsOf(series) : new Map();
    const idx = [];
    factors.dates.forEach((d, i) => { if (r.has(d)) idx.push(i); });
    const fb = Number.isFinite(fallbackBeta) ? fallbackBeta : 1;
    const fallback = { ticker, estimated: false, obs: idx.length, beta: fb, betaSingle: fb, styles: factors.syms.slice(1).map(() => 0), idioVol: null, totalVol: null, r2: null, series: null };
    if (idx.length < MIN_OBS) return fallback;
    const y = idx.map((i) => r.get(factors.dates[i])), X = idx.map((i) => factors.rows[i]);
    const fit = ols(y, X);
    if (!fit) return fallback;
    const mkt = idx.map((i) => factors.rows[i][0]);
    return {
      ticker, estimated: true, obs: idx.length, beta: fit.beta[0], betaSingle: cov(y, mkt) / cov(mkt, mkt), styles: fit.beta.slice(1),
      idioVol: Math.sqrt(fit.residVar * DAYS), totalVol: Math.sqrt(cov(y, y) * DAYS), r2: fit.r2,
      series: new Map(idx.map((i, j) => [factors.dates[i], y[j]])),
    };
  }

  // ── the book: where the risk sits ──────────────────────────────────────────
  // positions: [{ ticker, value, name, beta? }] that have a price history or a provider beta.
  // cash: dollars held as cash (zero risk, dilutes every weight).
  function book({ positions, cash = 0, series, bench }) {
    const factors = factorSeries(bench);
    const k = factors.syms.length;
    const cols = Array.from({ length: k }, (_, j) => factors.rows.map((row) => row[j]));
    const F = cols.map((a) => cols.map((b) => cov(a, b) * DAYS));
    const invested = sum(positions.map((p) => p.value)), nav = invested + cash;
    const names = positions.map((p) => ({ ...exposure(p.ticker, series[p.ticker], factors, p.beta), weight: p.value / nav, value: p.value, name: p.name }));
    const idios = names.map((n) => n.idioVol).filter((x) => x !== null).sort((a, b) => a - b);
    const medianIdio = idios.length ? idios[Math.floor(idios.length / 2)] : 0.4;
    for (const n of names) if (n.idioVol === null) n.idioVol = medianIdio;
    const B = names.map((n) => [n.beta, ...n.styles]), w = names.map((n) => n.weight);
    const bp = Array.from({ length: k }, (_, j) => names.reduce((s, n, i) => s + w[i] * B[i][j], 0));
    const Fb = F.map((row) => dot(row, bp));
    const factorVar = dot(bp, Fb), factorShare = bp.map((v, j) => v * Fb[j]);
    const idioVar = names.reduce((s, n, i) => s + (w[i] * n.idioVol) ** 2, 0);
    const totalVar = factorVar + idioVar, vol = Math.sqrt(Math.max(0, totalVar));
    // Marginal and percentage contributions to risk: (Σw)ᵢ / σ and wᵢ (Σw)ᵢ / σ².
    names.forEach((n, i) => {
      const sigmaW = dot(B[i], Fb) + w[i] * n.idioVol ** 2;
      n.mcr = vol ? sigmaW / vol : 0;
      n.pcr = totalVar ? w[i] * sigmaW / totalVar : 0;
      n.stockVol = Math.sqrt(Math.max(0, dot(B[i], F.map((row) => dot(row, B[i]))) + n.idioVol ** 2));
      n.idioShare = idioVar ? (w[i] * n.idioVol) ** 2 / idioVar : 0;
    });
    // Paleologo's proportional rule at equal conviction: size by 1 / idiosyncratic volatility.
    const inv = names.map((n) => 1 / Math.max(0.02, n.idioVol)), invSum = sum(inv), investedShare = nav ? invested / nav : 0;
    names.forEach((n, i) => { n.riskEqualWeight = investedShare * inv[i] / invSum; });
    // Realized cross-check: today's weights applied to the window, over the names that cover it.
    const full = names.filter((n) => n.series && n.series.size >= factors.dates.length * 0.98);
    const port = factors.dates.map((d) => full.reduce((s, n) => s + n.weight * (n.series.get(d) ?? 0), 0));
    const realizedVol = full.length ? Math.sqrt(cov(port, port) * DAYS) : null;
    // Correlations among the names that can be estimated.
    const est = names.filter((n) => n.series);
    const corr = est.map((a) => est.map((b) => {
      if (a === b) return 1;
      const d = factors.dates.filter((x) => a.series.has(x) && b.series.has(x));
      if (d.length < MIN_OBS) return null;
      const ra = d.map((x) => a.series.get(x)), rb = d.map((x) => b.series.get(x)), den = Math.sqrt(cov(ra, ra) * cov(rb, rb));
      return den > EPS ? clamp(cov(ra, rb) / den, -1, 1) : null;
    }));
    const pairs = [];
    for (let i = 0; i < est.length; i++) for (let j = i + 1; j < est.length; j++) if (corr[i][j] !== null) pairs.push({ a: est[i].ticker, b: est[j].ticker, rho: corr[i][j], wa: est[i].weight, wb: est[j].weight });
    pairs.sort((x, y) => y.rho - x.rho);
    const w2 = sum(w.map((x) => x * x));
    return {
      factors, F, nav, invested, cash, investedShare, names, bp, betaSingle: names.reduce((s, n, i) => s + w[i] * n.betaSingle, 0), factorVar, idioVar, totalVar, vol, factorShare, realizedVol, realizedNames: full.length,
      effN: w2 ? sum(w) ** 2 / w2 : 0, riskEffN: 1 / Math.max(EPS, sum(names.map((n) => n.pcr * n.pcr))),
      corrNames: est, corr, pairs, avgRho: pairs.length ? mean(pairs.map((p) => p.rho)) : null,
      window: { from: factors.dates[0], to: factors.dates.at(-1), obs: factors.dates.length },
    };
  }

  // Which positions are the same bet? Average-linkage clustering on correlation:
  // names join a group while the average correlation between groups stays above
  // the threshold. Independent bets = (Σw)² ÷ ΣΣ wᵢwⱼρᵢⱼ within the group.
  function clusters(b, threshold = 0.6) {
    const n = b.corrNames.length;
    let groups = b.corrNames.map((_, i) => [i]);
    const link = (g, h) => { let s = 0, c = 0; for (const i of g) for (const j of h) { const r = b.corr[i][j]; if (r !== null) { s += r; c++; } } return c ? s / c : -1; };
    while (groups.length > 1) {
      let best = -1, bi = 0, bj = 0;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const l = link(groups[i], groups[j]); if (l > best) { best = l; bi = i; bj = j; } }
      if (best < threshold) break;
      groups[bi] = groups[bi].concat(groups[bj]); groups.splice(bj, 1);
    }
    return groups.filter((g) => g.length > 1).map((g) => {
      const members = g.map((i) => b.corrNames[i]).sort((x, y) => y.weight - x.weight), ws = g.map((i) => b.corrNames[i].weight);
      let quad = 0, rs = 0, rc = 0;
      g.forEach((i, a) => g.forEach((j, c) => { const r = i === j ? 1 : (b.corr[i][j] ?? 0); quad += ws[a] * ws[c] * r; if (i < j && b.corr[i][j] !== null) { rs += b.corr[i][j]; rc++; } }));
      return { members: members.map((m) => ({ ticker: m.ticker, weight: m.weight })), weight: sum(ws), risk: sum(g.map((i) => b.corrNames[i].pcr)), avgRho: rc ? rs / rc : null, bets: quad > EPS ? sum(ws) ** 2 / quad : g.length, count: n };
    }).sort((x, y) => y.weight - x.weight);
  }

  // ── the track record of a set of weights ───────────────────────────────────
  // A common calendar for the benchmark and every holding that covers the
  // window. A session where any covered holding has no price is dropped for all
  // of them, so a gap is one longer interval for everything, never a zero return.
  function universe({ positions, cash = 0, series, bench, window = DAYS, rf = 0.04 }) {
    const b = bench[BENCHMARK];
    if (!b?.dates?.length) return { error: 'No benchmark history.' };
    const span = b.dates.slice(-(window + 1));
    const maps = Object.fromEntries(positions.map((p) => [p.ticker, new Map((series[p.ticker]?.dates || []).map((d, i) => [d, series[p.ticker].closes[i]]))]));
    const names = [], excluded = [];
    for (const p of positions) {
      const m = maps[p.ticker], have = span.filter((d) => m.has(d)).length;
      if (!m.size) excluded.push({ ...p, reason: 'No price history' });
      else if (!m.has(span[0]) && [...m.keys()].sort()[0] > span[Math.min(5, span.length - 1)]) excluded.push({ ...p, reason: 'Listed after this window starts' });
      else if (have < span.length * 0.97) excluded.push({ ...p, reason: 'Too many sessions without a price' });
      else names.push(p);
    }
    const dates = span.filter((d) => names.every((p) => maps[p.ticker].has(d)));
    if (!names.length || dates.length < 30) return { error: 'Not enough shared price history in this window. Try a shorter one.', names, excluded };
    const covered = sum(names.map((p) => p.value)), base = covered + cash, weights = names.map((p) => p.value / base);
    const bm = new Map(b.dates.map((d, i) => [d, b.closes[i]])), rows = [];
    for (let i = 1; i < dates.length; i++) {
      const prev = dates[i - 1], date = dates[i], days = dayDiff(prev, date);
      rows.push({ date, prev, days, rf: Math.pow(1 + rf, days / 365) - 1, benchmark: bm.get(date) / bm.get(prev) - 1, r: names.map((p) => maps[p.ticker].get(date) / maps[p.ticker].get(prev) - 1) });
    }
    const columns = names.map((_, i) => rows.map((r) => r.r[i])), cv = columns.map((a) => columns.map((c) => cov(a, c))), vols = columns.map((c) => sd(c) * Math.sqrt(DAYS));
    const correlation = cv.map((r, i) => r.map((v, j) => (vols[i] * vols[j] > EPS ? clamp(v * DAYS / (vols[i] * vols[j]), -1, 1) : null)));
    const market = rows.map((r) => r.benchmark), marketVar = cov(market, market);
    return {
      names: names.map((p, i) => ({ ...p, weight: weights[i], vol: vols[i], beta: marketVar > EPS ? cov(columns[i], market) / marketVar : null })),
      excluded, weights, covered, cash, base, rows, dates, cov: cv, correlation, vols, rf,
      dropped: span.length - dates.length, from: dates[0], to: dates.at(-1), years: dayDiff(dates[0], dates.at(-1)) / 365.25,
    };
  }

  const SIM_DEFAULTS = { leverage: 1, rebalance: 'monthly', borrow: 0.08, costBps: 5, mar: 0, maintenance: 0.30, confidence: 0.95 };

  // Wealth path of target weights (unused weight sits in cash at the cash rate),
  // rebalanced on the stated convention, after trading costs.
  function simulate(u, opts) {
    const s = { ...SIM_DEFAULTS, ...opts };
    const target = s.weights.map((w) => w * s.leverage), exposureSum = sum(target);
    let assets = target.slice(), cash = Math.abs(1 - exposureSum) < EPS ? 0 : 1 - exposureSum, nav = 1, peak = 1, peakDate = u.from;
    let drawdown = 0, ddPeak = u.from, ddTrough = u.from, recovery = null, underStart = null, longest = 0, ruin = false, turnover = 0;
    const rows = [], contribution = target.map(() => 0);
    for (let d = 0; d < u.rows.length; d++) {
      const day = u.rows[d], previous = nav;
      if (ruin) { rows.push({ date: day.date, days: day.days, rf: day.rf, benchmark: day.benchmark, return: 0, nav: 0, drawdown: -1 }); continue; }
      const gains = assets.map((a, i) => a * day.r[i]);
      const financing = cash >= 0 ? cash * day.rf : cash * s.borrow * day.days / 365;
      assets = assets.map((a, i) => a + gains[i]); cash += financing; nav = sum(assets) + cash;
      const rebalance = s.rebalance === 'daily' || (s.rebalance === 'monthly' && d < u.rows.length - 1 && day.date.slice(0, 7) !== u.rows[d + 1].date.slice(0, 7));
      if (nav > 0 && rebalance) {
        const trade = assets.reduce((n, a, i) => n + Math.abs(nav * target[i] - a), 0), fee = trade * s.costBps / 10000;
        turnover += trade / previous; nav -= fee;
        if (nav > 0) { assets = target.map((w) => nav * w); cash = nav - sum(assets); }
      }
      if (nav <= 0) { nav = 0; ruin = true; }
      gains.forEach((v, i) => { contribution[i] += v; });
      if (nav >= peak - EPS) {
        if (underStart) { longest = Math.max(longest, dayDiff(underStart, day.date)); underStart = null; }
        if (recovery === null && drawdown < 0) recovery = day.date;
        peak = nav; peakDate = day.date;
      } else if (!underStart) underStart = peakDate;
      const dd = nav / peak - 1;
      if (dd < drawdown) { drawdown = dd; ddPeak = peakDate; ddTrough = day.date; recovery = null; }
      if (underStart) longest = Math.max(longest, dayDiff(underStart, day.date));
      rows.push({ date: day.date, days: day.days, rf: day.rf, benchmark: day.benchmark, return: nav / previous - 1, nav, drawdown: dd });
    }
    return { rows, weights: s.weights.slice(), exposure: exposureSum, ending: nav, cumulative: nav - 1, maxDrawdown: drawdown, ddPeak, ddTrough, recovery, longestUnderwater: longest, ruin, turnover, contribution, settings: s };
  }

  // The benchmark as a wealth path in the same shape.
  function benchmarkPath(u) {
    let nav = 1, peak = 1, dd = 0, ddPeak = u.from, ddTrough = u.from, peakDate = u.from;
    const rows = u.rows.map((r) => {
      nav *= 1 + r.benchmark;
      if (nav >= peak) { peak = nav; peakDate = r.date; }
      const drawdown = nav / peak - 1;
      if (drawdown < dd) { dd = drawdown; ddPeak = peakDate; ddTrough = r.date; }
      return { date: r.date, days: r.days, rf: r.rf, benchmark: r.benchmark, return: r.benchmark, nav, drawdown };
    });
    return { rows, ending: nav, cumulative: nav - 1, maxDrawdown: dd, ddPeak, ddTrough, ruin: false, settings: SIM_DEFAULTS };
  }

  function tail(a, confidence = 0.95) {
    const sorted = a.slice().sort((x, y) => x - y), mass = a.length * (1 - confidence);
    if (!a.length || mass <= 0) return { var: null, es: null };
    let loss = 0;
    for (let i = 0; i < Math.ceil(mass); i++) loss += sorted[i] * Math.min(1, mass - i);
    return { var: Math.max(0, -quantile(a, 1 - confidence)), es: Math.max(0, -loss / mass) };
  }

  function months(sim) {
    const m = new Map();
    for (const r of sim.rows) {
      const k = r.date.slice(0, 7);
      if (!m.has(k)) m.set(k, { month: k, p: 1, b: 1, n: 0 });
      const a = m.get(k); a.p *= 1 + r.return; a.b *= 1 + r.benchmark; a.n++;
    }
    return [...m.values()].map((x, i, all) => ({ ...x, p: x.p - 1, b: x.b - 1, partial: (i === 0 || i === all.length - 1) && x.n < 15 }));
  }

  function metrics(sim, u) {
    const s = sim.settings, a = sim.rows.map((r) => r.return), b = sim.rows.map((r) => r.benchmark), rf = sim.rows.map((r) => r.rf), n = a.length;
    const ex = a.map((r, i) => r - rf[i]), bx = b.map((r, i) => r - rf[i]), active = a.map((r, i) => r - b[i]);
    const target = a.map((r, i) => r - (Math.pow(1 + s.mar, sim.rows[i].days / 365) - 1));
    const vol = sd(a) * Math.sqrt(DAYS), te = sd(active) * Math.sqrt(DAYS), down = Math.sqrt(target.reduce((t, x) => t + Math.min(x, 0) ** 2, 0) / n * DAYS);
    const variance = cov(bx, bx), beta = variance > EPS ? cov(ex, bx) / variance : null, alpha = beta === null ? null : (mean(ex) - beta * mean(bx)) * DAYS;
    const resid = beta === null ? [] : ex.map((r, i) => r - alpha / DAYS - beta * bx[i]), residVol = resid.length > 2 ? Math.sqrt(resid.reduce((t, r) => t + r * r, 0) / (n - 2) * DAYS) : null;
    const excessVol = sd(ex) * Math.sqrt(DAYS), sharpe = excessVol > EPS ? mean(ex) * DAYS / excessVol : null, sortino = down > EPS ? mean(target) * DAYS / down : null;
    const cagr = u.years >= 1 ? Math.pow(Math.max(0, sim.ending), 1 / u.years) - 1 : null;
    const benchVol = sd(b) * Math.sqrt(DAYS), hist = tail(a, s.confidence), z = s.confidence === 0.99 ? 2.326347874 : 1.644853627;
    const ms = months(sim), capture = (sign) => {
      const rows = ms.filter((m) => !m.partial && (sign > 0 ? m.b > 0 : m.b < 0));
      if (rows.length < 3) return null;
      const ann = (key) => Math.pow(rows.reduce((t, r) => t * (1 + r[key]), 1), 12 / rows.length) - 1, denom = ann('b');
      return Math.abs(denom) > EPS ? ann('p') / denom : null;
    };
    const downsideSum = target.reduce((t, x) => t + Math.max(-x, 0), 0), upsideSum = target.reduce((t, x) => t + Math.max(x, 0), 0);
    const out = {
      n, cumulative: sim.cumulative, cagr, arithmetic: mean(a) * DAYS, vol, sharpe, sortino,
      information: te > EPS ? mean(active) * DAYS / te : null, trackingError: te, beta, alpha, residualVol: residVol,
      appraisal: residVol > EPS ? alpha / residVol : null, treynor: beta > EPS ? mean(ex) * DAYS / beta : null,
      correlation: vol * benchVol > EPS ? cov(a, b) * DAYS / (vol * benchVol) : null,
      r2: cov(ex, ex) * variance > EPS ? cov(ex, bx) ** 2 / (cov(ex, ex) * variance) : null,
      downsideDeviation: down, maxDrawdown: sim.maxDrawdown, calmar: cagr !== null && sim.maxDrawdown < 0 ? cagr / -sim.maxDrawdown : null,
      ulcer: Math.sqrt(mean(sim.rows.map((r) => r.drawdown * r.drawdown))), omega: downsideSum > EPS ? upsideSum / downsideSum : null,
      winRate: a.filter((x) => x > 0).length / n, best: Math.max(...a), worst: Math.min(...a),
      var: hist.var, es: hist.es, normalVar: Math.max(0, z * sd(a) - mean(a)), upCapture: capture(1), downCapture: capture(-1),
    };
    if (sim.ruin) for (const key of Object.keys(out)) if (!['n', 'cumulative', 'cagr', 'maxDrawdown'].includes(key)) out[key] = null;
    return out;
  }

  // 95% interval for the Sharpe ratio from 5-session block resampling.
  function sharpeInterval(sim, draws = 400) {
    if (sim.rows.length < 126 || sim.ruin) return null;
    let seed = 813513;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, n = sim.rows.length, result = [];
    for (let k = 0; k < draws; k++) {
      const e = [];
      while (e.length < n) { const start = Math.floor(random() * n); for (let j = 0; j < 5 && e.length < n; j++) { const r = sim.rows[(start + j) % n]; e.push(r.return - r.rf); } }
      const s = sd(e);
      if (s > EPS) result.push(mean(e) / s * Math.sqrt(DAYS));
    }
    return result.length ? [quantile(result, 0.025), quantile(result, 0.975)] : null;
  }

  function riskBudget(u, weights) {
    const cw = u.cov.map((r) => dot(r, weights)), variance = dot(weights, cw), vol = Math.sqrt(Math.max(0, variance * DAYS)), total = sum(weights);
    const normalized = total > 0 ? weights.map((w) => w / total) : weights;
    return { vol, contributions: weights.map((w, i) => (variance > EPS ? w * cw[i] / variance : 0)), effective: total > 0 ? 1 / dot(normalized, normalized) : 0, diversification: vol > EPS ? dot(weights, u.vols) / vol : null };
  }

  // Long-only minimum variance with a position cap: projected gradient on a
  // covariance shrunk 20% toward its diagonal. Estimates variance, not skill.
  function minimumVariance(u, cap) {
    const n = u.names.length;
    if (n * cap < 1 - EPS) return null;
    const cv = u.cov.map((r, i) => r.map((x, j) => x * (i === j ? 1 : 0.8))), norm = Math.max(...cv.map((r) => sum(r.map(Math.abs)))), eta = 0.8 / Math.max(norm, 1e-8);
    const project = (a) => {
      let lo = Math.min(...a) - cap, hi = Math.max(...a);
      for (let k = 0; k < 65; k++) { const m = (lo + hi) / 2, s = a.reduce((t, x) => t + clamp(x - m, 0, cap), 0); if (s > 1) lo = m; else hi = m; }
      return a.map((x) => clamp(x - (lo + hi) / 2, 0, cap));
    };
    let w = u.names.map(() => 1 / n);
    for (let k = 0; k < 500; k++) w = project(w.map((v, i) => v - eta * dot(cv[i], w)));
    return w;
  }

  // Candidate mixes over the same holdings, each keeping today's cash share.
  function presets(u, cap) {
    const invested = sum(u.weights), n = u.names.length, scale = (w) => w.map((x) => x * invested);
    const inv = u.vols.map((v) => 1 / Math.max(0.05, v)), invSum = sum(inv), mv = minimumVariance(u, Math.max(cap, 1 / n + 1e-9));
    return { equal: scale(u.names.map(() => 1 / n)), inverse: scale(inv.map((v) => v / invSum)), minvar: mv ? scale(mv) : null };
  }

  // Instant shocks through today's weights. Linear: no convexity, no second-round effects.
  function stress(u, sectors) {
    const w = u.weights, largest = w.indexOf(Math.max(...w)), bySector = new Map();
    u.names.forEach((n, i) => { const s = sectors[n.ticker]; if (s) bySector.set(s, (bySector.get(s) || 0) + w[i]); });
    const top = [...bySector.entries()].sort((a, b) => b[1] - a[1])[0];
    const list = [
      ['Market −20%, each holding moves with its beta', u.names.map((n) => Math.max(-1, -0.2 * (n.beta ?? 1)))],
      ['Every holding −30%', u.names.map(() => -0.3)],
      [`Largest position (${u.names[largest].ticker}) −50%`, u.names.map((_, i) => (i === largest ? -0.5 : 0))],
    ];
    if (top) list.push([`Largest sector (${top[0]}) −40%`, u.names.map((n) => (sectors[n.ticker] === top[0] ? -0.4 : 0))]);
    return list.map(([name, r]) => ({ name, return: dot(w, r) }));
  }

  // ── Kelly sizing ───────────────────────────────────────────────────────────
  // Annual arithmetic expected returns and an annual covariance matrix; with
  // continuous rebalancing a mix's expected log growth is mean − ½·variance and
  // wealth after T years is lognormal. "Evidence" N is how many years of data
  // the return estimates are worth; their own uncertainty is then Σ/N, which is
  // what makes full Kelly dangerous in practice.
  function logErfc(x) { // Numerical Recipes erfcc: small relative error far into the tail
    const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    const poly = -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))));
    return x >= 0 ? Math.log(t) + poly : Math.log(2 - t * Math.exp(poly));
  }
  const phi = (x) => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * Math.exp(logErfc(-x / Math.SQRT2)));
  const logPhi = (x) => Math.log(0.5) + logErfc(-x / Math.SQRT2);
  function phiInv(p) { // Acklam's rational approximation, |error| < 1.2e-9
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const lo = 0.02425, q = p < lo ? Math.sqrt(-2 * Math.log(p)) : p > 1 - lo ? Math.sqrt(-2 * Math.log(1 - p)) : null;
    if (q !== null) { const x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); return p < lo ? x : -x; }
    const r = p - 0.5, s = r * r;
    return (((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
  }
  // Quadrature over a standard normal: 25 points from −3 to +3, weights renormalized.
  const NODES = (() => { const z = []; for (let k = -12; k <= 12; k++) z.push(k / 4); const w = z.map((x) => Math.exp(-x * x / 2)), s = sum(w); return z.map((x, i) => [x, w[i] / s]); })();
  const matVec = (A, v) => A.map((row) => dot(row, v));

  function cholesky(A) {
    const n = A.length, L = A.map(() => Array(n).fill(0)), jitter = A.reduce((s, r, i) => s + r[i], 0) / Math.max(1, n) * 1e-10;
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let s = A[i][j] + (i === j ? jitter : 0);
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(s, 0)) : L[j][j] > 0 ? s / L[j][j] : 0;
    }
    return L;
  }

  // A mix's expected return, risk and growth. Cash left over earns r; exposure above 100% is borrowed at b.
  function kellyStats(w, mu, S, r, b) {
    const gross = sum(w), variance = Math.max(0, dot(w, matVec(S, w))), fin = gross > 1 ? (gross - 1) * (b - r) : 0;
    const m = r + dot(w, mu.map((x) => x - r)) - fin;
    return { gross, mean: m, variance, vol: Math.sqrt(variance), growth: m - variance / 2 };
  }

  // Euclidean projection onto {0 ≤ wᵢ ≤ cap, lo ≤ Σw ≤ hi} (bisection on the multiplier).
  function kellyProject(v, lo, hi, cap) {
    const at = (tau) => v.map((x) => Math.min(cap, Math.max(0, x - tau))), total = (tau) => sum(at(tau)), s0 = total(0);
    if (s0 >= lo - 1e-12 && s0 <= hi + 1e-12) return at(0);
    let a, z, target;
    if (s0 > hi) { a = 0; z = Math.max(...v); target = hi; } else { a = Math.min(...v) - cap; z = 0; target = lo; }
    for (let i = 0; i < 60; i++) { const m = (a + z) / 2; if (total(m) > target) a = m; else z = m; }
    return at((a + z) / 2);
  }

  // Maximize w·(μ − rate) − ½ wᵀΣw over that set: accelerated projected gradient (FISTA).
  function kellyMaximize(mu, S, rate, lo, hi, cap, maxIter = 6000) {
    const n = mu.length, e = mu.map((m) => m - rate), L = Math.max(1e-9, ...S.map((row) => sum(row.map(Math.abs))));
    let w = kellyProject(Array(n).fill(0), lo, hi, cap), y = w.slice(), t = 1;
    for (let it = 0; it < maxIter; it++) {
      const g = matVec(S, y).map((x, i) => e[i] - x), wn = kellyProject(y.map((x, i) => x + g[i] / L), lo, hi, cap);
      const tn = (1 + Math.sqrt(1 + 4 * t * t)) / 2, move = Math.max(...wn.map((x, i) => Math.abs(x - w[i])));
      y = wn.map((x, i) => x + ((t - 1) / tn) * (x - w[i])); w = wn; t = tn;
      if (move < 1e-9 && it > 5) break;
    }
    return w;
  }

  // Growth-optimal (full Kelly) long-only weights with a position cap and no borrowing.
  const kellySolve = (mu, S, r, cap, maxIter) => kellyMaximize(mu, S, r, 0, 1, cap, maxIter);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function normal(rand) { let u = 0; while (u <= 1e-12) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); }

  // Kelly weights re-solved under estimate uncertainty: draw μ ~ N(μ̂, Σ/N), re-optimize, report ranges.
  function kellyRanges(mu, S, r, cap, N, draws = 60, seed = 7) {
    if (!Number.isFinite(N) || N <= 0) return null;
    const rand = rng(seed), L = cholesky(S.map((row) => row.map((v) => v / N))), out = mu.map(() => []);
    for (let k = 0; k < draws; k++) {
      const z = mu.map(() => normal(rand)), shift = L.map((row) => dot(row, z));
      kellySolve(mu.map((m, i) => m + shift[i]), S, r, cap, 1500).forEach((w, i) => out[i].push(w));
    }
    return out.map((a) => ({ lo: quantile(a, 0.05), hi: quantile(a, 0.95), zero: a.filter((w) => w < 1e-4).length / a.length }));
  }

  // Probability the log-wealth path (drift g, vol s) ever falls to ln(1 − x) within T years.
  // For full Kelly on one asset with r = 0 and T = ∞ this is (1 − x): "half the time you halve".
  function firstPassage(g, s, x, T) {
    const a = Math.log(1 - x);
    if (s < 1e-12) return g * T <= a ? 1 : 0;
    const sdT = s * Math.sqrt(T), p1 = phi((a - g * T) / sdT), l2 = 2 * g * a / (s * s) + logPhi((a + g * T) / sdT);
    return Math.min(1, p1 + Math.exp(l2));
  }

  // Wealth after T years per $1. With evidence N the expected return itself is
  // uncertain (±s/√N a year), which widens log wealth by T²·s²/N.
  function kellyOutcome(st, T, N, x) {
    const unc = Number.isFinite(N) && N > 0 ? st.variance / N : 0, m = st.growth * T, spread = Math.sqrt(st.variance * T + unc * T * T);
    const q = (p) => (spread > 0 ? Math.exp(m + spread * phiInv(p)) : Math.exp(m));
    const pDown = unc > 0 ? NODES.reduce((s, [z, w]) => s + w * firstPassage(st.growth + z * Math.sqrt(unc), st.vol, x, T), 0) : firstPassage(st.growth, st.vol, x, T);
    return { median: Math.exp(m), lo: q(0.05), hi: q(0.95), pLoss: spread > 0 ? phi(-m / spread) : m < 0 ? 1 : 0, pDown };
  }

  // Inputs and the three mixes worth comparing: full Kelly, half Kelly, and today's weights.
  // Expected returns blend each holding's own history with a CAPM prior (cash + beta × equity
  // premium) worth five years of data, so Y years of history gets weight Y ÷ (Y + 5).
  function kelly(u, { erp = 0.05, cap = 0.35, horizon = 5, drawdown = 0.5, ranges = true } = {}) {
    const D = u.rows.length, cols = u.names.map((_, i) => u.rows.map((r) => r.r[i]));
    const hist = cols.map((c) => sum(c) / D * DAYS), S = u.cov.map((row) => row.map((v) => v * DAYS)), r = u.rf;
    const prior = u.names.map((x) => r + (Number.isFinite(x.beta) ? x.beta : 1) * erp), h = u.years / (u.years + 5);
    const mu = u.names.map((_, i) => h * hist[i] + (1 - h) * prior[i]), N = Math.min(30, u.years / Math.max(0.01, h));
    const useCap = Math.min(1, Math.max(cap, 0.01)), star = kellySolve(mu, S, r, useCap);
    const mixes = [
      { id: 'full', label: 'Full Kelly', w: star },
      { id: 'half', label: 'Half Kelly', w: star.map((x) => x / 2) },
      { id: 'current', label: 'Your current mix', w: u.weights.slice() },
    ].map((m) => { const stats = kellyStats(m.w, mu, S, r, r + 0.015); return { ...m, stats, out: kellyOutcome(stats, horizon, N, drawdown) }; });
    return { mu, hist, prior, h, N, S, r, cap: useCap, horizon, drawdown, erp, star, mixes, ranges: ranges ? kellyRanges(mu, S, r, useCap, N) : null };
  }

  return { DAYS, MIN_OBS, STYLES, BENCHMARK, BENCH_SYMBOLS, sum, mean, cov, sd, quantile, book, clusters, universe, simulate, benchmarkPath, metrics, sharpeInterval, riskBudget, presets, stress, kelly, kellyStats, kellyOutcome, phi, phiInv, firstPassage };
})();

if (typeof module !== 'undefined') module.exports = Model;

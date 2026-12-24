// Prices and company profiles.
//
// Live data comes from the viewer's FMP connector (Financial Modeling Prep),
// the same provider the Research Database caches from: five years of
// dividend-adjusted daily closes per symbol, and a profile for the name, sector
// and beta. When the connector is not available the page falls back to the
// bundled example file, which only covers the example's tickers and the six
// benchmark ETFs.

'use strict';

const Market = (() => {
  const SERVER = 'FMP';
  const YEARS = 5;
  const HOUR = 3600000;
  // Errors that mean the connector as a whole cannot be used in this view.
  const FATAL = new Set(['needs_reauth', 'server_not_connected', 'server_not_found', 'not_in_manifest', 'blocked_by_policy', 'not_granted', 'consent_required', 'capability_disabled', 'capability_removed', 'selection_required', 'self_only', 'approval_required', 'user_changed', 'held_export']);

  const state = { mcp: undefined, live: 'checking', reason: '', example: null };
  const listeners = [];
  const memory = new Map(); // symbol → { series, profile }
  const notify = () => listeners.forEach((fn) => fn(state));

  // The connector namespace can take a while to resolve; the page renders without it.
  const ready = (async () => {
    try { state.mcp = (await window.claude?.use?.('mcp')) ?? null; } catch { state.mcp = null; }
    state.live = state.mcp ? 'on' : 'off';
    if (!state.mcp) state.reason = 'The price connector is not available in this view.';
    notify();
    return state.mcp;
  })();

  async function loadExample() {
    if (state.example) return state.example;
    const res = await fetch('data/example.json');
    if (!res.ok) throw new Error('The example file did not load.');
    const raw = await res.json();
    raw.bySymbol = Object.fromEntries(Object.entries(raw.series).map(([sym, closes]) => [sym, { dates: raw.dates, closes }]));
    state.example = raw;
    return raw;
  }

  // BRK.B, BRK/B, BRK B and BRKB are all BRK-B to the provider.
  function symbolFor(ticker) {
    const t = String(ticker || '').trim().toUpperCase().replace(/^\$/, '');
    if (t === 'BRKB' || t === 'BRKA' || t === 'BFB' || t === 'BFA') return t.slice(0, -1) + '-' + t.slice(-1);
    return t.replace(/^([A-Z]{1,5})[.\/ ]([A-Z])$/, '$1-$2');
  }

  // A connector answer as an array of records, whatever envelope it came in.
  function records(result) {
    const tryParse = (x) => { if (typeof x !== 'string') return x; try { return JSON.parse(x); } catch { return null; } };
    const unwrap = (x) => {
      x = tryParse(x);
      if (Array.isArray(x)) return x;
      if (x && typeof x === 'object') { const arrays = Object.values(x).filter(Array.isArray); if (arrays.length === 1) return arrays[0]; if (x.symbol) return [x]; }
      return null;
    };
    const direct = unwrap(result?.payload);
    if (direct) return direct;
    for (const block of result?.content || []) { if (block?.type === 'text') { const rows = unwrap(block.text); if (rows) return rows; } }
    return [];
  }

  const isoDay = (d) => d.toISOString().slice(0, 10);

  async function call(tool, input, staleHours) {
    const opts = { cache: { staleTime: staleHours * HOUR, gcTime: Math.max(24, staleHours) * HOUR } };
    try {
      return await state.mcp.callTool(SERVER, tool, input, opts);
    } catch (e) {
      if (e?.retryable) { // one unattended retry, as the error allows
        await new Promise((r) => setTimeout(r, Math.min(e.retryAfterMs ?? 1500, 8000)));
        return state.mcp.callTool(SERVER, tool, input, opts);
      }
      throw e;
    }
  }

  async function fetchSeries(symbol, years = YEARS) {
    const to = new Date(), from = new Date(to);
    from.setFullYear(from.getFullYear() - years); from.setDate(from.getDate() - 10);
    let result;
    try {
      result = await call('chart', { endpoint: 'historical-price-eod-dividend-adjusted', symbol, from_date: isoDay(from), to_date: isoDay(to) }, 6);
    } catch (e) {
      if (e?.code === 'response_too_large' && years > 2) return fetchSeries(symbol, 2);
      throw e;
    }
    const seen = new Map();
    for (const row of records(result)) {
      const date = typeof row?.date === 'string' ? row.date.slice(0, 10) : null, close = Number(row?.adjClose ?? row?.close ?? row?.price);
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(close) && close > 0) seen.set(date, close);
    }
    const dates = [...seen.keys()].sort();
    return dates.length >= 2 ? { dates, closes: dates.map((d) => seen.get(d)) } : null;
  }

  async function fetchProfile(symbol) {
    const row = records(await call('company', { endpoint: 'profile-symbol', symbol }, 24 * 7))[0];
    if (!row || typeof row !== 'object') return null;
    const fund = row.isEtf === true || row.isFund === true;
    return {
      name: typeof row.companyName === 'string' ? row.companyName : null,
      sector: fund ? 'Funds and ETFs' : typeof row.sector === 'string' && row.sector ? row.sector : null,
      industry: typeof row.industry === 'string' ? row.industry : null,
      beta: Number.isFinite(Number(row.beta)) && row.beta !== null ? Number(row.beta) : null,
      fund, currency: typeof row.currency === 'string' ? row.currency : null,
    };
  }

  // Everything the analysis needs for a set of symbols, benchmarks included.
  // source: 'example' reads the bundle only; 'live' asks the connector and
  // falls back to the bundle if the connector cannot be used at all.
  async function load(symbols, { source = 'live', onProgress = () => {}, wait = 15000 } = {}) {
    const all = [...new Set([...Model.BENCH_SYMBOLS, ...symbols])], example = await loadExample();
    const fromExample = (reason) => ({
      mode: 'example', reason, pricesTo: example.pricesTo, provider: example.provider,
      data: Object.fromEntries(all.map((s) => [s, { series: example.bySymbol[s] || null, profile: null }])),
    });
    if (source === 'example') return fromExample('');
    if (state.mcp === undefined) await Promise.race([ready, new Promise((r) => setTimeout(r, wait))]);
    if (!state.mcp) return fromExample(state.reason || 'The price connector did not answer.');

    const data = {}, queue = all.slice(), benches = new Set(Model.BENCH_SYMBOLS);
    let done = 0, fatal = null;
    const worker = async () => {
      while (queue.length && !fatal) {
        const symbol = queue.shift();
        if (memory.has(symbol)) { data[symbol] = memory.get(symbol); onProgress(++done, all.length, symbol); continue; }
        const entry = { series: null, profile: null, error: null };
        try {
          const [series, profile] = await Promise.all([fetchSeries(symbol), benches.has(symbol) && !symbols.includes(symbol) ? null : fetchProfile(symbol).catch((e) => { if (FATAL.has(e?.code)) throw e; return null; })]);
          entry.series = series; entry.profile = profile;
          if (series || profile) memory.set(symbol, entry);
        } catch (e) {
          if (FATAL.has(e?.code)) { fatal = e; break; }
          entry.error = e?.code || 'upstream_error';
        }
        data[symbol] = entry;
        onProgress(++done, all.length, symbol);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    if (fatal) {
      state.live = 'off';
      state.reason = fatal.code === 'needs_reauth' ? 'The FMP connector needs to be signed in again.' : fatal.code === 'server_not_connected' || fatal.code === 'server_not_found' ? 'The FMP connector is not connected to your Claude account.' : fatal.code === 'not_granted' || fatal.code === 'consent_required' ? 'Access to the FMP connector was not allowed for this page.' : 'The FMP connector cannot be used here (' + fatal.code + ').';
      notify();
      return fromExample(state.reason);
    }
    if (!data[Model.BENCHMARK]?.series) return fromExample('The connector returned no benchmark history.');
    return { mode: 'live', reason: '', pricesTo: data[Model.BENCHMARK].series.dates.at(-1), provider: 'Financial Modeling Prep', data };
  }

  return { state, ready, load, loadExample, symbolFor, onChange: (fn) => listeners.push(fn) };
})();

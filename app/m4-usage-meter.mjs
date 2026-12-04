// m4-usage-meter.mjs - Metering & penagihan usage LLM di luar server MiniMax.
// Menghitung biaya dari 'usage' pada respons upstream memakai harga API resmi MiniMax,
// lalu mencatatnya secara lokal (per tenant / per hari) dan menegakkan kuota.
//
// Dipakai oleh: (1) relay (server-side), (2) router lokal di dalam app Electron (client-side)
// -> logika & harga identik, tidak bergantung pada endpoint penagihan MiniMax.
import fs from 'node:fs';
import path from 'node:path';

export const PRICES = {
  'MiniMax-M4':            { input: 0.80, output: 3.10, cacheRead: 0.05 },
  'MiniMax-M3.1-Flash':    { input: 0.15, output: 0.60, cacheRead: 0.015 },
  'MiniMax-M3':            { input: 0.30, output: 1.20, cacheRead: 0.06 },
  'MiniMax-M3.1-Flash-Preview': { input: 0.15, output: 0.60, cacheRead: 0.015 }
};
export const DEFAULT_METERING = {
  enabled: true,
  enforce: true,             // tolak request lewat kuota -> 429
  currency: 'USD',
  dailyCostPerTenant: 1.00,  // USD per tenant per hari
  monthlyCostPerTenant: 10.00,
  dailyTokensPerTenant: 2000000,
  prices: PRICES
};

export function createUsageMeter(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log || (() => {});
  const rulesGet = (typeof o.rules === 'object' && o.rules && typeof o.rules.get === 'function') ? o.rules.get : (() => ({}));
  const LEDGER = path.join(dir, 'm4-usage.jsonl');
  const AGG = path.join(dir, 'm4-usage-agg.json');

  function cfg() {
    const rl = rulesGet() || {};
    const m = (rl.metering && typeof rl.metering === 'object') ? rl.metering : {};
    return Object.assign({}, DEFAULT_METERING, m, { prices: Object.assign({}, PRICES, m.prices || {}) });
  }
  function costOf(model, usage) {
    const c = cfg();
    const p = c.prices[model] || c.prices['MiniMax-M3.1-Flash'];
    const u = usage || {};
    const i = Number(u.input_tokens || 0), o_ = Number(u.output_tokens || 0), cr = Number(u.cache_read_input_tokens || 0);
    const cost = (i / 1e6) * p.input + (o_ / 1e6) * p.output + (cr / 1e6) * p.cacheRead;
    return { cost: Math.round(cost * 1e6) / 1e6, tokens: { input: i, output: o_, cacheRead: cr }, price: p };
  }
  function dayKey(ts) { const d = new Date(ts || Date.now()); return d.toISOString().slice(0, 10); }
  function monthKey(ts) { return dayKey(ts).slice(0, 7); }

  function readAgg() { try { const j = JSON.parse(fs.readFileSync(AGG, 'utf8')); return (j && j.tenants) ? j : { tenants: {}, updatedAt: 0 }; } catch (e) { return { tenants: {}, updatedAt: 0 }; } }
  function writeAgg(a) { try { fs.writeFileSync(AGG, JSON.stringify(a, null, 2), 'utf8'); } catch (e) {} }

  // Kuota tenant: harian + bulanan (biaya & token)
  function quotaOf(tenant, ts) {
    const c = cfg();
    const agg = readAgg();
    const t = agg.tenants[tenant] || { days: {}, months: {} };
    const dk = dayKey(ts), mk = monthKey(ts);
    const day = t.days[dk] || { calls: 0, tokens: 0, cost: 0 };
    const mon = t.months[mk] || { calls: 0, tokens: 0, cost: 0 };
    const limits = {
      dailyCost: Number(c.dailyCostPerTenant || 0),
      monthlyCost: Number(c.monthlyCostPerTenant || 0),
      dailyTokens: Number(c.dailyTokensPerTenant || 0)
    };
    const exceeded = {
      dailyCost: limits.dailyCost > 0 && day.cost >= limits.dailyCost,
      monthlyCost: limits.monthlyCost > 0 && mon.cost >= limits.monthlyCost,
      dailyTokens: limits.dailyTokens > 0 && day.tokens >= limits.dailyTokens
    };
    return { day, mon, limits, exceeded, exceededAny: exceeded.dailyCost || exceeded.monthlyCost || exceeded.dailyTokens };
  }

  // Catat 1 request: token -> biaya -> ledger + agregat.
  function record(entry) {
    const e = entry || {};
    const ts = e.at || Date.now();
    const tenant = String(e.tenant || 'anonymous');
    const model = String(e.model || 'unknown');
    const { cost, tokens, price } = costOf(model, e.usage);
    const totalTokens = tokens.input + tokens.output + tokens.cacheRead;
    const dk = dayKey(ts), mk = monthKey(ts);
    const agg = readAgg();
    const t = agg.tenants[tenant] || { days: {}, months: {} };
    const day = t.days[dk] || { calls: 0, tokens: 0, cost: 0 };
    const mon = t.months[mk] || { calls: 0, tokens: 0, cost: 0 };
    day.calls++; day.tokens += totalTokens; day.cost = Math.round((day.cost + cost) * 1e6) / 1e6;
    mon.calls++; mon.tokens += totalTokens; mon.cost = Math.round((mon.cost + cost) * 1e6) / 1e6;
    t.days[dk] = day; t.months[mk] = mon;
    agg.tenants[tenant] = t;
    agg.updatedAt = ts;
    writeAgg(agg);
    // ledger append (JSONL, ringkas)
    try {
      fs.appendFileSync(LEDGER, JSON.stringify({
        ts: ts, tenant: tenant, model: model, account: e.account || null, source: e.source || 'relay',
        tokens: tokens, cost: cost, price: price, session: e.session || null
      }) + '\n', 'utf8');
    } catch (err) {}
    return { tenant: tenant, model: model, cost: cost, tokens: tokens, totalTokens: totalTokens, day: day, mon: mon };
  }

  function summary(period) {
    const agg = readAgg();
    const tenants = {};
    let calls = 0, tokens = 0, cost = 0;
    for (const [name, t] of Object.entries(agg.tenants || {})) {
      const days = period ? (t.days || {}) : (t.days || {});
      const keys = period ? Object.keys(days).filter((k) => k.startsWith(period)) : Object.keys(days);
      let c = 0, tk = 0, cl = 0;
      for (const k of keys) { c += days[k].cost; tk += days[k].tokens; cl += days[k].calls; }
      tenants[name] = { calls: cl, tokens: tk, cost: Math.round(c * 1e6) / 1e6 };
      calls += cl; tokens += tk; cost += c;
    }
    return { config: cfg(), tenants: tenants, totals: { calls: calls, tokens: tokens, cost: Math.round(cost * 1e6) / 1e6 }, updatedAt: agg.updatedAt || 0, currency: cfg().currency };
  }

  // Tagihan/invoice untuk satu tenant (atau semua) pada periode YYYY-MM
  function invoice(tenant, period) {
    const agg = readAgg();
    const p = period || monthKey();
    const names = tenant ? [tenant] : Object.keys(agg.tenants || {});
    const lines = [];
    let total = 0, tokens = 0, calls = 0;
    for (const n of names) {
      const t = agg.tenants[n] || { days: {}, months: {} };
      const m = t.months || {};
      const row = m[p];
      if (!row) { lines.push({ tenant: n, period: p, calls: 0, tokens: 0, amount: 0 }); continue; }
      const days = Object.keys(t.days || {}).filter((k) => k.startsWith(p)).sort();
      lines.push({ tenant: n, period: p, calls: row.calls, tokens: row.tokens, amount: Math.round(row.cost * 1e6) / 1e6, days: days.map((d) => ({ day: d, calls: t.days[d].calls, tokens: t.days[d].tokens, amount: t.days[d].cost })) });
      total += row.cost; tokens += row.tokens; calls += row.calls;
    }
    return { period: p, currency: cfg().currency, lines: lines, total: { calls: calls, tokens: tokens, amount: Math.round(total * 1e6) / 1e6 } };
  }

  function csv(inv) {
    const head = 'tenant,period,day,calls,tokens,amount_' + inv.currency + '\n';
    const rows = [];
    for (const l of inv.lines) {
      if (l.days && l.days.length) for (const d of l.days) rows.push([l.tenant, l.period, d.day, d.calls, d.tokens, d.amount].join(','));
      else rows.push([l.tenant, l.period, '', l.calls, l.tokens, l.amount].join(','));
    }
    return head + rows.join('\n') + '\n';
  }

  return { record, summary, invoice, csv, quotaOf, costOf, config: cfg, ledger: LEDGER, agg: AGG };
}

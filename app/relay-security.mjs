// relay-security.mjs - observabilitas deteksi injeksi akses (READ-ONLY; alur request tidak berubah)
// Dipanggil dari handle() untuk memeriksa header/query tiap request;
// statistik + kronik temuan diekspos lewat GET /relay/security (butuh API key).

const RULES = [
  { id: 'AI-02', name: 'tenant-spoof', sev: 'medium', test: (c) => !!c.headers['x-tenant-id'] },
  { id: 'AI-03', name: 'header-m4-spoof', sev: 'high', test: (c) => !!c.headers['x-m4'] },
  { id: 'AI-04', name: 'mavis-agent-id-spoof', sev: 'low', test: (c) => !!c.headers['x-mavis-agent-id'] },
  { id: 'AI-05', name: 'proto-pollution-payload', sev: 'high', test: (c) => /__proto__|constructor\s*=|prototype\s*=/i.test(c.query) },
  { id: 'AI-06', name: 'api-key-di-url', sev: 'medium', test: (c) => /[?&]key=/i.test(c.query) },
  { id: 'AI-07', name: 'gift-card-redeem', sev: 'medium', test: (c) => /gift_card\/redeem/i.test(c.path) },
  { id: 'AI-13', name: 'method-override', sev: 'medium', test: (c) => !!(c.headers['x-http-method-override'] || c.headers['x-method-override']) },
  { id: 'AI-14', name: 'path-traversal', sev: 'high', test: (c) => /(\.\.|%2e%2e|%252e)/i.test(c.path) },
  { id: 'AI-15', name: 'cross-origin', sev: 'low', test: (c) => !!c.headers.origin },
  { id: 'AI-16', name: 'kredensial-di-header', sev: 'high', test: (c) => /(sk-cp-|mmoat_|mmort_)[A-Za-z0-9_\-]{4,}/.test(String(c.headers.authorization || '') + String(c.headers['x-api-key'] || '')) }
];

const state = { counts: {}, recent: [], total: 0, since: Date.now() };
const MAX_RECENT = 60;

export function inspectRequest(ctx) {
  const out = [];
  for (const r of RULES) {
    let hit = false;
    try { hit = !!r.test(ctx); } catch (e) { hit = false; }
    if (hit) out.push({ rule: r.id, name: r.name, sev: r.sev });
  }
  return out;
}

export function recordFindings(findings, ctx) {
  if (!findings || !findings.length) return;
  for (const f of findings) {
    state.counts[f.rule] = (state.counts[f.rule] || 0) + 1;
    state.total++;
    state.recent.push({ at: Date.now(), rule: f.rule, name: f.name, sev: f.sev, path: ctx.path, method: ctx.method });
  }
  while (state.recent.length > MAX_RECENT) state.recent.shift();
}

export function securitySnapshot() {
  const bySev = { high: 0, medium: 0, low: 0 };
  for (const f of state.recent) bySev[f.sev] = (bySev[f.sev] || 0) + 1;
  return {
    rules: RULES.map((r) => ({ id: r.id, name: r.name, sev: r.sev })),
    counts: state.counts,
    total: state.total,
    since: state.since,
    uptimeMs: Date.now() - state.since,
    recent: state.recent.slice(-20).reverse(),
    recentSeverity: bySev
  };
}
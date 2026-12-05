// m4-rules.mjs - Sistem aturan pemakaian M4 untuk seluruh akun relay.
// Mengatur: model yang dipaksakan, jalur kandidat, fallback, dan "arming" flag kredit Token Plan.
import fs from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  version: 1,
  enabled: true,
  model: 'MiniMax-M4',
  modelAliases: ['MiniMax-M4', 'MiniMax-M4-0701', 'minimax-m4', 'm4'],
  account: {
    preferSeed: true,
    allowPoolFallback: true,
    maxCandidates: 6,
    strictOnM4Path: true,
    fallbackModel: 'MiniMax-M3.1-Flash',
    fallbackOnGenericPath: true,
    treatAliasAsM4: true
  },
  credit: {
    armCreditFirst: true,
    armFallback: true,
    enforceIntervalMs: 900000,
    skipWhenNoEntitlement: true,
    entitlementTtlMs: 60000,
    // FITUR OWNER: konversi type-2 -> type-1-equiv di luar jalur resmi MiniMax.
    // ratio          : berapa type-2 = 1 unit type-1-equivalent
    // perAccountCap  : batas alokasi per akun (rationing agar 1 paket type-1 tidak habis oleh 1 akun)
    // prices         : harga M4 per juta token (harga resmi MiniMax) untuk akuntansi biaya
    conversion: {
      enabled: true,
      ratio: 1.0,
      perAccountCap: 5.0,
      prices: { input: 0.80, output: 3.10, cacheRead: 0.05 },
      strict: false
    }
  },
  // Metering & penagihan lokal (di luar server MiniMax): biaya dihitung dari
  // 'usage' respons memakai harga API resmi; kuota per tenant ditegakkan.
  metering: {
    enabled: true,
    enforce: true,
    currency: 'USD',
    dailyCostPerTenant: 1.0,
    monthlyCostPerTenant: 10.0,
    dailyTokensPerTenant: 2000000
  },
  guards: {
    maxAttempts: 6,
    blockWhenNoEntitlement: true,
    exposeHeaders: true
  }
};

const isObj = (v) => !!(v && typeof v === 'object' && !Array.isArray(v));
function deepMerge(base, patch) {
  if (!isObj(patch)) return base;
  const out = Object.assign({}, base);
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    out[k] = (isObj(v) && isObj(base[k])) ? deepMerge(base[k], v) : v;
  }
  return out;
}
const clone = (v) => JSON.parse(JSON.stringify(v));

export function createRules(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log;
  const FILE = path.join(dir, 'm4-rules.json');
  let cache = null;
  function get() {
    if (cache) return cache;
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
    cache = deepMerge(clone(DEFAULTS), isObj(saved) ? saved : {});
    return cache;
  }
  // Ganti seluruh rules (bukan merge) -> key yang tidak lagi dipakai bisa dihapus.
  function replace(patch) {
    const next = deepMerge(clone(DEFAULTS), isObj(patch) ? patch : {});
    cache = next;
    try { fs.writeFileSync(FILE, JSON.stringify(next, null, 2), 'utf8'); } catch (e) {}
    if (log) log('aturan M4 digantikan: ' + FILE);
    return next;
  }
  function save(patch) {
    const next = deepMerge(get(), isObj(patch) ? patch : {});
    cache = next;
    try { fs.writeFileSync(FILE, JSON.stringify(next, null, 2), 'utf8'); } catch (e) {}
    if (log) log('aturan M4 disimpan: ' + FILE);
    return next;
  }
  function reset() {
    cache = null;
    try { fs.unlinkSync(FILE); } catch (e) {}
    return get();
  }
  function evaluate(inp) {
    const i = inp || {};
    const r = get();
    const aliases = (r.modelAliases || []).map((x) => String(x).toLowerCase());
    const rm = String(i.requestedModel || '').toLowerCase().trim();
    const aliasHit = !!(r.account && r.account.treatAliasAsM4 && aliases.indexOf(rm) !== -1);
    const explicit = !!i.m4;
    const wantsM4 = !!r.enabled && (explicit || aliasHit);
    const strict = explicit && !!(r.account && r.account.strictOnM4Path);
    let allowFallback = false;
    // Path eksplisit M4 (/m4/*): fallback hanya bila strict dimatikan.
    if (explicit) allowFallback = strict ? false : !!(r.account && r.account.allowPoolFallback);
    // Path generic (/v1/*): fallback mengikuti fallbackOnGenericPath (alias ikut di sini).
    else allowFallback = !!(r.account && r.account.fallbackOnGenericPath);
    return {
      wantsM4: wantsM4,
      strict: strict,
      allowFallback: allowFallback,
      fallbackModel: (r.account && r.account.fallbackModel) || 'MiniMax-M3.1-Flash',
      model: r.model || 'MiniMax-M4',
      reason: explicit ? ('path:' + String(i.path || '')) : (aliasHit ? ('alias:' + rm) : 'none')
    };
  }
  return { get: get, save: save, replace: replace, reset: reset, evaluate: evaluate, file: FILE, defaults: clone(DEFAULTS) };
}

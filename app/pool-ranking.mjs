// pool-ranking.mjs - Pemindai kredit pool (server-side) -> credit-ranking.json
//
// MASALAH YANG DISELESAIKAN (dibuktikan live 2026-12-10):
//   /health melaporkan poolAccounts=0 dan poolTotalCredit=0 karena file
//   credit-ranking.json tidak pernah dibuat di container Northflank.
//   Akibatnya relay hanya berjalan "urut accounts.env" tanpa tahu akun mana
//   yang masih punya kredit, dan /health tidak mencerminkan pool sebenarnya.
//
// KONTRAK FILE KELUARAN (format yang sama dengan electron-rotate/lib/ranking.mjs):
//   <state>/credit-ranking.json = { count, total, at, accounts:[{email,credit}] }
//     - accounts terurut credit DESC (terbesar -> terkecil)
//     - total = jumlah credit type-2 (Free/Check-in) yang terukur
//   <state>/exhausted-accounts.json = { email: { credit, at } }
//     - akun yang credit-nya <= minCredit DITANDA, jadi tidak dicoba lagi
//
// ATURAN PENTING:
//   - Refresh token MiniMax itu SINGLE-USE: hasil refresh harus LANGSUNG
//     ditulis balik ke pool-tokens.json, kalau tidak token lama ikut invalid.
//   - Akun tanpa token -> device-flow login pakai email|password dari ledger
//     (dibatasi jumlahnya per siklus supaya server login tidak dibanjiri).
//   - Token / password TIDAK PERNAH ditulis ke log atau ke respons HTTP.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const AGENT = process.env.POOL_RELAY_AGENT_URL || 'https://agent.minimax.io';
const RANKING_FILE = 'credit-ranking.json';

export function rankingPath(dir) { return path.join(dir, RANKING_FILE); }

function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

// Kredit type-2 satu akun (Free/Check-in). Null = tidak terbaca (token/network).
export async function creditOf(token) {
  try {
    const r = await fetch(AGENT + '/minimax-cloud/api/v1/credit/details?client=web', {
      headers: { Authorization: 'Bearer ' + token, accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    const list = (j && j.details) || (j && j.data && j.data.details) || [];
    if (!Array.isArray(list)) return null;
    let sum = 0;
    for (const d of list) if (Number(d.credit_type) === 2) sum += Number(d.remaining_amount || 0);
    return sum;
  } catch (e) { return null; }
}

export function createRankingService(opts = {}) {
  const poolMod = opts.poolMod;
  const oauthMod = opts.oauthMod || null;
  const dir = opts.dir || process.cwd();
  const log = opts.log || (() => {});
  const mask = opts.mask || ((e) => String(e || '').slice(0, 4) + '***');
  const accountsFile = typeof opts.accountsFile === 'function'
    ? opts.accountsFile
    : () => (opts.accountsFile || process.env.MM_ROTATE_ACCOUNTS || '');
  const concurrency = Math.max(1, Number(opts.concurrency || 8));
  const minCredit = Number(opts.minCredit || 20);
  // Budget login per siklus: batas berapa akun tanpa token yang dicoba
  // login ulang (device-flow). Weirsen error: dibatasi supaya server login
  // tidak dibanjiri.Naik = cakupan token pool tumbuh lebih cepat.
  const loginBudget = Math.max(0, Number(opts.loginBudget || 60));

  const state = {
    running: false,
    at: 0,
    scanned: 0,
    credited: 0,
    total: 0,
    failed: 0,
    skipped: 0,
    loggedIn: 0,
    refreshed: 0,
    ledger: 0,
    ranked: 0,
    lastError: null,
    lastDurationMs: 0,
  };

  // Token satu akun: pakai yang ada, refresh bila kedaluwarsa, login bila kosong.
  async function tokenFor(email, acc, tokens, budget) {
    const rec = tokens[email] || {};
    let token = rec.accessToken || '';
    const exp = Number(rec.expiresAtMs || 0);
    if (token && exp - Date.now() > 5 * 60 * 1000) return token;
    if (rec.refreshToken) {
      try {
        const c = await oauthMod.refreshAccessToken(rec.refreshToken);
        rec.accessToken = c.accessToken;
        rec.refreshToken = c.refreshToken;
        rec.expiresAtMs = c.expiresAtMs;
        tokens[email] = rec;
        poolMod.mergePoolTokens(dir, { [email]: rec });
        state.refreshed++;
        return c.accessToken;
      } catch (e) {
        // refresh gagal -> coba login ulang di bawah
      }
    }
    if (!oauthMod || !oauthMod.loginWithPassword) return '';
    if (!acc || !acc.password) return '';
    if (budget.left <= 0) return '';
    budget.left--;
    try {
      const r = await oauthMod.loginWithPassword(acc.email, acc.password);
      if (!r || !r.ok || !r.accessToken) return '';
      const rec2 = {
        accessToken: r.accessToken,
        refreshToken: r.refreshToken || '',
        expiresAtMs: Number(r.expiresAtMs || 0),
      };
      tokens[email] = rec2;
      poolMod.mergePoolTokens(dir, { [email]: rec2 });
      state.loggedIn++;
      return r.accessToken;
    } catch (e) { return ''; }
  }

  async function refresh(o = {}) {
    if (state.running) return Object.assign({ skipped: true, reason: 'sudah berjalan' }, state);
    state.running = true;
    const t0 = Date.now();
    try {
      const file = accountsFile();
      const led = poolMod.readPoolAccounts(file);
      const accounts = led.accounts || [];
      state.ledger = accounts.length;
      if (!accounts.length) {
        state.lastError = 'ledger pool kosong/tidak terbaca: ' + String(file || '(tanpa path)');
        return Object.assign({}, state);
      }
      const tokens = poolMod.readPoolTokens(dir) || {};
      // Akun OWNER bukan anggota pool: tidak dipindai, tidak masuk ranking,
      // tidak masuk total kredit pool. (Owner juga dikecualikan sebagai payer.)
      const ownerEmail = String(process.env.POOL_RELAY_OWNER_EMAIL || '').toLowerCase();
      const poolAccounts = ownerEmail
        ? accounts.filter((a) => String(a.email || '').toLowerCase() !== ownerEmail)
        : accounts;
      const limit = Number(o.limit || 0);
      const targets = limit > 0 ? poolAccounts.slice(0, limit) : poolAccounts;
      const budget = { left: loginBudget };
      const results = [];
      let failed = 0, skipped = 0;
      let cursor = 0;

      async function worker() {
        while (cursor < targets.length) {
          const idx = cursor++;
          const acc = targets[idx];
          const email = acc.email;
          let token = '';
          try {
            token = await tokenFor(email, acc, tokens, budget);
          } catch (e) { token = ''; }
          if (!token) { skipped++; continue; }
          const credit = await creditOf(token);
          if (credit === null) { failed++; continue; }
          results.push({ email: email, credit: credit });
        }
      }
      const workers = [];
      for (let i = 0; i < Math.min(concurrency, targets.length); i++) workers.push(worker());
      await Promise.all(workers);

      // Susun ranking: kredit terbesar -> terkecil.
      results.sort((a, b) => b.credit - a.credit);
      const total = results.reduce((s, a) => s + Number(a.credit || 0), 0);
      writeJsonAtomic(rankingPath(dir), {
        count: results.length,
        total: Math.round(total),
        at: Date.now(),
        accounts: results,
      });

      // Tandai akun habis / bebaskan yang sudah pulih (perubahan disatukan 1 tulis).
      let ex = poolMod.readPoolExhausted(dir) || {};
      let exChanged = false;
      for (const r of results) {
        const c = Number(r.credit || 0);
        if (c <= minCredit) {
          if (!ex[r.email]) { ex[r.email] = { credit: c, at: Date.now() }; exChanged = true; }
        } else if (ex[r.email]) {
          delete ex[r.email];
          exChanged = true;
        }
      }
      if (exChanged) poolMod.writePoolExhausted(dir, ex);

      // Kabari pemanggil: cache memori pool harus di-invalidate supaya
      // /health & /app-status langsung membaca ranking yang baru ditulis.
      if (typeof opts.onWritten === 'function') {
        try { opts.onWritten(); } catch (e) { /* abaikan */ }
      }

      state.at = Date.now();
      state.scanned = targets.length;
      state.credited = results.length;
      state.total = Math.round(total);
      state.failed = failed;
      state.skipped = skipped;
      state.ranked = results.length;
      state.lastError = null;
      state.lastDurationMs = Date.now() - t0;
      log('ranking pool: ' + results.length + '/' + targets.length + ' akun terukur, total kredit type2 ' +
        Math.round(total) + ' (gagal ' + failed + ', tanpa token ' + skipped + ', refresh ' + state.refreshed +
        ', login baru ' + state.loggedIn + ') ' + Math.round(state.lastDurationMs / 1000) + 's');
      return Object.assign({}, state);
    } catch (e) {
      state.lastError = String((e && e.message) || e);
      log('ranking pool GAGAL: ' + state.lastError);
      return Object.assign({}, state);
    } finally {
      state.running = false;
    }
  }

  function start(intervalMs) {
    const every = Number(intervalMs || process.env.POOL_RELAY_RANKING_INTERVAL_MS || 20 * 60 * 1000);
    // Siklus pertama: tunda supaya relay utama tidak ikut lambat saat start.
    setTimeout(() => { refresh().catch(() => {}); }, 5000);
    if (every > 0) {
      setInterval(() => { refresh().catch(() => {}); }, every);
      log('pemindai ranking pool aktif (setiap ' + Math.round(every / 60000) + ' menit)');
    }
  }

  function status() {
    const rank = poolMod.readPoolRanking(dir) || [];
    return Object.assign({}, state, {
      rankingCount: rank.length,
      rankingTotal: Math.round(rank.reduce((s, a) => s + Number(a.credit || 0), 0)),
      rankingAt: rank.length ? (poolMod.readRankingMeta(dir) || {}).at : 0,
      exhausted: Object.keys(poolMod.readPoolExhausted(dir) || {}).length,
    });
  }

  return { refresh: refresh, start: start, status: status, state: state };
}

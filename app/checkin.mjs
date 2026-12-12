// checkin.mjs - Sweep check-in harian MiniMax Code (bonus 400 kredit) untuk SELURUH akun pool.
//
// Kontrak endpoint (terbukti live: claim_result=1, points=400):
//   GET  /minimax-cloud/api/v1/signin/status -> data.days[], today.is_today, today.status===3 = SUDAH
//   POST /minimax-cloud/api/v1/signin/claim  -> data.claim_result (1=sukses, 2=sudah), data.points
// Auth: Authorization: Bearer <mmoat_> + x-timestamp + x-signature=md5(ts+SALT+body) + unix.
//
// Token pool: accessToken kedaluwarsa -> refresh OAuth (single-use) -> fallback login ulang.
// Semua import oauth/pool DINAMIS supaya modul ini tidak pernah menjatuhkan relay.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const AGENT = process.env.POOL_RELAY_AGENT_URL || 'https://agent.minimax.io';
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const TZ = 'Asia/Makassar';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';

const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let oauthMod = null;
let accountsMap = null;
async function loadOauth() {
  if (oauthMod !== null) return oauthMod;
  try {
    oauthMod = await import('./lib/oauth.mjs');
  } catch (e) {
    oauthMod = false;
  }
  return oauthMod;
}
async function loadAccounts() {
  if (accountsMap) return accountsMap;
  try {
    const pm = await import('./lib/local-api/pool.mjs');
    const res = pm.readPoolAccounts(process.env.MM_ROTATE_ACCOUNTS);
    accountsMap = new Map((res.accounts || []).map((a) => [a.email, a.password]));
  } catch (e) {
    accountsMap = new Map();
  }
  return accountsMap;
}

// Hari lokal Asia/Makassar (UTC+8) - reset bonus harian mengikuti zona ini.
export function dayKey(now = Date.now()) {
  return new Date(now + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function sign(raw) {
  const ts = String(Math.floor(Date.now() / 1000));
  return {
    'x-timestamp': ts,
    'x-signature': md5(ts + SALT + (raw || '')),
    unix: String(Date.now())
  };
}

function claimQuery(extra) {
  return Object.assign({
    device_platform: 'web', biz_id: 'mcode', app_id: 'mcode', version_code: '1',
    unix: String(Math.floor(Date.now() / 1000)), timezone_offset: '480',
    timezone_id: TZ, lang: 'id', sys_language: 'id',
    uuid: 'gibran-relay-1900', device_id: 'gibran-relay-1900',
    os_name: 'Windows', browser_name: 'Chrome', device_memory: '8', cpu_core_num: '6',
    browser_language: 'id-ID', browser_platform: 'Win32',
    screen_width: '1920', screen_height: '1080', client: 'desktop'
  }, extra || {});
}

async function api(token, method, p, query, body) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const url = new URL(AGENT + p);
  const all = Object.assign({}, query || {});
  all.client = 'desktop';
  for (const [k, v] of Object.entries(all)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const headers = Object.assign({
    Authorization: 'Bearer ' + token,
    Accept: 'application/json',
    'User-Agent': UA
  }, sign(raw));
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res = null;
  try {
    res = await fetch(url.toString(), {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : raw,
      signal: AbortSignal.timeout(30000)
    });
  } catch (e) {
    return { http: 0, json: null, err: 'network: ' + String((e && e.message) || e).slice(0, 90) };
  }
  const text = await res.text().catch(() => '');
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { http: res.status, json: json, err: null, raw: text.slice(0, 200) };
}

export async function signinStatus(token) {
  const r = await api(token, 'GET', '/minimax-cloud/api/v1/signin/status', { timezone_id: TZ });
  if (r.http !== 200 || !r.json) {
    return { ok: false, http: r.http, err: r.err || ('http ' + r.http + ' ' + (r.raw || '').slice(0, 60)), claimedToday: false };
  }
  const base = r.json.base_resp || {};
  if (Number(base.status_code || 0) !== 0) {
    return { ok: false, http: r.http, err: 'base ' + base.status_code + ' ' + String(base.status_msg || '').slice(0, 60), claimedToday: false };
  }
  const days = (r.json.data && r.json.data.days) || [];
  const today = days.find((d) => d.is_today) || null;
  return {
    ok: true,
    http: r.http,
    claimedToday: !!(today && Number(today.status) === 3),
    todayStatus: today ? Number(today.status) : null,
    points: today ? Number(today.points || today.point || 0) : 0,
    days: days.length
  };
}

export async function claimSignin(token) {
  const r = await api(token, 'POST', '/minimax-cloud/api/v1/signin/claim', claimQuery(), {});
  if (r.http !== 200 || !r.json) {
    return { ok: false, http: r.http, err: r.err || ('http ' + r.http + ' ' + (r.raw || '').slice(0, 60)), claimResult: 0, points: 0 };
  }
  const d = r.json.data || {};
  const base = r.json.base_resp || {};
  const cr = Number(d.claim_result !== undefined ? d.claim_result : (d.result || 0));
  return {
    ok: cr === 1 || cr === 2,
    http: r.http,
    claimResult: cr,
    points: Number(d.points || 0),
    baseCode: Number(base.status_code || 0),
    baseMsg: String(base.status_msg || '')
  };
}

// ===== SWEEP ENGINE =====
export function createCheckinService(opts) {
  const dir = opts.dir;
  const log = opts.log || (() => {});
  const readPool = opts.readPoolTokens || (() => ({}));
  const writePool = opts.writePoolTokens || (() => {});
  const maskEmail = opts.mask || ((e) => String(e));
  // Budget relogin per sweep. Env kosong -> 60. Nilai rusak (NaN) -> 60 (bukan 0/mati).
  const rawLoginBudget = Number(process.env.POOL_RELAY_CHECKIN_LOGIN_BUDGET || 60);
  const cfg = {
    enabled: String(process.env.POOL_RELAY_CHECKIN || '1') !== '0',
    intervalMs: Number(process.env.POOL_RELAY_CHECKIN_INTERVAL_MS || 15 * 60 * 1000),
    concurrency: Number(process.env.POOL_RELAY_CHECKIN_CONCURRENCY || 1),
    maxPerRun: Number(process.env.POOL_RELAY_CHECKIN_MAX_PER_RUN || 2500),
    retryBackoffMs: Number(process.env.POOL_RELAY_CHECKIN_RETRY_MS || 60 * 60 * 1000),
    noTodayBackoffMs: Number(process.env.POOL_RELAY_CHECKIN_NOTODAY_MS || 6 * 60 * 60 * 1000),
    delayMs: Number(process.env.POOL_RELAY_CHECKIN_DELAY_MS || 700),
    // Budget relogin per sweep (bounded) -> server login tidak pernah dibanjiri.
    // POOL_RELAY_CHECKIN_LOGIN_BUDGET=0 mematikan relogin sepenuhnya (escape hatch).
    loginBudget: Math.max(0, Number.isFinite(rawLoginBudget) ? rawLoginBudget : 60),
    // Circuit breaker: jumlah 500 beruntun dari upstream sebelum sweep dihentikan.
    upstreamFailThreshold: Math.max(1, Number(process.env.POOL_RELAY_CHECKIN_UPSTREAM_FAILS || 12))
  };
  // Adaptive throttle: ukur lag event-loop. Container 0,1 vCPU -> saat relay melayani
  // request user, sweep otomatis melambat supaya app tidak ikut lambat.
  let lag = 0;
  let lagMark = Date.now();
  const lagTimer = setInterval(() => {
    const now = Date.now();
    const d = now - lagMark - 200;
    lagMark = now;
    lag = Math.max(0, Math.round(d));
  }, 200);
  if (lagTimer.unref) lagTimer.unref();
  const stateFile = path.join(dir, 'checkin-state.json');
  const state = { accounts: {}, lastRun: null, running: false };
  let progress = null;
  let rows = [];
  const pendingTokens = {};
  let pendingWrites = 0;
  // Sisa budget relogin (jumlah login SUKSES) untuk sweep berjalan (di-reset tiap run()).
  let loginLeft = cfg.loginBudget;
  // Jumlah percobaan login pada run berjalan -> hard cap anti-banjir server login.
  let loginTries = 0;
  // Cache akun terproteksi (identitas UI + seed M4) - tidak boleh di-relogin sweep.
  let protectedCache = null;
  function load() {
    try {
      const j = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (j && typeof j === 'object') {
        if (j.accounts && typeof j.accounts === 'object') state.accounts = j.accounts;
        if (j.lastRun) state.lastRun = j.lastRun;
      }
    } catch (e) {}
  }
  function save() {
    try { fs.writeFileSync(stateFile, JSON.stringify(state), 'utf8'); } catch (e) {}
  }
  load();
  function flushTokens() {
    if (!pendingWrites) return;
    try {
      const pool = readPool() || {};
      for (const email of Object.keys(pendingTokens)) pool[email] = pendingTokens[email];
      writePool(pool);
    } catch (e) {}
    pendingWrites = 0;
    for (const email of Object.keys(pendingTokens)) delete pendingTokens[email];
  }
  function mark(email, day, status, extra) {
    state.accounts[email] = Object.assign({ day: day, status: status, at: Date.now() }, extra || {});
  }
  async function tokenFor(email, rec, counters) {
    const exp = Number(rec.expiresAtMs || 0);
    if (rec.accessToken && (!exp || exp - Date.now() > 5 * 60 * 1000)) return rec.accessToken;
    const om = await loadOauth();
    if (!om) return null;
    let c = null;
    if (rec.refreshToken && om.refreshAccessToken) {
      try { c = await om.refreshAccessToken(rec.refreshToken); } catch (e) { c = null; }
    }
    if (!c || !c.accessToken) {
      // RELOGIN DIBATASI BUDGET (per sweep): refresh gagal -> coba login ulang dengan
      // password dari file akun. Budget = jumlah login SUKSES per sweep.
      // POOL_RELAY_CHECKIN_LOGIN_BUDGET=0 mematikan relogin sepenuhnya (escape hatch).
      // Hard cap percobaan (2x budget) -> server login tidak pernah dibanjiri request.
      if (loginLeft <= 0) return null;
      if (loginTries >= cfg.loginBudget * 2) return null;
      // Akun identitas UI & seed M4 DILARANG di-relogin (refresh token single-use).
      const prot = protectedCache || (protectedCache = protectedEmails());
      if (prot.has(email)) return null;
      loginTries++;
      loginLeft--; // reservasi 1 unit lebih dulu (anti overshoot saat concurrency > 1)
      let relogged = false;
      const pw = (await loadAccounts()).get(email);
      if (pw && om.loginWithPassword) {
        try {
          const r = await om.loginWithPassword(email, pw);
          if (r && r.ok && r.accessToken) {
            c = { accessToken: r.accessToken, refreshToken: r.refreshToken || '', expiresAtMs: r.expiresAtMs || 0 };
            relogged = true;
            if (counters) counters.relogin++;
          }
        } catch (e) {}
      }
      if (!relogged) loginLeft++; // login gagal -> unit budget dikembalikan
    }
    if (!c || !c.accessToken) return null;
    pendingTokens[email] = {
      accessToken: c.accessToken,
      refreshToken: c.refreshToken || rec.refreshToken || '',
      expiresAtMs: c.expiresAtMs || 0,
      at: Date.now()
    };
    pendingWrites++;
    if (pendingWrites >= 10) flushTokens();
    return c.accessToken;
  }
  // Akun identitas UI & seed DILARANG disentuh sweep:
  // refresh token-nya single-use -> race dengan login relay bikin kredensial identitas mati,
  // akibatnya project/agent list kosong (jatuh ke akun pool lain).
  function protectedEmails() {
    const out = new Set();
    for (const f of ['app-proxy-account.json', 'm4-seed.json']) {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        const em = j && (j.email || (j.records && Object.values(j.records)[0] && Object.values(j.records)[0].email));
        if (em) out.add(String(em));
      } catch (e) {}
    }
    return out;
  }
  function pendingCount(day) {
    let n = 0;
    const pool = readPool() || {};
    for (const email of Object.keys(pool)) {
      const st = state.accounts[email];
      if (!st || st.day !== day || (st.status !== 'claimed' && st.status !== 'already')) n++;
    }
    return n;
  }
  async function run(o) {
    o = o || {};
    if (state.running) return { ok: false, busy: true, reason: 'sweep sedang berjalan' };
    const day = dayKey();
    state.running = true;
    const started = Date.now();
    const pool = readPool() || {};
    const accMap = await loadAccounts();
    const protectedE = protectedEmails();
    protectedCache = protectedE;
    const emailSet = new Set(Object.keys(pool).filter((e) => pool[e] && (pool[e].accessToken || pool[e].refreshToken) && !protectedE.has(e)));
    for (const em of accMap.keys()) emailSet.add(em);
    const all = Array.from(emailSet);
    const force = !!o.force;
    const limit = Number(o.limit) > 0 ? Number(o.limit) : cfg.maxPerRun;
    let skipped = 0;
    const todo = [];
    for (const email of all) {
      const st = state.accounts[email];
      if (!force && st && st.day === day && (st.status === 'claimed' || st.status === 'already')) { skipped++; continue; }
      if (!force && st && st.status === 'failed' && Date.now() - Number(st.at || 0) < cfg.retryBackoffMs) { skipped++; continue; }
      if (!force && st && st.status === 'no_today' && Date.now() - Number(st.at || 0) < cfg.noTodayBackoffMs) { skipped++; continue; }
      todo.push(email);
      if (todo.length >= limit) break;
    }
    const counters = {
      pool: all.length, todo: todo.length, skipped: skipped, scanned: 0,
      claimed: 0, already: 0, ready: 0, failed: 0, throttled: 0, points: 0,
      tokenDead: 0, relogin: 0, retried: 0, noToday: 0, notEligible: 0,
      upstreamDown: 0
    };
    // Budget relogin direset tiap sweep (batas keras per run).
    loginLeft = cfg.loginBudget;
    loginTries = 0;
    // Circuit breaker: kalau upstream balas 500 beruntun, stop sweep (hemat kuota
    // server + jangan generate 1577 percobaan sia-sia). Sisanya ditandai 'failed'
    // supaya retryBackoffMs berlaku di siklus berikutnya.
    let upstreamFails = 0;
    let upstreamDown = false;
    const processed = new Set();
    rows = [];
    progress = { day: day, started: started, todo: todo.length, done: 0, counters: counters };
    let idx = 0;
    const nw = Math.max(1, Math.min(Number(o.concurrency) || cfg.concurrency, 32));
    const worker = async () => {
      for (;;) {
        if (upstreamDown) return; // circuit breaker: hentikan probe saat upstream 500
        const i = idx++;
        if (i >= todo.length) return;
        // Busy guard: relay sedang melayani request user -> sweep mundur (anti 502 dari Cloudflare).
        for (let w = 0; w < 30; w++) {
          const busy = typeof opts.busy === 'function' ? Number(opts.busy() || 0) : 0;
          if (!busy) break;
          await sleep(1500);
        }
        const email = todo[i];
        processed.add(email);
        const row = { email: maskEmail(email), at: Date.now() };
        try {
          const tok = await tokenFor(email, pool[email] || {}, counters);
          if (!tok) {
            row.status = 'failed';
            row.err = 'token_mati';
            counters.tokenDead++;
            counters.failed++;
            mark(email, day, 'failed', { err: 'token_mati' });
          } else {
            let stt = await signinStatus(tok);
            if (!stt.ok && stt.http === 0) {
              counters.retried++;
              await sleep(900);
              stt = await signinStatus(tok);
            }
            row.code = stt.todayStatus;
            if (!stt.ok) {
              row.status = 'failed';
              row.err = stt.err;
              counters.failed++;
              if (stt.http === 429) counters.throttled++;
              mark(email, day, 'failed', { err: String(stt.err || '').slice(0, 90) });
              // Circuit breaker: hanya reset saat upstream BALAS SUDAH (ok). Kegagalan
              // lain (mis. 401/429) tidak boleh mereset - tujuannya menahan relentlessly
              // saat upstream sedang rusak, bukan cuma barisan 500 yang berturut-turut.
              if (stt.http === 500) {
                upstreamFails++;
                if (upstreamFails >= cfg.upstreamFailThreshold) upstreamDown = true;
              }
            } else if (stt.claimedToday || stt.todayStatus === 3) {
              upstreamFails = 0;
              row.status = 'already';
              counters.already++;
              mark(email, day, 'already', {});
            } else if (stt.todayStatus === null || stt.todayStatus === undefined || stt.todayStatus === 4) {
              // Panel tanpa entry is_today (mis. scene 4): TIDAK eligible hari ini - bukan error.
              upstreamFails = 0;
              row.status = 'no_today';
              counters.noToday++;
              mark(email, day, 'no_today', {});
            } else if (stt.todayStatus !== 1 && stt.todayStatus !== 2) {
              upstreamFails = 0;
              row.status = 'not_eligible';
              counters.notEligible++;
              mark(email, day, 'not_eligible', {});
            } else if (o.dryRun) {
              upstreamFails = 0;
              row.status = 'ready';
              counters.ready++;
            } else {
              let cl = await claimSignin(tok);
              if (cl.claimResult === 0 && cl.http === 200) {
                counters.retried++;
                await sleep(1400);
                const st2 = await signinStatus(tok);
                if (st2.ok && !st2.claimedToday) cl = await claimSignin(tok);
              }
              if (cl.claimResult === 1) {
                upstreamFails = 0;
                row.status = 'claimed';
                row.points = cl.points;
                counters.claimed++;
                counters.points += cl.points;
                mark(email, day, 'claimed', { points: cl.points });
              } else if (cl.claimResult === 2) {
                row.status = 'already';
                counters.already++;
                mark(email, day, 'already', {});
              } else {
                row.status = 'failed';
                row.err = 'claim_result=' + cl.claimResult + ' ' + String(cl.baseMsg || '').slice(0, 60);
                counters.failed++;
                if (cl.http === 429) counters.throttled++;
                mark(email, day, 'failed', { err: String(row.err).slice(0, 90) });
              }
            }
          }
        } catch (e) {
          row.status = 'failed';
          row.err = String((e && e.message) || e).slice(0, 90);
          counters.failed++;
          mark(email, day, 'failed', { err: String(row.err).slice(0, 90) });
        }
        rows.push(row);
        counters.scanned++;
        if (progress) progress.done = counters.scanned;
        if (counters.scanned % 25 === 0) save();
        await sleep(cfg.delayMs + Math.min(1500, lag * 3));
      }
    };
    const workers = [];
    for (let w = 0; w < nw; w++) workers.push(worker());
    await Promise.all(workers);
    // Upstream 500 beruntun -> sisa akun ditandai 'failed' (bukan dicoba), supaya
    // retryBackoffMs berlaku di sweep berikutnya dan server upstream tidak dibanjiri.
    if (upstreamDown) {
      for (const email of todo) {
        if (processed.has(email)) continue;
        mark(email, day, 'failed', { err: 'upstream_down' });
        counters.failed++;
        counters.upstreamDown++;
      }
      log('check-in sweep dihentikan: upstream 500 beruntun, sisa ' + counters.upstreamDown + ' akun ditandai failed (backoff aktif)');
    }
    flushTokens();
    state.running = false;
    state.lastRun = {
      at: started, finishedAt: Date.now(), ms: Date.now() - started,
      day: day, reason: o.reason || 'manual', counters: counters
    };
    progress = null;
    save();
    log('check-in sweep selesai: ' + JSON.stringify(counters));
    return { ok: true, day: day, counters: counters, ms: Date.now() - started };
  }
  function summary() {
    const day = dayKey();
    let claimed = 0, already = 0, failed = 0;
    for (const st of Object.values(state.accounts)) {
      if (st.day !== day) continue;
      if (st.status === 'claimed') claimed++;
      else if (st.status === 'already') already++;
      else if (st.status === 'failed') failed++;
    }
    return {
      day: day, claimed: claimed, already: already, failed: failed,
      pending: pendingCount(day), running: state.running, lastRun: state.lastRun
    };
  }
  function report(limit) {
    const n = Number(limit) > 0 ? Number(limit) : 200;
    return {
      running: state.running,
      progress: progress,
      counters: state.lastRun ? state.lastRun.counters : null,
      totalRows: rows.length,
      rows: rows.slice(0, n)
    };
  }
  // Top-up satu akun: klaim check-in (+400 poin) lalu pakai ulang AKUN YANG SAMA.
  async function claimFor(email) {
    try {
      const pool = readPool() || {};
      const rec = pool[email];
      if (!rec) return { ok: false, reason: 'akun_tidak_ada' };
      const tok = await tokenFor(email, rec, null);
      if (!tok) return { ok: false, reason: 'token_gagal' };
      const stt = await signinStatus(tok);
      if (!stt.ok) return { ok: false, reason: stt.err };
      if (stt.claimedToday) return { ok: true, claimed: false, reason: 'sudah_diklaim' };
      const cl = await claimSignin(tok);
      if (cl.claimResult === 1) return { ok: true, claimed: true, points: cl.points };
      if (cl.claimResult === 2) return { ok: true, claimed: false, reason: 'sudah_diklaim' };
      return { ok: false, reason: 'claim_result=' + cl.claimResult };
    } catch (e) {
      return { ok: false, reason: String((e && e.message) || e).slice(0, 80) };
    }
  }
  return { cfg: cfg, run: run, summary: summary, report: report, status: signinStatus, claim: claimSignin, claimFor: claimFor };
}
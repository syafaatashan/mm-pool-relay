// cloud-pool.cjs - MODE CLOUD: credit pool tanpa ganti-ganti akun.
//
// FAKTA (terbukti live 2026-12-02):
//   Sesi cloud DIMILIKI akun yang membuatnya. Bukti: GET session dengan bearer
//   pool -> 200; dengan bearer akun lain -> base_resp 1406010061
//   'session ownership denied'.
//   => Semua traffic cloud memakai bearer akun pool, dan setiap sesi memakai
//      bearer akun yang MEMBUAT sesi itu.
//
// Peta sesi -> akun pemilik disimpan di cloud-pool-state.json.
//   1) Request buat sesi  -> bearer akun pool AKTIF (kredit type2 terbesar)
//      -> dicatat sebagai pendingOwner.
//   2) Request sesi/{id} -> id dikenal? pakai bearer owners[id];
//      id baru? bind ke pendingOwner (sesi dibuat barusan).
//   3) Akun pool habis -> ditandai; sesi BARU pakai akun pool berikutnya.
//   4) Identitas aplikasi (sharedUser, /v1/api/user/info) TIDAK disentuh.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const CLOUD_ORIGIN = 'https://agent.minimax.io';
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';

function md5(s) { return crypto.createHash('md5').update(String(s), 'utf8').digest('hex'); }

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJson(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  } catch (e) { /* abaikan */ }
}

const DIR = process.env.MM_ROTATE_DIR || path.join(os.homedir(), '.minimax-code-rotate');
const RANKING_FILE = path.join(DIR, 'credit-ranking.json');
const POOL_TOKENS_FILE = path.join(DIR, 'pool-tokens.json');
const POOL_STATE_FILE = path.join(DIR, 'cloud-pool-state.json');
const ACCOUNTS_FILE = process.env.MM_ROTATE_ACCOUNTS || path.join(os.homedir(), 'Desktop', '.env');
const MIN_CREDIT = Number(process.env.MM_CLOUD_MIN_CREDIT || 20);
// Jarak minimum antar verifikasi kepemilikan sesi (ms).
const VERIFY_TTL_MS = Number(process.env.MM_CLOUD_VERIFY_TTL_MS || 60000);
// Sentinel: sesi ini milik akun APLIKASI (bukan pool) -> pakai bearer app.
const APP_OWNER = '__app__';
// Akun OWNER (akun login) = identitas UI + pemilik sesi cloud.
// Tidak boleh dipilih sebagai payer (rotasi pool).
const OWNER_EMAIL = String(process.env.MM_CLOUD_OWNER_EMAIL || process.env.POOL_RELAY_OWNER_EMAIL || 'kiflyr@gmail.com').toLowerCase();

function log(m) {
  const line = new Date().toISOString() + ' [cloud-pool] ' + m;
  try { console.log(line); } catch (e) {}
  try { fs.appendFileSync(path.join(DIR, 'cloud-pool.log'), line + '\n', 'utf8'); } catch (e) {}
}

function readRanking() {
  const j = readJson(RANKING_FILE, null);
  return j && Array.isArray(j.accounts) ? j.accounts : [];
}
function readAccounts() {
  let raw = '';
  try { raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8'); } catch (e) { return []; }
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('|');
    if (i <= 0) continue;
    const email = s.slice(0, i).trim();
    const password = s.slice(i + 1).trim();
    if (email.includes('@') && password) out.push({ email, password });
  }
  return out;
}

function signHeaders(url, body, now) {
  const ts = String(Math.floor(now / 1000));
  const at = url.pathname + url.search;
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const json = body === undefined ? '' : JSON.stringify(body);
  return {
    yy: md5(enc(at) + '_' + json + '_' + md5(String(now)) + 'ooui'),
    'x-timestamp': ts,
    'x-signature': md5(ts + SALT + json),
  };
}

async function cloudCall({ token, path, method = 'GET', body, timeoutMs = 30000 }) {
  const url = new URL(CLOUD_ORIGIN + path);
  url.searchParams.set('client', 'desktop');
  const now = Date.now();
  const res = await fetch(url.toString(), {
    method,
    headers: Object.assign({
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'MiniMaxCode',
    }, signHeaders(url, body, now)),
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* bukan json */ }
  return { status: res.status, ok: res.ok, json, text };
}

function creditErrorOf(res) {
  if (!res) return null;
  if (res.status === 402 || res.status === 403) return { credit: true, text: 'HTTP ' + res.status };
  const br = res.json && res.json.base_resp;
  if (br && Number(br.status_code) !== 0) {
    const m = String(br.status_msg || '');
    return { credit: /insufficient|credit|quota|balance|exhaust/i.test(m), text: m.slice(0, 120) || ('code ' + br.status_code) };
  }
  const si = res.json && res.json.statusInfo;
  if (si && Number(si.code) !== 0) {
    const m = String(si.message || si.msg || '');
    return { credit: /insufficient|credit|quota|balance|exhaust/i.test(m), text: m.slice(0, 120) || ('code ' + si.code) };
  }
  return null;
}

function isBusy(res) {
  if (!res) return false;
  if (res.status === 503) return true;
  return /server is busy|try again|busy now/i.test(String(res.text || ''));
}

function state() {
  const s = readJson(POOL_STATE_FILE, null) || {};
  s.sessions = s.sessions || {};
  s.exhausted = s.exhausted || {};
  s.active = s.active || null;
  s.pendingOwner = s.pendingOwner || null;
  s.verifiedAt = s.verifiedAt || {};
  return s;
}
function saveState(s) { writeJson(POOL_STATE_FILE, s); }

async function poolTokenFor(email, password) {
  const tokens = readJson(POOL_TOKENS_FILE, {}) || {};
  const rec = tokens[email] || {};
  const exp = Number(rec.expiresAtMs || 0);
  if (rec.accessToken && exp - Date.now() > 5 * 60 * 1000) return rec.accessToken;
  if (rec.refreshToken) {
    try {
      const res = await fetch('https://account.minimax.io/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: rec.refreshToken, client_id: 'mcode-public', scope: 'agent.default', audience: 'agent-backend' }).toString(),
        signal: AbortSignal.timeout(20000),
      });
      const j = await res.json().catch(() => null);
      if (res.ok && j && j.access_token) {
        tokens[email] = { accessToken: j.access_token, refreshToken: j.refresh_token || rec.refreshToken, expiresAtMs: Date.now() + Number(j.expires_in || 43200) * 1000, at: Date.now() };
        writeJson(POOL_TOKENS_FILE, tokens);
        return j.access_token;
      }
    } catch (e) { /* refresh gagal -> login ulang */ }
  }
  const token = await deviceLogin(email, password);
  if (token) {
    tokens[email] = { accessToken: token.accessToken, refreshToken: token.refreshToken, expiresAtMs: token.expiresAtMs, at: Date.now() };
    writeJson(POOL_TOKENS_FILE, tokens);
  }
  return token ? token.accessToken : null;
}

// Device-flow OAuth mcode-public (klien resmi MiniMax Code).
async function deviceLogin(email, password) {
  const BASE = 'https://account.minimax.io';
  const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const PUBKEY = '-----BEGIN PUBLIC KEY-----\nMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDF5ndG2/UB4L5tbvQaNLHSoBTW\nDKbrNBuOmUIP23eCmC2ELMx3kppEikxTp5cV8NxUZl6ii+KLwKugioAXApzypHXb\ngXbq13kTKA7OCA1xtAoMdH9cltjBiFAUJlgmVjr0MuJCknhVAjWLjCVRHege+Atl\ngkUBUeGa9O+cWcPEwQIDAQAB\n-----END PUBLIC KEY-----';
  const rsaEncrypt = (pw) => crypto.publicEncrypt({ key: PUBKEY, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(pw, 'utf8')).toString('base64');
  const verifier = b64u(crypto.randomBytes(48));
  const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
  const req = async (url, opts = {}) => {
    const headers = Object.assign({ 'User-Agent': 'MiniMaxCode', Accept: 'application/json' }, opts.headers || {});
    const res = await fetch(url, Object.assign({}, opts, { headers, redirect: 'manual' }));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) {}
    return { status: res.status, json, text };
  };
  const redirect = '/oauth2/authorize?client_id=agent-minimax&redirect_uri=https%3A%2F%2Fagent.minimax.io%2Fauth%2Fcallback&response_type=code&source=agent_web';
  const devParams = (dev, uid) => new URLSearchParams({
    device_platform: 'web', biz_id: '3', app_id: '3001', version_code: '22201',
    unix: String(Date.now()), timezone_offset: '28800', lang: 'en', sys_language: 'en',
    uuid: uid, device_id: dev, os_name: 'Windows', browser_name: 'Chrome',
    device_memory: '8', cpu_core_num: '6', browser_language: 'en-US', browser_platform: 'Win32',
    screen_width: '1920', screen_height: '1080', client: 'desktop',
  }).toString();
  await req(BASE + '/unified-login?' + new URLSearchParams({ login_redirect: redirect }).toString());
  const dc = await req(BASE + '/oauth2/device/code', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: 'mcode-public', scope: 'agent.default', audience: 'agent-backend', code_challenge: challenge, code_challenge_method: 'S256' }).toString(),
  });
  if (!dc.json || !dc.json.device_code) throw new Error('device code gagal');
  const uid = crypto.randomUUID();
  const reg = await req(BASE + '/v1/api/user/device/register?' + devParams('0', uid), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uuid: uid }) });
  const dev = (reg.json && reg.json.data && reg.json.data.deviceIDStr) || '0';
  const body = { loginType: '20', email, authToken: rsaEncrypt(password), countryCode: '+86', deviceID: dev, login_redirect: redirect };
  const rawBody = JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const lg = await req(BASE + '/oauth2/login?' + devParams(dev, crypto.randomUUID()), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Referer: BASE + '/unified-login', 'x-timestamp': ts, 'x-signature': md5(ts + SALT + rawBody) },
    body: rawBody,
  });
  const code = lg.json ? (lg.json.code ?? (lg.json.statusInfo && lg.json.statusInfo.code)) : null;
  if (code !== 0 && code !== '0') throw new Error('login gagal code=' + code);
  const az = await req(BASE + '/oauth2/device/authorize?' + new URLSearchParams({ user_code: dc.json.user_code, app_id: '3001' }).toString());
  const groups = (az.json && az.json.groups) || [];
  const g = groups.find((x) => x.is_default) || groups[0] || {};
  await req(BASE + '/oauth2/device/authorize', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_code: dc.json.user_code, decision: 'approve', group_id: String(g.group_id || g.id || '') }),
  });
  const tk = await req(BASE + '/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: dc.json.device_code, client_id: 'mcode-public', code_verifier: verifier }).toString(),
  });
  if (!tk.json || !tk.json.access_token) throw new Error('token gagal');
  return { accessToken: tk.json.access_token, refreshToken: tk.json.refresh_token || '', expiresAtMs: Date.now() + Number(tk.json.expires_in || 43200) * 1000 };
}

async function creditOf(token) {
  try {
    const res = await cloudCall({ token, path: '/minimax-cloud/api/v1/credit/details' });
    const details = Array.isArray(res.json) ? res.json : ((res.json && res.json.details) || []);
    const t2 = details.filter((d) => Number(d.credit_type) === 2);
    return t2.reduce((sum, d) => sum + Number(d.remaining_amount || 0), 0);
  } catch (e) { return null; }
}

async function pickPoolAccount(s) {
  const rank = readRanking();
  const accounts = readAccounts();
  const byEmail = new Map(accounts.map((a) => [a.email, a]));
  const pool = rank.length ? rank.map((r) => r.email) : accounts.map((a) => a.email);
  for (const email of pool) {
    if (String(email || '').toLowerCase() === OWNER_EMAIL) continue;
    if (s.exhausted[email]) continue;
    const acc = byEmail.get(email);
    if (!acc) continue;
    const token = await poolTokenFor(email, acc.password);
    if (!token) continue;
    const credit = await creditOf(token);
    if (credit !== null && credit <= MIN_CREDIT) {
      s.exhausted[email] = { credit, at: Date.now() };
      saveState(s);
      log('akun ' + email.slice(0, 6) + '*** credit type2 = ' + credit + ' -> dilewati');
      continue;
    }
    return { email, token, credit };
  }
  return null;
}

async function activeAccount(s) {
  if (s.active && s.active.email && String(s.active.email).toLowerCase() !== OWNER_EMAIL && !s.exhausted[s.active.email]) {
    const acc = readAccounts().find((a) => a.email === s.active.email);
    const token = await poolTokenFor(s.active.email, (acc || {}).password);
    if (token) return { email: s.active.email, token };
  }
  const picked = await pickPoolAccount(s);
  if (!picked) return null;
  s.active = { email: picked.email, at: Date.now() };
  saveState(s);
  log('akun pool aktif = ' + picked.email.slice(0, 6) + '*** (kredit ' + picked.credit + ')');
  return picked;
}

function sessionIdOf(pathname) {
  const m = /^\/minimax-cloud\/api\/v1\/session\/([^/]+)/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : '';
}

// Hanya path yang menentukan PEMILIK sesi & tempat komputasi cloud:
//   /minimax-cloud/api/v1/agent...  (daftar agent + buat sesi)
//   /minimax-cloud/api/v1/session/... (isi & baca sesi)
// Path lain (signin, notifications, remote-control, drive) TETAP memakai akun
// aplikasi sendiri supaya notifikasi/check-in app tidak ikut pindah ke pool.
function isCloudApiPath(pathname) {
  return pathname.startsWith('/minimax-cloud/api/v1/agent') ||
    pathname.startsWith('/minimax-cloud/api/v1/session/');
}

// Apakah sesi ini DIMILIKI oleh bearer yang diberikan?
// base_resp 1406010061 = 'session ownership denied' -> bukan miliknya.
async function ownsSession(sid, token) {
  try {
    const res = await cloudCall({ token, path: '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid), timeoutMs: 15000 });
    const br = res.json && res.json.base_resp;
    if (br && Number(br.status_code) === 1406010061) return false;
    if (br && Number(br.status_code) !== 0) return false;
    return !!(res.json && res.json.session);
  } catch (e) { return false; }
}

// Cari pemilik sesi di antara akun pool (kredit terbesar lebih dulu).
// Dipakai untuk self-heal: sesi yang dibuat akun pool lain tetap bisa dilayani.
async function findPoolOwner(sid, s, maxProbe = 25) {
  const rank = readRanking();
  const accounts = readAccounts();
  const byEmail = new Map(accounts.map((a) => [a.email, a]));
  const pool = rank.length ? rank.map((r) => r.email) : accounts.map((a) => a.email);
  let probed = 0;
  for (const email of pool) {
    if (s.exhausted[email]) continue;
    const acc = byEmail.get(email);
    if (!acc) continue;
    if (s.sessions[sid] === email) continue;
    const token = await poolTokenFor(email, acc.password);
    if (!token) continue;
    probed += 1;
    if (await ownsSession(sid, token)) return { email, token };
    if (probed >= maxProbe) break;
  }
  return null;
}

// Dipakai proxy.ipc.js: bearer pool untuk traffic cloud, atau null.
async function resolveCloudAuth(urlObj, setupOptions, requestHeaders) {
  if (process.env.MM_CLOUD_POOL_MODE === '0') return null;
  if (!urlObj || urlObj.origin !== CLOUD_ORIGIN) return null;
  if (!isCloudApiPath(urlObj.pathname)) return null;
  const s = state();
  const sid = sessionIdOf(urlObj.pathname);
  if (sid) {
    // Sesi milik akun tertentu -> HARUS pakai bearer akun itu (kepemilikan!).
    let owner = s.sessions[sid];
    if (owner === APP_OWNER) return null;   // sesi milik akun app -> pakai bearer app
    if (!owner) {
      // Sesi belum pernah dilihat: cek kepemilikannya lebih dulu, supaya sesi
      // lama milik akun app TIDAK salah diarahkan ke pool (ownership denied).
      const active = await activeAccount(s);
      if (!active) return null;
      if (await ownsSession(sid, active.token)) {
        owner = active.email;
        s.sessions[sid] = owner;
        saveState(s);
        log('sesi ' + sid + ' -> milik akun pool ' + String(owner).slice(0, 6) + '***');
      } else {
        s.sessions[sid] = APP_OWNER;
        saveState(s);
        log('sesi ' + sid + ' -> milik akun app (bearer app, bukan pool)');
        return null;
      }
    }
    const acc = readAccounts().find((a) => a.email === owner);
    const token = await poolTokenFor(owner, (acc || {}).password);
    if (!token) return null;
    // Self-heal: kalau ternyata bukan milik akun pool, cari pemiliknya di pool.
    const checkedAt = Number(s.verifiedAt[sid] || 0);
    if (Date.now() - checkedAt > VERIFY_TTL_MS) {
      if (!(await ownsSession(sid, token))) {
        const found = await findPoolOwner(sid, s);
        if (!found) {
          delete s.sessions[sid];
          delete s.verifiedAt[sid];
          saveState(s);
          log('sesi ' + sid + ' -> tidak ada pemilik di pool, dilepas dari peta');
          return null;
        }
        owner = found.email;
        s.sessions[sid] = owner;
        log('sesi ' + sid + ' -> pindah ke akun pool ' + String(owner).slice(0, 6) + '***');
      }
      s.verifiedAt[sid] = Date.now();
      saveState(s);
    }
    return { accessToken: token, email: owner, sid };
  }
  // Request lain (buat sesi, daftar agent, dsb) -> JANGAN pakai akun pool aktif.
  // Sesi & identitas milik AKUN OWNER: return null -> bearer pemanggil
  // diteruskan apa adanya, dan pendingOwner = APP_OWNER.
  s.pendingOwner = APP_OWNER;
  saveState(s);
  return null;
}

module.exports = { resolveCloudAuth, activeAccount, cloudCall, creditErrorOf, creditOf, pickPoolAccount, poolTokenFor, state, saveState, isBusy, isCloudApiPath, sessionIdOf, ownsSession, CLOUD_ORIGIN };

// pool-relay.mjs - Relay web untuk agent.minimax.io memakai credit POOL.
//
// FUNGSI
//   1) Web chat (satu halaman) untuk agent MiniMax (Mavis cloud agent),
//      bisa dibuka dari HP / laptop / desktop mana pun lewat tunnel.
//   2) API kompatibel: POST /v1/messages (Anthropic) & POST /v1/chat/completions (OpenAI).
//   3) Semua request ke server MiniMax ASLI (https://agent.minimax.io) memakai
//      bearer dari POOL akun sendiri (1900+ akun, kredit terbesar lebih dulu).
//
// AUTENTIKASI
//   Semua endpoint (kecuali /health) butuh API KEY POOL yang sudah kita buat:
//     ~/.minimax-code-rotate/api-key.txt
//   Header: x-api-key: <key>  |  Authorization: Bearer <key>  |  ?key=<key>
//
// JALAN
//   node pool-relay.mjs            (port default 20260)
//   set POOL_RELAY_PORT=8080
//
// CATATAN: tidak mengubah file app.asar; murni proses terpisah.
import http from 'node:http';
import { inspectRequest, recordFindings, securitySnapshot } from './relay-security.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createActivator } from './m4-activator.mjs';
import { createRules } from './m4-rules.mjs';
import { createCreditService } from './m4-credits.mjs';
import { createCreditEngine } from './m4-credit-engine.mjs';
import { createUsageMeter } from './m4-usage-meter.mjs';
import { createCheckinService } from './checkin.mjs';
import { createRankingService } from './pool-ranking.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROTATE = path.join(HERE, '..', 'electron-rotate');
// Lokasi modul pool: default ke folder electron-rotate (mode lokal),
// atau POOL_RELAY_LIB (mode container Northflank: /app/lib).
// Satu file untuk dua tempat -> tidak ada lagi file yang tertimpa saat deploy.
const DIST = process.env.POOL_RELAY_LIB || path.join(HERE, '..', 'electron-rotate', 'dist', 'main', 'modules', 'auth', 'rotate');
const DIR = process.env.MM_ROTATE_DIR || path.join(os.homedir(), '.minimax-code-rotate');
const PORT = Number(process.env.POOL_RELAY_PORT || 20260);
const HOST = process.env.POOL_RELAY_HOST || '127.0.0.1';
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const AGENT_QUERY = '?client=desktop&device_platform=web&biz_id=3&app_id=3001&version_code=22201'
  + '&timezone_offset=28800&is_desktop=1&desktop_version=3.1.19&sys_language=en&lang=en';

// ---------- model LLM ----------
// ID model M4 diverifikasi dari upstream (bukti: logs/probe-m4-models.mjs,
// logs/probe-m4-live.mjs):
//   GET /mavis/api/v1/models?region=en&buildEnv=prod -> providers[0].config.models['MiniMax-M4']
//   GET /minimax-cloud/api/v1/config?client=web       -> models[0].model_id = 'MiniMax-M4'
// CATATAN BIAYA: M4 dibayar dari kuota M-Plan (weekly limit), BUKAN credit type2 pool.
// Akun pool biasa membalas 402 insufficient_balance untuk M4 (lihat logs/scan-m4-accounts.mjs).
const M4_MODEL = 'MiniMax-M4';
// Origin endpoint LLM. Override (POOL_RELAY_LLM_ORIGIN) dipakai untuk uji lokal
// dengan mock server; default tetap server MiniMax asli.
const LLM_ORIGIN = process.env.POOL_RELAY_LLM_ORIGIN || 'https://agent.minimax.io';
const DEFAULT_MODEL = 'MiniMax-M3.1-Flash';
const MODEL_LIST = ['MiniMax-M4', 'MiniMax-M3.1-Flash', 'MiniMax-M3'];

const imp = (rel) => import(pathToFileURL(path.join(DIST, rel)).href);
const poolMod = await imp(path.join('lib', 'local-api', 'pool.mjs'));
const authMod = await imp(path.join('lib', 'local-api', 'auth.mjs'));
const upstreamMod = await imp(path.join('lib', 'local-api', 'upstream.mjs'));
const cloudPool = await import(pathToFileURL(path.join(DIST, 'lib', 'cloud-pool.cjs')).href);
// Modul OAuth: di bundle container ada di HERE/lib, di mirror laptop ada di DIST/lib.
const oauthMod = await (async () => {
  for (const p of [path.join(HERE, 'lib', 'oauth.mjs'), path.join(DIST, 'lib', 'oauth.mjs')]) {
    try { const m = await import(pathToFileURL(p).href); if (m && m.loginWithPassword) return m; } catch (e) {}
  }
  return null;
})();
const appProxy = await import(pathToFileURL(path.join(HERE, 'app-proxy.mjs')).href);
// Lapis gerbang kredit MiniMax (mirror server-side) - semua state REAL dari ledger.
const gateMod = await import(pathToFileURL(path.join(HERE, 'm4-gate.mjs')).href);
// Ledger konversi type-2 (check-in) -> type-1 (Purchased-equivalent) milik relay.
const convertMod = await import(pathToFileURL(path.join(HERE, 'm4-convert-ledger.mjs')).href);
let gateInst = null;
function creditGate() {
  if (!gateInst) {
    gateInst = gateMod.createGate({
      dir: DIR,
      log: (m) => log('gate: ' + m),
      mask: (s) => mask(s),
      rules: rules,
    });
  }
  return gateInst;
}
// Batch upstream read-through ke akun seed (baris ASLI MiniMax, expire_at_ms asli).
async function seedBatches(ct) {
  const seed = await m4Seed();
  if (!seed || !seed.accessToken) return [];
  try {
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/credit/details?credit_type=' + ct + '&page_size=100', {
      headers: { Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' },
    });
    const j = await r.json().catch(() => null);
    return (j && Array.isArray(j.details)) ? j.details : [];
  } catch (e) { return []; }
}

// API key klien relay. Bawaan: api-key.txt di state dir.
// Override env dipakai untuk instance uji (mis. devtest) tanpa menyentuh key asli.
const API_KEY = process.env.POOL_RELAY_API_KEY || authMod.readApiKey(DIR) || '';

// ---------- MODE TERBUKA (keputusan owner 2026-12-11 20:38) ----------
// Owner memutuskan relay TERBUKA PENUH: tanpa API key, tanpa rate limit,
// tanpa kuota harian. Env POOL_RELAY_OPEN=1 mengaktifkan mode ini.
// RISIKO (dicatat, bukan diubah): endpoint publik membiayai 1.900 akun owner,
// jadi penyalahunaan pihak ketiga dan flagging akun adalah kemungkinan nyata.
// Mode tertutup tetap tersedia: POOL_RELAY_OPEN=0 -> gate API key WAJIB.
const OPEN_ACCESS = String(process.env.POOL_RELAY_OPEN || '') === '1';
const AUTH_REQUIRED = !OPEN_ACCESS;

// ---------- TOKEN ADMIN: KUNCI ENDPOINT KENDALI ----------
// Keputusan Bunny (2026-12-11 20:57): open access TETAP untuk endpoint LLM dan
// status, TAPI endpoint kendali identitas owner + kredit relay harus terkunci.
// Alasannya: /owner/credential dan /owner/device/* = jalur takeover identitas
// owner; /m4/seed dan /relay/credits/* = menyuntik / mentransfer kredit.
// Ini BUKAN "akses pool terbuka", jadi dipisah dari gate trafik.
// Token disimpan di volume persisten relay-state (/app/state/admin-token),
// diisi runtime dari runtimeFile /etc/mm/admin-token.gz lewat state-seed.mjs.
// NILAI TOKEN TIDAK PERNAH DICETAK: yang boleh direkam hanya panjang +
// fingerprint 8 hex.
const ADMIN_TOKEN_FILE = path.join(DIR, 'admin-token');
function readAdminToken() {
  try { return String(fs.readFileSync(ADMIN_TOKEN_FILE, 'utf8')).trim(); } catch (e) { return ''; }
}
const ADMIN_TOKEN = readAdminToken();
const ADMIN_FP8 = ADMIN_TOKEN ? crypto.createHash('sha256').update(ADMIN_TOKEN).digest('hex').slice(0, 8) : '';

// Path yang WAJIB punya token admin.
// Minimum (keputusan Bunny): /owner/credential, /owner/device/*, /m4/seed,
// /relay/credits/*.
// Tambahan (alasan di laporan): endpoint kendali lain yang bisa mengubah
// identitas / kredit / posture keamanan relay juga dikunci, supaya tidak ada
// jalan samping yang melewati daftar minimum.
const ADMIN_EXACT = new Set([
  '/owner/status',           // status kredensial owner -> hanya admin
  '/owner/credential',       // pasang kredensial owner -> takeover identitas
  '/m4/seed',                // suntik akun M-Plan ke relay
  '/m4/verify',              // verifikasi + pin akun M-Plan
  '/m4/fleet',               // rotasi fleet M-Plan
  '/m4/budget',              // batas/budget kredit relay
  '/m4/convert/owner',       // pledge kredit type-2 -> type-1
  '/pool/ranking/refresh',   // paksa pindai 1.900 akun (memakai kuota)
  '/relay/credits',          // ledger kredit pool
  '/relay/credits/scan',     // pindai + pledge kredit
  '/relay/credits/convert',  // konversi type-2 -> type-1
  '/relay/checkin/run',      // jalankan check-in atas nama akun owner
  '/relay/convert',          // konversi kredit
  '/relay/mint-main',        // buat sesi utama owner
  '/relay/security',         // ubah posture keamanan relay
  '/relay/gate',             // ubah mode gate relay
  '/relay/api-mode',         // ubah mode API relay
]);
const ADMIN_PREFIX = ['/owner/device/', '/relay/credits/', '/m4/usage/', '/m4/rules'];
function isAdminPath(p) {
  const s = String(p || '');
  if (ADMIN_EXACT.has(s)) return true;
  for (const pre of ADMIN_PREFIX) if (s.startsWith(pre)) return true;
  return false;
}
// Fail-closed: kalau token tidak terpasang, endpoint kendali TUTUP untuk semua.
function adminOk(req) {
  if (!ADMIN_TOKEN) return false;
  const h = (req && req.headers) || {};
  const cands = [];
  if (h['x-relay-admin']) cands.push(String(h['x-relay-admin']));
  const auth = String(h.authorization || '');
  if (/^bearer\s+/i.test(auth)) cands.push(auth.replace(/^bearer\s+/i, '').trim());
  for (const c of cands) {
    const a = Buffer.from(String(c));
    const b = Buffer.from(ADMIN_TOKEN);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

// ---------- Sesi browser (cookie httpOnly) ----------
// Alasannya: shell app asli (/ -> agent.minimax.io) dimuat browser, jadi butuh
// kredensial. Supaya tidak jadi OPEN PROXY, shell hanya dilepas kalau pengunjung
// punya API key (header/Authorization/?key=) atau cookie sesi yang ditandatangani.
const PUBLIC_PATHS = new Set(['/health', '/chat', '/chat/', '/index.html', '/favicon.ico']);
const SESSION_COOKIE = 'mm_pool_sid';
const SESSION_TTL = 7 * 86400;
function sessionSecret() {
  return crypto.createHash('sha256').update('mm-pool-sid|' + (API_KEY || 'no-key')).digest('hex');
}
function sessionToken(ttlSec) {
  const exp = String(Math.floor(Date.now() / 1000) + (ttlSec || SESSION_TTL));
  const sig = crypto.createHmac('sha256', sessionSecret()).update(exp).digest('hex');
  return exp + '.' + sig;
}
function sessionCookie() {
  // Flag Secure: cookie hanya dikirim lewat HTTPS (anti pencurian cookie via HTTP/downgrade).
  // Untuk pengembangan lokal lewat HTTP, set POOL_RELAY_COOKIE_SECURE=0.
  const secure = process.env.POOL_RELAY_COOKIE_SECURE === '0' ? '' : '; Secure';
  return SESSION_COOKIE + '=' + sessionToken() + '; Path=/; HttpOnly; SameSite=Lax' + secure + '; Max-Age=' + SESSION_TTL;
}
function validSession(tok) {
  if (!tok || !API_KEY) return false;
  const parts = String(tok).split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const want = crypto.createHmac('sha256', sessionSecret()).update(parts[0]).digest('hex');
  const a = Buffer.from(want); const b = Buffer.from(parts[1]);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function sessionFromReq(req) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const kv = part.trim().split('=');
    if (kv[0] === SESSION_COOKIE) return decodeURIComponent(kv.slice(1).join('=') || '');
  }
  return '';
}
function issueSession(res) {
  try { res.setHeader('set-cookie', sessionCookie()); } catch (e) {}
}

// ---------- Rate limit per-IP (mencegah pengurasan kredit pool) ----------
// Dua bucket:
//  - 'api'    : request yang menyentuh upstream / memakai kuota (POST/PUT/DELETE,
//               /v1/*, /m4/*, /api/agent/*, /minimax-cloud/*, /mavis/*, /v1/api/*, /matrix/*)
//               -> ketat, karena inilah yang menguras kredit.
//  - 'static' : GET shell app, chunk JS/CSS, gambar -> longgar, karena browser app
//               memuat puluhan chunk per halaman.
// OPTIONS (preflight CORS) tidak dihitung sama sekali.
const RATE = new Map();
const RATE_API = Number(process.env.POOL_RELAY_RATE_API || 600);      // POST/PUT/DELETE (pakai kuota) - ketat
const RATE_POLL = Number(process.env.POOL_RELAY_RATE_POLL || 1500);   // GET API app (polling) - longgar
const RATE_STATIC = Number(process.env.POOL_RELAY_RATE_STATIC || 3000); // aset statis - longgar
const UPSTREAM_RE = /^(\/v1\/|\/m4\/|\/api\/agent\/|\/minimax-cloud\/|\/mavis\/|\/matrix\/|\/v1\/api\/)/;
// IP klien ASAP. WAJIB: semua request lewat named tunnel punya remoteAddress yang
// SAMA (loopback/edge Cloudflare) -> kalau di-key pakai socket, semua pengguna
//MUAT 1 BUCKET dan app shell yang polling ~110 req/menit bikin 429 -> React crash.
function clientIp(req) {
  const h = (req && req.headers) || {};
  const cf = h['cf-connecting-ip'];
  if (cf) return String(cf);
  const xff = h['x-forwarded-for'];
  if (xff) return String(String(xff).split(',')[0]).trim();
  const real = h['x-real-ip'];
  if (real) return String(real);
  return String((req.socket && req.socket.remoteAddress) || 'unknown');
}
// Path yang BENAR-BENAR memakai kuota (LLM/turn) -> bucket ketat.
const QUOTA_RE = /^(\/v1\/messages$|\/v1\/chat\/completions$|\/m4\/messages$|\/m4\/chat\/completions$|\/api\/agent\/turn$|\/api\/agent\/session$)/;
function rateBucket(req, p) {
  const m = String(req.method || 'GET').toUpperCase();
  if (m === 'OPTIONS') return null;
  // Hanya pemanggil kuota yang masuk bucket ketat.
  if (QUOTA_RE.test(p)) return 'api';
  // Sisanya (GET/POST app-surface: renewal, config, agent/get, notifications, ...)
  // = polling app -> bucket longgar. App shell request ~110/menit saat start;
  // kalau ikut bucket ketat -> 429 -> app render objek error -> React crash.
  return UPSTREAM_RE.test(p) ? 'poll' : 'static';
}
function rateLimited(req, p) {
  // Mode terbuka (keputusan owner): tanpa rate limit.
  if (OPEN_ACCESS) return false;
  const bucket = rateBucket(req, p);
  if (!bucket) return false;
  const ip = clientIp(req);
  const now = Date.now();
  let rec = RATE.get(ip);
  if (!rec || now > rec.reset) { rec = { api: 0, poll: 0, static: 0, reset: now + 60000 }; RATE.set(ip, rec); }
  rec[bucket]++;
  const lim = bucket === 'api' ? RATE_API : (bucket === 'poll' ? RATE_POLL : RATE_STATIC);
  if (rec[bucket] > lim) {
    log('429 rate limit ip=' + ip + ' bucket=' + bucket + ' ' + rec[bucket] + '/' + lim + ' ' + p);
    return true;
  }
  return false;
}
const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const log = (m) => console.log(new Date().toISOString() + ' [pool-relay] ' + m);
const mask = (e) => String(e || '').slice(0, 6) + '***';

function signHeaders(pathWithQuery, bodyText) {
  const ts = String(Math.floor(Date.now() / 1000));
  const ms = String(Date.now());
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return {
    'x-timestamp': ts,
    'x-signature': md5(ts + SALT + (bodyText || '')),
    'yy': md5(enc(pathWithQuery) + '_' + (bodyText || '') + '_' + md5(ms) + 'ooui'),
    unix: ms,
  };
}

// ---------- pool ----------
const failedPool = new Set();
const usedPool = new Set();          // akun yang sudah dipakai jalur API (mode rotasi)
// Akun yang balas 401 (token dicabut/mati) - dikeluarkan dari rotasi sementara.
const badAccounts = new Map();     // email -> waktu
const BAD_TTL_MS = Number(process.env.POOL_RELAY_BAD_ACCOUNT_TTL_MS || 20 * 60 * 1000);
function markBadAccount(email) {
  if (email) badAccounts.set(email, Date.now());
}
function badList() {
  const now = Date.now();
  for (const [e, t] of badAccounts) if (now - t > BAD_TTL_MS) badAccounts.delete(e);
  return [...badAccounts.keys()];
}
// Error paling informatif: 400/402 (level request/dana) lebih berguna dari 401/403 (level akun).
function betterError(oldErr, newErr) {
  if (!oldErr) return newErr;
  const accLevel = (s) => s === 401 || s === 403;
  return (accLevel(oldErr.status) && !accLevel(newErr.status)) ? newErr : oldErr;
}
const API_ROTATE = String(process.env.POOL_RELAY_ROTATE || '1') !== '0';
function pinnedAppEmail() {
  try { return JSON.parse(fs.readFileSync(path.join(DIR, 'app-proxy-account.json'), 'utf8')).email || null; }
  catch (e) { return null; }
}
// ---------- LOGIN OWNER: DEVICE-FLOW (persetujuan di browser) ----------
// Owner membuka verification URI di browser, login sebagai akun owner relay,
// lalu menyetujui di halaman resmi MiniMax. Password owner TIDAK PERNAH
// menyentuh relay, tidak masuk log, tidak masuk repo.
const ownerB64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let ownerDeviceFlow = null;
async function ownerDeviceStart() {
  const verifier = ownerB64u(crypto.randomBytes(64));
  const challenge = ownerB64u(crypto.createHash('sha256').update(verifier).digest());
  let r = null;
  try {
    r = await fetch('https://account.minimax.io/oauth2/device/code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.77' },
      body: new URLSearchParams({ client_id: 'mcode-public', scope: 'agent.default', audience: 'agent-backend', code_challenge: challenge, code_challenge_method: 'S256' }).toString(),
      signal: AbortSignal.timeout(25000)
    });
  } catch (e) { return { ok: false, error: 'device code gagal: ' + String((e && e.message) || e).slice(0, 60) }; }
  const j = await r.json().catch(() => null);
  if (!j || !j.device_code) return { ok: false, error: 'device_code gagal: HTTP ' + r.status };
  ownerDeviceFlow = { deviceCode: j.device_code, userCode: j.user_code, verifier: verifier, at: Date.now() };
  return {
    ok: true,
    userCode: j.user_code,
    verificationUri: j.verification_uri || 'https://account.minimax.io/oauth-authorize',
    verificationUriComplete: j.verification_uri_complete || ('https://account.minimax.io/oauth-authorize?user_code=' + encodeURIComponent(j.user_code)),
    expiresIn: Number(j.expires_in || 300),
    hint: 'Buka verificationUriComplete di browser, login sebagai akun owner relay, lalu setujui. Setelah itu panggil POST /owner/device/poll.'
  };
}
async function ownerDevicePoll() {
  if (!ownerDeviceFlow) return { ok: false, error: 'belum ada device flow aktif' };
  let r = null;
  try {
    r = await fetch('https://account.minimax.io/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.77' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: ownerDeviceFlow.deviceCode, client_id: 'mcode-public', code_verifier: ownerDeviceFlow.verifier }).toString(),
      signal: AbortSignal.timeout(25000)
    });
  } catch (e) { return { ok: false, pending: true, error: 'poll gagal: ' + String((e && e.message) || e).slice(0, 60) }; }
  const j = await r.json().catch(() => null);
  if (!j || !j.access_token) {
    return { ok: false, pending: true, error: String((j && (j.error_description || j.error)) || ('HTTP ' + r.status)).slice(0, 120) };
  }
  const rec = {
    email: OWNER_EMAIL,
    accessToken: j.access_token,
    refreshToken: j.refresh_token || '',
    expiresAtMs: Date.now() + Number(j.expires_in || 43200) * 1000,
    at: Date.now()
  };
  try { fs.writeFileSync(OWNER_CRED_FILE, JSON.stringify(rec, null, 2), 'utf8'); } catch (e) {}
  ownerCredFile = rec;
  appCredCache = null;
  ownerDeviceFlow = null;
  log('kredensial owner dipasang lewat device-flow (akun ' + mask(rec.email) + ')');
  return { ok: true, ownerEmail: mask(rec.email), ownerPinned: true, expiresAtMs: rec.expiresAtMs, hasRefresh: !!rec.refreshToken };
}
// ---------- AKUN OWNER (dipin) ----------
// Owner = akun login (identitas UI + pemilik sesi cloud). TIDAK pernah dirotasi
// dan TIDAK pernah jadi payer. Sumber utama: owner-cred.json (runtimeFile).
const OWNER_EMAIL = String(process.env.POOL_RELAY_OWNER_EMAIL || 'kiflyr@gmail.com').toLowerCase();
const OWNER_CRED_FILE = path.join(DIR, 'owner-cred.json');
let ownerCredFile = null;
try { ownerCredFile = JSON.parse(fs.readFileSync(OWNER_CRED_FILE, 'utf8')); } catch (e) {}
let ownerRefreshPromise = null;
function ownerEmailOf() {
  return String((ownerCredFile && ownerCredFile.email) || OWNER_EMAIL);
}
// ---------- KREDENSIAL AKUN OWNER (akun utama relay) ----------
// Akun OWNER = akun LOGIN relay. Dipakai untuk:
//   - identitas UI, - kepemilikan sesi cloud utama, - sesi utama relay.
// TIDAK PERNAH jadi payer: rotasi LLM selalu lewat poolMod.poolCredential()
// dengan exclude OWNER_EMAIL, dan poolUpstream() punya pengaman tambahan.
// Kredensial disimpan di STATE VOLUME (/app/state/owner-cred.json).
// Refresh token MiniMax itu SINGLE-USE -> hasil refresh ditulis balik ke file.
async function ownerAccountCred() {
  if (!ownerCredFile || !ownerCredFile.accessToken) return null;
  const exp = Number(ownerCredFile.expiresAtMs || 0);
  const oe = ownerEmailOf();
  if (!exp || exp - 120000 > Date.now()) return { email: oe, token: ownerCredFile.accessToken };
  // Kedaluwarsa -> refresh sekali (shared promise, tidak ada refresh paralel).
  if (ownerRefreshPromise) {
    const c0 = await ownerRefreshPromise.catch(() => null);
    return c0 && c0.accessToken ? { email: oe, token: c0.accessToken } : null;
  }
  ownerRefreshPromise = (async () => {
    try {
      if (!ownerCredFile.refreshToken) {
        if (!global.__ownerWarnAt || Date.now() - global.__ownerWarnAt > 600000) {
          global.__ownerWarnAt = Date.now();
          log('kredensial owner kedaluwarsa dan tidak punya refresh token -> perlu login ulang owner (POST /owner/device/start)');
        }
        return null;
      }
      const om = await import('./lib/oauth.mjs');
      const c = await om.refreshAccessToken(ownerCredFile.refreshToken);
      ownerCredFile = { email: oe, accessToken: c.accessToken, refreshToken: c.refreshToken || ownerCredFile.refreshToken, expiresAtMs: c.expiresAtMs, at: Date.now() };
      try { fs.writeFileSync(OWNER_CRED_FILE, JSON.stringify(ownerCredFile, null, 2), 'utf8'); } catch (e) {}
      appCredCache = null;
      log('token owner di-refresh (tulis balik ke state volume)');
      return ownerCredFile;
    } catch (e) { log('token owner gagal di-refresh: ' + String((e && e.message) || e).slice(0, 60)); return null; }
  })();
  const c = await ownerRefreshPromise.catch(() => null);
  ownerRefreshPromise = null;
  return c && c.accessToken ? { email: oe, token: c.accessToken } : null;
}
// Migrasi 1x: peta owner lama menunjuk akun pool -> dibuang, supaya
// mainOwnsSession() menentukan ulang dari fakta upstream (owner tetap).
function migrateOwnerMaps() {
  try {
    const pf = path.join(DIR, 'app-session-owners.json');
    const pj = JSON.parse(fs.readFileSync(pf, 'utf8')) || {};
    let n = 0;
    for (const k of Object.keys(pj)) {
      const v = String(pj[k] || '');
      if (v && v !== OWNER_EMAIL && v !== '__app__') { delete pj[k]; n++; }
    }
    if (n) { fs.writeFileSync(pf, JSON.stringify(pj, null, 2), 'utf8'); log('migrasi peta owner: ' + n + ' entri pool dibuang'); }
  } catch (e) {}
  try {
    const cf = path.join(DIR, 'cloud-pool-state.json');
    const cj = JSON.parse(fs.readFileSync(cf, 'utf8')) || {};
    let m = 0;
    if (cj.sessions) {
      for (const k of Object.keys(cj.sessions)) {
        const v = String(cj.sessions[k] || '');
        if (v && v !== OWNER_EMAIL && v !== '__app__') { delete cj.sessions[k]; m++; }
      }
    }
    if (m) { fs.writeFileSync(cf, JSON.stringify(cj, null, 2), 'utf8'); log('migrasi peta sesi cloud: ' + m + ' entri pool dibuang'); }
  } catch (e) {}
}
migrateOwnerMaps();
const MIN_CREDIT = Number(process.env.POOL_RELAY_MIN_CREDIT || 20);
// ---------- PETA SESI CLOUD (session_id -> akun pemilik) ----------
// File dibuat kalau belum ada. Sebelumnya readFileSync tanpa try/catch ->
// ENOENT -> HTTP 500 setiap kali sesi dibuat di container yang belum pernah
// punya sesi (bug laten yang baru muncul setelah jalur owner aktif).
function loadSessionState() {
  const f = path.join(DIR, 'cloud-pool-state.json');
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (j && typeof j === 'object') { j.sessions = j.sessions || {}; return j; }
  } catch (e) { /* belum ada / rusak -> buat baru */ }
  return { sessions: {} };
}
function saveSessionState(st) {
  const f = path.join(DIR, 'cloud-pool-state.json');
  try { fs.writeFileSync(f, JSON.stringify(st, null, 2), 'utf8'); }
  catch (e) { log('WARN simpan state sesi gagal: ' + String((e && e.message) || e).slice(0, 60)); }
}
let prefetched = null;        // kredensial akun berikutnya (sudah di-token-kan)
let prefetchBusy = false;
async function prefetchNext() {
  const exclude = [...failedPool, ...usedPool, ...badList()];
  const pinned = pinnedAppEmail();
  if (pinned) exclude.push(pinned);
  exclude.push(OWNER_EMAIL); // owner tidak pernah jadi payer
  try {
    const p = await poolMod.poolCredential(DIR, { exclude, minCredit: MIN_CREDIT, log: (m) => log(m) });
    if (p) prefetched = p;
  } catch (e) { /* diamkan */ }
}
function startPrefetch() {
  if (prefetchBusy) return;
  prefetchBusy = true;
  prefetchNext().finally(() => { prefetchBusy = false; });
}
async function poolCred(opts) {
  const rotate = opts && opts.rotate !== undefined ? !!opts.rotate : API_ROTATE;
  if (rotate) {
    // Akun berikutnya sudah di-login di background -> request ini cepat.
    if (!prefetched) await prefetchNext();
    if (!prefetched && usedPool.size) { usedPool.clear(); await prefetchNext(); }
    if (!prefetched) {
      const p0 = await poolMod.poolCredential(DIR, { exclude: [...failedPool, ...usedPool, ...badList(), OWNER_EMAIL], minCredit: MIN_CREDIT, log: (m) => log(m) });
      if (!p0) throw new Error('tidak ada akun pool dengan kredit cukup');
      return p0;
    }
    const p = prefetched; prefetched = null;
    usedPool.add(p.email);
    startPrefetch();
    return p;
  }
  const exclude = [...failedPool, ...badList()];
  // Akun milik app-proxy tidak boleh dipakai jalur API (hindari dobel pengurangan kredit).
  const pinned = pinnedAppEmail();
  if (pinned) exclude.push(pinned);
  exclude.push(OWNER_EMAIL); // owner tidak pernah jadi payer
  const p = await poolMod.poolCredential(DIR, { exclude, minCredit: MIN_CREDIT, log: (m) => log(m) });
  if (!p) throw new Error('tidak ada akun pool dengan kredit cukup');
  return p;
}
// Peta sesi app-proxy: session id -> akun pool pemilik.
// Dipakai supaya task lama milik akun A tetap jalan di akun A walau
// akun default (untuk task baru) sudah rotates ke akun B.
const APP_SESS_FILE = path.join(DIR, 'app-proxy-sessions.json');
let appSessions = {};
try { appSessions = JSON.parse(fs.readFileSync(APP_SESS_FILE, 'utf8')) || {}; } catch (e) { appSessions = {}; }
function saveAppSessions() {
  try { fs.writeFileSync(APP_SESS_FILE, JSON.stringify(appSessions), 'utf8'); } catch (e) {}
}
// ---------- FALLBACK: TURN DILAYANI RELAY, DIBAYAR KREDIT POOL ----------
// Sesi tetap milik akun cookies user (tidak dipindah). Tapi kalau kredit type-2
// akun utama habis, cloud runner MiniMax balas 50110 -> chat mati.
// Fallback: relay menjalankan turnnya sendiri lewat LLM pool (api key terpadu),
// konteks diambil dari sesi milik akun utama.
const RELAY_STORE_FILE = path.join(DIR, 'app-relay-store.json');
let relayStore = {};
try { relayStore = JSON.parse(fs.readFileSync(RELAY_STORE_FILE, 'utf8')) || {}; } catch (e) { relayStore = {}; }
function saveRelayStore() { try { fs.writeFileSync(RELAY_STORE_FILE, JSON.stringify(relayStore), 'utf8'); } catch (e) {} }
function relayStoreAdd(sid, role, content) {
  const k = String(sid);
  const arr = relayStore[k] || (relayStore[k] = []);
  arr.push({ role: role, content: String(content || '').slice(0, 60000), ts: Date.now() });
  while (arr.length > 40) arr.shift();
  saveRelayStore();
}
function relayStoreGet(sid) { return relayStore[String(sid)] || []; }
// ---------- STATE MILIK RELAY (pemilik sesi + snapshot history) ----------
// FAKTA (terbukti live 2026-12-13): upstream MEMILIKI sesi cloud pada akun yang
// membuatnya. Akun lain -> 1406010061 'session ownership denied' (GET: HTTP 200
// + base_resp.status_code=1406010061; POST turn: HTTP 403). Karena itu relay
// harus ingat sendiri:
//  (a) sesi mana milik akun owner / milik akun pool mana,
//  (b) snapshot history sesi -> percakapan tetap nyambung walau kredensial
//      owner kedaluwarsa (ownerTokenValid=false -> mainOwns selalu false).
const RELAY_OWNED_FILE = path.join(DIR, 'relay-owned-sessions.json');
let relayOwnedSessions = {};
try { relayOwnedSessions = JSON.parse(fs.readFileSync(RELAY_OWNED_FILE, 'utf8')) || {}; } catch (e) { relayOwnedSessions = {}; }
function saveRelayOwnedSessions() { try { fs.writeFileSync(RELAY_OWNED_FILE, JSON.stringify(relayOwnedSessions)); } catch (e) {} }
function markRelayOwnedSession(sid, who) {
  const k = String(sid || '');
  if (!k) return;
  const v = String(who || 'owner');
  if (relayOwnedSessions[k] === v) return;
  relayOwnedSessions[k] = v;
  saveRelayOwnedSessions();
}
function relayOwnedSession(sid) {
  const k = String(sid || '');
  if (!k) return false;
  if (relayOwnedSessions[k]) return true;
  if ((relayStore[k] || []).length) return true;
  return false;
}
const RELAY_HIST_FILE = path.join(DIR, 'app-relay-history.json');
let relayHistory = {};
try { relayHistory = JSON.parse(fs.readFileSync(RELAY_HIST_FILE, 'utf8')) || {}; } catch (e) { relayHistory = {}; }
function saveRelayHistory() { try { fs.writeFileSync(RELAY_HIST_FILE, JSON.stringify(relayHistory)); } catch (e) {} }
function snapshotHistory(sid, lines) {
  const k = String(sid || '');
  if (!k || !lines || !lines.length) return;
  const arr = relayHistory[k] || (relayHistory[k] = []);
  for (const l of lines) arr.push({ role: l.role, content: String(l.content || '').slice(0, 60000), ts: Date.now() });
  while (arr.length > 60) arr.shift();
  saveRelayHistory();
}
function historySnapshot(sid) { return relayHistory[String(sid || '')] || []; }
// Cari akun yang MEMILIKI sesi sid lewat probe GET (tanpa kredit).
// Kalau tidak ada akun pool yang memiliki sesi itu -> sesi milik akun luar pool
// (umumnya akun owner) dan TIDAK BOLEH ditagih ke akun pool mana pun
// (upstream pasti balas 1406010061).
async function claimSessionOwner(sid) {
  const key = String(sid || '');
  if (!key) return null;
  const mapped = appSessions[key] || sessionOwners[key];
  if (mapped) {
    const rec = tokenRaw(mapped);
    if (rec) { markRelayOwnedSession(key, mapped); return rec; }
  }
  const n = Number(process.env.POOL_RELAY_CLAIM_PROBE || 8);
  const tokens = poolTokens() || {};
  const list = [];
  for (const email of Object.keys(tokens)) {
    if (String(email).toLowerCase() === OWNER_EMAIL) continue; // owner bukan payer
    const rec = tokens[email];
    if (!rec || !rec.accessToken) continue;
    list.push({ email: String(email), token: rec.accessToken });
    if (list.length >= n) break;
  }
  for (const c of list) {
    try {
      const r = await cloudGet(c.token, '/minimax-cloud/api/v1/session/' + encodeURIComponent(key) + '?client=desktop');
      const br = (r && r.json && r.json.base_resp) || {};
      const code = Number(br.status_code || 0);
      if (code === 0 && r && r.json && r.json.session) {
        markRelayOwnedSession(key, c.email);
        try { recordSession(key, c.email); } catch (e) {}
        return { email: c.email, token: c.token };
      }
    } catch (e) {}
  }
  markRelayOwnedSession(key, 'foreign');
  return null;
}
// ---------- UPLOAD LAMPIRAN (file/gambar) ----------
// Alur terbukti 2026-12-12:
//  1) SPA POST /minimax-cloud/api/v1/uploads/prepare -> upstream balas
//     object_key + upload_instruction (POST multipart ke storage OSS).
//  2) object_key terikat user-id akun PEMANGGIL (x-oss-meta-mxa-user-id).
//     Kalau diunggah lewat akun pool, turn milik akun owner tidak bisa
//     membacanya -> "file tidak ditemukan".
//  3) JADI alamat upload diarahkan ke relay: relay meneruskan multipart apa
//     adanya ke storage (signature policy tetap sah) dan MENYIMPAN byte file.
//     Byte inilah yang di-inline ke lane LLM pool, karena lane LLM mengabaikan
//     field 'attachments' (terbukti 2026-12-12: model bilang file tak tersedia).
const UPLOAD_TTL_MS = Number(process.env.POOL_RELAY_UPLOAD_TTL_MS || 1800000);
// Container Northflank hanya 256 MB RAM -> cache byte lampiran WAJIB dibatasi
// TOTAL, bukan hanya per-file (tiap file besar = beberapa MB di Buffer + base64).
const UPLOAD_MAX_BYTES = Number(process.env.POOL_RELAY_UPLOAD_MAX_BYTES || 8 * 1024 * 1024);
const UPLOAD_TOTAL_MAX = Number(process.env.POOL_RELAY_UPLOAD_TOTAL_MAX || 24 * 1024 * 1024);
const UPLOAD_JOBS = new Map();   // upId -> { ossUrl, objectKey, at }
const UPLOAD_FILES = new Map();  // objectKey -> { bytes, mime, name, at }
function uploadPrune() {
  const now = Date.now();
  for (const [k, v] of UPLOAD_JOBS) if (now - v.at > UPLOAD_TTL_MS) UPLOAD_JOBS.delete(k);
  for (const [k, v] of UPLOAD_FILES) if (now - v.at > UPLOAD_TTL_MS) UPLOAD_FILES.delete(k);
  // Buang byte terlama sampai total di bawah batas (RAM container terbatas).
  let total = 0;
  for (const v of UPLOAD_FILES.values()) total += (v.bytes ? v.bytes.length : 0);
  while (total > UPLOAD_TOTAL_MAX && UPLOAD_FILES.size) {
    const oldest = UPLOAD_FILES.keys().next().value;
    const rec = UPLOAD_FILES.get(oldest);
    UPLOAD_FILES.delete(oldest);
    total -= (rec && rec.bytes ? rec.bytes.length : 0);
    log('cache lampiran penuh: buang file terlama (nama disamarkan)');
  }
}
function registerUpload(upId, info) {
  uploadPrune();
  const id = String(upId || '');
  const key = String((info && info.objectKey) || '');
  if (!id || !key) return;
  UPLOAD_JOBS.set(id, { ossUrl: String((info && info.ossUrl) || ''), objectKey: key, at: Date.now() });
}
// Parser multipart minimal: ambil part bernama "file" (bytes + tipe + nama).
function parseMultipartFile(buf, ctype) {
  try {
    const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(ctype || ''));
    if (!m) return null;
    const boundary = Buffer.from('--' + String(m[1] || m[2]).trim());
    let idx = buf.indexOf(boundary);
    while (idx !== -1) {
      const start = idx + boundary.length;
      if (buf.slice(start, start + 2).toString('latin1') === '--') break;
      const headerEnd = buf.indexOf('\r\n\r\n', start);
      if (headerEnd === -1) break;
      const headers = buf.slice(start, headerEnd).toString('utf8');
      const next = buf.indexOf(boundary, headerEnd);
      if (next === -1) break;
      let bodyEnd = next;
      if (buf.slice(bodyEnd - 2, bodyEnd).toString('latin1') === '\r\n') bodyEnd -= 2;
      const nm = /name="([^"]*)"/i.exec(headers);
      const fn = /filename="([^"]*)"/i.exec(headers);
      const ct = /content-type:\s*([^\r\n;]+)/i.exec(headers);
      if (fn && nm && nm[1] === 'file') {
        return { bytes: buf.slice(headerEnd + 4, bodyEnd), mime: ct ? ct[1].trim() : 'application/octet-stream', name: fn[1] };
      }
      idx = next;
    }
  } catch (e) {}
  return null;
}
// Susun content LLM dari prompt + lampiran:
//  gambar  -> image block base64 (terbukti vision bekerja di lane pool)
//  text/*  -> teks inline
//  pdf     -> document block base64
//  lain    -> hanya catatan metadata (tidak dikarang isinya)
function buildLlmContent(prompt, atts) {
  const blocks = [];
  const notes = [];
  for (const a of (atts || [])) {
    const rec = UPLOAD_FILES.get(String((a && a.objectKey) || ''));
    const nm = String((a && a.fileName) || 'lampiran');
    if (!rec) {
      notes.push('- ' + nm + ': byte tidak tersimpan di relay, ISI TIDAK bisa dibaca. Sampaikan limitation ini ke user, jangan mengarang isi file.');
      continue;
    }
    const mt = String(rec.mime || (a && a.mimeType) || '');
    if (/^image\//i.test(mt)) {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: mt, data: rec.bytes.toString('base64') } });
      notes.push('- ' + (rec.name || nm) + ' (' + mt + ', ' + rec.bytes.length + ' byte): dilampirkan sebagai gambar.');
    } else if (/^(text\/)/i.test(mt) || /^application\/(json|xml|csv|x-yaml|yaml|javascript|sql)$/i.test(mt)) {
      blocks.push({ type: 'text', text: 'Isi file "' + (rec.name || nm) + '":\n' + rec.bytes.toString('utf8').slice(0, 200000) });
    } else if (/^application\/pdf$/i.test(mt)) {
      blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: rec.bytes.toString('base64') } });
      notes.push('- ' + (rec.name || nm) + ' (application/pdf, ' + rec.bytes.length + ' byte): dilampirkan sebagai dokumen.');
    } else {
      notes.push('- ' + (rec.name || nm) + ' (' + (mt || 'tipe tidak dikenal') + ', ' + rec.bytes.length + ' byte): tipe ini tidak bisa dibaca model, JANGAN mengarang isinya.');
    }
  }
  const head = notes.length ? prompt + '\n\nLampiran dari pengguna:\n' + notes.join('\n') : prompt;
  return [{ type: 'text', text: head }].concat(blocks);
}
let mainCreditCache = { at: 0, rem: -1 };
async function mainCreditRemaining() {
  if (Date.now() - mainCreditCache.at < 60000) return mainCreditCache.rem;
  const uc = await userCredFresh();
  if (!uc) { mainCreditCache = { at: Date.now(), rem: 0 }; return 0; }
  try {
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/credit/details?client=web&page_size=100', { headers: { Authorization: 'Bearer ' + uc.token, accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => null);
    const d = ((j && j.details) || []).filter((x) => Number(x.credit_type) === 2);
    mainCreditCache = { at: Date.now(), rem: d.reduce((s, x) => s + Number(x.remaining_amount || 0), 0) };
  } catch (e) { mainCreditCache = { at: Date.now(), rem: mainCreditCache.rem }; }
  return mainCreditCache.rem;
}
// Deteksi teks korup dari model: token non-Latin (CJK/Cyrillic/Thai) yang disisipkan
// di tengah kalimat Latin, atau kata dengan titik di tengah (mis. 'dan.maskir').
// Diperlukan karena jalur fallback inilah yang menjawab turn owner (2026-12-12):
// MiniMax-M3 + thinking disabled terbukti menghasilkan 2/2 jawaban korup
// (lihat measures/fallback-quality-ab.json), sedangkan MiniMax-M3.1-Flash +
// thinking enabled 2/2 bersih. Teks korup -> putar ke akun berikutnya.
function glitchyText(s) {
  const t = String(s || '');
  if (/[\u0400-\u04FF\u0370-\u03FF\u4E00-\u9FFF\u0E00-\u0E7F]/.test(t)) return true;
  const w = t.split(/\s+/);
  for (const x of w) { if (/[A-Za-z]\.[A-Za-z]/.test(x)) return true; }
  return false;
}
// Fallback STREAM: kirim teks LLM sedikit demi sedikit (byte pertama cepat ->
// Cloudflare tidak 524; jawaban panjang tidak terpotong; app render progresif).
async function* poolAnswerStream(sid, userText, atts) {
  const uc = await userCredFresh();
  const lines = [];
  try {
    if (uc) {
      const r = await cloudCall3(uc.token, 'GET', '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '/message?client=desktop&limit=20');
      const msgs = (r.json && (r.json.messages || (r.json.data && r.json.messages))) || [];
      for (const m of msgs) {
        const role = m && m.role;
        if (role !== 'user' && role !== 'assistant') continue;
        const t = String((m && m.msg_content) || '').trim();
        if (t && !/^(50110|1008|insufficient|request failed|error)\b/i.test(t)) lines.push(role + ': ' + t);
      }
      // Snapshot history ke state relay -> percakapan owner tetap nyambung
      // walau kredensial owner basi (ownerTokenValid=false).
      try { snapshotHistory(sid, msgs.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.msg_content || '').trim()).map((m) => ({ role: m.role, content: String(m.msg_content || '').trim() }))); } catch (e) {}
    }
  } catch (e) {}
  // Fallback history: snapshot milik relay (dipakai kalau fetch upstream gagal).
  if (!lines.length) {
    for (const m of historySnapshot(sid)) {
      const t = String(m.content || '').trim();
      if (t) lines.push(m.role + ': ' + t);
    }
  }
  for (const m of relayStoreGet(sid)) {
    const t = String(m.content || '').trim();
    if (t && !/^(50110|1008|insufficient|request failed|error)\b/i.test(t)) lines.push(m.role + ': ' + t);
  }
  const ut = String(userText || '').trim();
  const last = lines.length ? String(lines[lines.length - 1]) : '';
  if (ut && last !== 'user: ' + ut) lines.push('user: ' + ut);
  const prompt = 'Ini adalah kelanjutan percakapan pengguna yang sama di MiniMax Code. Jawab sebagai kelanjutan (jangan menyebut sesi baru/memori hilang). Pakai bahasa yang sama dengan pengguna. Beri jawaban lengkap dan konkret.\n\n' + lines.slice(-16).join('\n');
  // MiniMax-M3.1-Flash + thinking adaptif: 2/2 jawaban bersih (A/B measures/fallback-quality-ab.json).
  // MiniMax-M3 + thinking disabled: 2/2 korup (token CJK/Cyrillik disisipkan).
  // Lampiran (file/gambar) di-inline sebagai content block: lane LLM mengabaikan
  // field 'attachments', jadi tanpa inline model tidak pernah melihat file.
  const content = (atts && atts.length) ? buildLlmContent(prompt, atts) : prompt;
  const body = { model: 'MiniMax-M3.1-Flash', max_tokens: 16384, stream: true, thinking: { type: 'enabled' }, messages: [{ role: 'user', content }] };
  const raw = JSON.stringify(body);
  const u = new URL('https://agent.minimax.io/mavis/api/v1/llm/v1/messages');
  u.searchParams.set('client', 'desktop');
  // Rotasi sampai 12 akun pool. PENTING:
  //  - token = pc.token (hasil refresh poolCredential, dijamin valid).
  //    tokenRaw() bisa basi (cache memori 15 dtk) -> upstream balas 401.
  //  - status WAJIB dicek. Sebelumnya tidak dicek -> 401 jadi "0 char" senyap.
  //  - 0 char dari satu akun -> putar ke akun berikutnya, jangan menyerah.
  for (let attempt = 1; attempt <= 12; attempt++) {
    let pc = null;
    try { pc = await poolCred({ rotate: true }); } catch (e) { log('fallback stream poolCred error: ' + String((e && e.message) || e).slice(0, 70)); return; }
    if (!pc) return;
    const tok = String(pc.token || ((tokenRaw(pc.email) || {}).token) || '');
    if (!tok) { log('fallback stream token kosong (akun ' + String(pc.email).slice(0, 4) + '***)'); continue; }
    const h = { Authorization: 'Bearer ' + tok, 'content-type': 'application/json', accept: 'text/event-stream' };
    let r = null;
    try { r = await fetch(u.toString(), { method: 'POST', headers: h, body: raw, signal: AbortSignal.timeout(240000) }); } catch (e) { log('fallback stream error: ' + String((e && e.message) || e).slice(0, 70)); continue; }
    if (!r.body) { log('fallback stream tanpa body (akun ' + String(pc.email).slice(0, 4) + '***)'); continue; }
    if (r.status !== 200) {
      if (r.status === 401 || r.status === 403) markBadAccount(pc.email);
      let eb = '';
      try { eb = await r.text(); } catch (e) {}
      log('fallback stream http=' + r.status + ' akun=' + String(pc.email).slice(0, 4) + '*** ' + String(eb).slice(0, 120).replace(/[A-Za-z0-9_-]{40,}/g, 'X'));
      continue;
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let got = 0;
    let acc = '';
    let stop = '';
    for (;;) {
      const c = await reader.read();
      if (c.done) break;
      buf += dec.decode(c.value, { stream: true });
      let idx = 0;
      for (;;) {
        const nl = buf.indexOf('\n', idx);
        if (nl === -1) break;
        const line = buf.slice(idx, nl).trim();
        idx = nl + 1;
        if (!line.startsWith('data:')) continue;
        const rawd = line.slice(5).trim();
        if (!rawd || rawd === '[DONE]') continue;
        let j = null;
        try { j = JSON.parse(rawd); } catch (e) { continue; }
        if (!j || typeof j !== 'object') continue;
        const sr = String(j.stop_reason || (j.delta && j.delta.stop_reason) || (j.message_delta && j.message_delta.stop_reason) || '');
        if (sr) stop = sr;
        const dl = j.delta;
        let tx = '';
        if (dl) {
          if (typeof dl.text === 'string') tx = dl.text;
          else if (typeof dl.content === 'string') tx = dl.content;
          else if (dl.content && typeof dl.content.text === 'string') tx = dl.content.text;
        }
        if (!tx && j.content) {
          if (typeof j.content === 'string') tx = j.content;
          else if (typeof j.content.text === 'string') tx = j.content.text;
          else if (Array.isArray(j.content)) {
            let acc = '';
            for (const cb of j.content) if (cb && typeof cb.text === 'string') acc += cb.text;
            tx = acc;
          }
        }
        if (!tx && j.choices && j.choices[0] && j.choices[0].delta && typeof j.choices[0].delta.content === 'string') tx = j.choices[0].delta.content;
        if (!tx && typeof j.output_text === 'string') tx = j.output_text;
        if (!tx && typeof j.text === 'string') tx = j.text;
        if (tx) { got += tx.length; acc += tx; yield tx; }
      }
      buf = buf.slice(idx);
    }
    if (got > 0) {
      if (glitchyText(acc)) {
        log('fallback stream jawaban korup (glitch) akun=' + String(pc.email).slice(0, 4) + '*** -> coba akun lain');
        continue;
      }
      log('fallback stream selesai, ' + got + ' char' + (stop === 'max_tokens' ? ' (TERPOTONG max_tokens 16384)' : '') + ' (akun ' + String(pc.email).slice(0, 4) + '***)');
      return;
    }
    log('fallback stream 0 char (akun ' + String(pc.email).slice(0, 4) + '***) -> coba akun lain');
  }
  log('fallback stream gagal: 12 akun pool tanpa teks');
}
async function cloudCall3(token, method, p, body) {
  const u = new URL('https://agent.minimax.io' + p);
  const raw = body === undefined ? '' : JSON.stringify(body);
  const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'MiniMaxAgent' }, signHeaders(u.pathname + u.search, raw));
  const r = await fetch(u.toString(), { method, headers: h, body: body === undefined ? undefined : raw, signal: AbortSignal.timeout(45000) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  return { status: r.status, json: j, text: t };
}
const MAIN_OWNS_CACHE = new Map();
async function mainOwnsSession(sid) {
  const hit = MAIN_OWNS_CACHE.get(String(sid));
  if (hit && Date.now() - hit.at < 120000) return hit.own;
  // FAKTA LOKAL: peta sesi relay (app-proxy-sessions.json) -> pemilik sesi.
  // Dipakai saat kredensial owner tidak bisa dipakai (basi/tanpa refresh):
  // tanpa ini relay menyimpulkan "sesi bukan akun utama" -> gate kredit pool
  // mati -> upstream 401 invalid_token -> prompt owner gagal (bug 2026-12-12).
  const localOwner = () => String(appSessions[sid] || sessionOwners[sid] || '').toLowerCase() === OWNER_EMAIL;
  const uc = await userCredFresh();
  if (!uc) {
    const own = localOwner();
    MAIN_OWNS_CACHE.set(String(sid), { own: own, at: Date.now() });
    if (own) markRelayOwnedSession(sid, OWNER_EMAIL);
    return own;
  }
  try {
    const r = await cloudCall3(uc.token, 'GET', '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '?client=desktop');
    const br = (r.json && r.json.base_resp) || {};
    const code = Number(br.status_code || 0);
    // 401 = token owner basi -> fakta upstream tidak bisa dipakai -> fakta lokal.
    const own = (r.status === 401 || r.status === 403) ? localOwner() : (code === 0 && !!(r.json && r.json.session));
    MAIN_OWNS_CACHE.set(String(sid), { own: own, at: Date.now() });
    // Bukti kepemilikan yang sahih -> simpan di state relay (bertahan walau
    // kredensial owner basi di kemudian hari).
    if (own) markRelayOwnedSession(sid, OWNER_EMAIL);
    return own;
  } catch (e) {
    const own = localOwner();
    MAIN_OWNS_CACHE.set(String(sid), { own: own, at: Date.now() });
    return own;
  }
}
// Jawab pakai LLM dari akun pool (kredit type-2), konteks dari sesi akun utama.
async function poolAnswer(sid, userText, atts) {
  const uc = await userCredFresh();
  const lines = [];
  try {
    if (uc) {
      const r = await cloudCall3(uc.token, 'GET', '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '/message?client=desktop&limit=20');
      const msgs = (r.json && (r.json.messages || (r.json.data && r.json.messages))) || [];
      for (const m of msgs) {
        const role = m && m.role;
        if (role !== 'user' && role !== 'assistant') continue;
        const t = String((m && m.msg_content) || '').trim();
        if (!t) continue;
        // Buang balasan error tersimpan (mis. '50110:insufficient balance (1008)')
        // -> kalau tidak, LLM ikut melanjutkan pola error itu.
        if (/^(50110|1008|insufficient|request failed|error)\b/i.test(t)) continue;
        lines.push(role + ': ' + t);
      }
      try { snapshotHistory(sid, msgs.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.msg_content || '').trim()).map((m) => ({ role: m.role, content: String(m.msg_content || '').trim() }))); } catch (e) {}
    }
  } catch (e) {}
  // Fallback history: snapshot milik relay (dipakai kalau fetch upstream gagal).
  if (!lines.length) {
    for (const m of historySnapshot(sid)) {
      const t = String(m.content || '').trim();
      if (t) lines.push(m.role + ': ' + t);
    }
  }
  for (const m of relayStoreGet(sid)) {
    const t = String(m.content || '').trim();
    if (t && !/^(50110|1008|insufficient|request failed|error)\b/i.test(t)) lines.push(m.role + ': ' + t);
  }
  const ut = String(userText || '').trim();
  const lastLine = lines.length ? String(lines[lines.length - 1]) : '';
  if (ut && lastLine !== 'user: ' + ut) lines.push('user: ' + ut);
  const prompt = 'Ini adalah kelanjutan percakapan pengguna yang sama di MiniMax Code. Jawab sebagai kelanjutan (jangan menyebut sesi baru/memori hilang). Pakai bahasa yang sama dengan pengguna.\n\n' + lines.slice(-16).join('\n');
  // PENTING: MiniMax-M3.1-Flash WAJIB adaptive thinking (error 400 kalau thinking
  // dimatikan) -> thinking panjang menghabiskan max_tokens -> tidak ada blok 'text'
  // -> jawaban kosong -> fallback gagal. Pakai MiniMax-M3 (thinking bisa off) +
  // max_tokens 8192 -> jawaban lengkap ~33 dtk (batas CF 100 dtk).
  // Lampiran (file/gambar) di-inline sebagai content block (lihat poolAnswerStream).
  const content = (atts && atts.length) ? buildLlmContent(prompt, atts) : prompt;
  const body = { model: 'MiniMax-M3.1-Flash', max_tokens: 16384, stream: false, thinking: { type: 'enabled' }, messages: [{ role: 'user', content }] };
  const raw = JSON.stringify(body);
  // Tanpa header signature: jalur LLM upstream menolak kalau ada signature palsu
  // (app-proxy juga menghapus yy/x-signature/unix sebelum meneruskan).
  const u = new URL('https://agent.minimax.io/mavis/api/v1/llm/v1/messages');
  u.searchParams.set('client', 'desktop');
  // Rotasi sampai 12 akun pool: banyak token pool di container masih basi
  // (diperbarui bertahap oleh sweep check-in) -> jangan gagalkan turn.
  for (let attempt = 1; attempt <= 12; attempt++) {
    const pc = await poolCred({ rotate: true });
    if (!pc) return null;
    // Token WAJIB dari poolCredential (fresh, dijamin valid). tokenRaw() bisa
    // basi karena cache memori 15 dtk -> 401 yang sebelumnya tertelan diam-diam.
    const tok = String(pc.token || ((tokenRaw(pc.email) || {}).token) || '');
    if (!tok) continue;
    const h = { Authorization: 'Bearer ' + tok, 'content-type': 'application/json', accept: 'application/json' };
    let t = '';
    let r = null;
    try {
      r = await fetch(u.toString(), { method: 'POST', headers: h, body: raw, signal: AbortSignal.timeout(95000) });
      t = await r.text();
    } catch (e) { log('fallback LLM error: ' + String((e && e.message) || e).slice(0, 70)); continue; }
    if (r.status !== 200) {
      if (r.status === 401 || r.status === 403) markBadAccount(pc.email);
      log('fallback LLM http=' + r.status + ' akun=' + String(pc.email).slice(0, 4) + '*** ' + t.slice(0, 120).replace(/[A-Za-z0-9_-]{40,}/g, 'X'));
      continue;
    }
    let j = null; try { j = JSON.parse(t); } catch (e) {}
    let text = '';
    try { for (const b of ((j && j.content) || [])) if (b && typeof b.text === 'string') text += b.text; } catch (e) {}
    if (!text) text = String((j && (j.output_text || (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content))) || '');
    text = String(text || '').trim();
    if (!text) { log('fallback LLM jawaban kosong (akun ' + String(pc.email).slice(0, 4) + '***)'); continue; }
    if (glitchyText(text)) { log('fallback LLM jawaban korup (glitch) akun=' + String(pc.email).slice(0, 4) + '*** -> coba akun lain'); continue; }
    if (j && j.stop_reason === 'max_tokens') log('fallback LLM TERPOTONG (max_tokens 16384) jawaban=' + text.length + ' char');
    if (/^(50110|insufficient)/i.test(text)) { log('fallback LLM dikembalikan teks error, coba akun lain'); continue; }
    log('turn dilayani relay (kredit pool ' + String(pc.email).slice(0, 4) + '***) ' + text.length + ' char');
    return { text: text, account: pc.email };
  }
  return null;
}
function sidFromUrl(url) {
  const m1 = url.pathname.match(/\/session\/([^/?]+)/);
  const m2 = url.search.match(/[?&]session_id=([^&]+)/) || url.search.match(/[?&]sessionId=([^&]+)/);
  const v = (m1 && m1[1]) || (m2 && m2[1]);
  return v ? decodeURIComponent(v) : null;
}
async function appCredFor(url) {
  const sid = url ? sidFromUrl(url) : null;
  if (sid && appSessions[sid]) {
    const rec = poolTokens()[appSessions[sid]];
    if (rec && rec.accessToken) return { email: appSessions[sid], token: rec.accessToken, sid, viaSession: true };
  }
  const a = await appCred();
  return { email: a.email, token: a.token, sid, viaSession: false };
}

// Kredensial khusus app-proxy: satu akun pool yang DIPAKAI KONSISTEN
// (agar sesi cloud milik akun itu tidak nyasar "session ownership denied").
let appCredCache = null;
const APP_MIN_CREDIT = Number(process.env.POOL_RELAY_APP_MIN_CREDIT || 50);
async function liveCredit(email, token) {
  try {
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/credit/details?client=web',
      { headers: { Authorization: 'Bearer ' + token, accept: 'application/json' } });
    const j = await r.json();
    const list = j.details || (j.data && j.data.details) || [];
    let sum = 0;
    for (const d of list) if (Number(d.credit_type) === 2) sum += Number(d.remaining_amount || 0);
    return sum;
  } catch (e) { return null; }
}
// Akun utama (identitas UI). Token kedaluwarsa DI-REFRESH, bukan diganti.
async function pinnedCred() {
  const f = path.join(DIR, 'app-proxy-account.json');
  let email = null;
  try { email = JSON.parse(fs.readFileSync(f, 'utf8')).email; } catch (e) {}
  if (!email) return null;
  // Kalau yang dipin adalah akun OWNER -> pakai kredensial owner (bukan token pool).
  if (String(email).toLowerCase() === OWNER_EMAIL) {
    const oc = await ownerAccountCred();
    return oc ? { email: oc.email, token: oc.token } : null;
  }
  const rec = poolTokens()[email];
  if (rec && rec.accessToken && (!rec.expiresAtMs || rec.expiresAtMs - 60000 > Date.now())) {
    return { email, token: rec.accessToken };
  }
  // Paksa pool me-refresh HANYA akun ini (exclude akun lain).
  const all = Object.keys(poolTokens());
  try {
    const p = await poolMod.poolCredential(DIR, { exclude: all.filter((e) => e !== email), minCredit: 1, log: (m) => log(m) });
    if (p && p.email === email) { log('token akun utama di-refresh: ' + email.slice(0, 4) + '***'); return { email: p.email, token: p.token }; }
    log('akun utama tidak bisa di-refresh -> coba login ulang');
  } catch (e) {}
  const rl = await reloginAccount(email);
  if (rl) return rl;
  log('akun utama tidak bisa di-refresh/login -> lanjut pakai akun pool (identitas UI tetap dikunci)');
  return null;
}
async function appCred() {
  // Cache punya TTL supaya token owner yang di-refresh tidak basi.
  if (appCredCache && appCredCache.token && Date.now() - Number(appCredCache.checkedAt || 0) < 60000) return appCredCache;
  // (1) AKUN OWNER = akun utama relay (direktif owner 2026-12-10).
  const oc = await ownerAccountCred();
  if (oc) { appCredCache = { email: oc.email, token: oc.token, checkedAt: Date.now(), source: 'owner' }; return appCredCache; }
  // (2) Akun pool yang di-pin (app-proxy-account.json) - hanya bila owner belum terpasang.
  const c = await pinnedCred();
  if (c) { appCredCache = { email: c.email, token: c.token, checkedAt: Date.now(), source: 'pinned-pool' }; return appCredCache; }
  // (3) Fallback terakhir: akun pool (identitas UI tetap dikunci).
  const p = await poolCred({ rotate: false });
  appCredCache = { email: p.email, token: p.token, checkedAt: Date.now(), source: 'pool' };
  // JANGAN tulis app-proxy-account.json dengan akun acak: agent id & riwayat sesi
  // terikat ke akun identitas UI -> memindahkannya = sesi jadi milik akun lain.
  return appCredCache;
}
// ---- AKUN UTAMA (user): kredensial OAuth + cookie untuk perpanjangan otomatis ----
const USER_OAUTH_FILE = path.join(DIR, 'user-oauth.json');
const USER_COOKIES_FILE = path.join(DIR, 'user-cookies.json');
let userOAuth = null;
let userCookies = null;
try { userOAuth = JSON.parse(fs.readFileSync(USER_OAUTH_FILE, 'utf8')); } catch (e) {}
try { userCookies = JSON.parse(fs.readFileSync(USER_COOKIES_FILE, 'utf8')); } catch (e) {}
// Refresh token sifatnya single-use: beberapa refresh paralel = hanya satu yg
// berhasil, sisanya null -> metadata jatuh ke akun pool -> history relay !=
// agent.minimax.io. Solusi: single-flight + cache token last-good.
let userRefreshPromise = null;
let lastGoodUser = null;
// Klaim check-in HARIAN untuk akun utama (gratis, +400 poin).
// Akun utama dikecualikan dari sweep pool (refresh token single-use), tapi
// klaim cukup pakai token OAuth yang sudah ada -> tidak ada race refresh.
// Tanpa ini: kredit akun utama habis -> request metadata dibalas 1008 -> relay
// jatuh ke akun pool -> history relay != agent.minimax.io.
async function topUpMain() {
  const uc = await userCred();
  if (!uc) return { ok: false, claimed: false, reason: 'token_tidak_ada' };
  const q = 'client=desktop&device_platform=web&biz_id=3&app_id=3001&version_code=22201&unix=' + Math.floor(Date.now() / 1000) + '&timezone_offset=28800&timezone_id=Asia%2FMakassar&lang=en&sys_language=en&uuid=mm-pool-relay&device_id=mm-pool-relay&os_name=Windows&browser_name=chrome&device_memory=8&cpu_core_num=8&browser_language=en-US&browser_platform=Win32&screen_width=1280&screen_height=720';
  try {
    const st = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/signin/status?' + q, { headers: { Authorization: 'Bearer ' + uc.token, accept: 'application/json' }, signal: AbortSignal.timeout(20000) }).then((r) => r.json()).catch(() => null);
    const days = (st && st.data && st.data.days) || [];
    const today = days.find((d) => d.is_today);
    if (today && Number(today.status || 0) === 3) return { ok: true, claimed: false, reason: 'sudah_diklaim' };
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/signin/claim?' + q, { method: 'POST', headers: { Authorization: 'Bearer ' + uc.token, accept: 'application/json', 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    const d = (j && j.data) || {};
    const points = Number(d.points || 0);
    const res = Number(d.claim_result || 0);
    if (points > 0) { log('akun utama klaim check-in +' + points + ' poin'); return { ok: true, claimed: true, points: points }; }
    if (res === 2) return { ok: true, claimed: false, reason: 'sudah_diklaim' };
    return { ok: false, claimed: false, reason: 'claim_result=' + res };
  } catch (e) { return { ok: false, claimed: false, reason: String((e && e.message) || e).slice(0, 80) }; }
}
// Header cookie sesi user (dari user-cookies.json; fallback ke token web
// di browser-account.json yang nilainya sama dengan cookie _token).
function userCookieHeader() {
  const parts = [];
  const arr = Array.isArray(userCookies) ? userCookies : ((userCookies && userCookies.cookies) || []);
  for (const c of arr) {
    if (!c || !c.name) continue;
    const dom = String(c.domain || '');
    if (dom && dom.indexOf('minimax.io') === -1) continue;
    parts.push(c.name + '=' + c.value);
  }
  if (!parts.some((p) => p.indexOf('_token=') === 0)) {
    try {
      const ba = JSON.parse(fs.readFileSync(path.join(DIR, 'browser-account.json'), 'utf8'));
      if (ba && ba.token && String(ba.token).length > 100) parts.push('_token=' + ba.token);
    } catch (e) {}
  }
  return parts.join('; ');
}
// SELF-HEAL: mint token OAuth baru untuk akun utama lewat device-flow approve
// memakai COOKIE sesi user. Dipakai saat refresh token gagal (rotated oleh
// proses lain) -> tanpa ini akun utama mati -> history relay jadi kosong.
async function mintMainToken() {
  const cookie = userCookieHeader();
  if (!cookie) return { ok: false, reason: 'cookie_tidak_ada' };
  const BASE = 'https://account.minimax.io';
  const CLIENT_ID = 'mcode-public';
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/156.0.0.0 Safari/537.36';
  const b64 = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rq = async (url, opts) => {
    const headers = Object.assign({ 'User-Agent': UA, Accept: 'application/json, text/plain, */*', Cookie: cookie }, (opts && opts.headers) || {});
    const res = await fetch(url, Object.assign({}, opts || {}, { headers: headers, redirect: 'manual', signal: AbortSignal.timeout(30000) }));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) {}
    return { status: res.status, json: json, text: text };
  };
  try {
    const verifier = b64(crypto.randomBytes(64));
    const challenge = b64(crypto.createHash('sha256').update(verifier).digest());
    const dc = await rq(BASE + '/oauth2/device/code', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: CLIENT_ID, scope: 'agent.default', audience: 'agent-backend', code_challenge: challenge, code_challenge_method: 'S256' }).toString() });
    if (!dc.json || !dc.json.device_code) return { ok: false, reason: 'device_code_gagal' };
    const uid = crypto.randomUUID();
    await rq(BASE + '/v1/api/user/device/register?device_platform=web&biz_id=3&app_id=3001&version_code=22201&unix=' + Date.now() + '&timezone_offset=28800&lang=en&sys_language=en&uuid=' + uid + '&device_id=0&os_name=Windows&browser_name=chrome&device_memory=4&cpu_core_num=8&browser_language=en-US&browser_platform=Win32&screen_width=1280&screen_height=720&client=web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uuid: uid }) });
    const az = await rq(BASE + '/oauth2/device/authorize?user_code=' + encodeURIComponent(dc.json.user_code) + '&app_id=3001');
    const groups = (az.json && az.json.groups) || [];
    if (!groups.length) return { ok: false, reason: 'group_kosong' };
    const g = groups.find((x) => x.is_default) || groups[0];
    await rq(BASE + '/oauth2/device/authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_code: dc.json.user_code, decision: 'approve', group_id: String(g.group_id || g.id || '') }) });
    const tk = await rq(BASE + '/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: dc.json.device_code, client_id: CLIENT_ID, code_verifier: verifier }).toString() });
    const at = tk.json && tk.json.access_token;
    if (!at) return { ok: false, reason: 'token_gagal' };
    userOAuth = { accessToken: at, refreshToken: (tk.json || {}).refresh_token || '', expiresAtMs: Date.now() + Number((tk.json || {}).expires_in || 43200) * 1000, at: Date.now() };
    try { fs.writeFileSync(USER_OAUTH_FILE, JSON.stringify(userOAuth, null, 2), 'utf8'); } catch (e) {}
    lastGoodUser = { email: 'user@main', token: at, expiresAtMs: Date.now() + Number((tk.json || {}).expires_in || 43200) * 1000 };
    log('akun utama token di-mint ulang dari cookie sesi (device approve)');
    return { ok: true, expiresAtMs: userOAuth.expiresAtMs };
  } catch (e) { return { ok: false, reason: String((e && e.message) || e).slice(0, 90) }; }
}
async function userCred() {
  // (1) KREDENSIAL OWNER yang dipin (owner-cred.json) = akun login relay.
  //     Dipakai untuk identitas + kepemilikan sesi cloud. TIDAK pernah dirotasi.
  const oc = await ownerAccountCred();
  if (oc) {
    lastGoodUser = { email: oc.email, token: oc.token, expiresAtMs: Number((ownerCredFile && ownerCredFile.expiresAtMs) || 0) };
    return lastGoodUser;
  }
  // refresh gagal / tidak ada -> lanjut ke user-oauth.json / mint dari cookie sesi
  if (!userOAuth || !userOAuth.accessToken) return lastGoodUser;
  const exp = Number(userOAuth.expiresAtMs || 0);
  if (!exp || exp - 120000 > Date.now()) {
    lastGoodUser = { email: 'user@main', token: userOAuth.accessToken, expiresAtMs: exp };
    return lastGoodUser;
  }
  if (userRefreshPromise) {
    const c = await userRefreshPromise.catch(() => null);
    if (c && c.accessToken) return { email: 'user@main', token: c.accessToken };
    return lastGoodUser;
  }
  userRefreshPromise = (async () => {
    try {
      const om = await import('./lib/oauth.mjs');
      const c = await om.refreshAccessToken(userOAuth.refreshToken);
      userOAuth = { accessToken: c.accessToken, refreshToken: c.refreshToken || userOAuth.refreshToken, expiresAtMs: c.expiresAtMs, at: Date.now() };
      try { fs.writeFileSync(USER_OAUTH_FILE, JSON.stringify(userOAuth, null, 2), 'utf8'); } catch (e) {}
      log('token akun utama di-refresh');
      return userOAuth;
    } catch (e) { log('token akun utama gagal di-refresh: ' + String((e && e.message) || e).slice(0, 60)); return null; }
  })();
  const c = await userRefreshPromise.catch(() => null);
  userRefreshPromise = null;
  if (c && c.accessToken) { lastGoodUser = { email: 'user@main', token: c.accessToken, expiresAtMs: Number((userOAuth && userOAuth.expiresAtMs) || 0) }; return lastGoodUser; }
  // Refresh gagal -> mint token baru dari cookie sesi (self-heal).
  try {
    const m = await mintMainToken();
    if (m && m.ok) return lastGoodUser;
  } catch (e) {}
  return lastGoodUser;
}
// Kredensial yang MASIH SAHIH untuk call upstream. lastGoodUser bisa BASI
// (token owner kedaluwarsa) -> upstream balas 401 invalid_token dan, kalau
// sempat dipakai, menagih akun owner (kredit 0 -> 402 insufficient). Semua
// call upstream yang membebankan kredit WAJIB lewat fungsi ini.
async function userCredFresh() {
  const oc = await ownerAccountCred();
  if (oc) return { email: oc.email, token: oc.token, expiresAtMs: Number((ownerCredFile && ownerCredFile.expiresAtMs) || 0) };
  const uc = await userCred();
  if (!uc) return null;
  const exp = Number(uc.expiresAtMs || 0);
  if (!exp) return null;
  if (exp - 120000 <= Date.now()) return null;
  return uc;
}
// Identitas yang ditampilkan UI (dikunci ke akun utama).
const APP_IDENT_FILE = path.join(DIR, 'app-identity.json');
let appIdentity = null;
try { appIdentity = JSON.parse(fs.readFileSync(APP_IDENT_FILE, 'utf8')); } catch (e) {}
async function appIdentityInfo() {
  const oc = await ownerAccountCred();
  // Kredensial owner terpasang -> identitas UI HARUS milik akun owner.
  if (!oc && appIdentity && appIdentity.name) return appIdentity;
  const c = oc || await pinnedCred();
  if (!c) return { name: 'MiniMax504995', userID: '', realUserID: '', avatar: '' };
  try {
    const r = await fetch('https://agent.minimax.io/v1/api/user/info?client=web&device_platform=web&biz_id=3&app_id=3001&version_code=22201', { headers: { Authorization: 'Bearer ' + c.token, accept: 'application/json' } });
    const j = await r.json();
    const ui = j && j.data && j.data.userInfo;
    if (ui) {
      appIdentity = { name: ui.name, userID: ui.userID || '', realUserID: ui.realUserID || '', avatar: (ui.avatarInfo && ui.avatarInfo.small) || ui.avatar || '', email: c.email };
      try { fs.writeFileSync(APP_IDENT_FILE, JSON.stringify(appIdentity, null, 2), 'utf8'); } catch (e) {}
    }
  } catch (e) {}
  return appIdentity || { name: 'MiniMax504995', userID: '', realUserID: '', avatar: '' };
}
// Kandidat akun pool untuk probing (cari pemilik sesi / merge daftar task).
async function candidateCreds(n) {
  const out = [];
  const toks = poolTokens() || {};
  const now = Date.now();
  // 1) dulu akun yang PUNYA sesi (peluang besar itu owner-nya)
  const owners = [...new Set(Object.values(sessionOwners))];
  for (const email of owners) {
    const rec = toks[email];
    if (rec && rec.accessToken && (!rec.expiresAtMs || rec.expiresAtMs > now)) {
      out.push({ email, token: rec.accessToken });
      if (out.length >= n) return out;
    }
  }
  // 2) lalu kandidat pool lain
  const used = new Set([...Object.values(appSessions), ...owners]);
  const pinned = pinnedAppEmail(); if (pinned) used.add(pinned);
  const minCredit = Number(process.env.POOL_RELAY_MIN_CREDIT || 20);
  for (let i = 0; out.length < n; i++) {
    const p = await poolMod.poolCredential(DIR, { exclude: [...used, ...out.map((x) => x.email)], minCredit, log: () => {} });
    if (!p) break;
    out.push({ email: p.email, token: p.token });
  }
  return out;
}
async function mergeCreds(n) {
  const out = [];
  const pc = await pinnedCred();
  // Akun OWNER tidak boleh jadi payer (rotasi LLM).
  if (pc && String(pc.email || '').toLowerCase() !== OWNER_EMAIL) out.push(pc);
  out.push(...(await candidateCreds(n)));
  return out;
}
async function ownerCred(sid) {
  const email = appSessions[sid] || sessionOwners[sid];
  if (!email) return null;
  const raw = await sessionCredFor(email);
  if (raw) return raw;
  return null;
}
function recordSession(sid, email) {
  if (!appSessions[sid]) {
    appSessions[sid] = email; saveAppSessions();
    log('sesi cloud ' + sid + ' -> akun pool ' + String(email).slice(0, 4) + '***');
  }
}
// ---------- Merge daftar task dari SELURUH akun pool (semua halaman) ----------
const TREE_Q = '?client=desktop&device_platform=web&biz_id=3&app_id=3001&version_code=22201&timezone_offset=28800&is_desktop=1&desktop_version=3.1.19&sys_language=en&lang=en';
let treeCache = { at: 0, sessions: [] };
// Index session -> akun pemilik (dibangun dari scan tree semua akun).
// dipakai supaya instance mana pun (laptop / Northflank) tahu pemilik sebuah sesi
// dan tidak kena 403 ownership_denied.
// Device -> akun pool (sticky). ID agent (Mavis) bersifat per-akun:
// app ambil daftar agent dari akun A lalu buat sesi harus PAKAI akun A juga,
// kalau proxy rotasi di tengah jalan -> "session ownership denied".
const DEVICE_FILE = path.join(DIR, 'app-device-accounts.json');
let deviceAccounts = {};
try { deviceAccounts = JSON.parse(fs.readFileSync(DEVICE_FILE, 'utf8')) || {}; } catch (e) {}
function saveDevices() { try { fs.writeFileSync(DEVICE_FILE, JSON.stringify(deviceAccounts)); } catch (e) {} }
// Token mentah TANPA gate expiry: dipakai untuk lookup owner sesi/agent.
// Kalau tokennya benar-benar mati, upstream yang menolak (401) dan pemanggil
// rotasi ke akun lain - bukan dianggap "tidak ada" (dari situ owner hilang
// -> cascade ke akun lain -> 502 / tagihan balik ke akun utama).
function tokenRaw(email) {
  const prec = (poolTokens() || {})[email];
  if (prec && prec.accessToken) return { email: email, token: prec.accessToken };
  try {
    const extra = JSON.parse(fs.readFileSync(path.join(DIR, 'app-extra-accounts.json'), 'utf8'));
    const ex = (extra || {})[email];
    if (ex && ex.accessToken) return { email: email, token: ex.accessToken, webToken: !!ex.webToken };
  } catch (e) {}
  return null;
}
// Token untuk PEMILIK sesi cloud. Kalau pemiliknya akun OWNER -> pakai
// kredensial owner (owner tidak ada di pool-tokens.json, dan owner bukan payer).
async function sessionCredFor(email) {
  if (!email) return null;
  if (String(email).toLowerCase() === OWNER_EMAIL) {
    const oc = await ownerAccountCred();
    return oc ? { email: oc.email, token: oc.token } : null;
  }
  const raw = tokenRaw(email);
  if (raw) return raw;
  const rec = (poolTokens() || {})[email];
  if (rec && rec.accessToken) return { email: email, token: rec.accessToken };
  return null;
}
function tokenOf(email) {
  const now = Date.now();
  const rec = (poolTokens() || {})[email];
  if (rec && rec.accessToken && (!rec.expiresAtMs || rec.expiresAtMs - 60000 > now)) return { email, token: rec.accessToken };
  try {
    const extra = JSON.parse(fs.readFileSync(path.join(DIR, 'app-extra-accounts.json'), 'utf8'));
    const ex = (extra || {})[email];
    if (ex && ex.accessToken && (!ex.expiresAtMs || ex.expiresAtMs - 60000 > now)) return { email, token: ex.accessToken, webToken: !!ex.webToken };
  } catch (e) {}
  return null;
}
// Mapping device -> akun HARUS deterministik: domain dilayani 2 instance
// (laptop + Northflank) dan Cloudflare membagi request ke keduanya.
// Kalau tiap instance memilih akun berbeda untuk device yang sama ->
// "session ownership denied". Jadi: hash(device) -> index ke daftar akun .env
// (file yang sama di kedua instance) -> akun selalu sama.
const ACCOUNTS_FILE = process.env.MM_ROTATE_ACCOUNTS ||
  (process.platform === 'win32' ? path.join(os.homedir(), 'Desktop', '.env') : '/app/state/accounts.env');
let accountList = null;
function poolAccountList() {
  if (accountList) return accountList;
  // Priority: rotation set bersama (snapshot identik di laptop & Northflank) ->
  // device yang sama selalu dapat akun yang sama di kedua instance.
  try {
    const set = JSON.parse(fs.readFileSync(path.join(DIR, 'app-rotation-set.json'), 'utf8'));
    if (Array.isArray(set) && set.length) { accountList = set.slice(); return accountList; }
  } catch (e) {}
  try {
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
    accountList = raw.split(/\r?\n/).map((l) => l.trim())
      .filter((l) => l.includes('@') && l.includes('|')).map((l) => l.split('|')[0].trim())
      .filter((e) => e.includes('@')).sort();
  } catch (e) { accountList = []; }
  return accountList;
}
function deterministicAccount(key) {
  const list = poolAccountList();
  if (!list.length) return null;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return list[h % list.length];
}
async function credForEmail(email) {
  if (!email) return null;
  let cred = tokenRaw(email);
  if (cred) return cred;
  if (/main|user/i.test(String(email))) {
    const uc = await userCred();
    if (uc && uc.token) return { email: email, token: uc.token };
  }
  const all = Object.keys(poolTokens() || {});
  try {
    const p = await poolMod.poolCredential(DIR, { exclude: all.filter((e) => e !== email), minCredit: 1, log: () => {} });
    if (p && p.email === email) return { email, token: p.token };
  } catch (e) {}
  return null;
}
// Agent id milik sebuah akun pool (dipakai untuk rewrite saat create session).
// Session cloud milik akun yang membuatnya; agent id harus milik akun yang sama.
const AGENT_ID_CACHE = new Map();
async function agentIdFor(email) {
  if (!email) return null;
  const hit = AGENT_ID_CACHE.get(email);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) return hit.id;
  // Token mentah (tanpa gate expiry): kalau tokennya kedaluwarsa, upstream yang
  // menolak (401) dan pemanggil rotasi ke akun lain.
  let rec = null;
  const prec = (poolTokens() || {})[email];
  if (prec && prec.accessToken) rec = { email: email, token: prec.accessToken };
  if (!rec) {
    try {
      const extra = JSON.parse(fs.readFileSync(path.join(DIR, 'app-extra-accounts.json'), 'utf8'));
      const ex = (extra || {})[email];
      if (ex && ex.accessToken) rec = { email: email, token: ex.accessToken, webToken: !!ex.webToken };
    } catch (e) {}
  }
  if (!rec && /main|user/i.test(String(email))) {
    const uc = await userCred();
    if (uc && uc.token) rec = { email: email, token: uc.token };
  }
  if (!rec) return null;
  try {
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/agent?client=desktop', { headers: { Authorization: 'Bearer ' + rec.token, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    const list = (j && (j.agents || (j.data && j.data.agents))) || [];
    const pick = list.find((a) => String(a.agent_role) === 'mavis') || list.find((a) => String(a.agent_role) === 'chat') || list[0];
    const id = pick ? String(pick.name || pick.agent_id || pick.id || '') : '';
    if (id) AGENT_ID_CACHE.set(email, { id: id, at: Date.now() });
    return id || null;
  } catch (e) { return null; }
}
// Daftar agent id milik akun utama (agar agent/get dilayani rightful owner).
const MAIN_AGENT_CACHE = { at: 0, ids: null };
async function mainAgentIds() {
  if (MAIN_AGENT_CACHE.ids && Date.now() - MAIN_AGENT_CACHE.at < 6 * 3600 * 1000) return MAIN_AGENT_CACHE.ids;
  const uc = await userCred();
  if (!uc) return new Set();
  try {
    const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/agent?client=desktop', { headers: { Authorization: 'Bearer ' + uc.token, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    const list = (j && (j.agents || (j.data && j.data.agents))) || [];
    MAIN_AGENT_CACHE.ids = new Set(list.map((a) => String(a.name || a.agent_id || a.id || '')).filter(Boolean));
    MAIN_AGENT_CACHE.at = Date.now();
  } catch (e) { MAIN_AGENT_CACHE.ids = new Set(); }
  return MAIN_AGENT_CACHE.ids || new Set();
}
async function agentOwnerOf(id) {
  if (!id) return null;
  const known = agentOwners[String(id)];
  if (known) return known;
  const ids = await mainAgentIds();
  if (ids.has(String(id))) return 'user@main';
  return null;
}
async function deviceCred(key) {
  if (!key) return null;
  const list = poolAccountList();
  if (!list.length) return null;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const start = h % list.length;
  // Fallback juga DETERMINISTIK: coba akun berikutnya di urutan yang sama,
  // supaya 2 instance (laptop & Northflank) selalu memilih akun yang sama
  // untuk device yang sama -> agent-list & pembuatan sesi tidak beda akun.
  for (let i = 0; i < Math.min(list.length, 4); i++) {
    const email = list[(start + i) % list.length];
    const cred = await credForEmail(email);
    if (cred) {
      if (deviceAccounts[key] !== email) {
        deviceAccounts[key] = email; saveDevices();
        log('device ' + key.slice(0, 18) + ' -> akun pool ' + String(email).slice(0, 4) + '***' + (i ? ' (fallback ' + i + ')' : ''));
      }
      return cred;
    }
  }
  return null;
}
const OWNER_FILE = path.join(DIR, 'app-session-owners.json');
let sessionOwners = {};
try { sessionOwners = JSON.parse(fs.readFileSync(OWNER_FILE, 'utf8')) || {}; } catch (e) {}
function saveSessionOwners() { try { fs.writeFileSync(OWNER_FILE, JSON.stringify(sessionOwners)); } catch (e) {} }
const TREE_SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const treeEnc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function treeSign(pq, body) {
  const ts = String(Math.floor(Date.now() / 1000));
  const ms = String(Date.now());
  return { 'x-timestamp': ts, 'x-signature': md5(ts + TREE_SALT + (body || '')), 'yy': md5(treeEnc(pq) + '_' + (body || '') + '_' + md5(ms) + 'ooui'), unix: ms };
}
async function fetchTree(cred, maxPages) {
  const out = [];
  let cursor = '';
  for (let p = 0; p < maxPages; p++) {
    let h = { accept: 'application/json' };
    let u = 'https://agent.minimax.io/minimax-cloud/api/v1/sidebar/session/tree' + TREE_Q + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    if (cred.webToken) {
      const uu = new URL(u);
      uu.searchParams.set('token', cred.token);
      const pq = uu.pathname + uu.search;
      h = Object.assign(h, treeSign(pq, ''));
      h['token'] = cred.token;
      u = 'https://agent.minimax.io' + pq;
    } else {
      h['Authorization'] = 'Bearer ' + cred.token;
    }
    let j = null;
    try {
      const r = await fetch(u, { headers: h });
      j = await r.json();
    } catch (e) { break; }
    if (!j) break;
    if (Array.isArray(j.sessions)) for (const s of j.sessions) out.push(s);
    if (!j.has_more || !j.next_cursor || j.next_cursor === cursor) break;
    cursor = j.next_cursor;
  }
  return out;
}
async function allTreeCreds() {
  const toks = poolTokens() || {};
  const now = Date.now();
  const list = [];
  for (const [email, rec] of Object.entries(toks)) {
    if (!rec || !rec.accessToken) continue;
    if (rec.expiresAtMs && rec.expiresAtMs < now) continue;
    list.push({ email, token: rec.accessToken });
    if (list.length >= 80) break;
  }
  // Akun TAMBAHAN (mis. akun pribadi) juga ikut di-merge.
  try {
    const extra = JSON.parse(fs.readFileSync(path.join(DIR, 'app-extra-accounts.json'), 'utf8'));
    for (const [email, rec] of Object.entries(extra || {})) {
      if (!rec || !rec.accessToken) continue;
      if (rec.expiresAtMs && rec.expiresAtMs < now) continue;
      list.unshift({ email, token: rec.accessToken, extra: true });
    }
  } catch (e) {}
  const pc = await pinnedCred();
  // Akun OWNER tidak boleh jadi payer (rotasi LLM).
  if (pc && String(pc.email || '').toLowerCase() !== OWNER_EMAIL) list.unshift(pc);
  return list;
}
async function mergeTree() {
  if (Date.now() - treeCache.at < 180000 && treeCache.sessions.length) return treeCache.sessions;
  const creds = await allTreeCreds();
  const results = await Promise.all(creds.map((c) => fetchTree(c, Number(process.env.POOL_RELAY_TREE_PAGES || 30)).catch(() => [])));
  const seen = new Set();
  const sessions = [];
  let ownerChanged = false;
  results.forEach((arr, idx) => {
    const owner = creds[idx] && creds[idx].email;
    for (const s of arr) {
      const sess = (s || {}).session || {};
      const id = String(sess.session_id || sess.id || '');
      if (!id) continue;
      if (owner && sessionOwners[id] !== owner) { sessionOwners[id] = owner; ownerChanged = true; }
      // agent_name = id agent pada sesi ini -> peta agent->akun pemilik,
      // dipakai saat agent/get & pembuatan sesi supaya akunnya sama.
      const an = String(sess.agent_name || '');
      if (owner && an && agentOwners[an] !== owner) { agentOwners[an] = owner; ownerChanged = true; }
      if (seen.has(id)) continue;
      seen.add(id);
      sessions.push(s);
    }
  });
  if (ownerChanged) { saveSessionOwners(); saveAgentOwners(); }
  treeCache = { at: Date.now(), sessions };
  log('merge tree: ' + sessions.length + ' task dari ' + creds.length + ' akun pool');
  return sessions;
}
// Token WEB utuh (JWT dari login web) untuk host platform.minimax.io (openplatform).
// Token OAuth pool (mmoat_*) TIDAK berlaku di host itu -> 401 "not login".
// Sumber: browser-account.json (token) lalu identity-backup.json (token).
let platformTokenCache = { token: '', at: 0 };
async function platformToken() {
  if (platformTokenCache.at && Date.now() - platformTokenCache.at < 60000) return platformTokenCache.token;
  let tok = '';
  for (const f of ['browser-account.json', 'identity-backup.json']) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
      if (j && typeof j.token === 'string' && j.token.length > 100) { tok = j.token; break; }
    } catch (e) {}
  }
  platformTokenCache = { token: tok, at: Date.now() };
  if (!tok) log('platform token: tidak ditemukan (browser-account.json / identity-backup.json) -> /__platform degrade ke nol');
  return tok;
}
// ===== CACHE UPSTREAM (GET config/capabilities) =====
// Endpoint boot ini dari upstream '1,8s dari container; dicache 60s -> boot app instan.
const UP_CACHE = new Map();
const UP_TTL = Number(process.env.POOL_RELAY_UP_CACHE_TTL || 60000);
const UP_CACHEABLE = [' /minimax-cloud/api/v1/config', ' /minimax-cloud/api/v1/interaction/capabilities'];
function upCacheable(u) {
  try { const p = new URL(u).pathname; return UP_CACHEABLE.some((x) => p.indexOf(x) !== -1); } catch (e) { return false; }
}
async function fetchUpstreamCached(u, o) {
  const method = (o && o.method) || 'GET';
  const auth = (o && o.headers && (o.headers.authorization || o.headers.Authorization)) || '';
  const key = auth + '|' + String(u);
  const cacheable = method === 'GET' && upCacheable(u);
  if (cacheable) {
    const hit = UP_CACHE.get(key);
    if (hit && Date.now() - hit.at < UP_TTL) {
      return new Response(hit.body, { status: hit.status, headers: hit.headers });
    }
  }
  const res = await fetch(u, o);
  if (cacheable && res.status === 200) {
    try {
      const buf = Buffer.from(await res.arrayBuffer());
      const hdrs = {};
      res.headers.forEach((v, k) => { hdrs[k] = v; });
      delete hdrs['content-encoding'];
      delete hdrs['content-length'];
      UP_CACHE.set(key, { body: buf, status: res.status, headers: hdrs, at: Date.now() });
      return new Response(buf, { status: res.status, headers: hdrs });
    } catch (e) {}
  }
  return res;
}

// Peta agent id -> akun pool pemilik (persisten, agar sesi tidak berpindah akun).
const AGENT_OWNER_FILE = path.join(DIR, 'app-agent-owners.json');
let agentOwners = {};
// Akun pool stabil yang dipakai untuk daftar agent (id agent harus konsisten).
let AGENT_ACCT_CRED = null;
try { agentOwners = JSON.parse(fs.readFileSync(AGENT_OWNER_FILE, 'utf8')) || {}; } catch (e) {}
function saveAgentOwners() { try { fs.writeFileSync(AGENT_OWNER_FILE, JSON.stringify(agentOwners)); } catch (e) {} }
// Login ulang (email+password) untuk akun yang tokennya mati & tidak bisa di-refresh.
async function reloginAccount(email) {
  try {
    const mod = await import('./lib/oauth.mjs');
    const accs = poolMod.readPoolAccounts(process.env.MM_ROTATE_ACCOUNTS);
    const acc = (accs.accounts || []).find((a) => a.email === email);
    if (!acc) return null;
    const r = await mod.loginWithPassword(acc.email, acc.password);
    if (!r || !r.ok || !r.accessToken) return null;
    const toks = poolTokens() || {};
    toks[email] = { accessToken: r.accessToken, refreshToken: r.refreshToken || '', expiresAtMs: r.expiresAtMs || 0, at: Date.now() };
    poolMod.writePoolTokens(DIR, toks);
    poolRefresh();
    log('akun utama login ulang: ' + email.slice(0, 4) + '***');
    return { email: email, token: r.accessToken };
  } catch (e) { return null; }
}
const APP_CTX = {
  log: (m) => log(m),
  fetchUpstream: (u, o) => fetchUpstreamCached(u, o),
  identity: () => appIdentityInfo(),
  platformToken: () => platformToken(),
  m4Seed: () => m4Seed(),
  apiMode: async () => apiModeStatus(await resolveApiMode(() => apiModeAccount())),
  useMPlan: () => { try { const r = rules.get(); return !!(r && r.apiMode && r.apiMode.useMPlan === true); } catch (e) { return false; } },
  apiModeUpstream: async (p, bodyBuf) => {
    let mode = null;
    try { mode = await resolveApiMode(() => apiModeAccount(), {}); } catch (e) { return null; }
    if (!mode || !mode.ready) return null;
    let body = {};
    try { body = bodyBuf ? JSON.parse(bodyBuf.toString('utf8')) : {}; } catch (e) { return null; }
    const kind = String(p || ' ').indexOf('chat/completions') !== -1 ? 'openai' : 'anthropic';
    const r = await apiUpstream(mode, body, kind);
    if (r.status !== 200) return null;
    return new Response(r.text, { status: 200, headers: { 'content-type': 'application/json' } });
  },
  dedicatedCred: () => { const s = m4Seed(); if (!s || !s.accessToken) return null; return { email: String(s.email || 'seed'), token: s.accessToken, gid: String(s.gid || '') }; },
  m4Ready: () => !!activator.status().activated,
  poolCred: async () => { const c = await poolCred({ rotate: true }); return c ? { email: c.email, token: c.token } : null; },
  candidateCreds: (n) => candidateCreds(n),
  deviceCred: (k) => deviceCred(k),
  mergeCreds: (n) => mergeCreds(n),
  mergeTree: () => mergeTree(),
  pinnedCred: async () => { const c = await pinnedCred(); return c ? { email: c.email, token: c.token } : null; },
  topUp: async (email) => (String(email || '').toLowerCase() === OWNER_EMAIL
    ? { ok: false, claimed: false, reason: 'akun owner tidak diklaim otomatis (bukti negatif kredit owner)' }
    : (/main|user/i.test(String(email)) ? topUpMain() : checkin.claimFor(email))),
  markExhausted: (email) => { try { poolMod.markPoolExhausted(DIR, email, 0); } catch (e) {} },
  credForEmail: async (email) => { const c = await credForEmail(email); return c ? { email: c.email, token: c.token } : null; },
  agentOwner: (id) => agentOwnerOf(id),
  agentIdFor: (email) => agentIdFor(email),
  recordAgentOwner: (id, email) => { if (!id || !email) return; agentOwners[String(id)] = email; saveAgentOwners(); },
  // Akun POOL yang punya daftar agent -> dipakai untuk daftar agent SPA /mavis.
  // Wajib pool: sesi yang lahir dari agent pool dibayar pool (T1: vendor
  // menolak turn lintas-akun 1406010061 -> billing mengikat pemilik sesi).
  agentListCred: async () => {
    try {
      // HARUS STABIL: id agent harus milik akun yang sama tiap poll, kalau
      // berubah session-create jadi 1406010061 -> 502.
      if (AGENT_ACCT_CRED && AGENT_ACCT_CRED.token && Date.now() - (AGENT_ACCT_CRED.at || 0) < 600000) {
        return AGENT_ACCT_CRED;
      }
      const record = (agents, email) => {
        for (const a of agents) { const id = String((a && (a.name || a.agent_id || a.id)) || ''); if (id) { agentOwners[id] = email; } }
        saveAgentOwners();
      };
      const d = await pinnedCred();
      if (d) {
        const r0 = await cloudGet(d.token, '/minimax-cloud/api/v1/agent');
        const a0 = (r0 && r0.json && r0.json.agents) || [];
        if (a0.length) { record(a0, d.email); AGENT_ACCT_CRED = { email: d.email, token: d.token, at: Date.now() }; return AGENT_ACCT_CRED; }
      }
      for (let i = 0; i < 3; i++) {
        const p0 = await poolCred({ rotate: true });
        if (!p0) break;
        const r1 = await cloudGet(p0.token, '/minimax-cloud/api/v1/agent');
        const a1 = (r1 && r1.json && r1.json.agents) || [];
        if (a1.length) {
          record(a1, p0.email);
          AGENT_ACCT_CRED = { email: p0.email, token: p0.token, at: Date.now() };
          try { fs.writeFileSync(path.join(DIR, 'app-proxy-account.json'), JSON.stringify({ email: p0.email }, null, 2), 'utf8'); } catch (e) {}
          return AGENT_ACCT_CRED;
        }
      }
    } catch (e) {}
    return null;
  },
  userCred: () => userCred(),
  userCredFresh: () => userCredFresh(),
  isOwnerEmail: (e) => String(e || '').toLowerCase() === OWNER_EMAIL,
  ownerCred: (sid) => ownerCred(sid),
  // Sesi milik akun OWNER menurut fakta lokal (peta sesi relay).
  isOwnerSession: (sid) => String(appSessions[sid] || sessionOwners[sid] || '').toLowerCase() === OWNER_EMAIL,
  recordSession: (sid, email) => recordSession(sid, email),
  mainOwnsSession: (sid) => mainOwnsSession(sid),
  mainCreditRemaining: () => mainCreditRemaining(),
  poolAnswer: (sid, userText, atts) => poolAnswer(sid, userText, atts),
  poolAnswerStream: (sid, userText, atts) => poolAnswerStream(sid, userText, atts),
  relayStoreAdd: (sid, role, content) => relayStoreAdd(sid, role, content),
  relayStoreGet: (sid) => relayStoreGet(sid),
  // State milik relay: peta pemilik sesi + snapshot history (lihat 1406010061).
  relayOwnedSession: (sid) => relayOwnedSession(sid),
  markRelayOwnedSession: (sid, who) => markRelayOwnedSession(sid, who),
  claimSessionOwner: (sid) => claimSessionOwner(sid),
  historySnapshot: (sid) => historySnapshot(sid),
  // Album upload: app-proxy mendaftarkan id -> alamat storage + object_key.
  registerUpload: (upId, info) => registerUpload(upId, info),
  // Kredensial owner tanpa batas sesi (dipakai endpoint giving).
  ownerCredAny: async () => { const oc = await ownerAccountCred(); return oc ? { email: oc.email, token: oc.token } : null; },
  relaySessionIds: () => Object.keys(appSessions),
  sessionRecord: async (sid) => {
    const ow = ownerCred(sid);
    if (!ow) return null;
    try {
      const r = await fetch('https://agent.minimax.io/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '?client=desktop', { headers: { Authorization: 'Bearer ' + ow.token, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => null);
      return (j && j.session) || null;
    } catch (e) { return null; }
  },
};
async function poolCredForSession(sid) {
  // Sesi cloud milik akun pool tertentu: pakai bearer pemilik sesi itu.
  const url = new URL('https://agent.minimax.io/minimax-cloud/api/v1/session/' + encodeURIComponent(sid));
  const auth = await cloudPool.resolveCloudAuth(url, {}, {});
  if (auth && auth.accessToken) {
    const rec = (await import(pathToFileURL(path.join(DIST, 'lib', 'local-api', 'pool.mjs')).href)).readPoolTokens(DIR);
    void rec;
    return { email: auth.email, token: auth.accessToken };
  }
  const p = await poolCred();
  return { email: p.email, token: p.token };
}

// ---------- HTTP helpers ----------
function cors(res) {
  // CORS ketat: TIDAK pakai wildcard. Tanpa header Origin (CLI/klien API) -> tidak ada ACAO,
  // jadi tidak ada situs mana pun yang bisa membaca respons dari browser.
  // Header app desktop (x-device-id/yy/x-signature) WAJIB diizinkan.
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-api-key, x-relay-admin, authorization, x-device-id, x-producer-type, x-timestamp, x-signature, yy, unix, token, accept, anthropic-version, openai-beta, x-requested-with');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
function corsOrigin(res, req) {
  const origin = String((req && req.headers && req.headers.origin) || '');
  const host = String((req && req.headers && req.headers.host) || '');
  if (!origin) return;
  // Origin app desktop (app://, file://, chrome-extension://) -> browser web
  // TIDAK bisa memalsukan Origin non-http, jadi aman untuk di-echo.
  if (/^(app|file|chrome-extension|devtools):/i.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    return;
  }
  if (!host) return;
  try {
    if (new URL(origin).host === host) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  } catch (e) {}
}
function json(res, code, obj) {
  cors(res);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
// Bentuk error untuk path APP-SURFACE (/minimax-cloud/*, /matrix/*, /v1/api/*, /mavis/*).
// App shell agent.minimax.io merender field `error` sebagai CHILD React: kalau `error`
// berupa OBJEK {type,message} -> "Minified React error #31" dan seluruh halaman crash.
// Jadi untuk path app-surface `error` harus STRING + base_resp (bentuk upstream MiniMax).
// Path API klien (/v1/messages, /v1/chat/completions, /m4/*, /api/agent/*) tetap pakai
// bentuk Anthropic {error:{type,message}}.
const APP_SURFACE_RE = /^(\/minimax-cloud\/|\/matrix\/|\/v1\/api\/|\/mavis\/)/;
function errBody(p, type, message) {
  if (APP_SURFACE_RE.test(p)) {
    return { error: String(message), base_resp: { status_code: 0, status_msg: String(message) } };
  }
  return { error: { type: type, message: String(message) } };
}
async function bodyOf(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}
// Body binary (multipart upload) - JANGAN dikonversi ke utf8 (file rusak).
async function bodyBufOf(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
// True kalau request benar-benar membawa API key pool / cookie sesi valid.
// Dipakai untuk stadium 'terotorisasi' (mis. detail /health) - TIDAK untuk gate.
function hasKey(req, url) {
  if (!API_KEY) return false;
  if (authMod.isAuthorized(req, API_KEY, url)) return true;
  return validSession(sessionFromReq(req));
}
// Mode terbuka (keputusan owner 2026-12-11): permukaan trafik/read terbuka tanpa API key.
// Gate kontrol/mutasi (pasang kredensial owner, seed M-Plan, scan/convert kredit) TETAP tertutup.
function openOk(req, url) {
  if (OPEN_ACCESS) return true;
  return hasKey(req, url);
}

function authorized(req, url) {
  // MODE TERBUKA (keputusan owner): semua path diloloskan tanpa API key.
  if (OPEN_ACCESS) return true;
  // FAIL-CLOSED (mode tertutup): tanpa API key pool atau cookie sesi valid -> TOLAK SEMUA.
  // (a) API key tidak terpasang -> tolak semua, jangan jadi open proxy.
  // (b) bypass global mode terbuka dihapus 2026-12-10 -> tidak ada jalur lagi.
  // Dulu: 'if (!API_KEY) return true' -> relay jadi open proxy begitu api-key.txt hilang.
  if (!API_KEY) return false;
  return hasKey(req, url);
}
// Key API untuk panggilan loopback internal (mis. /m4/verify, /m4/status).
// Di container Northflank file state lokal tidak ada -> pakai API_KEY in-memory
// (dari env POOL_RELAY_API_KEY / secret). Di laptop, file state adalah fallback.
function localApiKey() {
  if (API_KEY) return API_KEY;
  try { return fs.readFileSync(path.join(os.homedir(), '.minimax-code-rotate', 'api-key.txt'), 'utf8').trim(); } catch (e) { return ''; }
}
async function sseStart(res) {
  cors(res);
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
}
function sseSend(res, obj) {
  res.write('data: ' + JSON.stringify(obj) + '\n\n');
}

// ---------- upstream: agent cloud ----------
async function cloudGet(token, p) {
  const url = 'https://agent.minimax.io' + p;
  const headers = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json' }, signHeaders(p, ''));
  const res = await fetch(url, { headers });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  return { status: res.status, json, text };
}
async function cloudPostJson(token, p, body) {
  const url = 'https://agent.minimax.io' + p;
  const text = JSON.stringify(body);
  const headers = Object.assign({ Authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'application/json' }, signHeaders(p, text));
  const res = await fetch(url, { method: 'POST', headers, body: text });
  const t2 = await res.text();
  let json = null; try { json = JSON.parse(t2); } catch (e) {}
  return { status: res.status, json, text: t2 };
}
async function cloudPost(token, p, body) {
  const url = 'https://agent.minimax.io' + p;
  const text = JSON.stringify(body);
  const headers = Object.assign({ Authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'text/event-stream' }, signHeaders(p, text));
  const res = await fetch(url, { method: 'POST', headers, body: text });
  return { status: res.status, res, text };
}

// ---------- JALUR M4: model dikunci ke MiniMax-M4 ----------
// M4 memakai kuota M-Plan (weekly limit) yang tidak ada di credit type2 pool.
// Kandidat akun M4: env pin > akun terverifikasi (state) > pool ranking.
const M4_ACCOUNTS_FILE = path.join(DIR, 'm4-accounts.json');
// D6 FIX: aktivator M-Plan (m4-activator.mjs) memakai STATE_FILE = <dir>/m4-accounts.json
// dengan field {accounts, pinned, updatedAt, cursor, fleet}. Dulu pool-relay menulis
// {accounts, at} ke file YANG SAMA -> setiap respons M4 sukses menghapus fleet,
// cursor, dan pinned milik aktivator (aktivasi M4 hilang sendiri setelah request pertama).
// Solusi: file terpisah untuk daftar akun yang SUDAH dilayani M4.
const M4_SERVED_FILE = path.join(DIR, 'm4-served.json');
// Aktivator M-Plan sisi server: verifikasi kuota + refresh token + pin otomatis.
const activator = createActivator({
  dir: DIR, log, mask,
  readPoolTokens: () => poolTokens() || {},
  writePoolTokens: (m) => poolMod.writePoolTokens(DIR, m),
});
// ---- SISTEM ATURAN M4 (rule engine) ----
// Semua akun kita diarahkan ke M4 lewat satu akun seed. Aturan ini yang menentukan
// pemaksaan model, jalur kandidat, fallback, dan "arming" flag kredit Token Plan.
const rules = createRules({ dir: DIR, log });
// --- Cache pool di memori: file 514KB / 1901 akun dibaca 20x per request ---
let POOL_MEM = { at: 0, tokens: null, rank: null };
const POOL_TTL = Number(process.env.POOL_RELAY_POOL_CACHE_TTL || 15000);
function poolRefresh() {
  try { POOL_MEM.tokens = poolMod.readPoolTokens(DIR) || {}; } catch (e) { POOL_MEM.tokens = {}; }
  try { POOL_MEM.rank = poolMod.readPoolRanking(DIR) || []; } catch (e) { POOL_MEM.rank = []; }
  POOL_MEM.at = Date.now();
}
// Paksa baca ulang file state (ranking/tokens) pada permintaan berikutnya.
function invalidatePoolCache() { POOL_MEM.at = 0; }
function poolTokens() {
  if (!POOL_MEM.tokens || Date.now() - POOL_MEM.at > POOL_TTL) poolRefresh();
  return POOL_MEM.tokens;
}
function poolRank() {
  if (!POOL_MEM.rank || Date.now() - POOL_MEM.at > POOL_TTL) poolRefresh();
  return POOL_MEM.rank;
}
// Ringkasan pool untuk /health & /app-status.
// Angka di sini harus mencerminkan POOL SEBENARNYA: jumlah akun di ledger
// (accounts.env), jumlah yang sudah terukur kreditnya, dan total kredit type-2.
// Sebelum ada pemindai ranking, semua angka ini 0 padahal pool berisi 1900 akun.
function poolSummary() {
  const rank = poolRank() || [];
  let ledger = 0;
  try { ledger = (poolMod.readPoolAccounts(accountsFile()).accounts || []).length; } catch (e) {}
  let withToken = 0;
  try {
    const toks = poolTokens() || {};
    const now = Date.now();
    for (const e of Object.keys(toks)) {
      const rec = toks[e] || {};
      if (rec.accessToken && (!rec.expiresAtMs || Number(rec.expiresAtMs) - now > 5 * 60 * 1000)) withToken++;
    }
  } catch (e) {}
  let exhausted = {};
  try { exhausted = poolMod.readPoolExhausted(DIR) || {}; } catch (e) {}
  const rk = rankingService ? rankingService.status() : null;
  return {
    poolAccounts: ledger || rank.length,
    poolLedgerAccounts: ledger,
    poolRankedAccounts: rank.length,
    poolAccountsWithToken: withToken,
    poolTotalCredit: Math.round(rank.reduce((a, b) => a + Number(b.credit || 0), 0)),
    poolExhausted: Object.keys(exhausted).length,
    poolRankingAt: rk ? Number(rk.rankingAt || 0) : 0,
    poolRankingScanned: rk ? Number(rk.scanned || 0) : 0,
    poolRankingFailed: rk ? Number(rk.failed || 0) : 0,
  };
}
configureBilling({ DIR, rules, m4Seed, readPoolTokens: () => (poolTokens() || {}) });

// ---- LAYERAN CHECK-IN HARIAN (bonus 400 kredit per akun pool) ----
const checkin = createCheckinService({
  dir: DIR,
  log: (m) => log(m),
  mask: (e) => mask(e),
  readPoolTokens: () => poolTokens() || {},
  writePoolTokens: (m) => poolMod.writePoolTokens(DIR, m),
  busy: () => INFLIGHT
});
// ---- PEMINDAI RANKING KREDIT POOL ----
// Membuat credit-ranking.json di state dir (volume persisten /app/state) supaya:
//   1) /health & /app-status melaporkan pool sungguhan (sebelumnya 0),
//   2) rotasi memakai akun dengan kredit terbesar lebih dulu,
//   3) akun yang kreditnya habis ditandai di exhausted-accounts.json.
const rankingService = createRankingService({
  poolMod: poolMod,
  oauthMod: oauthMod,
  dir: DIR,
  log: (m) => log(m),
  mask: (e) => mask(e),
  accountsFile: () => accountsFile(),
  concurrency: Number(process.env.POOL_RELAY_RANKING_CONCURRENCY || 8),
  minCredit: MIN_CREDIT,
  loginBudget: Number(process.env.POOL_RELAY_RANKING_LOGIN_BUDGET || 30),
  // Ranking baru ditulis -> cache memori harus langsung kedaluwarsa,
  // supaya /health & /app-status tidak melapor 0 sampai 15 detik.
  onWritten: () => { invalidatePoolCache(); }
});
// Layanan konversi kredit type-2 (Free/Check-in) -> type-1 (Purchased) untuk M4.
// Kredensial akun pool (email|password): env -> file state container -> file laptop.
const ACCOUNTS_FILE_CANDIDATES = [
  process.env.MM_ROTATE_ACCOUNTS || '',
  path.join(DIR, 'accounts.env'),
  path.join(os.homedir(), 'Desktop', '.env'),
].filter(Boolean);
function accountsFile() {
  for (const f of ACCOUNTS_FILE_CANDIDATES) { try { if (fs.existsSync(f)) return f; } catch (e) {} }
  return '';
}
const creditService = createCreditService({
  dir: DIR, log, mask,
  readPoolTokens: () => poolTokens() || {},
  writePoolTokens: (m) => poolMod.writePoolTokens(DIR, m),
  // Self-healing: token pool mati -> login ulang dengan email+password.
  loginAccount: async (email) => {
    if (!oauthMod || !oauthMod.loginWithPassword) return null;
    const file = accountsFile();
    if (!file) return null;
    try {
      const { accounts } = poolMod.readPoolAccounts(file);
      const acc = (accounts || []).find((a) => String(a.email).toLowerCase() === String(email).toLowerCase());
      if (!acc) return null;
      const r = await oauthMod.loginWithPassword(acc.email, acc.password);
      if (!r || !r.ok || !r.accessToken) return null;
      log('login ulang akun ' + String(email).slice(0, 3) + '*** berhasil');
      return { accessToken: r.accessToken, refreshToken: r.refreshToken || '', expiresAtMs: r.expiresAtMs };
    } catch (e) { return null; }
  },
});
// FITUR OWNER: konversi type-2 -> type-1-equivalent di pembukuan kita sendiri +
// rationing per akun + akuntansi biaya M4 per request (harga API resmi MiniMax).
const creditEngine = createCreditEngine({ dir: DIR, log, mask, rules });
// Jalur konversi type-2 -> type-1: type-2 yang belum dipakai jadi type-1 relay,
// dengan cap per akun, rasio dari rules, dan masa berlaku mengikuti batch asal.
const convertLedger = convertMod.createConvertLedger({ dir: DIR, log: (m) => log('convert: ' + m), rules });
// Metering & penagihan usage LLM di luar server MiniMax: biaya dihitung dari
// 'usage' respons memakai harga API resmi, dicatat lokal per tenant, kuota ditegakkan.
const usageMeter = createUsageMeter({ dir: DIR, log, rules });
// Pastikan akun punya record engine (pledge dari ledger) -> charge() tegak.
function ensurePledge(email) {
  if (!email) return;
  try {
    if (creditEngine.allowance(email)) return;
    const led = creditService.ledger();
    const a = (led.accounts || {})[email] || {};
    creditEngine.pledge(email, Number(a.type1 || 0), Number(a.type2 || 0));
  } catch (e) {}
}
// Konversi on-demand: akun yang baru dilayani langsung dikonversi dari type-2-nya
// (cap per akun, rasio dari rules, masa berlaku ikut batch asal) lalu dibelanjakan.
async function ensureConverted(email) {
  if (!email) return null;
  try {
    const led = creditService.ledger();
    const a = (led.accounts || {})[email] || {};
    let type2 = Number(a.type2 || 0);
    let type1 = Number(a.type1 || 0);
    let expire = 0;
    for (const rr of (Array.isArray(a.type2Rows) ? a.type2Rows : [])) { const e = Number(rr.expire_at_ms || 0); if (e > expire) expire = e; }
    // Akun belum pernah di-scan -> baca saldo type-2 langsung dari MiniMax.
    if (type2 <= 0) {
      const rec = (poolTokens() || {})[email] || {};
      const tok = rec.accessToken;
      if (tok) {
        const b = await creditService.balances(email, tok, '');
        if (b) {
          type1 = Number(b.type1 || 0);
          type2 = Number(b.type2 || 0);
          for (const rr of (Array.isArray(b.type2Rows) ? b.type2Rows : [])) { const e = Number(rr.expire_at_ms || 0); if (e > expire) expire = e; }
        }
      }
    }
    if (type2 <= 0) return null;
    return convertLedger.convertOne(email, type1, type2, expire);
  } catch (e) { return null; }
}
// HARDENING: buang key prototype-pollution (__proto__, constructor, prototype).
function sanitizePatch(obj, depth) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (depth > 8) return null;
  const out = Array.isArray(obj) ? [] : {};
  for (const k of Object.keys(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const v = obj[k];
    out[k] = (v && typeof v === 'object') ? sanitizePatch(v, depth + 1) : v;
  }
  return out;
}
function tenantOf(req) {
  try {
    const h = req.headers || {};
    const k = h['x-api-key'] || (String(h.authorization || '').toLowerCase().startsWith('bearer ') ? String(h.authorization).slice(7) : '');
    // HARDENING: x-tenant-id hanya dipercaya bila request memakai API key ADMIN relay.
    // Jika klien bebas menamai tenant sendiri, kuota harian per tenant bisa dirotasi.
    if (k && API_KEY && String(k) === String(API_KEY)) {
      const t = h['x-tenant-id'] || h['x-tenant'] || h['x-client-id'];
      if (t) return 'admin:' + String(t).slice(0, 48);
    }
    if (k) return 'key:' + crypto.createHash('sha256').update(String(k)).digest('hex').slice(0, 12);
    if (sessionFromReq(req)) return 'web-shell';
    const ip = (req.socket && req.socket.remoteAddress) || 'lokal';
    return 'ip:' + String(ip);
  } catch (e) { return 'unknown'; }
}
function reqPath(req) {
  try { return new URL(req.url || '/', 'http://relay.local').pathname; } catch (e) { return String(req.url || '/'); }
}
async function enforceM4Rules() {
  const rl = rules.get();
  const seed = await m4Seed();
  if (!seed || !seed.accessToken) return { ok: false, reason: 'belum ada akun seed' };
  const gid = seed.gid || '';
  const out = { ok: true, seed: mask(String(seed.email || 'seed@m4')), gid: !!gid, actions: [] };
  const put = async (p, b) => {
    try {
      const text = JSON.stringify(b);
      const h = Object.assign({ Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, signHeaders(p, text));
      if (gid) h['X-Group-Id'] = gid;
      const r = await fetch('https://platform.minimax.io' + p, { method: 'PUT', headers: h, body: text });
      const t = await r.text();
      out.actions.push({ path: p, status: r.status, body: t.slice(0, 180) });
    } catch (e) { out.actions.push({ path: p, error: String((e && e.message) || e) }); }
  };
  if (rl.credit && rl.credit.armCreditFirst) await put('/backend/account/token_plan_credit/credit_first_for_high_cost', { enabled: true });
  if (rl.credit && rl.credit.armFallback) await put('/backend/account/token_plan_credit/fallback', { enabled: true });
  try {
    const h = Object.assign({ Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, signHeaders('/backend/account/token_plan_credit', ''));
    if (gid) h['X-Group-Id'] = gid;
    const r = await fetch('https://platform.minimax.io/backend/account/token_plan_credit', { headers: h });
    const j = await r.json().catch(() => null);
    out.entitlements = j ? { total_credits: j.total_credits, remaining_credits: j.remaining_credits, credit_first_for_high_cost: j.enable_credit_first_for_high_cost, fallback: j.token_plan_credit_fallback_enabled } : null;
  } catch (e) {}
  return out;
}
// Gate entitlemen M4: kalau akun seed tidak punya kredit Token Plan (type-1)
// dan tidak ada akun M-Plan terverifikasi, lewati percobaan M4 (hemat 2-4 detik)
// dan langsung pakai fallback. Cache 60 detik -> begitu kredit masuk, M4 asli
// otomatis dipakai lagi tanpa restart.
let m4EntGate = { at: 0, hasEntitlement: true, credits: 0, accountsWithMPlan: 0 };
async function m4HasEntitlement() {
  const rl = rules.get();
  if (!rl.credit || rl.credit.skipWhenNoEntitlement !== true) return true;
  const ttl = Number(rl.credit.entitlementTtlMs || 60000);
  if (Date.now() - m4EntGate.at < ttl) return m4EntGate.hasEntitlement;
  try {
    const seed = await m4Seed();
    const st = activator.status();
    const accountsWithMPlan = Number((st && st.accountsWithMPlan) || 0);
    let credits = 0;
    let seedMPlan = false;
    let seedMPlanPct = null;
    if (seed && seed.accessToken) {
      const gid = seed.gid || '';
      const h = Object.assign({ Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, signHeaders('/backend/account/token_plan_credit', ''));
      if (gid) h['X-Group-Id'] = gid;
      const r = await fetch('https://platform.minimax.io/backend/account/token_plan_credit', { headers: h });
      const j = await r.json().catch(() => null);
      credits = Number((j && j.total_credits) || 0);
      // D2 FIX: langganan M-Plan MURNI (kuota mingguan) TIDAK selalu menambah
      // total_credits type-1. Kalau seed punya kuota M-Plan, seed itu entitled
      // DAN layak jadi kandidat M4 -> probing coding_plan/remains (dengan
      // X-Group-Id + parse model_remains top-level, sama seperti aktivator).
      try {
        const pq = '/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop';
        const rh = Object.assign({ Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, signHeaders(pq, ''));
        if (gid) rh['X-Group-Id'] = gid;
        const rr = await fetch('https://platform.minimax.io' + pq, { headers: rh });
        const rj = await rr.json().catch(() => null);
        const rem = (rj && Array.isArray(rj.model_remains)) ? rj.model_remains
          : (rj && rj.data && Array.isArray(rj.data.model_remains) ? rj.data.model_remains : []);
        if (rem.length) {
          let wp = null, unlimited = false;
          for (const it of rem) {
            if (!it || typeof it !== 'object') continue;
            for (const k of ['current_weekly_remaining_percent', 'weekly_remaining_percent', 'current_weekly_percent', 'remaining_percent']) {
              if (it[k] !== undefined && it[k] !== null && wp === null) wp = Number(it[k]);
            }
            if (it.current_weekly_status === 3 || it.weekly_status === 3) unlimited = true;
          }
          seedMPlan = unlimited || (wp !== null && wp > 0);
          seedMPlanPct = wp;
        }
      } catch (e) { /* seed tanpa(group) -> biarkan credits yg jadi penentu */ }
    }
    // D1 FIX: entitlemen juga sah bila ada AKUN pool terverifikasi ber-M-Plan.
    // st.accounts = akun hasil verifikasi aktivator (bukan cuma window terakhir).
    const has = credits > 0 || accountsWithMPlan > 0 || seedMPlan;
    m4EntGate = { at: Date.now(), hasEntitlement: has, credits: credits, accountsWithMPlan: accountsWithMPlan, seedMPlan: seedMPlan, seedMPlanPct: seedMPlanPct };
    return has;
  } catch (e) { return true; }
}
let lastRuleEnforce = 0;
setInterval(() => {
  try {
    const rl = rules.get();
    const iv = Number((rl.credit && rl.credit.enforceIntervalMs) || 900000);
    if (!rl.enabled || !rl.credit || !rl.credit.armCreditFirst) return;
    if (Date.now() - lastRuleEnforce < iv) return;
    lastRuleEnforce = Date.now();
    enforceM4Rules().catch(() => {});
  } catch (e) {}
}, 60000).unref();
let m4AccountsCache = null;
function readM4Accounts() {
  if (m4AccountsCache) return m4AccountsCache;
  try {
    const j = JSON.parse(fs.readFileSync(M4_SERVED_FILE, 'utf8'));
    m4AccountsCache = (j && Array.isArray(j.accounts)) ? j.accounts.filter((e) => e && String(e).includes('@')) : [];
  } catch (e) { m4AccountsCache = []; }
  return m4AccountsCache;
}
function saveM4Accounts(list) {
  m4AccountsCache = list;
  // D6 FIX: tulis ke file TERPISAH, jangan sentuh m4-accounts.json milik aktivator.
  try { fs.writeFileSync(M4_SERVED_FILE, JSON.stringify({ accounts: list, at: Date.now() }, null, 2), 'utf8'); } catch (e) {}
}
// Ringkasan akun yang dilayani M4 lewat KREDIT TOKEN PLAN type-1 ("Purchased")
// tanpa M-Plan -> ini "type-2 menjadi type-1" di sisi relay: kredit yang dibeli
//(counted) tetap dianggap entitlemen M4, bukan sekadar no-subscription.
function m4CreditBacked() {
  try {
    const j = JSON.parse(fs.readFileSync(M4_ACCOUNTS_FILE, 'utf8'));
    const fleet = (j && j.fleet) || {};
    const out = [];
    for (const [email, f] of Object.entries(fleet)) {
      if (f && f.creditBacked && Number(f.credits || 0) > 0) {
        out.push({ email: mask(String(email).slice(0, 4) + '***'), credits: Number(f.credits || 0), checkedAt: Number(f.checkedAt || 0) });
      }
    }
    return out;
  } catch (e) { return []; }
}
// Sniffer usage pada SSE (Anthropic): ambil max input_tokens & output_tokens,
// lalu dipakai akuntansi biaya M4 (harga API resmi MiniMax).
function sniffUsage(stream, onUsage) {
  const dec = new TextDecoder();
  let buf = '', maxIn = 0, maxOut = 0;
  return stream.pipeThrough(new TransformStream({
    transform(chunk, ctrl) {
      ctrl.enqueue(chunk);
      buf = (buf + dec.decode(chunk, { stream: true })).slice(-16384);
      const mi = buf.match(/"input_tokens"\s*:\s*(\d+)/g);
      const mo = buf.match(/"output_tokens"\s*:\s*(\d+)/g);
      for (const s of (mi || [])) { const v = Number((s.match(/(\d+)/) || [])[1] || 0); if (v > maxIn) maxIn = v; }
      for (const s of (mo || [])) { const v = Number((s.match(/(\d+)/) || [])[1] || 0); if (v > maxOut) maxOut = v; }
    },
    flush() { try { onUsage({ input_tokens: maxIn, output_tokens: maxOut, cache_read_input_tokens: 0 }); } catch (e) {} }
  }));
}
function markM4Account(email) {
  if (!email) return;
  const list = readM4Accounts();
  if (list[0] === email) return;
  saveM4Accounts([email, ...list.filter((e) => e !== email)].slice(0, 10));
  log('akun M4 terverifikasi: ' + mask(email));
}
// Akun SEED ber-M-Plan: satu akun berbayar (mis. Starter $10) dilayani ke
// seluruh pool lewat relay. Token + group id disimpan di m4-seed.json (state dir).
const M4_SEED_FILE = path.join(DIR, 'm4-seed.json');
let m4SeedCache = null;
async function m4Seed() {
  if (m4SeedCache && Date.now() - m4SeedCache.at < 60000) return m4SeedCache.data;
  let data = null;
  try { data = JSON.parse(fs.readFileSync(M4_SEED_FILE, 'utf8')); } catch (e) {}
  // Token OAuth berumur 12 jam -> refresh otomatis lewat account.minimax.io.
  if (data && data.refreshToken && Number(data.expiresAtMs || 0) - 120000 < Date.now()) {
    try {
      const form = new URLSearchParams({
        client_id: 'mcode-public', grant_type: 'refresh_token',
        refresh_token: data.refreshToken, scope: 'agent.default', audience: 'agent-backend',
      }).toString();
      const r = await fetch('https://account.minimax.io/oauth2/token', {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.77' }, body: form,
      });
      const j = await r.json().catch(() => null);
      if (j && j.access_token) {
        data.accessToken = j.access_token;
        data.refreshToken = j.refresh_token || data.refreshToken;
        data.expiresAtMs = Date.now() + Number(j.expires_in || 43200) * 1000;
        try { fs.writeFileSync(M4_SEED_FILE, JSON.stringify(data, null, 2), 'utf8'); log('M4 seed token di-refresh'); } catch (e) {}
      }
    } catch (e) {}
  }
  m4SeedCache = { data, at: Date.now() };
  return data;
}
async function m4Candidates() {
  const lim = Number(process.env.POOL_RELAY_M4_CANDIDATES || (rules.get().account && rules.get().account.maxCandidates) || 6);
  const out = [];
  const seen = new Set();
  const push = (cred) => {
    if (!cred || !cred.email || seen.has(cred.email) || out.length >= lim) return;
    seen.add(cred.email); out.push(cred);
  };
  // 0) SEED: satu akun ber-M-Plan (mis. Starter $10) dilayani ke seluruh pool.
  const seed = await m4Seed();
  if (seed && seed.accessToken) {
    push({ email: String(seed.email || 'seed@m4'), token: seed.accessToken, gid: seed.gid || '' });
    log('M4 seed dipakai: ' + mask(seed.email) + (seed.gid ? ' (gid ok)' : ' (tanpa gid)'));
  }
  // 0b) FLEET M-PLAN: dipilih berdasarkan sisa kuota (bukan round-robin),
  //    akun terkuras dikarantina, token di-refresh otomatis.
  const fleetPicks = await activator.pickCandidates([]);
  for (const c of fleetPicks) push(c);
  // 1) pin eksplisit (env) - boleh akun M-Plan di luar pool
  const pin = String(process.env.POOL_RELAY_M4_ACCOUNT || '').trim();
  if (pin) {
    const c = await credForEmail(pin);
    if (c) push(c); else log('WARN akun M4 pin ' + mask(pin) + ' tidak punya token valid');
  }
  // 2) akun yang pernah berhasil (state m4-accounts.json)
  for (const e of readM4Accounts()) { if (out.length >= lim) break; const t = tokenOf(e); if (t) push(t); }
  // 3) pool ranking (kredit terbesar) sebagai cadangan
  for (const a of (poolRank() || [])) { if (out.length >= lim) break; const t = tokenOf(a.email); if (t) push(t); }
  return out;
}
// Deteksi error kredit di body (HTTP 200 + base_resp 1008/50110).
function isCreditErrorText(txt) {
  if (!txt) return false;
  if (/"status_code"\s*:\s*(1008|50110)/.test(txt)) return true;
  if (/"code"\s*:\s*1008/.test(txt)) return true;
  if (/insufficient[_ ]balance/i.test(txt)) return true;
  return false;
}
// POST upstream (jalur normal /v1/*) dengan rotasi akun:
// 401 (token invalid) / 402 (kredit habis) / 403 -> pindah ke akun pool berikutnya.
import { tryApiMode, apiModeStatus, resolveApiMode, apiUpstream } from './api-mode.mjs';
import { configureBilling, apiModeAccount } from './billing-account.mjs';
async function poolUpstream(path, upstreamBody) {
  const apiHit = await tryApiMode(path, upstreamBody, () => m4Seed());
  if (apiHit) return { status: 200, res: apiHit.res, text: '', account: apiHit.account, apiMode: true };
  const lim = Number(process.env.POOL_RELAY_LLM_TRY || 12);
  const text = JSON.stringify(upstreamBody);
  let last = null;
  for (let i = 0; i < lim; i++) {
    let pool = null;
    try { pool = await poolCred(); }
    catch (e) { return { status: 502, res: null, text: JSON.stringify({ error: { message: 'tidak ada akun pool dengan kredit cukup' } }), account: null }; }
    if (!pool) return { status: 502, res: null, text: JSON.stringify({ error: { message: 'tidak ada akun pool dengan kredit cukup' } }), account: null };
    // PENGAMAN: akun OWNER tidak boleh pernah jadi payer request LLM.
    if (String(pool.email || '').toLowerCase() === OWNER_EMAIL) {
      markBadAccount(pool.email);
      log('payer owner ditolak (owner bukan payer) -> lanjut akun pool berikutnya');
      continue;
    }
    const headers = Object.assign({
      Authorization: 'Bearer ' + pool.token, 'content-type': 'application/json',
      accept: upstreamBody.stream ? 'text/event-stream' : 'application/json',
      'anthropic-version': '2023-06-01',
    }, signHeaders(path, text));
    let res = null;
    try { res = await fetch(LLM_ORIGIN + path, { method: 'POST', headers, body: text }); }
    catch (e) { last = { status: 502, res: null, text: JSON.stringify({ error: { message: 'upstream gagal: ' + ((e && e.message) || e) } }), account: pool.email }; continue; }
    if ([401, 402, 403].includes(res.status)) {
      const t = await res.text();
      last = betterError(last, { status: res.status, res: null, text: t, account: pool.email });
      // 401 = token dicabut -> jangan dipakai lagi selama TTL
      if (res.status === 401) markBadAccount(pool.email);
      // 402 = kredit akun ini habis -> tandai, jangan dicoba lagi
      if (res.status === 402) { try { poolMod.markPoolExhausted(DIR, pool.email, 0); } catch (e) {} }
      log('LLM akun ' + mask(pool.email) + ' -> HTTP ' + res.status + ' (ganti akun)');
      continue;
    }
    // Error kredit di body 200 (base_resp 1008 / "insufficient balance") ->
    // harus dianggap kredit habis & ganti akun, bukan diteruskan ke klien.
    const ct0 = String(res.headers.get('content-type') || '').toLowerCase();
    const isTextual0 = ct0.indexOf('json') !== -1 || ct0.indexOf('text/') !== -1 || ct0.indexOf('event-stream') !== -1;
    if (res.status === 200 && !upstreamBody.stream && isTextual0) {
      try {
        const t2 = await res.text();
        if (isCreditErrorText(t2)) {
          try { poolMod.markPoolExhausted(DIR, pool.email, 0); } catch (e) {}
          last = betterError(last, { status: 402, res: null, text: t2, account: pool.email });
          log('LLM akun ' + mask(pool.email) + ' -> insufficient balance di body (ganti akun)');
          continue;
        }
        return { status: 200, res: new Response(t2, { status: 200, headers: res.headers }), text: '', account: pool.email };
      } catch (e) {}
    }
    return { status: res.status, res, text: '', account: pool.email };
  }
  return last || { status: 502, res: null, text: '', account: null };
}
// POST upstream M4 dengan rotasi akun: 401/402/403 -> coba akun berikutnya.
// Body error upstream diteruskan ke klien supaya alasan (mis. 402) terlihat.
async function m4Upstream(path, upstreamBody, candidates) {
  const text = JSON.stringify(upstreamBody);
  let last = null;
  for (const cred of candidates) {
    const headers = Object.assign({
      Authorization: 'Bearer ' + cred.token,
      'content-type': 'application/json',
      accept: upstreamBody.stream ? 'text/event-stream' : 'application/json',
      'anthropic-version': '2023-06-01',
    }, signHeaders(path, text));
    // Seed M-Plan butuh X-Group-Id (tanpa itu platform -> 403 / "not belong to group").
    if (cred.gid) headers['X-Group-Id'] = cred.gid;
    let res;
    try { res = await fetch(LLM_ORIGIN + path, { method: 'POST', headers, body: text }); }
    catch (e) { log('M4 upstream gagal: ' + ((e && e.message) || e)); continue; }
    if ([401, 402, 403].includes(res.status)) {
      const t = await res.text();
      last = betterError(last, { status: res.status, res: null, text: t, account: cred.email });
      if (res.status === 401) markBadAccount(cred.email);
      // Klasifikasi gate:
      //   50110            -> kuota M-Plan HABIS -> karantina + lepas dari daftar
      //   402 tanpa 50110  -> akun TIDAK PUNYA langganan M-Plan -> lepas dari daftar,
      //                       JANGAN karantina (bukan masalah kuota)
      const quotaExhausted = t.indexOf('50110') !== -1;
      if (quotaExhausted) activator.markExhausted(cred.email);
      else if (res.status === 402) activator.markNoSubscription(cred.email);
      activator.recordUse(cred.email, res.status, t);
      log('M4 akun ' + mask(cred.email) + ' -> HTTP ' + res.status + ' (ganti akun)');
      continue;
    }
    const ct0 = String(res.headers.get('content-type') || '').toLowerCase();
    const isTextual0 = ct0.indexOf('json') !== -1 || ct0.indexOf('text/') !== -1 || ct0.indexOf('event-stream') !== -1;
    // Error kredit di body 200 (base_resp 1008 / "insufficient balance") -> ganti akun.
    if (res.status === 200 && !upstreamBody.stream && isTextual0) {
      try {
        const t3 = await res.text();
        if (isCreditErrorText(t3)) {
          last = betterError(last, { status: 402, res: null, text: t3, account: cred.email });
          activator.recordUse(cred.email, 402, t3);
          log('M4 akun ' + mask(cred.email) + ' -> insufficient balance di body (ganti akun)');
          continue;
        }
        return { status: 200, res: new Response(t3, { status: 200, headers: res.headers }), text: '', account: cred.email };
      } catch (e) {}
    }
    activator.recordUse(cred.email, res.status, '');
    markM4Account(cred.email);
    // D10 FIX: laporkan model NYATA yang dilayani upstream. upstreamRes dipakai
    // handleAnthropic/handleOpenAI untuk set header x-relay-model-actual, supaya
    // header tidak pernah mengklaim M4 padahal upstream melayani model lain.
    let actualModel = null;
    try {
      const ct = String(res.headers && res.headers.get && res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 200 && !upstreamBody.stream && ct.indexOf('json') !== -1) {
        const clone = res.clone();
        const j = await clone.json().catch(() => null);
        if (j && j.model) actualModel = String(j.model);
      }
    } catch (e) {}
    return { status: res.status, res, text: '', account: cred.email, actualModel: actualModel };
  }
  return last || { status: 502, res: null, text: '', account: null };
}

// ---------- handler LLM: Anthropic-compatible & OpenAI-compatible ----------
// opts: { forceModel: string, m4: bool } - forceModel menimpa model dari body klien.
async function handleAnthropic(req, res, opts) {
  const o = opts || {};
  const raw = await bodyOf(req);
  let body; try { body = JSON.parse(raw); } catch (e) { return json(res, 400, { error: { message: 'body bukan JSON' } }); }
  const tenant = tenantOf(req);
  const quota = usageMeter.quotaOf(tenant);
  if (usageMeter.config().enabled && usageMeter.config().enforce && quota.exceededAny) {
    return json(res, 429, { error: { type: 'quota_exceeded', message: 'kuota usage tenant ' + tenant + ' habis', quota: quota } });
  }
  const rlDec = rules.evaluate({ path: reqPath(req), requestedModel: body.model, m4: !!o.m4 });
  const useM4 = !!o.m4 || rlDec.wantsM4;
  const model = o.forceModel ? o.forceModel : (useM4 ? rlDec.model : (body.model || DEFAULT_MODEL));
  const upstreamBody = {
    model,
    max_tokens: body.max_tokens || 1024,
    messages: body.messages || [],
    stream: body.stream === true,
    ...(body.system ? { system: body.system } : {}),
    ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
  };
  const upath = '/mavis/api/v1/llm/v1/messages';
  let upstream = null;
  let m4Account = null;
  // D10 FIX: model yang BENAR-BENAR dilayani upstream (bukan yang diminta).
  let m4ActualModel = null;
  if (useM4) {
    const entitled = await m4HasEntitlement();
    const r = entitled
      ? await m4Upstream(upath, upstreamBody, await m4Candidates())
      : { status: 402, res: null, text: JSON.stringify({ type: 'error', error: { type: 'insufficient_balance_error', message: 'M4 butuh M-Plan atau kredit Token Plan (type-1) pada akun seed' } }), account: null };
    if (!r.res) {
      // Fallback sesuai aturan: hanya untuk path generic, hanya bila diizinkan.
      if (rlDec.allowFallback && rlDec.fallbackModel) {
        const fbBody = Object.assign({}, upstreamBody, { model: rlDec.fallbackModel });
        const fr = await poolUpstream(upath, fbBody);
        if (fr.res) {
          cors(res);
          res.setHeader('x-relay-fallback', '1');
          res.setHeader('x-relay-model-requested', String(model));
          res.setHeader('x-relay-model-actual', rlDec.fallbackModel);
          res.setHeader('x-relay-rule', rlDec.reason);
          if (!body.stream) {
            const ftext = await fr.res.text();
            try { const fj = JSON.parse(ftext); if (fj && fj.usage) { const um = usageMeter.record({ tenant: tenant, model: fj.model || rlDec.fallbackModel, usage: fj.usage, account: fr.account || null, source: 'relay-fallback' }); res.setHeader('x-relay-usage-cost', String(um.cost)); res.setHeader('x-relay-usage-tokens', String(um.totalTokens));
              // Saldo type-1 hasil konversi (type-2 -> type-1) terpakai saat M4 dilayani via fallback.
              try { await ensureConverted(fr.account || ''); const cv = convertLedger.consume(fr.account || '', um.cost); if (cv && cv.from === 'converted') res.setHeader('x-relay-type1-remaining', String(cv.remaining)); } catch (e2) {}
            } } catch (e) {}
            res.writeHead(fr.res.status, { 'content-type': 'application/json; charset=utf-8' });
            return res.end(ftext);
          }
          await sseStart(res);
          const fsrc = sniffUsage(fr.res.body, (u) => { try { usageMeter.record({ tenant: tenant, model: rlDec.fallbackModel, usage: u, account: fr.account || null, source: 'relay-fallback' }); } catch (e) {} try { const cc = creditEngine.costOf(u); ensureConverted(fr.account || '').then(() => { const cv = convertLedger.consume(fr.account || '', cc.cost); if (cv && cv.from === 'converted') log('type-1 konversi terpakai, sisa ' + cv.remaining); }).catch(() => {}); } catch (e2) {} });
          const rdr = fsrc.getReader(); const dec2 = new TextDecoder();
          for (;;) { const { value, done } = await rdr.read(); if (done) break; res.write(dec2.decode(value, { stream: true })); }
          res.write('data: [DONE]\n\n');
          return res.end();
        }
      }
      const t = r.text || JSON.stringify({ error: { type: 'insufficient_balance_error', message: 'M4 butuh M-Plan atau kredit Token Plan pada akun seed (belum ada entitlemen)' } });
      cors(res);
      res.setHeader('x-relay-model-requested', String(model));
      res.setHeader('x-relay-rule', rlDec.reason);
      res.writeHead(r.status || 502, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(t);
    }
    upstream = r.res;
    m4Account = r.account || null;
    m4ActualModel = r.actualModel || null;
    try { res.setHeader('x-relay-model', String(model)); res.setHeader('x-relay-rule', rlDec.reason); } catch (e) {}
  } else {
    const r = await poolUpstream(upath, upstreamBody);
    if (!r.res) {
      const t = r.text || JSON.stringify({ error: { message: 'semua akun pool gagal' } });
      cors(res);
      res.writeHead(r.status || 502, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(t);
    }
    upstream = r.res;
  }
  if (!body.stream) {
    cors(res);
    const txt = await upstream.text();
    // D11 FIX: jj di-hoist ke luar blok try. SebelumnyaJJ hanya hidup di dalam
    // blok try, lalu dipakai lagi di setHeader di bawah -> ReferenceError yang
    // tertelan catch -> header x-relay-model-actual hilang diam-diam.
    let jj = null;
    try {
      jj = JSON.parse(txt);
      if (jj && jj.usage) {
        const um = usageMeter.record({ tenant: tenant, model: jj.model || model, usage: jj.usage, account: m4Account, source: 'relay' });
        res.setHeader('x-relay-usage-cost', String(um.cost));
        res.setHeader('x-relay-usage-tokens', String(um.totalTokens));
        if (m4Account && creditEngine.config().enabled) {
          ensurePledge(m4Account);
          const ch = creditEngine.charge(m4Account, jj.usage);
          if (ch) { res.setHeader('x-relay-m4-cost', String(ch.cost)); res.setHeader('x-relay-budget-remaining', String(ch.remaining)); log('M4 biaya ' + ch.email + ' $' + ch.cost + ' (dari ' + ch.from + ') sisa ' + ch.remaining); }
          // Saldo type-1 hasil konversi terpakai saat high-cost dilayani.
          try { await ensureConverted(m4Account); const cv = convertLedger.consume(m4Account, ch ? ch.cost : 0); if (cv && cv.from === 'converted') res.setHeader('x-relay-type1-remaining', String(cv.remaining)); } catch (e) {}
        }
      }
    } catch (e) {}
    // D10 FIX: pakai model NYATA dari upstream (jj.model) bila ada; fallback
    // ke model yang diminta relay hanya kalau upstream tidak menyatakannya.
    try { res.setHeader('x-relay-model-actual', String(m4ActualModel || (jj && jj.model) || model)); } catch (e) {}
    res.writeHead(upstream.status, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(txt);
  }
  try { res.setHeader('x-relay-model-actual', String(model)); } catch (e) {}
  await sseStart(res);
  const src = sniffUsage(upstream.body, (u) => { try { usageMeter.record({ tenant: tenant, model: model, usage: u, account: m4Account, source: 'relay' }); } catch (e) {} try { if (m4Account && creditEngine.config().enabled) { ensurePledge(m4Account); const ch = creditEngine.charge(m4Account, u); if (ch) log('M4 biaya ' + ch.email + ' $' + ch.cost + ' (dari ' + ch.from + ') sisa ' + ch.remaining); try { ensureConverted(m4Account).then(() => { const cv = convertLedger.consume(m4Account, ch ? ch.cost : 0); if (cv && cv.from === 'converted') log('type-1 konversi terpakai, sisa ' + cv.remaining); }).catch(() => {}); } catch (e2) {} } } catch (e) {} });
  const reader = src.getReader(); const dec = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    res.write(dec.decode(value, { stream: true }));
  }
  res.write('data: [DONE]\n\n');
  return res.end();
}

async function handleOpenAI(req, res, opts) {
  const o = opts || {};
  const raw = await bodyOf(req);
  let body; try { body = JSON.parse(raw); } catch (e) { return json(res, 400, { error: { message: 'body bukan JSON' } }); }
  const msgs = (body.messages || []).map((m) => ({ role: m.role, content: m.content }));
  const tenant = tenantOf(req);
  const quota = usageMeter.quotaOf(tenant);
  if (usageMeter.config().enabled && usageMeter.config().enforce && quota.exceededAny) {
    return json(res, 429, { error: { type: 'quota_exceeded', message: 'kuota usage tenant ' + tenant + ' habis', quota: quota } });
  }
  const rlDec = rules.evaluate({ path: reqPath(req), requestedModel: body.model, m4: !!o.m4 });
  const useM4 = !!o.m4 || rlDec.wantsM4;
  const model = o.forceModel ? o.forceModel : (useM4 ? rlDec.model : (body.model || DEFAULT_MODEL));
  const upstreamBody = {
    model,
    max_tokens: body.max_tokens || 1024,
    messages: msgs,
    stream: body.stream === true,
  };
  const upath = '/mavis/api/v1/llm/v1/messages';
  let upstream = null;
  let m4Account = null;
  // D10 FIX: model yang BENAR-BENAR dilayani upstream (bukan yang diminta).
  let m4ActualModel = null;
  if (useM4) {
    const entitled = await m4HasEntitlement();
    const r = entitled
      ? await m4Upstream(upath, upstreamBody, await m4Candidates())
      : { status: 402, res: null, text: JSON.stringify({ type: 'error', error: { type: 'insufficient_balance_error', message: 'M4 butuh M-Plan atau kredit Token Plan (type-1) pada akun seed' } }), account: null };
    if (!r.res) {
      // Fallback sesuai aturan: hanya untuk path generic, hanya bila diizinkan.
      if (rlDec.allowFallback && rlDec.fallbackModel) {
        const fbBody = Object.assign({}, upstreamBody, { model: rlDec.fallbackModel });
        const fr = await poolUpstream(upath, fbBody);
        if (fr.res) {
          cors(res);
          res.setHeader('x-relay-fallback', '1');
          res.setHeader('x-relay-model-requested', String(model));
          res.setHeader('x-relay-model-actual', rlDec.fallbackModel);
          res.setHeader('x-relay-rule', rlDec.reason);
          if (!body.stream) {
            const ftext = await fr.res.text();
            try { const fj = JSON.parse(ftext); if (fj && fj.usage) { const um = usageMeter.record({ tenant: tenant, model: fj.model || rlDec.fallbackModel, usage: fj.usage, account: fr.account || null, source: 'relay-fallback' }); res.setHeader('x-relay-usage-cost', String(um.cost)); res.setHeader('x-relay-usage-tokens', String(um.totalTokens));
              // Saldo type-1 hasil konversi (type-2 -> type-1) terpakai saat M4 dilayani via fallback.
              try { await ensureConverted(fr.account || ''); const cv = convertLedger.consume(fr.account || '', um.cost); if (cv && cv.from === 'converted') res.setHeader('x-relay-type1-remaining', String(cv.remaining)); } catch (e2) {}
            } } catch (e) {}
            res.writeHead(fr.res.status, { 'content-type': 'application/json; charset=utf-8' });
            return res.end(ftext);
          }
          await sseStart(res);
          const fsrc = sniffUsage(fr.res.body, (u) => { try { usageMeter.record({ tenant: tenant, model: rlDec.fallbackModel, usage: u, account: fr.account || null, source: 'relay-fallback' }); } catch (e) {} try { const cc = creditEngine.costOf(u); ensureConverted(fr.account || '').then(() => { const cv = convertLedger.consume(fr.account || '', cc.cost); if (cv && cv.from === 'converted') log('type-1 konversi terpakai, sisa ' + cv.remaining); }).catch(() => {}); } catch (e2) {} });
          const rdr = fsrc.getReader(); const dec2 = new TextDecoder();
          for (;;) { const { value, done } = await rdr.read(); if (done) break; res.write(dec2.decode(value, { stream: true })); }
          res.write('data: [DONE]\n\n');
          return res.end();
        }
      }
      const t = r.text || JSON.stringify({ error: { type: 'insufficient_balance_error', message: 'M4 butuh M-Plan atau kredit Token Plan pada akun seed (belum ada entitlemen)' } });
      cors(res);
      res.setHeader('x-relay-model-requested', String(model));
      res.setHeader('x-relay-rule', rlDec.reason);
      res.writeHead(r.status || 502, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(t);
    }
    upstream = r.res;
    m4Account = r.account || null;
    m4ActualModel = r.actualModel || null;
    try { res.setHeader('x-relay-model', String(model)); res.setHeader('x-relay-rule', rlDec.reason); } catch (e) {}
  } else {
    const r = await poolUpstream(upath, upstreamBody);
    if (!r.res) {
      const t = r.text || JSON.stringify({ error: { message: 'semua akun pool gagal' } });
      cors(res);
      res.writeHead(r.status || 502, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(t);
    }
    upstream = r.res;
  }
  if (!body.stream) {
    const raw2 = await upstream.text();
    let aj = null; try { aj = JSON.parse(raw2); } catch (e) {}
    let textOut = '';
    if (aj) {
      if (Array.isArray(aj.content)) textOut = aj.content.map((c) => c.text || '').join('');
      else if (typeof aj.content === 'string') textOut = aj.content;
      else if (aj.choices && aj.choices[0]) textOut = (aj.choices[0].message || {}).content || '';
    }
    const usage = (aj && aj.usage) || {};
    try { if (aj && aj.usage) { const um = usageMeter.record({ tenant: tenant, model: aj.model || model, usage: aj.usage, account: m4Account, source: 'relay' }); res.setHeader('x-relay-usage-cost', String(um.cost)); res.setHeader('x-relay-usage-tokens', String(um.totalTokens)); } } catch (e) {}
    const openaiShape = {
      id: 'chatcmpl-' + Date.now(),
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{ index: 0, message: { role: 'assistant', content: textOut }, finish_reason: 'stop' }],
      usage: {
        prompt_tokens: Number(usage.input_tokens || 0),
        completion_tokens: Number(usage.output_tokens || 0),
        total_tokens: Number(usage.total_tokens || 0),
      },
    };
    cors(res);
    // D10 FIX: model NYATA dari upstream (openaiShape.model) bila ada.
    try { res.setHeader('x-relay-model-actual', String(m4ActualModel || (aj && aj.model) || openaiShape.model || model)); } catch (e) {}
    res.writeHead(upstream.status, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(openaiShape));
  }
  try { res.setHeader('x-relay-model-actual', String(model)); } catch (e) {}
  await sseStart(res);
  const reader = upstream.body.getReader(); const dec = new TextDecoder(); let buf = ''; let id = 'chatcmpl-' + Date.now();
  const created = Math.floor(Date.now() / 1000);
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split('\n\n'); buf = parts.pop();
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const raw2 = line.slice(5).trim();
      if (raw2 === '[DONE]') continue;
      let j = null; try { j = JSON.parse(raw2); } catch (e) { continue; }
      const d = j.delta || {};
      const textOut = d.text || (j.content_block && j.content_block.text) || '';
      if (!textOut) continue;
      sseSend(res, { id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta: { content: textOut }, finish_reason: null }] });
    }
  }
  sseSend(res, { id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
  res.write('data: [DONE]\n\n');
  return res.end();
}

// ================= ROUTES =================
async function handle(req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;
  // SECURITY: deteksi injeksi akses (observabilitas saja, alur request tidak berubah).
  try {
    const probe = inspectRequest({ method: req.method, path: p, query: url.search || '', headers: req.headers || {} });
    if (probe.length) recordFindings(probe, { path: p, method: req.method });
  } catch (e) {}

  // OPTIONS: hanya path publik yang boleh 204. Path lain ikut gate auth,
  // supaya OPTIONS tidak jadi oracle enumerasi path (F-07).
  if (req.method === 'OPTIONS') {
    const o = String(req.headers.origin || '');
    const appOrigin = /^(app|file|chrome-extension|devtools):/i.test(o);
    if (PUBLIC_PATHS.has(p) || appOrigin) {
      cors(res); corsOrigin(res, req);
      res.writeHead(204, { 'access-control-max-age': '600' });
      return res.end();
    }
  }

  // ---------- AUTH GATE GLOBAL ----------
  // Hanya /health (minim), /chat (shell statis) dan /favicon.ico yang publik.
  // Semua path lain WAJIB punya API key atau cookie sesi -> mencegah open proxy.
  if (!PUBLIC_PATHS.has(p)) {
    const qKey = url.searchParams.get('key');
    if (p === '/' && qKey && API_KEY && qKey === API_KEY) {
      // Tukar key -> cookie sesi, lalu buang key dari URL (jangan bocor di history/referrer).
      url.searchParams.delete('key');
      const clean = url.pathname + (url.search ? url.search : '');
      res.writeHead(302, { location: clean, 'set-cookie': sessionCookie(), 'cache-control': 'no-store' });
      return res.end();
    }
    if (!authorized(req, url)) {
      // Browser (Accept: text/html) -> halaman login; klien API -> 401 JSON.
      const accept = String(req.headers.accept || '');
      if (p === '/' && accept.includes('text/html')) {
        const html = fs.readFileSync(path.join(HERE, 'web', 'login.html'), 'utf8');
        res.writeHead(401, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(html);
      }
      return json(res, 401, errBody(p, 'authentication_error', 'API key pool wajib (x-api-key / Authorization: Bearer / ?key=)'));
    }
    // Anti-CSRF / anti-abuse: request lintas-origin ke path app ditolak.
    const origin = req.headers.origin;
    if (origin) {
      // Origin non-http (app://, file://, chrome-extension://) = app desktop.
      // Browser web tidak bisa memalsukan Origin seperti itu -> aman diizinkan.
      const isAppOrigin = /^(app|file|chrome-extension|devtools):/i.test(String(origin));
      let ohost = '';
      try { ohost = new URL(origin).host; } catch (e) {}
      const selfHost = String(req.headers.host || '');
      if (!isAppOrigin && ohost && ohost !== selfHost) {
        return json(res, 403, errBody(p, 'forbidden', 'cross-origin ditolak'));
      }
    }
    if (rateLimited(req, p)) {
      cors(res);
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'retry-after': '60' });
      return res.end(JSON.stringify(errBody(p, 'rate_limit_error', 'terlalu banyak permintaan')));
    }
  }

  // Gate token admin (keputusan Bunny 2026-12-11 20:57): endpoint kendali
  // identitas owner + kredit relay WAJIB token admin, mesmo saat mode terbuka.
  // Endpoint LLM (/v1/*, /m4/messages, /api/agent/*) dan status tetap terbuka.
  if (isAdminPath(p) && !adminOk(req)) {
    log('401 endpoint kendali ditolak (tanpa token admin): ' + p);
    return json(res, 401, errBody(p, 'authentication_error', 'endpoint kendali butuh token admin (header x-relay-admin)'));
  }

  if (p === '/health') {
    // Minimal untuk publik; detail pool hanya bila terotorisasi.
    if (!openOk(req, url)) {
      return json(res, 200, {
        // PUBLIK: hanya status minimal. Jangan bocorkan email owner, status
        // pin, atau komposisi pool ke anonim (kebocoran secret = temuan kritis).
        ok: true, service: 'pool-relay', authRequired: AUTH_REQUIRED,
        poolTurnMode: String(process.env.POOL_RELAY_POOL_TURN || 'always'),
      });
    }
    const rank = poolRank();
    const ps = poolSummary();
    return json(res, 200, {
      ok: true, service: 'pool-relay', upstream: 'https://agent.minimax.io',
      apiKeyConfigured: !!API_KEY, authRequired: AUTH_REQUIRED,
      poolAccounts: ps.poolAccounts,
      poolLedgerAccounts: ps.poolLedgerAccounts,
      poolRankedAccounts: ps.poolRankedAccounts,
      poolAccountsWithToken: ps.poolAccountsWithToken,
      poolExhausted: ps.poolExhausted,
      poolTotalCredit: ps.poolTotalCredit,
      poolRankingAt: ps.poolRankingAt,
      poolRankingScanned: ps.poolRankingScanned,
      ownerEmail: mask(ownerEmailOf()), ownerPinned: !!(ownerCredFile && ownerCredFile.accessToken),
      ownerInPool: rank.some((a) => String(a.email || '').toLowerCase() === OWNER_EMAIL),
      poolTurnMode: String(process.env.POOL_RELAY_POOL_TURN || 'always'),
    });
  }

  // UI chat ringkas kita -> /chat (shell publik). Root '/' dipakai app ASLI.
  if (p === '/chat' || p === '/chat/' || p === '/index.html') {
    cors(res);
    const html = fs.readFileSync(path.join(HERE, 'web', 'index.html'), 'utf8')
      .replace(/__OPEN_MODE__/g, 'false');
    // TEMUAN KRITIS 2026-12-10: cookie sesi dulu diberikan ke SEMUA pengunjung
    // /chat tanpa key. Cookie itu yang membypass gate API key untuk semua path
    // lain (sessionSecret diturunkan dari API_KEY, tapi tokennya gratis untuk
    // siapa pun yangigganti ke /chat). PERBAIKAN: cookie hanya issued bila
    // request sudah terotorisasi (API key / cookie sesi valid).
    if (hasKey(req, url)) { try { issueSession(res); } catch (e) {} }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }

  // Status: akun pool yang dipakai app-proxy + sisa kreditnya (disamarkan).
  if (p === '/app-status') {
    // HARDENING: detail status hanya untuk terotorisasi; anonim dapat ringkasan minimal.
    if (!OPEN_ACCESS && !hasKey(req, url)) return json(res, 200, { ok: true, service: 'pool-relay', authRequired: AUTH_REQUIRED });
    const a = await appCred();
    const ident = await appIdentityInfo();
    const rank = poolRank() || [];
    const ps = poolSummary();
    // PAYER request LLM = KREDIT POOL CODE (koreksi owner 2026-12-11 22:28).
    // Akun OWNER tidak pernah jadi payer: rotasi LLM tetap pool (exclude OWNER_EMAIL).
    let payerAccount = null;
    let payerCredit = null;
    try {
      const pp = await poolCred({ rotate: false });
      if (pp && String(pp.email || '').toLowerCase() !== OWNER_EMAIL) {
        payerAccount = String(pp.email).slice(0, 4) + '***@' + String(pp.email).split('@')[1];
        payerCredit = await liveCredit(pp.email, pp.token);
      }
    } catch (e) { /* payer tidak terbaca -> null, jangan gagalkan status */ }
    // IDENTITAS dari BINDING owner (owner-cred.json terpasang), bukan dari akun
    // pool yang kebetulan dipakai saat kredensial owner kedaluwarsa. Status
    // kredensial owner dilaporkan TERPISAH supaya jujur (Amandemen 1).
    const ownerBound = !!ownerCredFile;
    const ownerExp = Number((ownerCredFile && ownerCredFile.expiresAtMs) || 0);
    const ownerFresh = ownerBound && (!ownerExp || ownerExp - 120000 > Date.now());
    const liveAccount = a ? (String(a.email).toLowerCase() === OWNER_EMAIL ? OWNER_EMAIL : (String(a.email).slice(0, 4) + '***@' + String(a.email).split('@')[1])) : null;
    return json(res, 200, {
      lane: 'pool',
      payer: 'pool',
      payerRole: 'pool-credit',
      payerSource: 'pool-credit',
      payerAccount: payerAccount,
      payerCredit: payerCredit,
      ownerExcludedFromPayer: true,
      uiIdentity: ownerBound ? OWNER_EMAIL : (ident.name || 'MiniMax504995'),
      uiIdentityName: ident.name || '',
      uiIdentityLocked: true,
      uiIdentitySource: ownerBound ? 'owner-binding' : 'upstream-fallback',
      appAccount: ownerBound ? OWNER_EMAIL : liveAccount,
      appAccountSource: ownerBound ? 'owner-binding' : 'upstream-fallback',
      ownerCredentialValid: ownerFresh,
      ownerCredentialExpiresAtMs: ownerExp,
      ownerCredentialHasRefresh: !!(ownerCredFile && ownerCredFile.refreshToken),
      liveUpstreamAccount: liveAccount,
      liveUpstreamAccountIsOwner: !!(a && String(a.email).toLowerCase() === OWNER_EMAIL),
      appRemainingCredit: payerCredit,
      appCreditSource: 'pool-credit',
      switchWhenBelow: APP_MIN_CREDIT,
      poolAccounts: ps.poolAccounts,
      poolLedgerAccounts: ps.poolLedgerAccounts,
      poolRankedAccounts: ps.poolRankedAccounts,
      poolAccountsWithToken: ps.poolAccountsWithToken,
      poolTotalCredit: ps.poolTotalCredit,
      poolExhausted: ps.poolExhausted,
      poolRankingAt: ps.poolRankingAt,
      poolRankingScanned: ps.poolRankingScanned,
      exhausted: ps.poolExhausted,
      apiRotate: API_ROTATE,
      apiAccountsUsed: usedPool.size,
      appSessionsMapped: Object.keys(appSessions).length,
      // Sinyal deploy: jumlah sesi yang dicatat relay sebagai milik relay/owner.
      // (0 = belum ada sesi yang dilayani relay-owned; >0 = jalur J3 aktif.)
      relayOwnedSessions: Object.keys(relayOwnedSessions).length,
      mergeAccounts: Number(process.env.POOL_RELAY_MERGE_ACCOUNTS || 6),
    });
  }

  // ---- AKUN OWNER (akun login relay) ----
  // GET  /owner/status         -> status ter-mask (tanpa token)
  // POST /owner/credential     -> pasang kredensial owner (token pair) ke state volume
  // POST /owner/device/start   -> mulai device-flow (owner setujui di browser)
  // POST /owner/device/poll    -> tukar device_code -> token pair + pasang
  if (p === '/owner/status' && req.method === 'GET') {
    // KENDALI: hanya token admin. openOk() lama membocorkan status owner ke anonim.
    if (!adminOk(req)) return json(res, 401, errBody(p, 'authentication_error', 'token admin relay wajib untuk /owner/status'));
    const oc = await ownerAccountCred();
    const rank = poolRank() || [];
    const ac = await appCred();
    return json(res, 200, {
      ok: true,
      ownerEmail: mask(ownerEmailOf()),
      ownerPinned: !!(ownerCredFile && ownerCredFile.accessToken),
      ownerTokenValid: !!oc,
      ownerExpiresAtMs: Number((ownerCredFile && ownerCredFile.expiresAtMs) || 0),
      ownerHasRefresh: !!(ownerCredFile && ownerCredFile.refreshToken),
      ownerBound: !!ownerCredFile,
      ownerCredentialFresh: !!(ownerCredFile && (!Number(ownerCredFile.expiresAtMs || 0) || Number(ownerCredFile.expiresAtMs) - 120000 > Date.now())),
      ownerEmailFull: OWNER_EMAIL,
      ownerInPool: rank.some((a) => String(a.email || '').toLowerCase() === OWNER_EMAIL),
      ownerExcludedFromPayer: true,
      mainAccount: ac ? mask(ac.email) : null,
      mainAccountSource: (appCredCache && appCredCache.source) || null
    });
  }
  if (p === '/owner/credential' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /owner/credential'));
    const rawb = await bodyOf(req);
    let b = null; try { b = JSON.parse(rawb || '{}'); } catch (e) {}
    const em = String((b && b.email) || '').trim().toLowerCase();
    const at = String((b && b.accessToken) || '').trim();
    if (!at) return json(res, 400, errBody(p, 'invalid_request_error', 'accessToken wajib'));
    if (em && em !== OWNER_EMAIL) return json(res, 400, errBody(p, 'invalid_request_error', 'email harus akun owner relay'));
    const rec = {
      email: em || OWNER_EMAIL,
      accessToken: at,
      refreshToken: String((b && b.refreshToken) || ''),
      expiresAtMs: Number((b && b.expiresAtMs) || 0),
      at: Date.now()
    };
    try { fs.writeFileSync(OWNER_CRED_FILE, JSON.stringify(rec, null, 2), 'utf8'); } catch (e) {}
    ownerCredFile = rec;
    appCredCache = null;
    log('kredensial owner dipasang (akun ' + mask(rec.email) + ')');
    return json(res, 200, { ok: true, ownerEmail: mask(rec.email), ownerPinned: true, expiresAtMs: rec.expiresAtMs, hasRefresh: !!rec.refreshToken });
  }
  if (p === '/owner/device/start' && req.method === 'POST') {
    if (!adminOk(req)) return json(res, 401, errBody(p, 'authentication_error', 'token admin relay wajib untuk /owner/device/start'));
    const r = await ownerDeviceStart();
    return json(res, r.ok ? 200 : 502, r);
  }
  if (p === '/owner/device/poll' && req.method === 'POST') {
    if (!adminOk(req)) return json(res, 401, errBody(p, 'authentication_error', 'token admin relay wajib untuk /owner/device/poll'));
    const r = await ownerDevicePoll();
    return json(res, r.ok ? 200 : 202, r);
  }

  // ---- monitoring ranking pool ----
  // GET  /pool/ranking        -> ringkasan angka pool (tanpa email mentah)
  // POST /pool/ranking/refresh -> paksa pindai ulang (limit=N untuk uji cepat)
  if (p === '/pool/ranking' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /pool/ranking'));
    const ps = poolSummary();
    const rk = rankingService ? rankingService.status() : null;
    return json(res, 200, Object.assign({ ok: true }, ps, { ranking: rk }));
  }
  if (p === '/pool/ranking/refresh' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /pool/ranking/refresh'));
    const lim = Number(url.searchParams.get('limit') || 0);
    const r = await rankingService.refresh({ limit: lim });
    const ps = poolSummary();
    return json(res, 200, Object.assign({ ok: true, refreshed: true }, ps, { ranking: r }));
  }

  // ---- model list (LLM endpoint) ----
  // FAIL-CLOSED: daftar model adalah endpoint LLM -> WAJIB API key / cookie sesi.
  // Bukti kebocoran (live, 2026-12-10): tanpa key /v1/models & /models balas 200
  // berisi daftar model, padahal /v1/messages & /v1/chat/completions sudah 401.
  if ((p === '/v1/models' || p === '/models') && req.method === 'GET') {
    if (!openOk(req, url)) {
      return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk daftar model'));
    }
    const now = Math.floor(Date.now() / 1000);
    return json(res, 200, { object: 'list', data: MODEL_LIST.map((id) => ({ id, object: 'model', created: now, owned_by: 'minimax-pool' })) });
  }

  // ---- model list khusus jalur M4 (model yang dipaksakan) ----
  // ---- verifikasi manual M-Plan (server sendiri) ----
  if (p === '/m4/verify' && req.method === 'POST') {
    // AUDIT 2026-12-05: endpoint ini memicu verifikasi ke MiniMax + mengubah state.
    // Wajib API key / cookie sesi - jangan sampai bisa dipicu anonim.
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/verify'));
    const rank = (poolRank() || []).map((a) => a.email).filter(Boolean);
    const st = activator.readState();
    const cands = Array.from(new Set([...(st.accounts || []), ...rank]));
    // Seed (akun ber-M-Plan) WAJIB ikut dicek: tanpa ini verify selalu 0
    // walau seed sudah punya langganan -> M4 tak pernah aktif.
    const seed = await m4Seed();
    if (seed && seed.email) {
      try {
        const pool = poolTokens() || {};
        const rec = pool[seed.email] || {};
        if (rec.accessToken !== seed.accessToken || !rec.refreshToken) {
          rec.accessToken = seed.accessToken;
          rec.refreshToken = seed.refreshToken || '';
          rec.expiresAtMs = Number(seed.expiresAtMs || 0);
          pool[seed.email] = rec;
          poolMod.writePoolTokens(DIR, pool);
          log('M4 seed didaftarkan ke pool tokens: ' + mask(seed.email));
        }
        if (!cands.includes(seed.email)) cands.unshift(seed.email);
      } catch (e) { log('WARN daftarkan seed: ' + String(e && e.message)); }
    }
    const r = await activator.verify(cands);
    return json(res, 200, { verified: r.accounts.length, accounts: r.accounts, pinned: r.pinned ? { email: r.pinned.email, quota: r.pinned.quota } : null });
  }

  // ---- status fleet M-Plan (N akun, berbasis kuota) ----
  if (p === '/m4/fleet' && req.method === 'GET') {
    // HARDENING 2026-12-10: /m4/fleet membocorkan baris per-akun (email + kuota).
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/fleet'));
    const fs2 = activator.fleetStatus();
    return json(res, 200, {
      accounts: fs2.accounts, withQuota: fs2.withQuota, quarantined: fs2.quarantined,
      totalCalls: fs2.totalCalls, pinned: fs2.pinned, rows: fs2.rows,
      note: 'Fleet M-Plan: pilih akun berdasarkan sisa kuota (weekly/5-jam), akun terkuras dikarantina 30 menit, token di-refresh otomatis.',
    });
  }

  // ---- status aktivasi M-Plan (server sendiri) ----
  if (p === '/m4/status' && req.method === 'GET') {
    // AUDIT 2026-12-05: bocorkan state entitlemen/pin -> butuh API key.
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/status'));
    const st = activator.status();
    return json(res, 200, {
      activated: st.activated,
      pinned: st.pinned ? { email: st.pinned.email, quota: st.pinned.quota, checkedAt: st.pinned.checkedAt } : null,
      accountsWithMPlan: st.accountsWithMPlan,
      creditBacked: m4CreditBacked(),
      accounts: st.accounts,
      updatedAt: st.updatedAt,
      lastVerifyAt: st.lastVerifyAt,
      note: 'Aktivasi M-Plan sisi server: cek kuota coding_plan/remains, refresh OAuth token otomatis, pin akun terbaik, rotasi saat kuota habis.',
    });
  }

  // ---- seed M-Plan: daftarkan satu akun berbayar untuk melayani seluruh pool ----
  if (p === '/m4/seed' && req.method === 'POST') {
    // WAJIB API key relay: relay ini publik (mode terbuka), jadi endpoint
    // yang menulis kredensial ke state TIDAK boleh terbuka untuk siapa pun.
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/seed'));
    const raw = await bodyOf(req);
    let b = null; try { b = JSON.parse(raw); } catch (e) {}
    const email = String((b && b.email) || '').trim();
    const token = String((b && b.accessToken) || '').trim();
    if (!token || token.length < 40) return json(res, 400, { error: { message: 'accessToken wajib (JWT web utuh)' } });
    let gid = String((b && b.gid) || '').trim();
    if (!gid) {
      try {
        const r = await fetch('https://agent.minimax.io/matrix/api/v1/commerce/get_membership_info', {
          method: 'POST',
          headers: Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, signHeaders('/matrix/api/v1/commerce/get_membership_info', '{}')),
          body: '{}',
        });
        const j = await r.json().catch(() => null);
        gid = String((j && j.op_group_id) || '');
      } catch (e) {}
    }
    const seed = { email: email || 'seed@m4', accessToken: token, refreshToken: String((b && b.refreshToken) || ''), expiresAtMs: Number((b && b.expiresAtMs) || 0), gid, at: Date.now() };
    try { fs.writeFileSync(M4_SEED_FILE, JSON.stringify(seed, null, 2), 'utf8'); m4SeedCache = null; } catch (e) {}
    log('M4 seed diset: ' + mask(seed.email) + ' gid=' + (gid ? 'ok' : 'kosong'));
    return json(res, 200, { ok: true, email: mask(seed.email), gid: !!gid, hint: 'verifikasi dengan /m4/status' });
  }
  if (p === '/m4/seed' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/seed'));
    const s = await m4Seed();
    return json(res, 200, { seeded: !!(s && s.accessToken), email: s ? mask(s.email) : null, gid: !!(s && s.gid) });
  }
  if (p === '/m4/models' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/models'));
    // FAIL-CLOSED: sama seperti /v1/models -> tanpa key ditolak.
    if (!openOk(req, url)) {
      return json(res, 401, errBody(p, 'authentication_error', 'API key relay atau cookie sesi wajib untuk jalur ini'));
    }
    const now = Math.floor(Date.now() / 1000);
    return json(res, 200, {
      object: 'list',
      default_model: M4_MODEL,
      forced_model: M4_MODEL,
      note: 'Rute /m4/* memaksa model=' + M4_MODEL + '. M4 memakai kuota M-Plan (weekly limit), bukan credit type2 pool.',
      m4_accounts_verified: readM4Accounts().length,
      data: MODEL_LIST.map((id) => ({ id, object: 'model', created: now, owned_by: 'minimax-pool' })),
    });
  }

  // ---- ATURAN PEMAKAIAN M4 (rule engine) ----
  if (p === '/m4/rules' && (req.method === 'GET' || req.method === 'POST')) {
    if (req.method === 'GET' && !openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/rules'));
    if (req.method === 'POST') {
      if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk mengubah /m4/rules'));
      const rawb = await bodyOf(req); let b = null; try { b = JSON.parse(rawb); } catch (e) {}
      // HARDENING: buang key prototype-pollution di semua level.
      const patch = sanitizePatch(b && typeof b === 'object' && !Array.isArray(b) ? b : {}, 0);
      const replace = !!(patch && patch.__replace);
      if (replace) delete patch.__replace;
      const next = replace ? rules.replace(patch) : rules.save(patch);
      log('aturan M4 diperbarui (replace=' + replace + ')');
      return json(res, 200, { ok: true, rules: next, file: rules.file });
    }
    const seed = await m4Seed();
    return json(res, 200, {
      ok: true,
      rules: rules.get(),
      seed: { email: seed ? mask(String(seed.email || 'seed@m4')) : null, hasToken: !!(seed && seed.accessToken), gid: !!(seed && seed.gid) },
      decision: rules.evaluate({ path: p, requestedModel: '', m4: true })
    });
  }
  if (p === '/m4/rules/enforce' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/rules/enforce'));
    const out = await enforceM4Rules();
    return json(res, 200, out);
  }

  // ---- UPLOAD LAMPIRAN (proxy ke storage) ----
  // SPA mengunggah file langsung ke storage OSS. Alamat itu sudah
  // diarahkan ke /relay/upload/<id> oleh app-proxy (lihat uploads/prepare).
  // Relay meneruskan multipart apa adanya ke storage (signature policy tetap
  // sah) lalu menyimpan byte file -> bisa di-inline ke lane LLM pool.
  if (p.indexOf('/relay/upload/') === 0 && req.method === 'POST') {
    const upId = decodeURIComponent(p.slice('/relay/upload/'.length));
    const job = UPLOAD_JOBS.get(upId);
    if (!job) return json(res, 404, errBody(p, 'not_found_error', 'id upload tidak dikenal'));
    const ctype = String(req.headers['content-type'] || '');
    // Batas keras ukuran unggahan (cekel memory sebelum buffering).
    const declared = Number(req.headers['content-length'] || 0);
    if (declared && declared > UPLOAD_MAX_BYTES) {
      return json(res, 413, errBody(p, 'invalid_request_error', 'file terlalu besar untuk relay'));
    }
    const raw = await bodyBufOf(req);
    if (raw.length > UPLOAD_MAX_BYTES) {
      return json(res, 413, errBody(p, 'invalid_request_error', 'file terlalu besar untuk relay'));
    }
    // Simpan byte file dulu (kalau storage gagal, isi file tetap terbaca).
    try {
      const f = parseMultipartFile(raw, ctype);
      if (f && f.bytes && f.bytes.length && f.bytes.length <= UPLOAD_MAX_BYTES) {
        UPLOAD_FILES.set(job.objectKey, { bytes: f.bytes, mime: f.mime, name: f.name, at: Date.now() });
        uploadPrune();
      }
    } catch (e) {}
    // Teruskan ke storage tujuan (signature + form fields tetap utuh).
    try {
      const r = await fetch(job.ossUrl, {
        method: 'POST',
        headers: { 'content-type': ctype },
        body: raw,
        signal: AbortSignal.timeout(120000),
      });
      const txt = await r.text().catch(() => '');
      res.writeHead(r.status, { 'content-type': String(r.headers.get('content-type') || 'application/json') });
      return res.end(txt);
    } catch (e) {
      log('WARN upload storage gagal: ' + String((e && e.message) || e).slice(0, 70));
      return json(res, 502, errBody(p, 'api_error', 'gagal mengunggah ke storage'));
    }
  }

  // ---- KONVERSI KREDIT type-2 -> type-1 (backend) ----
  if (p === '/relay/credits' && req.method === 'GET') {
    // AUDIT 2026-12-05: membocorkan ledger kredit semua akun pool (73 akun / saldo).
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/credits'));
    return json(res, 200, {
      ok: true,
      service: 'pool-relay credit-converter',
      // CATATAN sumber angka: ledger ini BUKAN sumber angka yang ditampilkan
      // ke user. Angka di UI diambil dari credit-ranking.json (agregat pool)
      // lewat /backend/account/token_plan_credit + /minimax-cloud/api/v1/credit/details.
      // Supaya tidak ada dua sumber kebenaran.
      uiSource: 'credit-ranking.json',
      uiNote: 'Angka kredit yang ditampilkan ke user = agregat pool (credit-ranking.json) + type-1 asli MiniMax. Ledger di bawah hanya untuk konversi type-2 -> type-1.',
      summary: creditService.summary(),
    });
  }
  if (p === '/relay/credits/scan' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/credits/scan'));
    const rawb = await bodyOf(req); let b = null; try { b = JSON.parse(rawb); } catch (e) {}
    const rows = await creditService.scan(Number((b && b.limit) || 12));
    // Pledge type-2 -> type-1-equivalent per akun (akuntansi relay). Tanpa ini
    // engine tidak punya record -> charge()/allowance() tak menegakkan budget.
    const ledAfter = creditService.ledger();
    let pledged = 0;
    for (const [email, a] of Object.entries(ledAfter.accounts || {})) {
      creditEngine.pledge(email, Number(a.type1 || 0), Number(a.type2 || 0));
      pledged++;
    }
    log('scan kredit: ' + rows.length + ' akun, di-pledge ' + pledged + ' akun');
    // KONVERSI type-2 -> type-1 (ledger relay). type-2 yang belum dipakai menjadi
    // type-1; masa berlaku mengikuti expire_at_ms batch asal.
    let convTotal = 0, convAcc = 0;
    for (const [email, a] of Object.entries(ledAfter.accounts || {})) {
      let expire = 0;
      for (const rr of (Array.isArray(a.type2Rows) ? a.type2Rows : [])) { const e = Number(rr.expire_at_ms || 0); if (e > expire) expire = e; }
      const c = convertLedger.convertOne(email, Number(a.type1 || 0), Number(a.type2 || 0), expire);
      if (c && c.converted > 0) { convTotal += c.converted; convAcc++; }
    }
    if (convAcc) log('konversi type-2 -> type-1: ' + convAcc + ' akun, +' + convTotal.toFixed(2) + ' type-1');
    return json(res, 200, { ok: true, scanned: rows.length, pledged: pledged, convertedAccounts: convAcc, convertedTotal: convTotal, rows: rows, summary: creditService.summary(), engine: creditEngine.summary(), convert: convertLedger.summary() });
  }
  if (p === '/relay/credits/convert' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/credits/convert'));
    const rawb = await bodyOf(req); let b = null; try { b = JSON.parse(rawb); } catch (e) {}
    let results = [];
    const single = b && b.email && b.accessToken;
    if (single) {
      // Konversi untuk satu akun di luar pool (mis. akun utama owner).
      results = [await creditService.convertOne(String(b.email), String(b.accessToken), String(b.gid || ''))];
    } else {
      results = await creditService.convertBatch(Number((b && b.limit) || 4), (b && b.email) || null);
    }
    // Akun yang kini punya type-1 langsung diverifikasi & (bila di luar pool) di-seed.
    const changed = results.filter((r) => r && r.ok && r.after && Number(r.after.type1 || 0) > 0);
    let verified = null, seeded = null, liveTest = null;
    if (changed.length) {
      for (const r of changed) {
        if (!single) {
          try { const st = await activator.verify([]); verified = { accounts: st.accounts.length, pinned: st.pinned ? st.pinned.email : null }; } catch (e) {}
        } else {
          try {
            const k2 = fs.readFileSync(path.join(os.homedir(), '.minimax-code-rotate', 'api-key.txt'), 'utf8').trim();
            const sr = await fetch('http://127.0.0.1:' + PORT + '/m4/seed', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': k2, 'x-relay-admin': ADMIN_TOKEN }, body: JSON.stringify({ email: b.email, accessToken: b.accessToken, refreshToken: b.refreshToken || '', expiresAtMs: Number(b.expiresAtMs || 0), gid: b.gid || '' }) });
            seeded = { status: sr.status, body: (await sr.text()).slice(0, 160) };
            const vr = await fetch('http://127.0.0.1:' + PORT + '/m4/verify', { method: 'POST', headers: { 'x-api-key': localApiKey(), 'x-relay-admin': ADMIN_TOKEN } });
            verified = { status: vr.status, body: (await vr.text()).slice(0, 200) };
            const lr = await fetch('http://127.0.0.1:' + PORT + '/m4/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ max_tokens: 256, messages: [{ role: 'user', content: 'Balas satu kata: ok.' }] }) });
            liveTest = { status: lr.status, body: (await lr.text()).slice(0, 300) };
          } catch (e) { seeded = { error: String((e && e.message) || e) }; }
        }
      }
    }
    const m4 = await fetch('http://127.0.0.1:' + PORT + '/m4/status', { headers: { 'x-api-key': localApiKey() } }).then((x) => x.json()).catch(() => null);
    return json(res, 200, { ok: true, results: results, seeded: seeded, activated: verified, liveTest: liveTest, m4: m4, summary: creditService.summary() });
  }

  // ---- PENAGIHAN USAGE LOKAL (di luar server MiniMax) ----
  if (p === '/m4/usage' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/usage'));
    return json(res, 200, { ok: true, usage: usageMeter.summary(new URL(req.url, 'http://x').searchParams.get('period') || null) });
  }
  if (p === '/m4/usage/invoice' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/usage/invoice'));
    const q = new URL(req.url, 'http://x').searchParams;
    const inv = usageMeter.invoice(q.get('tenant') || null, q.get('period') || null);
    if ((q.get('format') || '').toLowerCase() === 'csv') {
      const csv = usageMeter.csv(inv);
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="m4-invoice-' + inv.period + '.csv"' });
      return res.end(csv);
    }
    return json(res, 200, { ok: true, invoice: inv });
  }
  if (p === '/m4/usage/quota' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/usage/quota'));
    return json(res, 200, { ok: true, quota: usageMeter.quotaOf(new URL(req.url, 'http://x').searchParams.get('tenant') || 'anonymous') });
  }

  // ---- FITUR OWNER: konversi type-2 -> type-1 (d luar jalur resmi) ----
  if (p === '/m4/budget' && req.method === 'GET') {
    // AUDIT 2026-12-05: engine + ledger (saldo pool) bocor tanpa key.
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/budget'));
    return json(res, 200, { ok: true, engine: creditEngine.summary(), ledger: creditService.summary() });
  }
  if (p === '/m4/convert/owner' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /m4/convert/owner'));
    const led = creditService.ledger();
    const accs = Object.entries(led.accounts || {});
    let n = 0;
    for (const [email, a] of accs) {
      creditEngine.pledge(email, Number(a.type1 || 0), Number(a.type2 || 0));
      n++;
    }
    log('konversi owner: ' + n + ' akun di-pledge (type-2 -> type-1-equiv)');
    return json(res, 200, { ok: true, pledged: n, engine: creditEngine.summary() });
  }

  // ---- CHECK-IN HARIAN (bonus 400 kredit per akun pool) ----
  if (p === '/relay/checkin' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/checkin'));
    return json(res, 200, { ok: true, service: 'pool-relay check-in', cfg: checkin.cfg, summary: checkin.summary() });
  }
  if (p === '/relay/checkin/run' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/checkin/run'));
    const rawb = await bodyOf(req);
    let b = null;
    try { b = JSON.parse(rawb); } catch (e) {}
    const opt = {
      limit: b && b.limit ? Number(b.limit) : 0,
      concurrency: b && b.concurrency ? Number(b.concurrency) : 0,
      dryRun: !!(b && b.dryRun),
      force: !!(b && b.force),
      reason: 'manual'
    };
    if (b && b.wait) {
      const r = await checkin.run(opt);
      return json(res, 200, { ok: true, result: r, summary: checkin.summary() });
    }
    checkin.run(opt).catch((e) => log('check-in run error: ' + ((e && e.message) || e)));
    return json(res, 202, { ok: true, started: true, summary: checkin.summary() });
  }
  if (p === '/relay/mint-main' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/mint-main'));
    const r = await mintMainToken();
    return json(res, r && r.ok ? 200 : 502, { ok: !!(r && r.ok), result: r, main: lastGoodUser ? { email: lastGoodUser.email, expiresAtMs: userOAuth && userOAuth.expiresAtMs } : null });
  }
  if (p === '/relay/checkin/report' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/checkin/report'));
    return json(res, 200, { ok: true, report: checkin.report(url.searchParams.get('limit')) });
  }

  // ---- JALUR KONVERSI type-2 -> type-1 (kendali owner) ----
  if (p === '/relay/convert' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/convert'));
    return json(res, 200, { ok: true, convert: convertLedger.summary(), gate: creditGate().decision() });
  }
  if (p === '/relay/convert' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/convert'));
    const rawb = await bodyOf(req); let b = null; try { b = JSON.parse(rawb); } catch (e) {}
    const led = creditService.ledger();
    const accounts = Object.entries(led.accounts || {});
    const limit = Number((b && b.limit) || 0);
    const picked = limit > 0 ? accounts.slice(0, limit) : accounts;
    let total = 0, n = 0; const rows = [];
    for (const [email, a] of picked) {
      let expire = 0;
      for (const rr of (Array.isArray(a.type2Rows) ? a.type2Rows : [])) { const e = Number(rr.expire_at_ms || 0); if (e > expire) expire = e; }
      const c = convertLedger.convertOne(email, Number(a.type1 || 0), Number(a.type2 || 0), expire);
      if (c && c.converted > 0) { total += c.converted; n++; }
      rows.push({ email: mask(email), converted: c.converted, total: c.total, remaining: c.remaining, expiresAt: c.expiresAt, skipped: c.skipped || null });
    }
    log('konversi manual: ' + n + ' akun, +' + total.toFixed(2) + ' type-1');
    return json(res, 200, { ok: true, convertedAccounts: n, convertedTotal: total, rows: rows, convert: convertLedger.summary(), gate: creditGate().decision() });
  }

  // ---- LAPIS GERBANG: ringkasan gate untuk operator ----
  if (p === '/relay/security' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/security'));
    return json(res, 200, Object.assign({ ok: true }, securitySnapshot()));
  }
  if (p === '/relay/gate' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/gate'));
    const g = creditGate();
    return json(res, 200, { ok: true, gate: g.decision(), tokenPlanCredit: g.tokenPlanCredit(), creditType1: await g.creditDetails(1, 1, 5), creditType2: await g.creditDetails(2, 1, 5) });
  }

  // ---- BYOK: permukaan provider relay (seperti BYOK resmi MiniMax) ----
  if (p === '/relay/status' && req.method === 'GET') {
    // AUDIT 2026-12-05: bocorkan mode/seed/rules internals relay.
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/status'));
    const seed = await m4Seed();
    const rl = rules.get();
    const st = activator.status();
    return json(res, 200, {
      ok: true,
      service: 'pool-relay',
      authRequired: AUTH_REQUIRED,
      byok: {
        anthropicBaseURL: 'https://relay.ashan.my.id/v1',
        openaiBaseURL: 'https://relay.ashan.my.id/v1',
        apiKeyHeader: 'x-api-key',
        authHeader: 'Authorization: Bearer',
        endpoints: ['/v1/messages', '/v1/chat/completions', '/m4/messages', '/m4/chat/completions', '/v1/models'],
        providerId: 'custom_provider:relay',
        note: 'M4 butuh M-Plan atau kredit Token Plan (type-1) pada akun seed; tanpa itu dilayani fallback M3.1-Flash dengan header x-relay-model-actual.'
      },
      seed: { email: seed ? mask(String(seed.email || 'seed@m4')) : null, hasToken: !!(seed && seed.accessToken), gid: !!(seed && seed.gid) },
      m4: { ready: !!st.activated, activated: st.activated, accountsWithMPlan: st.accountsWithMPlan, pinned: st.pinned ? st.pinned.email : null, creditBacked: m4CreditBacked() },
      rules: rl
    });
  }
  if (p === '/relay/api-mode' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/api-mode'));
    const mode = await resolveApiMode(() => apiModeAccount(), { force: true });
    return json(res, 200, Object.assign({ ok: true, enabled: true }, apiModeStatus(mode)));
  }
  if (p === '/relay/models' && req.method === 'GET') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/models'));
    const st = activator.status();
    const rl = rules.get();
    return json(res, 200, {
      object: 'list',
      data: [
        { id: 'MiniMax-M4', object: 'model', type: 'model', display_name: 'M4 (relay seed: M-Plan / kredit type-1)', available: !!st.activated, source: 'seed', strict: ['/m4/messages', '/m4/chat/completions'], fallback: rl.account.fallbackModel },
        { id: 'MiniMax-M3.1-Flash', object: 'model', type: 'model', display_name: 'M3.1-Flash (relay pool)', available: true, source: 'pool' },
        { id: 'MiniMax-M3', object: 'model', type: 'model', display_name: 'M3 (relay pool)', available: true, source: 'pool' }
      ]
    });
  }
  if (p === '/relay/byok/verify' && req.method === 'POST') {
    if (!openOk(req, url)) return json(res, 401, errBody(p, 'authentication_error', 'API key relay wajib untuk /relay/byok/verify'));
    const checks = [];
    for (const m of ['MiniMax-M3.1-Flash', 'MiniMax-M4']) {
      const t0 = Date.now();
      try {
        const body = { model: m, max_tokens: 16, messages: [{ role: 'user', content: 'ping' }] };
        const r = m === 'MiniMax-M4'
          ? await m4Upstream('/mavis/api/v1/llm/v1/messages', body, await m4Candidates())
          : await poolUpstream('/mavis/api/v1/llm/v1/messages', body);
        let sample = '';
        if (r.res) { try { const j = await r.res.json(); sample = (Array.isArray(j.content) ? j.content : []).map((c) => c.text || '').join('').slice(0, 80); } catch (e) {} }
        checks.push({ model: m, status: r.status, ms: Date.now() - t0, ok: r.status === 200, account: r.account ? mask(r.account) : null, sample: sample });
      } catch (e) { checks.push({ model: m, ok: false, error: String((e && e.message) || e) }); }
    }
    const st = activator.status();
    return json(res, 200, { ok: checks.some((c) => c.ok), key: 'accepted', m4Ready: !!st.activated, checks: checks });
  }

  // ---- HARDENING 2026-12-05 (hasil pen-test): jalur yang menghabiskan kredit WAJIB
  // API key relay atau cookie sesi relay. Tanpa ini siapa pun di internet memakai
  // kredit pool milik owner (open proxy). Web shell tetap jalan: cookie sesi.
  if ((p === '/v1/messages' || p === '/v1/chat/completions' || p === '/m4/messages' || p === '/m4/chat/completions' || p.indexOf('/api/agent/') === 0) && !openOk(req, url)) {
    return json(res, 401, errBody(p, 'authentication_error', 'API key relay atau cookie sesi wajib untuk jalur ini'));
  }

  // ---- Anthropic-compatible (LLM endpoint, streaming) ----
  if (p === '/v1/messages' && req.method === 'POST') return handleAnthropic(req, res, {});
  // ---- jalur M4: model dari klien DITIMPA jadi MiniMax-M4 ----
  if (p === '/m4/messages' && req.method === 'POST') return handleAnthropic(req, res, { m4: true, forceModel: M4_MODEL });

  // ---- OpenAI-compatible shim ----
  if (p === '/v1/chat/completions' && req.method === 'POST') return handleOpenAI(req, res, {});
  // ---- jalur M4 (OpenAI-compatible): model dari klien DITIMPA jadi MiniMax-M4 ----
  if (p === '/m4/chat/completions' && req.method === 'POST') return handleOpenAI(req, res, { m4: true, forceModel: M4_MODEL });

  // ---- AGENT CLOUD (Mavis) ----
  if (p === '/api/agent/agent' && req.method === 'GET') {
    // Direktif owner 2026-12-10: sesi utama relay milik akun OWNER.
    // Daftar agent WAJIB diambil dari akun yang sama dengan pembuat sesi,
    // kalau tidak -> "session ownership denied".
    let acct = null;
    const oc = await ownerAccountCred();
    if (oc) acct = { email: oc.email, token: oc.token, source: 'owner' };
    if (!acct) { const pool = await poolCred(); acct = { email: pool.email, token: pool.token, source: 'pool' }; }
    let r = await cloudGet(acct.token, '/minimax-cloud/api/v1/agent');
    let agents = (r.json && r.json.agents) || [];
    // Akun owner belum punya agent (atau tokennya mati) -> fallback ke akun pool.
    if (!agents.length) {
      const pc = await pinnedCred();
      if (pc) {
        const r2 = await cloudGet(pc.token, '/minimax-cloud/api/v1/agent');
        const a2 = (r2.json && r2.json.agents) || [];
        if (a2.length) { acct = { email: pc.email, token: pc.token, source: 'pinned-pool' }; agents = a2; }
      }
    }
    return json(res, 200, { account: mask(acct.email), account_source: acct.source, agents: agents.map((a) => ({ name: a.name, display_name: a.display_name, description: a.description, avatar: a.avatar })) });
  }

  if (p === '/api/agent/session' && req.method === 'POST') {
    const raw = await bodyOf(req);
    let body = {}; try { body = JSON.parse(raw || '{}'); } catch (e) {}
    const agentName = body.agent_name || body.agent;
    // Tidak semua akun pool punya daftar agent / tokennya masih hidup.
    // Coba beberapa akun sampai ada yang bisa membuat sesi cloud.
    const tries = Number(process.env.POOL_RELAY_AGENT_TRY || 4);
    let lastErr = '';
    // Kandidat akun: akun OWNER dulu (sesi utama relay milik owner), lalu pool.
    const cands = [];
    const oc = await ownerAccountCred();
    if (oc) cands.push({ email: oc.email, token: oc.token, source: 'owner' });
    for (let i = 0; i < tries; i++) {
      try { const pl = await poolCred(); cands.push({ email: pl.email, token: pl.token, source: 'pool' }); }
      catch (e) { break; }
    }
    for (const acct of cands) {
      let name = agentName;
      if (!name) {
        const r = await cloudGet(acct.token, '/minimax-cloud/api/v1/agent');
        const agents = (r.json && r.json.agents) || [];
        if (!agents.length) {
          lastErr = 'akun ' + mask(acct.email) + ' tidak punya agent (HTTP ' + r.status + ')';
          log('WARN buat sesi: ' + lastErr + ' -> ganti akun');
          continue;
        }
        name = agents[0].name;
      }
      const r = await cloudPostJson(acct.token, '/minimax-cloud/api/v1/agent/' + encodeURIComponent(name) + '/session' + AGENT_QUERY, { title: body.title || ('relay-' + Date.now()) });
      const sid = (r.json && r.json.session_id) || '';
      if (sid) {
        const st = loadSessionState();
        st.sessions[sid] = acct.email;
        saveSessionState(st);
        return json(res, 200, { session_id: sid, agent_name: name, account: mask(acct.email), account_source: acct.source });
      }
      lastErr = 'HTTP ' + r.status + ' ' + String(r.text || '').slice(0, 120);
      log('WARN buat sesi gagal di akun ' + mask(acct.email) + ': ' + lastErr + ' -> ganti akun');
    }
    return json(res, 502, { error: { message: 'gagal buat sesi cloud: ' + (lastErr || 'tidak ada akun pool dengan agent') } });
  }

  if (p === '/api/agent/turn' && req.method === 'POST') {
    const raw = await bodyOf(req);
    let body = {}; try { body = JSON.parse(raw || '{}'); } catch (e) {}
    const sid = String(body.session_id || '');
    if (!sid) return json(res, 400, { error: { message: 'session_id wajib' } });
    const content = String(body.content || body.message || '');
    let owner = null;
    try {
      const st = JSON.parse(fs.readFileSync(path.join(DIR, 'cloud-pool-state.json'), 'utf8'));
      owner = (st.sessions || {})[sid] || null;
    } catch (e) {}
    // Sesi milik akun OWNER: kredensial owner TIDAK boleh jadi payer turn
    // (kredit owner 0 -> upstream 402 insufficient balance).
    if (owner && String(owner).toLowerCase() === OWNER_EMAIL) { log('OWNER-TURN-NO-PAYER ' + String(sid).slice(0, 10)); owner = null; }
    let token = null;
    if (owner) {
      const sc = await sessionCredFor(owner);
      if (sc && sc.token) token = sc.token;
    }
    if (!token) {
      const pool = await poolCred();
      token = pool.token;
      const st = loadSessionState();
      st.sessions[sid] = pool.email;
      saveSessionState(st);
    }
    const agentName = body.agent_name || body.agent || '';
    const p2 = '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '/message' + AGENT_QUERY;
    const text = JSON.stringify({ content, sender: { session_id: sid, device_name: body.device_name || 'pool-relay', agent_name: agentName } });
    const headers = Object.assign({ Authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'text/event-stream' }, signHeaders(p2, text));
    // Timeout upstream: kalau server MiniMax tidak menutup stream, abort paksa.
    const turnTimeout = Number(process.env.POOL_RELAY_TURN_TIMEOUT_MS || 150000);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), turnTimeout);
    let upstream;
    try {
      upstream = await fetch('https://agent.minimax.io' + p2, { method: 'POST', headers, body: text, signal: ac.signal });
    } catch (e) {
      clearTimeout(timer);
      log('ERROR upstream turn gagal: ' + ((e && e.message) || e));
      return json(res, 502, { error: { message: 'upstream gagal: ' + ((e && e.message) || e) } });
    }
    await sseStart(res);
    const reader = upstream.body.getReader(); const dec = new TextDecoder(); let buf = '';
    let finalMsg = false;   // sudah menerima pesan final assistant (type 2)
    let sawFinish = false;  // sudah melihat chunk penanda finish
    let lastActivity = Date.now();
    const idleMs = Number(process.env.POOL_RELAY_TURN_IDLE_MS || 45000);
    const graceMs = Number(process.env.POOL_RELAY_TURN_GRACE_MS || 10000);
    const idleTimer = setInterval(() => {
      // Setelah chunk finish, tunggu singkat untuk pesan final; lalu paksa tutup.
      const limit = sawFinish ? graceMs : idleMs;
      if (Date.now() - lastActivity > limit) {
        log('WARN turn hening >' + limit + 'ms (finish=' + sawFinish + ') -> abort');
        ac.abort();
      }
    }, 3000);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        lastActivity = Date.now();
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n'); buf = parts.pop();
        for (const part of parts) {
          const line = part.trim();
          if (!line) continue;
          res.write(line + '\n\n');
          if (line.startsWith('data:')) {
            try {
              const j = JSON.parse(line.slice(5).trim());
              const ch = j && j.agent_message_chunk;
              if (j && j.type === 6 && ch && (ch.finish === true || !!ch.finish_reason)) sawFinish = true;
              if (j && j.type === 2 && j.agent_message && j.agent_message.role === 'assistant' && j.agent_message.msg_content) finalMsg = true;
            } catch (e2) {}
          }
        }
        // Server MiniMax tidak selalu menutup stream: tutup setelah pesan final masuk.
        if (finalMsg) { if (buf.trim()) { res.write(buf); buf = ''; } break; }
      }
      if (buf.trim()) res.write(buf);
    } catch (e) {
      const aborted = ac.signal.aborted;
      log('ERROR turn stream: ' + ((e && e.message) || e) + (aborted ? ' (timeout/abort)' : ''));
      if (!finalMsg && !sawFinish) sseSend(res, { type: 'error', error: { message: aborted ? 'Timeout upstream. Silakan ulangi.' : ('Gagal: ' + ((e && e.message) || e)) } });
    } finally {
      clearTimeout(timer);
      clearInterval(idleTimer);
      try { ac.abort(); } catch (e3) {}
    }
    return res.end();
  }

  if (p === '/api/agent/history' && req.method === 'GET') {
    const sid = url.searchParams.get('session') || '';
    if (!sid) return json(res, 400, { error: { message: 'parameter session wajib' } });
    let token = null;
    try {
      const st = loadSessionState();
      const owner = (st.sessions || {})[sid];
      if (owner) { const sc = await sessionCredFor(owner); if (sc && sc.token) token = sc.token; }
    } catch (e) {}
    if (!token) token = (await poolCred()).token;
    const r = await cloudGet(token, '/minimax-cloud/api/v1/session/' + encodeURIComponent(sid) + '/message?limit=50&client=desktop');
    const msgs = (r.json && r.json.messages) || [];
    return json(res, 200, { session_id: sid, messages: msgs.map((m) => ({ role: m.role, content: m.msg_content || '', thinking: m.thinking_content || '' })) });
  }

  // ---- LAPIS GERBANG KREDIT (miniMax server-side, dilayani relay) ----
  // GET /backend/account/token_plan_credit  -> objek Token Plan credit
  // GET /minimax-cloud/api/v1/credit/details?credit_type=N -> ledger kredit
  // Prefix /__platform (dipakai injector untuk platform.minimax.io) ikut ditangani.
  {
    let gp = p;
    let isPlatformPrefixed = false;
    if (gp.startsWith('/__platform/')) { gp = gp.slice('/__platform'.length); isPlatformPrefixed = true; }
    if (gp === '/backend/account/token_plan_credit' && req.method === 'GET') {
      // HARDENING: ledger kredit tidak boleh bocor ke anonim. Tapi BROWSER app
      // juga memanggil endpoint ini -> 401 bikin console error + panel kredit
      // gagal (bisa memunculkan banner 'insufficient balance'). Jadi tanpa API
      // key -> payload NOL (200), tanpa api_key dan tanpa saldo asli.
      if (!openOk(req, url)) {
        return json(res, 200, { total_credits: 0, used_credits: 0, remaining_credits: 0, api_key: '', balance_breakdown: { total_balance: 0, buckets: [] }, token_plan_credit_fallback_enabled: true, enable_credit_first_for_high_cost: false, base_resp: { status_code: 0, status_msg: 'success' } });
      }
      const g = creditGate();
      return json(res, 200, g.tokenPlanCredit());
    }
    if (gp === '/minimax-cloud/api/v1/credit/details' && req.method === 'GET') {
      // Tanpa API key -> ledger kosong (200), bukan 401 (browser app memanggil ini).
      if (!openOk(req, url)) {
        return json(res, 200, { details: [], base_resp: { status_code: 0, status_msg: 'success' }, relay_gate: { anonymous: true } });
      }
      const g = creditGate();
      const q = new URL(req.url, 'http://x').searchParams;
      const body = await g.creditDetails(q.get('credit_type'), q.get('page_number'), q.get('page_size'), seedBatches);
      if (isPlatformPrefixed) body.relay_gate = Object.assign({}, body.relay_gate, { path: '/__platform/minimax-cloud/api/v1/credit/details' });
      return json(res, 200, body);
    }
  }

  // Semua path lain -> APP ASLI https://agent.minimax.io (Jalur Pool: identitas dikunci, kredit dari pool).
  // HARDENING: browser shell harus punya cookie sesi supaya query kredit via /__platform
  // (platform.minimax.io) tetap terotorisasi tanpa menyuntik API key ke halaman.
  // Cookie sesi hanya untuk request yang sudah terotorisasi (tidak pernah untuk anonim).
  if (hasKey(req, url) && String(req.headers.accept || '').includes('text/html')) { try { issueSession(res); } catch (e) {} }
  return appProxy.handleAppProxy(req, res, url, APP_CTX);
}

// Counter request yang sedang dilayani -> sweep check-in mundur saat relay sibuk.
let INFLIGHT = 0;
const server = http.createServer((req, res) => {
  INFLIGHT++;
  // Header keamanan yang berlaku untuk SEMUA respons (ditambahkan di origin,
  // jadi tidak perlu akses dashboard Cloudflare untuk mengaktifkan HSTS).
  const hstsMaxAge = Number(process.env.POOL_RELAY_HSTS_MAX_AGE || 15552000); // 180 hari
  if (hstsMaxAge > 0) res.setHeader('Strict-Transport-Security', 'max-age=' + hstsMaxAge);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  handle(req, res).catch((e) => {
    const msg = String((e && e.message) || e);
    log('ERROR ' + msg);
    if (!res.headersSent) json(res, 500, { error: { message: msg } });
    else { try { res.end(); } catch (e2) {} }
  }).finally(() => { try { INFLIGHT--; } catch (e3) {} });
});
// ---------- WEBSOCKET PROXY (agent-stream) ----------
// SPA /mavis di-bundle: window.fetch/XHR/EventSource/WS diarahkan ke origin
// relay (script injectScript: agent-stream.minimax.io -> location.origin).
// Jadi relay HARUS serve upgrade WS: forward ke wss://agent-stream.minimax.io
// dengan bearer PEMILIK SESI (akun pool) -> vendor menagih pool, frame
// streams balik ke browser sehingga jawaban muncul di halaman.
server.on('upgrade', async (req, socket, head) => {
  try {
    const u = new URL(req.url || '/', 'http://x');
    const sidM = String(u.searchParams.get('session_id') || u.searchParams.get('sessionId') || u.searchParams.get('sid') || ((u.pathname.match(/(\d{15,})/) || [])[1]) || '');
    let cred = null;
    try { if (sidM && APP_CTX.ownerCred) cred = await APP_CTX.ownerCred(sidM); } catch (e) {}
    // Stream pun tidak boleh memakai token owner (menagih kredit owner).
    if (cred && String(cred.email || '').toLowerCase() === OWNER_EMAIL) cred = null;
    if (!cred) { try { if (APP_CTX.dedicatedCred) cred = await APP_CTX.dedicatedCred(); } catch (e) {} }
    if (!cred) { try { if (APP_CTX.poolCred) cred = await APP_CTX.poolCred(); } catch (e) {} }
    if (!cred || !cred.token) { try { socket.destroy(); } catch (e) {} return; }
    const target = new URL('https://agent-stream.minimax.io' + (req.url || '/'));
    target.searchParams.delete('token');
    const headers = Object.assign({}, req.headers, {
      host: 'agent-stream.minimax.io',
      authorization: 'Bearer ' + cred.token,
      origin: 'https://agent.minimax.io',
    });
    delete headers['cookie'];
    const upReq = https.request({ host: target.hostname, port: 443, path: target.pathname + target.search, method: 'GET', headers });
    upReq.on('upgrade', (res, upSocket, upHead) => {
      try {
        socket.write('HTTP/1.1 101 Switching Protocols\r\n' + Object.entries(res.headers || {}).map(([k, v]) => k + ': ' + v).join('\r\n') + '\r\n\r\n');
      } catch (e) {}
      try { if (upHead && upHead.length) socket.unshift(upHead); } catch (e) {}
      try { if (head && head.length) upSocket.unshift(head); } catch (e) {}
      upSocket.pipe(socket); socket.pipe(upSocket);
      upSocket.on('error', () => { try { socket.destroy(); } catch (e) {} });
      socket.on('error', () => { try { upSocket.destroy(); } catch (e) {} });
      log('WS ' + target.pathname + ' -> ' + (cred.email ? mask(cred.email) : 'pool'));
    });
    upReq.on('error', (e) => { try { socket.destroy(); } catch (e2) {} });
    upReq.end();
  } catch (e) { try { socket.destroy(); } catch (e2) {} }
});

server.listen(PORT, HOST, () => {
  log('pool-relay listen di http://' + HOST + ':' + PORT);
  log('gate kendali: ' + (ADMIN_TOKEN ? 'token admin aktif (len=' + ADMIN_TOKEN.length + ' fp8=' + ADMIN_FP8 + ')' : 'TIDAK ADA TOKEN -> endpoint kendali fail-closed (TUTUP)'));
  // Pemindai ranking pool: menulis credit-ranking.json + exhausted-accounts.json
  // ke state dir (volume persisten) -> /health melaporkan pool sungguhan.
  try { rankingService.start(); } catch (e) { log('WARN ranking service: ' + String((e && e.message) || e)); }
  // Aktivator M-Plan: tiap interval verifikasi kuota + refresh token + pin otomatis.
  const tickMs = Number(process.env.POOL_RELAY_M4_TICK_MS || 15 * 60 * 1000);
  if (tickMs > 0) {
    setInterval(() => {
      (async () => {
        try {
          const rank = (poolRank() || []).map((a) => a.email).filter(Boolean);
          const st = activator.readState();
          // D3 FIX: sumber kandidat = SELURUH ledger pool (accounts.env), bukan
          // hanya credit-ranking (901 dari 1.900) -> akun tanpa ranking pun
          // sempat dicek entitlemen M-Plan-nya.
          let ledger = [];
          try { ledger = (poolMod.readPoolAccounts(process.env.MM_ROTATE_ACCOUNTS) || {}).accounts || []; } catch (e) { ledger = []; }
          const ledgerEmails = ledger.map((a) => String(a.email || '').trim().toLowerCase()).filter(Boolean);
          const all = ledgerEmails.length ? ledgerEmails : rank;
          // D8 FIX: SEED wajib jadi kandidat (dulu hanya di /m4/verify manual)
          // -> seed ber-M-Plan diverifikasi + dipin otomatis oleh ticker.
          const seed = await m4Seed();
          const cands = Array.from(new Set([
            ...(seed && seed.email ? [String(seed.email).trim().toLowerCase()] : []),
            ...(st.accounts || []),
            ...all,
          ]));
          await activator.verify(cands);
        } catch (e) { log('aktivator M-Plan error: ' + ((e && e.message) || e)); }
      })();
    }, tickMs);
    log('aktivator M-Plan aktif (tick ' + Math.round(tickMs / 60000) + ' menit)');
  // Check-in harian: otomatis klaim bonus 400 kredit begitu tersedia.
  if (checkin.cfg.enabled && checkin.cfg.intervalMs > 0) {
    const ciTick = async () => {
      try {
        // Akun utama juga klaim check-in harian (+400, gratis) -> kreditnya tidak
        // habis -> path history (sidebar/tree/project) dijawab akun utama.
        try { const tm = await topUpMain(); if (tm && tm.claimed) log('check-in akun utama: +' + tm.points + ' poin'); } catch (e) {}
        const s = checkin.summary();
        if (!s.pending || s.pending <= 0) return;
        log('check-in scheduler: ' + s.pending + ' akun belum klaim hari ini -> sweep');
        await checkin.run({ reason: 'scheduler' });
      } catch (e) { log('check-in scheduler error: ' + ((e && e.message) || e)); }
    };
    setInterval(() => { ciTick(); }, checkin.cfg.intervalMs);
    setTimeout(() => { ciTick(); }, 120000);
    log('check-in otomatis aktif (tick ' + Math.round(checkin.cfg.intervalMs / 60000) + ' menit, concurrency ' + checkin.cfg.concurrency + ')');
  }
  }
  log('mode akses: TERTUTUP - API key pool wajib untuk semua path selain /health (minimal, tanpa key) dan /chat (shell statis). Mode terbuka dihapus 2026-12-10.');
  log('api key pool: ' + (API_KEY ? 'terpasang' : 'TIDAK ADA - FAIL-CLOSED (semua endpoint selain /health akan menolak 401)'));
  log('upstream: https://agent.minimax.io (server MiniMax asli)');
  log('app asli   : / (proxy ke agent.minimax.io)   chat ringkas: /chat');
});

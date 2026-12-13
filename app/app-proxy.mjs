// app-proxy.mjs - proxy app ASLI agent.minimax.io dengan "Jalur Pool".
//
// - Identitas UI DIKUNCI ke satu akun utama (mis. MiniMax504995).
// - Kredit diambil dari SELURUH pool: tiap sesi cloud dibuat di akun pool berbeda
//   (rotasi), tiap sesi tetap memakai akun ownersemula (upstream menolak turn
//   dari akun lain: 403 ownership_denied).
// - Daftar task (sidebar/session/tree) di-MERGE dari beberapa akun pool.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
// Header signature untuk endpoint cloud (dipakai kalau credential berupa token web).
function signHeaders(pathWithQuery, bodyText) {
  const ts = String(Math.floor(Date.now() / 1000));
  const ms = String(Date.now());
  return {
    'x-timestamp': ts,
    'x-signature': md5(ts + SALT + (bodyText || '')),
    'yy': md5(enc(pathWithQuery) + '_' + (bodyText || '') + '_' + md5(ms) + 'ooui'),
    unix: ms,
  };
}
// Ganti parameter token= di query dengan token milik credential lalu sign ulang.
function retoken(url, token) {
  const u = new URL(url);
  u.searchParams.set('token', token);
  return { href: u.pathname + u.search, query: u.search };
}

const UPSTREAM = 'https://agent.minimax.io';
const HTML_CACHE = new Map();
const HTML_TTL = Number(process.env.POOL_RELAY_HTML_CACHE_TTL || 60000);
const SHELL_CACHE = new Map();
let LAST_GOOD = null;
const LAST_GOOD_TTL = Number(process.env.POOL_RELAY_LAST_GOOD_TTL || 300000);
const SHELL_TTL = Number(process.env.POOL_RELAY_SHELL_CACHE_TTL || 120000);
const SHELL_STALE = Number(process.env.POOL_RELAY_SHELL_STALE_MS || 900000);
const MINIMAX_CLOUD_CONFIG_PATH = '/minimax-cloud/api/v1/config';
// Host openplatform. Browser app memanggilnya LANGSUNG (cross-origin) -> CORS diblokir
// + token fake -> 401 "not login" (pre-existing, juga terjadi saat pakai API key).
// Di-proxy balik ke relay via prefix /__platform -> jadi same-origin, tanpa CORS.
const PLATFORM_ORIGIN = 'https://platform.minimax.io';
const PLATFORM_PREFIX = '/__platform';
const TOKEN_KEY = '_token';
const DETAIL_KEY = 'user_detail_agent';
const TREE_PATH = '/minimax-cloud/api/v1/sidebar/session/tree';
// Endpoint app yang upstreamnya sering error (1406011050 / seed mati) ->
// dilayani relay sendiri + cache, supaya app tidak poll terus & console bersih.
const APP_SOFT = new Map();
const APP_SOFT_PATHS = {
  '/matrix/api/v1/commerce/get_membership_info': { data: { subscription_type: 'free' } },
  // agent/get gagal semua kandidat -> balas objek kosong (200), bukan 502.
  '/minimax-cloud/api/v1/agent/get': { agent: null, base_resp: { status_code: 0, status_msg: 'ok' } }
};
function softOkBody(pathname) {
  const spec = APP_SOFT_PATHS[pathname];
  if (!spec) return null;
  return JSON.stringify({ base_resp: { status_code: 0, status_msg: 'ok' }, data: spec.data });
}
const MERGE_ACCOUNTS = Number(process.env.POOL_RELAY_MERGE_ACCOUNTS || 6);

const b64u = (obj) => Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)).toString('base64url');
const DROP_REQ = new Set(['host', 'connection', 'content-length', 'origin', 'referer', 'cookie', 'accept-encoding', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform', 'upgrade-insecure-requests', 'te', 'if-none-match', 'if-modified-since']);
const DROP_RES = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'content-security-policy', 'content-security-policy-report-only', 'strict-transport-security', 'report-to', 'nel', 'alt-svc', 'x-frame-options', 'permissions-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy', 'access-control-allow-origin', 'access-control-allow-credentials', 'access-control-allow-headers', 'access-control-allow-methods', 'access-control-expose-headers']);

let cache = null;

export function isReservedPath(p) {
  return p === '/health' || p === '/app-status' || p === '/chat' || p.startsWith('/chat/') ||
    p === '/v1/models' || p === '/models' || p === '/v1/messages' || p === '/v1/chat/completions' ||
    p.startsWith('/m4/') || p.startsWith('/api/agent/');
}
async function readBody(req) { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c); }
function fakeJwt(name, id) {
  const now = Math.floor(Date.now() / 1000);
  return b64u({ alg: 'HS256', typ: 'JWT' }) + '.' + b64u({ exp: now + 7 * 86400, user: { id: String(id || ''), name: name || 'MiniMax Pool', avatar: '', deviceID: '', isAnonymousMoa: false } }) + '.' + b64u('pool-relay-local');
}
export async function getIdentity(ctx) {
  if (cache && cache.name) return cache;
  cache = await ctx.identity();
  cache.jwt = fakeJwt(cache.name, cache.realUserID);
  return cache;
}
export function resetIdentity() { cache = null; }

function injectScript(html, ident) {
  const detail = { userID: ident.userID || '', realUserID: ident.realUserID || '', userName: ident.name || '', webAvatar: '', subUserName: ident.name || '', subUserAvatar: '', accountAvatarUrl: ident.avatar || '', accountDefaultAvatarUrl: ident.avatar || '', accountAvatarStatus: 'default', subUserSocialMediaUrl: '', userMail: '', token: ident.jwt };
  const tag = '<meta name="mobile-web-app-capable" content="yes"><script data-mm-pool="1">(function(){try{' +
    'var t=' + JSON.stringify(ident.jwt) + ';' +
    'localStorage.setItem(' + JSON.stringify(TOKEN_KEY) + ',t);' +
    'localStorage.setItem(' + JSON.stringify(DETAIL_KEY) + ',' + JSON.stringify(JSON.stringify(detail)) + ');' +
    'localStorage.setItem("mm_pool_marker",String(Date.now()));' +
    'try{window.addEventListener("error",function(e){try{if(e&&e.error&&/Minified React error #(418|419|422|423|425)/.test(String((e.error&&e.error.message)||""))){e.preventDefault();e.stopImmediatePropagation();}}catch(x){}},true);}catch(x){}' +
    'try{var __re=window.reportError;window.reportError=function(e){try{if(e&&/Minified React error #(418|419|422|423|425)/.test(String((e&&e.message)||"")))return;}catch(x){}return __re?__re.apply(window,arguments):void 0;};}catch(x){}' +
    'document.cookie=' + JSON.stringify(TOKEN_KEY + '=' + ident.jwt + '; path=/; SameSite=None; Secure') + ';' +
    'var O=location.origin,S="https://agent-stream.minimax.io",P="https://platform.minimax.io",PP=' + JSON.stringify(PLATFORM_PREFIX) + ';' +
    'function fx(u){try{u=String(u);if(u.indexOf(P)===0)return O+PP+u.slice(P.length);if(u.indexOf(S)===0)return O+u.slice(S.length);}catch(x){}return u;}' +
    'var of=window.fetch;if(of)window.fetch=function(i,o){try{if(typeof i==="string")i=fx(i);else if(i&&i.url){var n=fx(i.url);if(n!==i.url)i=new Request(n,i);}}catch(x){}return of.call(window,i,o);};' +
    'try{var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){return oo.call(this,m,fx(u),arguments[2],arguments[3]);};}catch(x){}' +
    'try{var OE=window.EventSource;if(OE){var NE=function(u,c){return new OE(fx(u),c);};NE.prototype=OE.prototype;window.EventSource=NE;}}catch(x){}' +
    '}catch(e){}})();</script>';
  const out = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + tag) : tag + html;
  // Buang preload pixel Facebook: preload yang tidak dipakai = warning di console.
  return out.replace(/<link[^>]*facebook\.com[^>]*>/gi, '');
}
// Peta agent id -> akun pool pemiliknya (dipakai supaya daftar agent, pembuatan sesi,
// dan isi sesi SELALU memakai akun yang sama -> riwayat sesi tidak pindah akun).
const AGENT_OWNER = new Map();
// Cache respons agent/get per agent id: app mem-poll agent/get berkali-kali,
// probing akun tiap poll = container 0,1 vCPU kewalahan -> 502 dari tunnel.
const AGENT_CACHE = new Map();
const AGENT_CACHE_TTL = Number(process.env.POOL_RELAY_AGENT_CACHE_TTL || 120000);
// ===== CACHE POLLING (GRP) =====
// App web MCode mem-poll endpoint yang sama tiap ~6 dtk (questionnaire/pending,
// capabilities, project, sidebar, agent/get). Tanpa cache, origin (0,1 vCPU) jenuh
// -> Cloudflare 502 Bad gateway. Cache TTL pendek per key: hapus beban upstream
// tanpa mengubah semantik data (data polling app memang statis beberapa detik).
const POLL_CACHE = new Map();
const POLL_CACHE_MAX = 600;
const POLL_DROP_PARAMS = ['unix', 'x-timestamp', 'token', 'yy', 'x-signature', '_', 'ts', 'cb', 'rnd', 'timestamp', 'zone', 'timezone_offset'];
const POLL_TTL_RULES = [
  [/\/interaction\/capabilities$/, 90000],
  [/\/agent\/get$/, 120000],
  [/questionnaire\/pending$/, 15000],
  [/\/sidebar\/session$/, 60000],
  [/\/project\//, 60000],
  [/\/notifications$/, 30000],
  [/\/channel\/connections$/, 60000],
  [/\/skill$/, 60000],
  [/\/config$/, 300000],
  [/pinned-items-order$/, 300000],
  [/\/background-tasks$/, 2000],
  [/\/queue$/, 3000],
  [/\/input-summaries$/, 5000],
];
function pollTtl(pathname) {
  for (const r of POLL_TTL_RULES) if (r[0].test(pathname)) return r[1];
  return 0;
}
function pollKey(method, url, bodyText) {
  const u = new URL(url.href);
  const keep = [];
  for (const kv of u.searchParams.entries()) { if (!POLL_DROP_PARAMS.includes(kv[0])) keep.push(kv[0] + '=' + kv[1]); }
  keep.sort();
  const b = (bodyText && bodyText.length < 300) ? bodyText : '';
  return method + ' ' + u.pathname + ' ' + keep.join('&') + ' ' + b;
}
// Label akun tanpa email penuh (log + header tidak boleh membocorkan identitas akun).
function acctLabel(email) {
  const e = String(email || '');
  if (!e || e === 'anon') return 'anon';
  if (e.indexOf('@') === -1) return e;   // label non-email (mis. 'pool-rotating')
  if (/main|user/i.test(e)) return 'main';
  // Akun OWNER harus TERBEDA dari akun pool di log & header. Sebelum ini
  // kiflyr@gmail.com tercetak 'pool-ki***' -> audit tidak bisa bedakan
  // siapa yang ditagih (bug owner 2026-12-12 08:29).
  const oe = String(process.env.POOL_RELAY_OWNER_EMAIL || 'kiflyr@gmail.com').toLowerCase();
  if (e.toLowerCase() === oe) return 'owner-ki***';
  return 'pool-' + e.slice(0, 2) + '***';
}
// Respons TERAKHIR dari akun utama untuk path history (sidebar/tree/project).
// Dipakai saat kredit akun utama habis: history relay tetap milik user
// (jangan diisi sesi akun pool -> "history relay != agent.minimax.io").
const MAIN_LAST_GOOD = new Map();
function pollCacheSet(key, body, status) {
  POLL_CACHE.set(key, { body: body, status: status || 200, at: Date.now() });
  while (POLL_CACHE.size > POLL_CACHE_MAX) { const k0 = POLL_CACHE.keys().next().value; POLL_CACHE.delete(k0); }
}
function agentIdOf(url, bodyBuf) {
  const m = String(url.pathname).match(/^\/minimax-cloud\/api\/v1\/agent\/(\d+)/);
  if (m) return m[1];
  try {
    const j = JSON.parse((bodyBuf || Buffer.alloc(0)).toString('utf8'));
    const n = j && j.name;
    if (n && /^\d{6,}$/.test(String(n))) return String(n);
  } catch (e) {}
  return null;
}
// Deteksi error KREDIT di dalam body (MiniMax balas HTTP 200 + base_resp error).
// 1008 = insufficient balance, 50110 = kuota M-Plan habis.
function isCreditErrorText(txt) {
  if (!txt) return false;
  // PENTING: hanya status_code di LEVEL ATAS yang dihitung. Kalau pakai regex
  // bebas, field nested (mis. info kuota di dalam daftar sesi) ikut kena ->
  // respons yang SEBENARNYA JAGO dianggap 'kredit habis' -> relay rotasi ke
  // akun pool -> history relay != agent.minimax.io.
  try {
    const j = JSON.parse(txt);
    if (j && typeof j === 'object') {
      const br = j.base_resp;
      if (br && (Number(br.status_code) === 1008 || Number(br.status_code) === 50110)) return true;
      if (Number(j.status_code) === 1008 || Number(j.status_code) === 50110) return true;
      if (Number(j.code) === 1008 || Number(j.code) === 50110) return true;
      return false;
    }
  } catch (e) {}
  // Body non-JSON (atau potongan stream): pakai pola teks.
  if (/"status_code"\s*:\s*(1008|50110)/.test(txt)) return true;
  if (/"code"\s*:\s*1008/.test(txt)) return true;
  if (/insufficient[_ ]balance/i.test(txt)) return true;
  return false;
}
// Baca 1 chunk pertama stream (tanpa menutup) -> cek error kredit sebelum stream diteruskan.
async function peekStream(upstream) {
  if (!upstream || !upstream.body) return { head: '', body: null };
  const reader = upstream.body.getReader();
  let first = null;
  try { first = await reader.read(); } catch (e) { return { head: '', body: null }; }
  const head = first && first.value ? Buffer.from(first.value).toString('utf8').slice(0, 1024) : '';
  const body = new ReadableStream({
    start(controller) {
      if (first && !first.done && first.value) controller.enqueue(first.value);
      (async () => {
        try {
          for (;;) {
            const r = await reader.read();
            if (r.done) { controller.close(); return; }
            controller.enqueue(r.value);
          }
        } catch (e) { try { controller.close(); } catch (e2) {} }
      })();
    },
    cancel(reason) { try { reader.cancel(reason); } catch (e) {} }
  });
  return { head: head, body: body };
}
// Isi pesan dari body request (SendMessageReq.content).
function userContentOf(bodyBuf) {
  try { const j = JSON.parse((bodyBuf || Buffer.alloc(0)).toString('utf8')); return String(j.content || j.text || ''); } catch (e) { return ''; }
}
// Lampiran (file/gambar) yang ikut dalam body turn SPA.
// Bentuk cloud: {attachments:[{meta:{attachment_type,file_name,mime_type,size_bytes},
//                         cloud:{object_key}}]}
// Dipakai relay untuk: (a) memastikan object_key milik akun owner,
// (b) mengunduh byte lampiran lalu menyuntikkannya ke lane LLM pool.
function attachmentsOf(bodyBuf) {
  try {
    const j = JSON.parse((bodyBuf || Buffer.alloc(0)).toString('utf8'));
    const arr = Array.isArray(j && j.attachments) ? j.attachments : [];
    const out = [];
    for (const a of arr) {
      if (!a) continue;
      const m = a.meta || {};
      const c = a.cloud || {};
      const key = String(c.object_key || c.upload_id || '');
      if (!key) continue;
      out.push({
        objectKey: key,
        fileName: String(m.file_name || ''),
        mimeType: String(m.mime_type || 'application/octet-stream'),
        sizeBytes: Number(m.size_bytes || 0),
        attachmentType: String(m.attachment_type || 'file')
      });
    }
    return out;
  } catch (e) { return []; }
}
// Balas turn sebagai SSE frame gaya MiniMax (dipakai fallback kredit pool).
function sendPoolTurn(res, userText, answer, account) {
  const ms = Date.now();
  const turnId = crypto.randomUUID();
  const qk = 'turn:' + turnId;
  const hex = () => crypto.randomBytes(8).toString('hex');
  const frames = [
    { type: 10 },
    { type: 'query_collapse_view', query_collapse_view: { force_expanded: false, processing_started_at_ms: ms, query_key: qk, current_turn_id: turnId } },
    { type: 2, agent_message: { msg_id: String(ms) + '01', role: 'user', msg_type: 1, msg_content: userText, timestamp: ms, source: 'api' }, source: 'api' },
    { type: 6, agent_message_chunk: { msg_id: 'msg-' + hex(), chunk_index: 0, finish: true, finish_reason: 'stop', timestamp: ms, role: 'assistant', turn_id: turnId, query_key: qk } },
    { type: 2, agent_message: { msg_id: 'msg-' + hex(), role: 'assistant', msg_type: 1, msg_content: answer, timestamp: ms, source: 'api' }, source: 'api' }
  ];
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-relay-pool-llm': '1', 'x-relay-credit-source': 'pool-credit', 'x-relay-payer-account': acctLabel(account || 'pool-rotating') });
  for (const fr of frames) { try { res.write('data:' + JSON.stringify(fr) + '\n\n'); } catch (e) {} }
  try { res.end(); } catch (e) {}
  return true;
}
// Balas turn sebagai SSE frame gaya MiniMax, teks dialirkan per potongan
// (byte pertama cepat -> Cloudflare tidak 524; jawaban panjang utuh).
function sendPoolTurnStream(res, userText, gen, account) {
  const ms = Date.now();
  const turnId = crypto.randomUUID();
  const qk = 'turn:' + turnId;
  const msgId = 'msg-' + crypto.randomBytes(8).toString('hex');
  const write = (o) => { try { res.write('data:' + JSON.stringify(o) + '\n\n'); } catch (e) {} };
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-relay-pool-llm': '1', 'x-relay-credit-source': 'pool-credit', 'x-relay-payer-account': acctLabel(account || 'pool-rotating') });
  write({ type: 10 });
  write({ type: 'query_collapse_view', query_collapse_view: { force_expanded: false, processing_started_at_ms: ms, query_key: qk, current_turn_id: turnId } });
  write({ type: 2, agent_message: { msg_id: String(ms) + '01', role: 'user', msg_type: 1, msg_content: userText, timestamp: ms, source: 'api' }, source: 'api' });
  let full = '';
  let idx = 0;
  const run = (async () => {
    try {
      for await (const chunk of gen) {
        full += chunk;
        // SPA membaca isi chunk dari agent_message_chunk.msg_content (bukan
        // 'content') - frame upstream asli juga memakai msg_content (terbukti
        // 2026-12-12). Dua-duanya diisi supaya render di browser tidak kosong.
        write({ type: 6, agent_message_chunk: { msg_id: msgId, chunk_index: idx++, finish: false, finish_reason: null, timestamp: Date.now(), role: 'assistant', turn_id: turnId, query_key: qk, msg_content: chunk, content: chunk } });
      }
    } catch (e) {}
    if (!full) {
      full = 'error: fallback LLM pool gagal - tidak ada akun pool dengan token valid (12 percobaan, 0 char).';
      write({ type: 6, agent_message_chunk: { msg_id: msgId, chunk_index: idx++, finish: false, finish_reason: null, timestamp: Date.now(), role: 'assistant', turn_id: turnId, query_key: qk, content: full } });
    }
    write({ type: 6, agent_message_chunk: { msg_id: msgId, chunk_index: idx, finish: true, finish_reason: 'stop', timestamp: Date.now(), role: 'assistant', turn_id: turnId, query_key: qk } });
    write({ type: 2, agent_message: { msg_id: msgId, role: 'assistant', msg_type: 1, msg_content: full, timestamp: Date.now(), source: 'api' }, source: 'api' });
    try { res.end(); } catch (e) {}
    return full;
  })();
  return run;
}
function sidFrom(url) {
  const m1 = url.pathname.match(/\/session\/([^/?]+)/);
  const m2 = url.search.match(/[?&]session_id=([^&]+)/) || url.search.match(/[?&]sessionId=([^&]+)/);
  const v = (m1 && m1[1]) || (m2 && m2[1]);
  return v ? decodeURIComponent(v) : null;
}
function pickHeaders(upstream) {
  const out = {};
  upstream.headers.forEach((v, k) => { if (!DROP_RES.has(k.toLowerCase())) out[k] = v; });
  const sc = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : [];
  if (sc.length) out['set-cookie'] = sc.map((c) => c.replace(/;\s*Domain=[^;]+/i, ''));
  return out;
}

// Proxy untuk host openplatform (platform.minimax.io).
// - /public/* : katalog publik, diteruskan apa adanya (tanpa auth).
// - sisanya  : butuh login. Tanpa token web asli yang valid, upstream balas 401
//              -> vormen yg dikembalikan error (React crash) jadi kami give back
//              payload valid dgn nilai nol (app tetap jalan, M-Plan = 0 sesuai kenyataan).
async function handlePlatform(req, res, url, ident, ctx) {
  const rest = url.pathname.slice(PLATFORM_PREFIX.length) || '/';
  const q = new URLSearchParams(url.search);
  q.delete('token');
  const target = PLATFORM_ORIGIN + rest + (q.toString() ? '?' + q.toString() : '');
  const headers = { accept: 'application/json', 'user-agent': 'MiniMaxAgent' };
  const wt = ctx.platformToken ? await ctx.platformToken() : '';
  if (wt) headers.token = wt;
  let up = null, text = '';
  try {
    up = await ctx.fetchUpstream(target, { method: req.method, headers });
    text = await up.text();
  } catch (e) { up = null; }
  const st = up ? up.status : 502;
  if (st === 200 || st === 204) {
    // SENSOR: field api_key berisi KREDENSIAL akun utama (sk-cp-...). Relay ini publik
    // (mode terbuka), jadi api_key TIDAK boleh diteruskan ke browser - hanya nomor kredit.
    let safe = text;
    try {
      const j = JSON.parse(text);
      if (j && typeof j === 'object' && j.api_key) { j.api_key = ''; safe = JSON.stringify(j); }
    } catch (e) {}
    res.writeHead(st, { 'content-type': (up && up.headers.get('content-type')) || 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(safe);
  }
  // 401/403 -> payload degrade (bukan objek error yg bisa bikin React crash)
  let payload;
  if (/token_plan_credit/.test(rest)) {
    payload = { total_credits: 0, used_credits: 0, remaining_credits: 0, api_key: '', balance_breakdown: { total_balance: 0, buckets: [] }, token_plan_credit_fallback_enabled: true, enable_credit_first_for_high_cost: false, base_resp: { status_code: 0, status_msg: 'success' } };
  } else {
    payload = { data: null, base_resp: { status_code: 0, status_msg: 'success' } };
  }
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  return res.end(JSON.stringify(payload));
}

function shellKey(ident) { return 'shell:/:' + String(ident.userID || '') + ':' + String(ident.realUserID || ''); }
function buildShell(txt, ident, hdr) {
  const html = injectScript(txt, ident);
  const raw = Buffer.from(html, 'utf8');
  const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } });
  const gz = zlib.gzipSync(raw, { level: 6 });
  const h = Object.assign({ 'content-type': 'text/html; charset=utf-8' }, hdr || {});
  return { raw: raw, br: br, gz: gz, hdr: h, at: Date.now() };
}
function serveShell(res, ent, ae, ms, tag) {
  const h = Object.assign({}, ent.hdr || {});
  let body = ent.raw; let enc = null;
  if (ae.indexOf('br') !== -1) { body = ent.br; enc = 'br'; }
  else if (ae.indexOf('gzip') !== -1) { body = ent.gz; enc = 'gzip'; }
  if (enc) h['content-encoding'] = enc;
  h['content-length'] = String(body.length);
  h['x-relay-shell'] = tag;
  h['x-relay-ms'] = String(ms);
  res.writeHead(200, h);
  return res.end(body);
}
const SHELL_REFRESHING = new Set();
function refreshShell(ctx, ident, pathname, key) {
  if (SHELL_REFRESHING.has(key)) return;
  SHELL_REFRESHING.add(key);
  Promise.resolve().then(async () => {
    const creds = await ctx.mergeCreds(1);
    if (!creds || !creds.length) return;
    const r = await ctx.fetchUpstream(UPSTREAM + pathname, { method: 'GET', headers: { authorization: 'Bearer ' + creds[0].token, accept: 'text/html', 'accept-encoding': 'gzip' } });
    if (!r || r.status !== 200) return;
    const txt = await r.text();
    const prev = SHELL_CACHE.get(key);
    SHELL_CACHE.set(key, buildShell(txt, ident, (prev && prev.hdr) || {}));
  }).catch(() => {}).then(() => { SHELL_REFRESHING.delete(key); });
}
export async function handleAppProxy(req, res, url, ctx) {
  const ident = await getIdentity(ctx);
  const method0 = req.method;
  // ---- ENDPOINT EVENTS (SSE realtime): tangani PALING AWAL ( sebelum bangun kandidat),
  // supaya tidak macet di refresh token dan Cloudflare tidak timeout (524).
  if (method0 === 'GET' && /\/minimax-cloud\/api\/v1\/events/.test(url.pathname)) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    try { res.flushHeaders(); } catch (e) {}
    // Cloudflare butuh byte BODY pertama (bukan cuma header) -> kirim ping langsung.
    try { res.write(': ping\n\n'); } catch (e) {}
    (async () => {
      let beat = null;
      // Stream ditutup setelah 5 dtk: banyak stream SSE panjang bikin tunnel kewalahan
      // (502/530). App akan reconnect sendiri tanpa error console.
      const maxLife = setTimeout(() => { try { res.end(); } catch (e) {} }, 5000);
      try {
        // Stream events = channel realtime app -> pakai AKUN POOL (kredit type-2 pool),
        // bukan akun utama (kreditnya tidak boleh tersedot).
        const pcE = await ctx.pinnedCred();
        const ucE = ctx.userCred ? await ctx.userCred() : null;
        const credE = pcE ? pcE : (ucE ? ucE : await ctx.poolCred());
        if (!credE) { try { res.end(); } catch (e) {} return; }
        // Beat SEBELUM panggil upstream: kalau upstream menggantung, stream tetap hidup (anti 524).
        beat = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
        let evUrl = url.pathname + url.search;
        try { const uE = new URL(url.href); uE.searchParams.delete('token'); evUrl = uE.pathname + uE.search; } catch (e) {}
        const upE = await ctx.fetchUpstream(UPSTREAM + evUrl, { method: 'GET', headers: { accept: 'text/event-stream', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/156.0.0.0 Safari/537.36', authorization: 'Bearer ' + credE.token } });
        if (upE.body) {
          const reader = upE.body.getReader();
          for (;;) {
            const r = await reader.read();
            if (r.done) break;
            try { res.write(Buffer.from(r.value)); } catch (e) { break; }
          }
        }
      } catch (e) {}
      if (beat) clearInterval(beat);
      try { clearTimeout(maxLife); } catch (e) {}
      try { res.end(); } catch (e) {}
    })();
    return;
  }
  const t0 = Date.now();
  const ae0 = String(req.headers['accept-encoding'] || '').toLowerCase();
  const navHtml = req.method === 'GET' && String(req.headers.accept || '').toLowerCase().indexOf('text/html') !== -1;
  if (navHtml && url.pathname === '/') {
    const key0 = shellKey(ident);
    const ent0 = SHELL_CACHE.get(key0);
    if (ent0) {
      const age = Date.now() - ent0.at;
      if (age < SHELL_TTL) { serveShell(res, ent0, ae0, Date.now() - t0, 'HIT'); return; }
      if (age < SHELL_STALE) { serveShell(res, ent0, ae0, Date.now() - t0, 'STALE'); refreshShell(ctx, ident, url.pathname, key0); return; }
    }
  }
  const method = req.method;
  if (url.pathname === PLATFORM_PREFIX || url.pathname.startsWith(PLATFORM_PREFIX + '/')) {
    return handlePlatform(req, res, url, ident, ctx);
  }

  if (method === 'GET' && url.pathname === '/v1/api/user/info') {
    const body = JSON.stringify({ data: { userInfo: { name: ident.name || 'MiniMax504995', avatar: ident.avatar || '', userID: ident.userID || '', phone: '', vipInfo: { type: 0, expireTime: 0 }, avatarInfo: { small: ident.avatar || '', medium: ident.avatar || '', large: ident.avatar || '', oversize: ident.avatar || '' }, description: '', realUserID: ident.realUserID || '', extra: {}, email: '', retentionDays: 28, canAffiliate: false, createTime: 0, subUserAvatar: '', subUserName: ident.name || '', subUserSocialMediaUrl: '' }, relation: 0 }, statusInfo: { code: 0, httpCode: 0, message: 'Success' } });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(body);
  }
  if (method === 'POST' && url.pathname === '/v1/api/user/renewal') {
    const body = JSON.stringify({ data: { token: ident.jwt }, statusInfo: { code: 0, httpCode: 0, message: 'Success' } });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(body);
  }
  // Profil user (matrix) -> tulis identitas terkunci (nama & uid akun utama).
  if (method === 'GET' && url.pathname === '/matrix/api/v1/user/profile') {
    try {
      const creds = await ctx.mergeCreds(2);
      for (const c of creds) {
        const r = await ctx.fetchUpstream(UPSTREAM + url.pathname + url.search, { method: 'GET', headers: { authorization: 'Bearer ' + c.token, accept: 'application/json', 'accept-encoding': 'identity' } });
        const txt = await r.text();
        if (r.status !== 200) continue;
        let j = null; try { j = JSON.parse(txt); } catch (e) {}
        if (!j) continue;
        if (ident.name) j.user_name = ident.name;
        if (ident.realUserID) j.user_id = ident.realUserID;
        if (ident.avatar) { j.avatar_url = ident.avatar; j.default_avatar_url = ident.avatar; }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(j));
      }
    } catch (e) { ctx.log && ctx.log('WARN profile: ' + (e && e.message)); }
  }
  if (method === 'GET' && url.pathname === TREE_PATH) {
    // AKUN UTAMA: tree diambil dari akun user -> riwayat PERSIS sama dgn agent.minimax.io
    const ucTree = ctx.userCred ? await ctx.userCred() : null;
    if (ucTree) {
      try {
        const rTree = await ctx.fetchUpstream(UPSTREAM + url.pathname + url.search, { method: 'GET', headers: { authorization: 'Bearer ' + ucTree.token, accept: 'application/json' } });
        const tTree = await rTree.text();
        try {
          const jt = JSON.parse(tTree);
          const mine = (jt && jt.sessions) || [];
          const poolSess = await ctx.mergeTree();
          // Tree: hanya sesi yang dibuat lewat relay (bukan 200+ sesi junk dari
          // semua akun pool) -> history relay == agent.minimax.io.
          const relIds = new Set(ctx.relaySessionIds ? ctx.relaySessionIds() : []);
          const poolSel = (poolSess || []).filter((s) => {
            const sid2 = String((((s || {}).session || {}).session_id) || '');
            return sid2 && relIds.has(sid2);
          });
          const seen = new Set();
          const all = [];
          for (const s of [...mine, ...poolSel]) {
            const sid2 = String((((s || {}).session || {}).session_id) || '');
            if (sid2 && seen.has(sid2)) continue;
            if (sid2) seen.add(sid2);
            all.push(s);
          }
          jt.sessions = all;
          jt.has_more = false;
          jt.next_cursor = '';
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(JSON.stringify(jt));
        } catch (e) {}
        res.writeHead(rTree.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(tTree);
      } catch (e) {}
    }
    try {
      const sessions = await ctx.mergeTree();
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ base_resp: { status_code: 0, status_msg: 'ok' }, sessions, has_more: false, next_cursor: null }));
    } catch (e) { ctx.log && ctx.log('WARN merge tree: ' + (e && e.message)); }
  }

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) { if (!DROP_REQ.has(k.toLowerCase())) headers[k] = v; }
  if (method === 'GET' && String(req.headers['accept'] || '').toLowerCase().indexOf('text/html') !== -1) headers['accept-encoding'] = 'gzip';
  const bodyBuf = (method !== 'GET' && method !== 'HEAD') ? await readBody(req) : null;
  const sid = sidFrom(url);
  const isCreate = method === 'POST' && /\/session$/.test(url.pathname);
  // ===== M-4 ROUTING =====
  // Panggilan LLM dengan model MiniMax-M4 (dan peta entitlement) harus
  // dilayani AKUN SEED yang punya langganan M-Plan. Akun pool biasa punya
  // kredit type-2 tapi TIDAK punya M-Plan -> 402 insufficient_balance.
  // Tanpa seed, request tetap jalan ke pool (perilaku lama).
  const seed = (ctx.m4Seed ? await ctx.m4Seed() : null) || null;
  const m4Ready = !!(ctx.m4Ready && ctx.m4Ready());
  const bodyText = bodyBuf ? bodyBuf.toString('utf8') : '';
  // Deteksi M4 harus LEBAR: app web kirim model sebagai OBJEK
  // ({"model":{"model_id":"MiniMax-M4",...}}). Regex lama hanya cocok
  // model string -> M4 lolos ke upstream -> 50110 insufficient balance (M-Plan).
  const wantsM4 = /MiniMax-M4/i.test(bodyText) || /model=MiniMax-M4/i.test(url.search);
  const isEntitlement = url.pathname === '/matrix/api/v1/commerce/get_membership_info';
  // Jalur agent/sesi: agent id milik satu akun -> daftar agent & pembuatan sesi HARUS akun sama.
  const agentFlow = /^\/minimax-cloud\/api\/v1\/agent(\/|$)/.test(url.pathname) || /^\/minimax-cloud\/api\/v1\/session$/.test(url.pathname);
  const agentId = agentFlow ? agentIdOf(url, bodyBuf) : null;
  // Jalur project: daftar project & isi project HARUS dari akun yang sama,
  // kalau tidak history project kosong (project milik akun lain).
  const projectFlow = /\/project(\/|$)/.test(url.pathname) || /\/projects(\/|$)/.test(url.pathname) || !!url.searchParams.get('project_id');
  // Path yang WAJIB dijawab akun utama (identitas UI): sidebar/history/tree/project.
  const mainOnlyPath = /\/sidebar\/session$/.test(url.pathname) || url.pathname === TREE_PATH || /\/project\//.test(url.pathname) || /\/projects(\/|$)/.test(url.pathname) || /\/matrix\/api\/v1\/user\/profile/.test(url.pathname);
  // Jalur yang KONSUMSI KREDIT (agent-run/chat). Harus dilayani AKUN POOL,
  // supaya kredit type-2 akun utama tidak terkuras oleh traffic relay.
  const runPath = /\/matrix\/api\/v1\/chat\//.test(url.pathname)
    || /\/mavis\/api\/v1\/llm/.test(url.pathname)
    || /\/v1\/messages$/.test(url.pathname)
    || /\/v1\/chat\/completions$/.test(url.pathname)
    || /\/minimax-cloud\/api\/v1\/agent\//.test(url.pathname)
    || /\/minimax-cloud\/api\/v1\/events/.test(url.pathname)
    // capabilities = endpoint yang MEMAKAI KREDIT (bukti: 5,69 kredit per panggil).
    // Harus dilayani AKUN POOL, kalau tidak kredit akun utama terkuras tiap poll.
    || /\/minimax-cloud\/api\/v1\/interaction\/capabilities/.test(url.pathname);
  if (agentFlow && agentId && method === 'POST' && !/\/session$/.test(url.pathname)) {
    const ahit = AGENT_CACHE.get(agentId);
    if (ahit && Date.now() - ahit.at < AGENT_CACHE_TTL) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(ahit.body);
    }
  }
  // Cache soft-ok: kalau upstream masih error, layani dari cache (tanpa panggil upstream).
  const softSpec = APP_SOFT_PATHS[url.pathname];
  if (softSpec) {
    const hit = APP_SOFT.get(url.pathname);
    if (hit && Date.now() - hit.at < hit.ttl) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(hit.body);
    }
  }

  // Akun "sticky" per device (uuid/device_id) -> daftar agent & pembuatan sesi
  // harus konsisten, kalau tidak akan kena ownership_denied.
  const devKey = url.searchParams.get('uuid') ? 'uuid:' + url.searchParams.get('uuid')
    : (url.searchParams.get('device_id') ? 'did:' + url.searchParams.get('device_id') : null);
  const devCred = devKey ? await ctx.deviceCred(devKey) : null;
  // AKUN UTAMA (user): identitas, riwayat, agents, projects, pembuatan sesi, chat.
  const userCred = ctx.userCred ? await ctx.userCred() : null;
  let candidates = [];
  const seedCred = (seed && seed.accessToken) ? { email: String(seed.email || 'seed@m4'), token: seed.accessToken, gid: String(seed.gid || '') } : null;
  // FIX 50110: tanpa akun seed M-Plan, MiniMax menolak M4 (50110 kuota M-Plan habis).
  // Turunkan ke model fallback yang dibayar kredit type-2, dengan label jujur di header.
  const FB_MODEL = (ctx.fallbackModel || process.env.POOL_RELAY_M4_FALLBACK_MODEL || 'MiniMax-M3');
  let downgraded = false;
  let bodyOut = bodyBuf;
  let urlOut = url;
  // ===== CREATE SESSION -> AKUN POOL (AGENT ID DI-REWRITE) =====
  // FAKTA (terbukti live 2026-12-07): sesi cloud DIMILIKI akun yang membuatnya.
  // Sesi yang dibuat dengan bearer akun utama => setiap turn di sesi itu membakar
  // kredit akun utama. Solusi: rewrite agent id ke milik akun pool yang dipilih,
  // lalu buat sesi pakai bearer pool -> sesi milik pool -> turn dibayar pool.
  const isAgentSession = method === 'POST' && /^\/minimax-cloud\/api\/v1\/agent\/[^/]+\/session$/.test(url.pathname);
  const isSessionCreate = isAgentSession || (method === 'POST' && /^\/minimax-cloud\/api\/v1\/session$/.test(url.pathname));
  let poolAcc = null;
  let poolAgentFor = null;
  // ===== CACHE POLLING: jawab dari cache kalau masih segar (hemat origin) =====
  const pcTtl = pollTtl(url.pathname);
  const pcKey = pcTtl > 0 ? pollKey(method, url, bodyText) : null;
  if (pcKey) {
    const hit = POLL_CACHE.get(pcKey);
    if (hit && Date.now() - hit.at < pcTtl) {
      res.writeHead(hit.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-relay-cache': 'HIT', 'x-relay-ms': String(Date.now() - t0) });
      return res.end(hit.body);
    }
  }
  if (wantsM4 && !m4Ready) {
    if (bodyBuf) {
      const bt = bodyBuf.toString('utf8');
      const bt2 = bt.split('MiniMax-M4').join(FB_MODEL);
      if (bt2 !== bt) { bodyOut = Buffer.from(bt2, 'utf8'); downgraded = true; }
    }
    if ((url.search || '').indexOf('model=MiniMax-M4') !== -1) {
      const u2 = new URL(url.href);
      u2.searchParams.set('model', FB_MODEL);
      urlOut = u2;
      downgraded = true;
    }
  }
  const useMPlan = ctx.useMPlan ? await ctx.useMPlan() : false;
  if (seedCred && (isEntitlement || (wantsM4 && m4Ready && useMPlan))) {
    // M4 / entitlement -> hanya akun seed (punya M-Plan)
    candidates.push(seedCred);
    if (isEntitlement) {
      // Seed bisa mati (refresh token dicabut) -> jangan 502; fallback ke akun pool.
      const c0 = await ctx.poolCred();
      if (c0) candidates.push(c0);
      candidates.push(...(await ctx.candidateCreds(2)));
    }
  } else if (mainOnlyPath) {
    // Path history (sidebar/tree/project/profile): WAJIB akun utama (identitas UI).
    // Jangan pakai owner sesi -> sidebar berisi sesi akun pool -> history beda.
    if (userCred) candidates.push(userCred);
  } else if (sid) {
    // PERCAKAPAN PINNED: satu akun per sesi. Ganti akun di tengah sesi = 403 ownership_denied
    // dan conversation ID terus berganti. Account switch DILARANG saat ada session id.
    // Apakah sesi ini milik akun utama? (peta owner relay bisa basi -> jangan
    // dipakai sebagai penentu; facts dari MiniMax yang sahih.)
    let mainOwns = false;
    try { mainOwns = !!(ctx.mainOwnsSession && await ctx.mainOwnsSession(sid)); } catch (e) {}
    // Sesi milik akun OWNER (akun login relay). Fakta lokal: peta sesi relay
    // (app-proxy-sessions.json) menyebut akun owner sebagai pemilik sesi ini.
    // ownerSession = sesi yang kredensial owner-nya TIDAK BOLEH jadi payer.
    // Sumber fakta kepemilikan sesi, dari yang paling sahih:
    //  1) mainOwns = upstream menyetujui sesi ini milik akun utama.
    //  2) isOwnerSession = peta lokal relay (app-proxy-sessions/app-session-owners).
    //  3) relayOwnedSession = PETA MILIK RELAY (relay-owned-sessions.json).
    // Sumber (3) wajib: kredensial owner bisa kedaluwarsa (live 2026-12-13:
    // ownerTokenValid=false tanpa refresh token) -> mainOwns selalu false ->
    // sesi owner dianggap 'milik pool' -> turn dikirim ke akun pool yang bukan
    // pemilik -> upstream balas 1406010061 'session ownership denied'.
    const relayOwned = !!(ctx.relayOwnedSession && await ctx.relayOwnedSession(sid));
    const ownerSession = mainOwns || !!(ctx.isOwnerSession && await ctx.isOwnerSession(sid)) || relayOwned;
    // Kredensial owner = identitas + pembaca history. Untuk sesi owner (turn),
    // owner cred tidak boleh masuk daftar kandidat payer.
    const owner = ownerSession ? null : await ctx.ownerCred(sid);
    // ===== FALLBACK KREDIT POOL =====
    // Sesi milik akun cookies user TETAP di sana (tidak dipindah). Kalau kredit
    // type-2 akun utama habis, cloud runner MiniMax balas 50110 -> chat mati.
    // Fallback: relay menjalankan turnnya lewat LLM api key terpadu (kredit pool).
    // SPA web mengirim turn lewat POST .../session/<id>/message (isi prompt)
    // DAN POST .../session/<id>/turn-continuation (body "{}" -> lanjutkan turn
    // yang tertunda). Keduanya harus dikenali: kalau tidak, blok FALLBACK-POOL
    // dilewati, guard OWNER-CRED-DROP membuang kredensial owner, candidates jadi
    // kosong -> 503 "tidak ada akun pool tersedia" (terbukti 4x di relay.log,
    // 2026-12-12 01:30 & 12:51).
    const isTurnPost = method === 'POST' && (/\/message$/.test(url.pathname) || /\/turn-continuation$/.test(url.pathname));
    // TAHAP 1 (claim): kalau pemilik sesi belum diketahui, cari lewat probe GET
    // (TANPA kredit). Akun yang bisa GET sesi tanpa 'ownership denied' =
    // akun yang memiliki sesi itu. Ini menutup kasus 'turn pertama sesi pool
    // -> 502/403' (terbukti 2026-12-13: probe acak tidak pernah kena pemiliknya).
    let claimCred = null;
    let foreignSession = false;
    if (isTurnPost && !ownerSession && !owner) {
      claimCred = ctx.claimSessionOwner ? await ctx.claimSessionOwner(sid) : null;
      if (!claimCred) {
        // Tidak ada akun pool yang memiliki sesi ini -> sesi milik akun luar
        // pool (umumnya akun owner). Akun pool TIDAK BOLEH jadi payer turn ini.
        foreignSession = true;
        if (ctx.log) ctx.log('FOREIGN-SESSION ' + String(sid).slice(0, 10) + ' -> dilayani relay-owned (kredit pool)');
      } else if (ctx.log) {
        ctx.log('SESSION-CLAIM ' + String(sid).slice(0, 10) + ' -> ' + acctLabel(claimCred.email));
      }
    }
    if (isTurnPost && (ownerSession || foreignSession) && ctx.mainCreditRemaining && ctx.poolAnswer) {
      try {
        {
          const rem = await ctx.mainCreditRemaining();
          // POOL_RELAY_POOL_TURN=always -> credit usage SELALU dari api key terpadu
          // (kredit 1.900 akun pool). 'auto' (default) -> pakai pool hanya saat
          // kredit akun utama tidak cukup, jadi tool/agent server-side ikut jalan.
          const poolTurn = String(process.env.POOL_RELAY_POOL_TURN || 'always').toLowerCase();
          if (poolTurn === 'always' || (rem !== null && rem !== undefined && rem < 5)) {
            const utxt = userContentOf(bodyBuf);
            const atts = attachmentsOf(bodyBuf);
            // Lampiran (file/gambar) TIDAK disimpan ulang ke upstream lewat
            // POST /session/<id>/message: endpoint itu bisa MENAGIH kredit dan
            // menjalankan turn -> jawaban dobel. Byte lampiran diambil relay
            // dari cache upload (diisi saat browser mengunggah lewat relay),
            // lalu di-inline ke lane LLM pool.
            if (ctx.poolAnswerStream) {
              if (ctx.log) ctx.log('FALLBACK-POOL turn ' + String(sid).slice(0, 10) + ' mainOwns=' + (mainOwns ? 'Y' : 'N') + ' sisa_kredit_utama=' + Number(rem || 0).toFixed(2) + ' (stream)');
              const gen = ctx.poolAnswerStream(sid, utxt, atts);
              const done = sendPoolTurnStream(res, utxt, gen, 'pool-rotating');
              done.then((full) => {
                if (full && ctx.relayStoreAdd) { ctx.relayStoreAdd(sid, 'user', utxt); ctx.relayStoreAdd(sid, 'assistant', full); }
                if (full && ctx.markRelayOwnedSession) ctx.markRelayOwnedSession(sid, 'owner');
              }).catch(() => {});
              return true;
            }
            const ans = await ctx.poolAnswer(sid, utxt, atts);
            if (ans && ans.text) {
              if (ctx.relayStoreAdd) { ctx.relayStoreAdd(sid, 'user', utxt); ctx.relayStoreAdd(sid, 'assistant', ans.text); }
              if (ctx.markRelayOwnedSession) ctx.markRelayOwnedSession(sid, 'owner');
              if (ctx.log) ctx.log('FALLBACK-POOL turn ' + String(sid).slice(0, 10) + ' mainOwns=' + (mainOwns ? 'Y' : 'N') + ' sisa_kredit_utama=' + Number(rem || 0).toFixed(2));
              return sendPoolTurn(res, utxt, ans.text, ans.account);
            }
          }
        }
      } catch (e) { if (ctx.log) ctx.log('WARN fallback pool: ' + String((e && e.message) || e).slice(0, 90)); }
    }
    if (ownerSession || foreignSession) {
      // Sesi milik akun OWNER (atau sesi milik akun luar pool). Kredensial owner
      // TIDAK boleh jadi payer: kredit owner 0 -> upstream 402 'insufficient
      // balance'; token basi -> 401 invalid_token (bug owner 2026-12-12 08:29).
      // Jawaban turn dilayani relay lewat poolAnswer (kredit pool code).
      if (isTurnPost) {
        if (ctx.log) ctx.log('OWNER-TURN-NO-PAYER ' + String(sid).slice(0, 10));
        // Akun pool TIDAK bisa jadi payer turn sesi ini: upstream akan membalas
        // 1406010061 'session ownership denied'. Jadi kalau fallback relay-owned
        // gagal -> error yang JELAS, bukan 403 yang menyesatkan.
        if (!candidates.length) {
          res.writeHead(502, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { type: 'owner_session_relay_fallback_failed', message: 'turn sesi owner tidak bisa dilayani relay-owned (kredit pool)' }, statusInfo: { code: 0, httpCode: 0, message: 'ok' } }));
          return true;
        }
      } else if (userCred) {
        // History/metadata sesi owner -> dibaca dengan kredensial owner (tanpa kredit).
        candidates.push(userCred);
      } else {
        candidates.push(...(await ctx.candidateCreds(2)));
      }
    } else if (owner) {
      // Owner sesi (akun pool yg bikin sesi itu) -> turn & history konsisten.
      candidates.push(owner);
      // Fallback kalau token owner tidak valid: coba akun lain (403 akan ditolak upstream).
      // Kredensial owner TIDAK boleh jadi payer turn (kredit owner 0 -> 402).
      if (userCred && !isTurnPost) candidates.push(userCred);
      candidates.push(...(await ctx.candidateCreds(2)));
    } else if (userCred) {
      if (isTurnPost) {
        // Kredensial owner tidak boleh jadi payer turn -> pakai akun pool.
        if (ctx.log) ctx.log('TURN-NO-OWNER-PAYER ' + String(sid).slice(0, 10));
        // Tahap 1 (claim probe) sudah jalan di atas:
        //  - claimCred -> akun yang benar-benar memiliki sesi (turn diptoh).
        //  - foreignSession -> sesi milik akun luar pool: TIDAK boleh ditagih
        //    ke pool (pasti 1406010061) -> dilayani relay-owned saja.
        if (claimCred) {
          candidates.push(claimCred);
        } else if (!foreignSession) {
          const pc = await ctx.poolCred();
          if (pc) candidates.push(pc);
          candidates.push(...(await ctx.candidateCreds(2)));
        }
      } else {
        // Sesi milik akun utama -> pakai akun utama (kredit dia sendiri, bukan pool).
        candidates.push(userCred);
      }
    } else if (ctx.pinSessions && ctx.pinSessions()) {
      const d = await ctx.dedicatedCred();
      if (d) candidates.push(d);
    } else {
      if (devCred) candidates.push(devCred);
      // Owner sesi tidak dikenal (mis. state container baru): probe lebih luas,
      // upstream balas 403 untuk akun yang bukan pemilik -> loop otomatis cari yg benar.
      candidates.push(...(await ctx.candidateCreds(10)));
    }
  } else {
    // Sesi baru: akun dedicated dulu -> kredit type-1 terkumpul di satu akun.
    // GET: pakai akun last-good dulu -> token tidak di-refresh tiap request + cache upstream hit.
    // TAPI hanya untuk flow biasa: untuk agent/project akun identitas harus jadi #1,
    // kalau last-good (akun pool acak) mendahului -> project/agent list dijawab akun yg salah.
    if (isAgentSession) {
      // BUAT SESI -> AKUN POOL. BUKT (T1, 2026-12-10): vendor menolak turn
      // lintas-akun dengan 1406010061 'session ownership denied' -> cloud
      // runner SELALU menagih PEMILIK SESI. Jadi agar tagihan jatuh ke pool,
      // sesi harus lahir dari akun pool (identitas UI tetap akun login lewat
      // fake JWT + merge sidebar).
      if (agentId && ctx.agentOwner && ctx.credForEmail) {
        const ow = await ctx.agentOwner(agentId);
        if (ow) { const oc = await ctx.credForEmail(ow); if (oc) candidates.push(oc); }
      }
      candidates.push(...(await ctx.candidateCreds(3)));
      if (devCred) candidates.push(devCred);
      if (userCred) candidates.push(userCred); // fallback terakhir (bayar owner)
    } else if (runPath) {
      // Jalur agent-run/chat (di sinilah kredit的消费) -> AKUN POOL.
      // Kredit type-2 akun utama tidak tersedot oleh traffic relay.
      // TAPI agent milik satu akun hanya bisa dilayani pemiliknya (agent milik
      // akun utama -> pakai akun utama; kalau tidak: 1406010061 -> 502).
      if (agentId && ctx.agentOwner && ctx.credForEmail) {
        const ow = await ctx.agentOwner(agentId);
        if (ow) {
          const oc = await ctx.credForEmail(ow);
          if (oc) candidates.push(oc);
        }
      }
      const pc0 = await ctx.pinnedCred();
      if (pc0) candidates.push(pc0);
      // agent/get: JANGAN melesat mencoba puluhan akun pool kalau owner-nya
      // tak dikenal -> origin (0,1 vCPU) kewalahan -> tunnel putus -> 502.
      if (url.pathname === '/minimax-cloud/api/v1/agent/get') {
        if (userCred) candidates.push(userCred);
        candidates.push(...(await ctx.candidateCreds(1)));
      } else {
      candidates.push(...(await ctx.candidateCreds(4)));
      }
    } else if (userCred) {
      // Metadata app (tree, projects, membership, config) -> akun utama.
      if (mainOnlyPath) {
        // History/tree/project WAJIB dari akun utama (identitas UI). Kalau jatuh
        // ke akun pool, isinya beda -> history relay != agent.minimax.io.
        candidates.push(userCred);
      } else {
      // Daftar agent (GET /minimax-cloud/api/v1/agent) -> AKUN POOL: id agent
      // milik pool -> session dibuat pool -> tagihan ke pool. Akun utama tetap
      // jadi identitas UI (fake JWT + merge sidebar).
      if (method === 'GET' && /^\/minimax-cloud\/api\/v1\/agent(\/get)?$/.test(url.pathname)) {
        if (ctx.agentListCred) { const a0 = await ctx.agentListCred(); if (a0) candidates.push(a0); }
      }
      candidates.push(userCred);
      if (method === 'GET' && LAST_GOOD && Date.now() - LAST_GOOD.at < LAST_GOOD_TTL) candidates.push(LAST_GOOD.cred);
      const d = await ctx.dedicatedCred();
      if (d) candidates.push(d);
      if (devCred) candidates.push(devCred);
      const c = await ctx.poolCred();
      if (c) candidates.push(c);
      candidates.push(...(await ctx.candidateCreds(2)));
      }
    } else {
      // Tanpa kredensial akun utama: path history TIDAK boleh dilayani akun pool
      // (isi berbeda -> history relay != agent.minimax.io).
      if (!mainOnlyPath) {
      if (method === 'GET' && LAST_GOOD && Date.now() - LAST_GOOD.at < LAST_GOOD_TTL) candidates.push(LAST_GOOD.cred);
      const d = await ctx.dedicatedCred();
      if (d) candidates.push(d);
      if (devCred) candidates.push(devCred);
      const c = await ctx.poolCred();
      if (c) candidates.push(c);
      candidates.push(...(await ctx.candidateCreds(2)));
      }
    }
  }
  // GUARD KERAS (2026-12-12): kredensial OWNER hanya boleh dipakai untuk request
  // upstream yang MEMBACA (method GET). Method lain (POST/PUT/DELETE) - termasuk
  // pembuatan sesi, turn, dan run agent - TIDAK boleh memakai token owner,
  // karena upstream bisa MENAGIH kredit akun owner di endpoint itu.
  // Jawaban atas pertanyaan owner ("kalau kredit owner someday tidak nol,
  // apakah upstream menagih owner?"): tidak - token owner tidak pernah
  // mencapai endpoint yang bisa menagih, hanya endpoint baca.
  // Endpoint GIVING (memberi, tidak menagih kredit owner):
  //   - POST /minimax-cloud/api/v1/uploads/prepare : memberi object_key + policy
  //     OSS. WAJIB pakai kredensial owner, karena object_key terikat
  //     x-oss-meta-mxa-user-id: kalau diunggah akun pool, lampiran tidak bisa
  //     dibaca sesi owner (terbukti: LLM pool "tidak dapat mengakses file").
  //   - POST /minimax-cloud/api/v1/signin/claim : check-in harian +400.
  // Kredensial owner TIDAK pernah dipakai untuk endpoint yang menagih
  // (turn, run agent, pembuatan sesi) - guard di bawah tetap berlaku.
  const OWNER_GIVING_PATH = /\/minimax-cloud\/api\/v1\/(uploads\/prepare|signin\/claim)$/;
  // Endpoint GIVING memakai kredensial OWNER dan owner DIPINDEKAT ke depan:
  //  - uploads/prepare : object_key harus terikat akun login (bukan pool),
  //    kalau terikat pool maka lampiran tidak bisa dibaca sesi owner.
  //  - signin/claim    : check-in harian harus masuk ke akun yang sedang login.
  if (OWNER_GIVING_PATH.test(url.pathname) && ctx.ownerCredAny) {
    try {
      const oc = await ctx.ownerCredAny();
      if (oc && oc.token) candidates = [oc].concat(candidates.filter((c) => !ctx.isOwnerEmail(c.email)));
    } catch (e) {}
  }
  if (method !== 'GET' && ctx.isOwnerEmail && !OWNER_GIVING_PATH.test(url.pathname)) {
    const kept = candidates.filter((c) => !ctx.isOwnerEmail(c.email));
    if (kept.length !== candidates.length) {
      if (ctx.log) ctx.log('OWNER-CRED-DROP method=' + method + ' path=' + url.pathname + ' dropped=' + (candidates.length - kept.length) + ' payer=' + kept.map((c) => acctLabel(c.email)).join('|'));
      candidates = kept;
    }
  }
  if (mainOnlyPath && ctx.log) ctx.log('MAINONLY ' + url.pathname + ' main=' + (userCred ? 'Y' : 'N') + ' cands=' + candidates.map((c) => acctLabel(c.email)).join('|'));
  if (!candidates.length) {
    res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: { message: 'tidak ada akun pool tersedia' } }));
  }

  let upstream = null, usedCred = candidates[0], lastErr = '', lastTxt = '';
  let topUpTried = false;
  let creditErrors = 0;
  for (const cred of candidates) {
    try {
      let h = Object.assign({}, headers, { 'accept-encoding': 'identity', 'x-forwarded-host': url.host, 'x-forwarded-proto': 'https' });
      // Create session: pakai agent id milik akun kandidat (kalau ada) -> sesi lahir milik akun itu.
      let pPath = urlOut.pathname;
      let pBody = bodyOut;
      // NOTE: agent id TIDAK lagi di-rewrite -> sesi tetap milik akun utama
      // (identitas cookies user). Tagihan lewat api key terpadu, bukan pindah sesi.
      // URL untuk upstream: pakai path hasil rewrite (bukan path asli).
      let urlForUp = urlOut;
      if (pPath !== urlOut.pathname) {
        try { const u3 = new URL(urlOut.href); u3.pathname = pPath; urlForUp = u3; } catch (e) {}
      }
      let target = UPSTREAM + pPath + urlOut.search;
      if (cred.gid) h['X-Group-Id'] = cred.gid;
      if (cred.webToken) {
        // token web hanya diterima lewat header/query 'token' + signature
        const rt = retoken(urlForUp, cred.token);
        h = Object.assign({}, h, signHeaders(rt.query, pBody ? pBody.toString('utf8') : ''));
        h['token'] = cred.token;
        delete h['authorization'];
        target = UPSTREAM + rt.href;
      } else {
        h['authorization'] = 'Bearer ' + cred.token;
        // Signature (yy/x-signature/x-timestamp/unix) & token param milik APP
        // (untuk identitas palsu relay) - JANGAN diteruskan ke MiniMax:
        // upstream resolve user dari param itu -> project/agent list jadi kosong.
        delete h['yy'];
        delete h['x-signature'];
        delete h['x-timestamp'];
        delete h['unix'];
        try {
          const u2 = new URL(urlForUp.href);
          u2.searchParams.delete('token');
          target = UPSTREAM + u2.pathname + u2.search;
        } catch (e) {}
      }
      // Jalur MiniMax API (bukan M-Plan): kunci sk-cp akun dedicated, host api.minimax.io.
      // Body ASLI (bodyBuf) dipakai supaya model tetap M4 saat dilayani via API.
      if (wantsM4 && !userCred && ctx.apiModeUpstream) {
        const apiRes = await ctx.apiModeUpstream(url.pathname + url.search, bodyBuf);
        if (apiRes) { upstream = apiRes; usedCred = { email: 'api-dedicated' }; break; }
      }
      if (ctx.log) ctx.log('UP ' + acctLabel(cred && cred.email) + ' ' + method + ' ' + urlOut.pathname + ' ? ' + urlOut.search.slice(0, 36));
      upstream = await ctx.fetchUpstream(target, { method, headers: h, body: pBody || undefined });
      // Deteksi error KREDIT: MiniMax balas HTTP 200 + base_resp.status_code 1008/50110
      // ("insufficient balance"). Kalau tidak dicek di body, error-nya lolos ke user
      // padahal masih ada 1.900 akun pool lain yang punya kredit.
      let creditErr = (upstream.status === 402 || upstream.status === 50110);
      const isStreamBody = /"stream"\s*:\s*true/i.test(bodyText);
      if (upstream.status === 200 && !creditErr) {
        // Binary (gambar/font/video) TIDAK boleh di-buffer: konversi UTF-8 merusak PNG (0x89 -> U+FFFD).
        const ctype0 = String(upstream.headers.get('content-type') || '').toLowerCase();
        const isTextual = ctype0.indexOf('json') !== -1 || ctype0.indexOf('text/') !== -1 || ctype0.indexOf('event-stream') !== -1 || ctype0.indexOf('xml') !== -1 || ctype0.indexOf('javascript') !== -1;
        // SSE (text/event-stream): stream langsung, TANPA peek/buffer -
        // stream yang lama diam bisa bikin Cloudflare timeout (524).
        const isSse = ctype0.indexOf('event-stream') !== -1;
        if (isSse) {
          // biarkan body mengalir apa adanya
        } else if (isTextual && isStreamBody) {
          const fc = await peekStream(upstream);
          if (isCreditErrorText(fc.head)) { creditErr = true; try { await fc.body.cancel(); } catch (e) {} }
          else upstream = new Response(fc.body, { status: 200, headers: upstream.headers });
        } else if (isTextual) {
          try {
            let txt = await upstream.text();
            lastTxt = txt;
            // ===== UPLOAD PREPARE: alamat upload diarahkan ke relay =====
            // object_key terikat akun pemanggil (x-oss-meta-mxa-user-id), jadi
            // turn yang dibayar akun POOL tidak bisa membaca file milik akun
            // owner. Supaya file tetap terbaca: browser mengunggah lewat relay,
            // relay meneruskan multipart apa adanya ke OSS (signature policy
            // tetap sah) dan menyimpan byte-nya untuk di-inline ke lane LLM.
            if (/\/uploads\/prepare$/.test(url.pathname) && ctx.registerUpload) {
              try {
                const ju = JSON.parse(txt);
                const instr = ju && (ju.upload_instruction || (ju.data && ju.data.upload_instruction));
                const okey = String((ju && (ju.object_key || (ju.data && ju.data.object_key))) || '');
                if (instr && instr.url && okey) {
                  const upId = crypto.randomBytes(16).toString('hex');
                  ctx.registerUpload(upId, { ossUrl: String(instr.url), objectKey: okey });
                  // Host relay: 'host' DIHAPUS dari headers (DROP_REQ), jadi ambil dari
                  // request asli / x-forwarded-host (Cloudflare tunnel).
                  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
                  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
                  const nu = Object.assign({}, instr, { url: (host ? proto + '://' + host : '') + '/relay/upload/' + upId });
                  if (ju.upload_instruction) ju.upload_instruction = nu;
                  else if (ju.data) ju.data.upload_instruction = nu;
                  txt = JSON.stringify(ju);
                  if (ctx.log) ctx.log('UPLOAD-PREPARE oid=' + okey.slice(0, 8) + ' -> relay id=' + upId.slice(0, 8));
                }
              } catch (e) {}
            }
            // Daftar pesan: gabung pesan yang dilayani relay (fallback pool).
            if (ctx.relayStoreGet && /\/session\/[^/]+\/message$/.test(url.pathname)) {
              const extra = ctx.relayStoreGet(sid || '') || [];
              if (extra.length) {
                try {
                  const j4 = JSON.parse(txt);
                  const arr4 = (j4 && (j4.messages || (j4.data && j4.data.messages))) || [];
                  // Merge HARUS jalan walau upstream kosong: sesi yang turn-nya
                  // dilayani relay (pool) tidak ada di history upstream.
                  if (Array.isArray(arr4)) {
                    // Buang balasan error KREDIT upstream ('50110:insufficient
                    // balance (1008)') -> user melihat jawaban relay yang benar,
                    // bukan sisa error upstream yang sudah basi.
                    const ERR_RE = /^(50110|1008|insufficient|request failed|error)\b/i;
                    const clean = arr4.filter((m) => !ERR_RE.test(String(((m || {}).msg_content) || '').trim()));
                    // Dedupe per (role, isi) -> pesan user & assistant tampil
                    // tepat satu kali, tidak dobel.
                    const have = new Set(clean.map((m) => String((m || {}).role || '') + '\u0000' + String((m || {}).msg_content || '')));
                    const add = extra.filter((m) => !have.has(String(m.role || '') + '\u0000' + String(m.content || ''))).map((m) => ({ msg_id: 'relay-' + m.ts + '-' + Math.random().toString(36).slice(2, 8), role: m.role, msg_type: 1, msg_content: m.content, timestamp: m.ts }));
                    // 'clean' (tanpa error kredit) SELALU dipakai, bukan hanya kalau
                    // ada pesan relay -> balasan error upstream yang basi hilang
                    // dari history walaupun tidak ada turn fallback.
                    const merged = clean.concat(add);
                    if (add.length || merged.length !== arr4.length) {
                      if (j4.messages) j4.messages = merged;
                      else if (j4.data && j4.data.messages) j4.data.messages = merged;
                      else j4.messages = merged;
                      txt = JSON.stringify(j4);
                    }
                  }
                } catch (e) {}
              }
            }
            // SIDEBAR: gabung sesi yang dibuat lewat relay (sesi milik pool) ->
            // percakapan baru user tetap terlihat di sidebar relay.
            if (url.pathname === '/minimax-cloud/api/v1/sidebar/session' && !creditErr && ctx.sessionRecord && ctx.relaySessionIds) {
              try {
                const j2 = JSON.parse(txt);
                const list2 = j2 && j2.sessions;
                if (Array.isArray(list2)) {
                  const have = new Set(list2.map((s) => String(((s || {}).session_id) || '')));
                  const relIds = (ctx.relaySessionIds() || []).slice(-30);
                  const extra = [];
                  for (const sid2 of relIds) {
                    if (!sid2 || have.has(String(sid2))) continue;
                    const rec = await ctx.sessionRecord(sid2);
                    if (rec && rec.session_id) { extra.push(rec); have.add(String(rec.session_id)); }
                  }
                  if (extra.length) { j2.sessions = list2.concat(extra); txt = JSON.stringify(j2); }
                }
              } catch (e) {}
            }
            if (isCreditErrorText(txt)) creditErr = true;
            upstream = new Response(txt, { status: upstream.status, headers: upstream.headers });
            let bizOk2 = true;
            if ((agentFlow || projectFlow) && !creditErr) {
              try { const j = JSON.parse(txt); if (j && j.base_resp && Number(j.base_resp.status_code || 0) !== 0) bizOk2 = false; } catch (e) {}
              if (!bizOk2) {
                lastErr = '200 agent_business_error';
                if (isSessionCreate && ctx.log) ctx.log('CREATE-FAIL ' + acctLabel(cred.email) + ' path=' + pPath + ' resp=' + String(txt).slice(0, 240));
                upstream = null; continue;
              }
            }
            // Cache respons agent yang SUKSES saja (balasan error jangan di-cache).
            if (agentId && agentFlow && bizOk2 && !/\/session$/.test(url.pathname)) AGENT_CACHE.set(agentId, { body: txt, at: Date.now() });
            // Simpan ke cache polling (hanya kalau bisnisnya sukses).
            if (pcKey && !creditErr && bizOk2 && upstream.status === 200 && txt.length < 400000) pollCacheSet(pcKey, txt, 200);
            // Simpan respons terakhir dari akun utama untuk path history.
            if (mainOnlyPath && !creditErr && bizOk2 && upstream.status === 200 && /main|user/i.test(String(cred.email || ''))) {
              MAIN_LAST_GOOD.set(url.pathname, { body: txt, at: Date.now() });
            }
          } catch (e) {}
        }
      }
      if (creditErr) {
        // Akun ini kehabisan kredit -> tandai supaya tidak dicoba lagi.
        if (cred.email && ctx.markExhausted && !/main|user/i.test(String(cred.email))) ctx.markExhausted(cred.email);
        // Akun sesi/agen/proyek: klaim check-in (+400 poin) lalu ulangi dengan AKUN YANG SAMA.
        if ((sid || agentFlow || projectFlow || mainOnlyPath) && cred.email && ctx.topUp && !topUpTried) {
          topUpTried = true;
          const tu = await ctx.topUp(cred.email);
          if (tu && tu.claimed) {
            if (ctx.log) ctx.log('UP ' + acctLabel(cred && cred.email) + ' ' + method + ' ' + urlOut.pathname + ' ? ' + urlOut.search.slice(0, 36));
      upstream = await ctx.fetchUpstream(target, { method, headers: h, body: pBody || undefined });
            if (![401, 402, 403, 50110].includes(upstream.status)) { usedCred = cred; LAST_GOOD = { cred: cred, at: Date.now() }; if (sid) ctx.recordSession(sid, cred.email); break; }
          }
        }
        creditErrors++;
        lastErr = (upstream && upstream.status ? upstream.status : 200) + ' insufficient_credit';
        try { await upstream.body && upstream.body.cancel(); } catch (e) {}
        upstream = null;
        // Jangan sampai kandidat habis: tarik akun pool lain yang belum habis.
        // TAPI path history TIDAK boleh dilayani akun pool (history jadi beda).
        if (!mainOnlyPath && candidates.length < 40) candidates.push(...(await ctx.candidateCreds(20)));
        continue;
      }
      // 403 = sesi milik akun lain, 402 = kredit akun ini habis, 401 = token tak valid
      if (![401, 402, 403, 50110].includes(upstream.status)) {
        usedCred = cred;
        LAST_GOOD = { cred: cred, at: Date.now() };
        if (sid && cred.email) ctx.recordSession(sid, cred.email);
        const agentIdEff = (isSessionCreate && cred.email && ctx.agentIdFor) ? (await ctx.agentIdFor(cred.email)) || agentId : agentId;
        if (agentIdEff && cred.email && ctx.recordAgentOwner) ctx.recordAgentOwner(agentIdEff, cred.email);
        break;
      }
      lastErr = upstream.status + (upstream.status === 403 ? ' ownership_denied' : upstream.status === 402 ? ' insufficient_credit' : ' invalid_token');
      try { await upstream.body && upstream.body.cancel(); } catch (e) {}
      upstream = null;
    } catch (e) { lastErr = (e && e.message) || 'error'; }
  }
  if (!upstream) {
    if (softSpec) {
      // Semua kandidat gagal (mis. token pool baru expired setelah restart) -> balas soft-ok, bukan 502.
      const body1 = softOkBody(url.pathname) || JSON.stringify({ base_resp: { status_code: 0, status_msg: 'ok' }, data: {} });
      APP_SOFT.set(url.pathname, { body: body1, at: Date.now(), ttl: 300000 });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(body1);
    }
    if (ctx.log) ctx.log('MAINFAIL ' + url.pathname + ' err=' + lastErr + ' cands=' + candidates.map((c) => acctLabel(c.email)).join('|') + ' txt=' + String(lastTxt).slice(0, 300));
    if (mainOnlyPath) {
      // Akun utama tidak bisa jawab (kredit habis / token expired) ->
      // balas respons terakhir milik akun utama (history tetap milik user),
      // JANGAN pakai akun pool (history jadi beda).
      const lg = MAIN_LAST_GOOD.get(url.pathname);
      if (lg) {
        if (ctx.log) ctx.log('MAINLASTGOOD ' + url.pathname + ' umur=' + Math.round((Date.now() - lg.at) / 1000) + ' dtk');
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-relay-main-cache': 'STALE' });
        return res.end(lg.body);
      }
      const body1 = JSON.stringify({ base_resp: { status_code: 0, status_msg: 'ok' }, sessions: [], data: [], list: [], has_more: false, next_cursor: '' });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(body1);
    }
    const allCredit = creditErrors > 0 && lastErr.indexOf(' insufficient_credit') !== -1;
    const kode = allCredit ? 402 : (lastErr.indexOf('402') === 0 ? 409 : 502);
    const pesan = allCredit ? 'seluruh akun pool kehabisan kredit (insufficient balance)' : 'semua kandidat akun gagal (' + lastErr + ')';
    res.writeHead(kode, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: { message: pesan, code: lastErr }, statusInfo: { code: 0, httpCode: 0, message: 'ok' } }));
  }

  const out = pickHeaders(upstream);
  // Diagnostik: akun mana yang melayani request (email disensor).
  out['x-relay-account'] = acctLabel(usedCred && usedCred.email);
  // Identitas payer/owner relay (keputusan owner 2026-12-11): kiflyr@gmail.com.
  // Request tetap dilayani token pool; header ini hanya menandai identitas relay.
  out['x-relay-payer'] = String(process.env.POOL_RELAY_OWNER_EMAIL || 'kiflyr@gmail.com');
  out['x-relay-lane'] = 'pool';
  // Sumber kredit yang SEBENARNYA menanggung request ini + akun upstream yang
  // melayani. Akun OWNER tidak boleh muncul di sini untuk request yang
  // membebankan kredit (turn/message) - pact: payer = kredit pool code.
  out['x-relay-credit-source'] = 'pool-credit';
  out['x-relay-payer-account'] = acctLabel(usedCred && usedCred.email);
  if (softSpec) {
    let body = null;
    let good = false;
    try {
      const txt = await upstream.text();
      body = txt;
      const j = JSON.parse(txt);
      good = !!(j && j.base_resp && Number(j.base_resp.status_code || 0) === 0);
    } catch (e) { body = null; }
    if (!good || body === null) body = softOkBody(url.pathname);
    APP_SOFT.set(url.pathname, { body: body, at: Date.now(), ttl: 300000 });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(body);
  }
  if (downgraded) {
    out['x-relay-fallback'] = '1';
    out['x-relay-model-requested'] = 'MiniMax-M4';
    out['x-relay-model-actual'] = FB_MODEL;
  }
  // 401 dari upstream (mis. endpoint cron yang tidak dimiliki akun pool) bikin app
  // logout. Karena identitas UI dikunci, 401 dinetralkan jadi 200 kosong.
  if (upstream.status === 401) {
    try { await upstream.body && upstream.body.cancel(); } catch (e) {}
    const neutral = JSON.stringify({ base_resp: { status_code: 0, status_msg: 'ok' }, data: [], list: [], items: [] });
    out['content-type'] = 'application/json; charset=utf-8';
    out['content-length'] = Buffer.byteLength(neutral);
    res.writeHead(200, out);
    return res.end(neutral);
  }
  if (isCreate && upstream.status === 200) {
    try {
    // Resp create-session TIDAK boleh di-cache: cache mengembalikan session_id yang
    // sama untuk setiap create -> app memakai ulang sesi lama.
    const txt = await upstream.text();
      let j = null; try { j = JSON.parse(txt); } catch (e) {}
      const s2 = j && (j.session_id || (j.data && j.data.session_id));
      if (s2) ctx.recordSession(String(s2), usedCred.email);
      out['content-length'] = Buffer.byteLength(txt);
      res.writeHead(upstream.status, out);
      return res.end(txt);
    } catch (e) { /* lanjut stream */ }
  }

  // FIX 50110 (lanjutan): config app mengunci model default ke MiniMax-M4.
  // Tanpa entitlemen M-Plan, jadikan model fallback (dibayar type-2) sebagai default.
  if (!m4Ready && url.pathname.indexOf(MINIMAX_CLOUD_CONFIG_PATH) !== -1) {
    try {
      const ctxt = await upstream.text();
      let cj = null;
      try { cj = JSON.parse(ctxt); } catch (e) {}
      if (cj && Array.isArray(cj.models) && cj.models.length) {
        // Semua entri model M4 -> fallback (bukan hanya yang pertama): app bisa
        // memilih entry lain -> 50110 M-Plan.
        let nM4 = 0;
        for (const mm of cj.models) {
          if (mm && String(mm.model_id || '') === 'MiniMax-M4') { mm.model_id = FB_MODEL; mm.display_name = FB_MODEL; nM4++; }
        }
        if (nM4) {
          const nt = JSON.stringify(cj);
          out['content-type'] = 'application/json; charset=utf-8';
          out['content-length'] = Buffer.byteLength(nt);
          out['x-relay-model-default'] = FB_MODEL;
          res.writeHead(upstream.status, out);
          return res.end(nt);
        }
      }
      out['content-length'] = Buffer.byteLength(ctxt);
      res.writeHead(upstream.status, out);
      return res.end(ctxt);
    } catch (e) {}
  }
  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const ae = String(req.headers['accept-encoding'] || '').toLowerCase();
    const key = shellKey(ident);
    let ent = SHELL_CACHE.get(key);
    if (!ent || Date.now() - ent.at > SHELL_TTL) {
      const txt = await upstream.text();
      ent = buildShell(txt, ident, out);
      SHELL_CACHE.set(key, ent);
    }
    const h = Object.assign({}, ent.hdr || out);
    let body = ent.raw; let enc = null;
    if (ae.indexOf('br') !== -1) { body = ent.br; enc = 'br'; }
    else if (ae.indexOf('gzip') !== -1) { body = ent.gz; enc = 'gzip'; }
    if (enc) h['content-encoding'] = enc;
    h['content-length'] = String(body.length);
    h['x-relay-shell'] = 'MISS';
    h['x-relay-ms'] = String(Date.now() - t0);
    res.writeHead(upstream.status, h);
    return res.end(body);
  }
  res.writeHead(upstream.status, out);
  if (!upstream.body) return res.end();
  const reader = upstream.body.getReader();
  for (;;) { const { value, done } = await reader.read(); if (done) break; res.write(Buffer.from(value)); }
  return res.end();
}

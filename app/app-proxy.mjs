// app-proxy.mjs - proxy transparan ke app ASLI agent.minimax.io memakai token pool.
//
// Cara kerja:
//   1) Semua request (HTML, RSC, API, SSE) diteruskan ke https://agent.minimax.io
//      dengan header 'Authorization: Bearer <oauth token pool>' di-inject.
//      Diuji: Authorization menang atas header 'token' miliknya sendiri,
//      sehingga API web asli (/v1/api/user/info dll) merespons 200 sebagai akun pool.
//   2) HTML diberi <script> kecil yang menulis _token ke localStorage + cookie,
//      supaya sisi klien app merasa sudah login (JWT dibuat lokal, hanya buat UI;
//      server tetap memverifikasi lewat header Authorization).
//   3) Aset statis (cdn.hailuo.ai) tetap diambil browser langsung - tidak ikut proxy.
import fs from 'node:fs';
import path from 'node:path';

const UPSTREAM = 'https://agent.minimax.io';
const TOKEN_KEY = '_token';
const DETAIL_KEY = 'user_detail_agent';
const b64u = (obj) => Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)).toString('base64url');

const DROP_REQ = new Set([
  'host', 'connection', 'content-length', 'origin', 'referer', 'cookie', 'accept-encoding',
  'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-ch-ua', 'sec-ch-ua-mobile',
  'sec-ch-ua-platform', 'upgrade-insecure-requests', 'te', 'if-none-match', 'if-modified-since',
]);
const DROP_RES = new Set([
  'content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie',
  'content-security-policy', 'content-security-policy-report-only', 'strict-transport-security',
  'report-to', 'nel', 'alt-svc', 'x-frame-options', 'permissions-policy',
  'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy',
  'access-control-allow-origin', 'access-control-allow-credentials', 'access-control-allow-headers',
  'access-control-allow-methods', 'access-control-expose-headers',
]);

let cache = null; // { email, token, jwt, name, id }

export function isReservedPath(p) {
  return p === '/health' || p === '/chat' || p.startsWith('/chat/') ||
    p === '/v1/models' || p === '/v1/messages' || p === '/v1/chat/completions' ||
    p.startsWith('/api/agent/');
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

// JWT tampilan untuk sisi klien (server mengabaikannya; auth asli lewat Authorization).
function fakeJwt(name, id) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u({ alg: 'HS256', typ: 'JWT' });
  const payload = b64u({ exp: now + 7 * 86400, user: { id: String(id || ''), name: name || 'MiniMax Pool', avatar: '', deviceID: '', isAnonymousMoa: false } });
  return header + '.' + payload + '.' + b64u('pool-relay-local');
}

export async function getIdentity(getCred, log) {
  if (cache && cache.token) return cache;
  const cred = await getCred();
  const info = { name: 'MiniMax Pool', userID: '', realUserID: '', avatar: '', subUserName: 'MiniMax Pool' };
  try {
    const u = UPSTREAM + '/v1/api/user/info?client=web&device_platform=web&biz_id=3&app_id=3001&version_code=22201';
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + cred.token, accept: 'application/json' } });
    const j = await r.json();
    const ui = j && j.data && j.data.userInfo;
    if (ui) {
      info.name = ui.name || info.name;
      info.userID = ui.userID || '';
      info.realUserID = ui.realUserID || '';
      info.avatar = (ui.avatarInfo && (ui.avatarInfo.small || ui.avatarInfo.medium)) || ui.avatar || '';
      info.subUserName = ui.subUserName || info.name;
    }
  } catch (e) { log && log('WARN gagal ambil user info: ' + (e && e.message)); }
  cache = { email: cred.email, token: cred.token, name: info.name, id: info.realUserID, info };
  cache.jwt = fakeJwt(info.name, info.realUserID);
  log && log('app-proxy identity: ' + info.name + ' uid=' + info.realUserID + ' (akun ' + String(cred.email).slice(0, 4) + '***)');
  return cache;
}

export function resetIdentity() { cache = null; }

function injectScript(html, ident) {
  // Dua hal yang membuat app web MiniMax Code menganggap dirinya login:
  //   _token            -> header 'token' untuk semua request API
  //   user_detail_agent -> cache profil user (dicek app saat boot)
  const detail = {
    userID: ident.info.userID,
    realUserID: ident.info.realUserID,
    userName: ident.info.name,
    webAvatar: '',
    subUserName: ident.info.subUserName,
    subUserAvatar: '',
    accountAvatarUrl: ident.info.avatar,
    accountDefaultAvatarUrl: ident.info.avatar,
    accountAvatarStatus: 'default',
    subUserSocialMediaUrl: '',
    userMail: '',
    token: ident.jwt,
  };
  const tag = '<script data-mm-pool="1">(function(){try{' +
    'var t=' + JSON.stringify(ident.jwt) + ';' +
    'localStorage.setItem(' + JSON.stringify(TOKEN_KEY) + ',t);' +
    'localStorage.setItem(' + JSON.stringify(DETAIL_KEY) + ',' + JSON.stringify(JSON.stringify(detail)) + ');' +
    'localStorage.setItem("mm_pool_marker",String(Date.now()));' +
    'document.cookie=' + JSON.stringify(TOKEN_KEY + '=' + ident.jwt + '; path=/; SameSite=None; Secure') + ';' +
    // Host stream (SSE events) dipindah ke origin kita supaya bisa di-proxy
    // dengan Authorization token pool (kalau tidak -> 401 -> app logout).
    'var O=location.origin,S="https://agent-stream.minimax.io";' +
    'function fx(u){try{u=String(u);if(u.indexOf(S)===0)return O+u.slice(S.length);}catch(x){}return u;}' +
    'var of=window.fetch;' +
    'if(of)window.fetch=function(i,o){try{if(typeof i==="string")i=fx(i);' +
    'else if(i&&i.url){var n=fx(i.url);if(n!==i.url)i=new Request(n,i);}}catch(x){}return of.call(window,i,o);};' +
    'try{var oo=XMLHttpRequest.prototype.open;' +
    'XMLHttpRequest.prototype.open=function(m,u){return oo.call(this,m,fx(u),arguments[2],arguments[3]);};}catch(x){}' +
    'try{var OE=window.EventSource;if(OE){var NE=function(u,c){return new OE(fx(u),c);};NE.prototype=OE.prototype;window.EventSource=NE;}}catch(x){}' +
    '}catch(e){}})();</script>';
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + tag);
  return tag + html;
}

export async function handleAppProxy(req, res, url, getCred, log, onAuthFail, onSessionCreated) {
  const ident = await getIdentity(async () => getCred(null), log);
  let cred = await getCred(url);

  // /v1/api/user/renewal = "perpanjang token web". App memakainya sebagai penentu
  // status login: kalau gagal -> app logout (muncul "Sign in"). Kita jawab sendiri
  // dengan token yang sama yang kita injek => app tetap login.
  if (req.method === 'POST' && url.pathname === '/v1/api/user/renewal') {
    const body = JSON.stringify({ data: { token: ident.jwt }, statusInfo: { code: 0, httpCode: 0, message: 'Success' } });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(body);
  }
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (DROP_REQ.has(k.toLowerCase())) continue;
    headers[k] = v;
  }
  headers['authorization'] = 'Bearer ' + cred.token;
  headers['accept-encoding'] = 'identity';
  headers['x-forwarded-host'] = url.host;
  headers['x-forwarded-proto'] = 'https';

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') body = await readBody(req);

  let upstream;
  try {
    upstream = await fetch(UPSTREAM + url.pathname + url.search, { method: req.method, headers, body, redirect: 'manual' });
    // 401/402/403 = token pool akun ini habis/expired -> pindah ke akun pool lain, coba sekali lagi.
    if ([401, 402, 403].includes(upstream.status) && onAuthFail && /\/(v1\/api|minimax-cloud|mavis)/.test(url.pathname)) {
      log && log('WARN upstream 401 -> ganti akun pool');
      try { await upstream.body && upstream.body.cancel(); } catch (e2) {}
      await onAuthFail();
      cred = await getCred(url);
      headers['authorization'] = 'Bearer ' + cred.token;
      upstream = await fetch(UPSTREAM + url.pathname + url.search, { method: req.method, headers, body, redirect: 'manual' });
    }
  } catch (e) {
    log && log('ERROR app-proxy fetch: ' + (e && e.message));
    res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: { message: 'upstream gagal: ' + (e && e.message) } }));
  }

  const out = {};
  upstream.headers.forEach((v, k) => { if (!DROP_RES.has(k.toLowerCase())) out[k] = v; });
  const setCookies = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : [];
  if (setCookies.length) {
    out['set-cookie'] = setCookies.map((c) => c.replace(/;\s*Domain=[^;]+/i, ''));
  }

  // Request pembuatan sesi cloud: catat session id -> akun pool pemilik,
  // supaya task lama tetap dilayani akunnya sendiri saat akun default berganti.
  if (onSessionCreated && req.method === 'POST' && /\/session(\/|$)/.test(url.pathname)
      && (upstream.headers.get('content-type') || '').toLowerCase().includes('json')) {
    try {
      const txt = await upstream.text();
      let sid = null;
      try { const j = JSON.parse(txt); sid = (j && (j.session_id || (j.data && j.data.session_id))) || null; } catch (e2) {}
      if (sid) onSessionCreated(String(sid), cred.email);
      out['content-length'] = Buffer.byteLength(txt);
      res.writeHead(upstream.status, out);
      return res.end(txt);
    } catch (e3) { /* lanjut ke alur stream biasa */ }
  }

  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    let html = await upstream.text();
    html = injectScript(html, ident);
    out['content-length'] = Buffer.byteLength(html);
    res.writeHead(upstream.status, out);
    return res.end(html);
  }

  res.writeHead(upstream.status, out);
  if (!upstream.body) return res.end();
  const reader = upstream.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    res.write(Buffer.from(value));
  }
  return res.end();
}

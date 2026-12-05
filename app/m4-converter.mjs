// m4-converter.mjs - Jalur konverter MANDIRI (service terpisah, bukan endpoint relay).
//
// Terhubung langsung ke server MiniMax (agent.minimax.io + platform.minimax.io):
//   1) CLAIM  : /minimax-cloud/api/v1/signin/claim  -> menambah kredit type-2 (Free/Check-in)
//   2) LEDGER : type-1 / type-2 / dompet per akun   -> m4-credits.json
//   3) CONVERT: (a) endpoint konversi resmi MiniMax, (b) BELI type-1 pakai saldo akun
//               (use_balance=true -> $0), (c) probe "beli kredit pakai kredit" (creditCount)
//   4) ACTIVE : seed relay -> /m4/verify -> uji /m4/messages live (M4 asli terdeteksi)
//
// Jalankan:  node m4-converter.mjs            (daemon + HTTP API)
//            node m4-converter.mjs --once     (satu siklus lalu keluar)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createCreditService } from './m4-credits.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const AGENT = 'https://agent.minimax.io';
const PLATFORM = 'https://platform.minimax.io';
const RELAY = process.env.MM_RELAY_URL || 'https://relay.ashan.my.id';
const PORT = Number(process.env.MM_CONVERTER_PORT || 20264);
const DIR = process.env.MM_ROTATE_DIR || path.join(os.homedir(), '.minimax-code-rotate');
const TZ = process.env.MM_SIGNIN_TZ || 'Asia/Jakarta';
const POOL_TOKENS = path.join(DIR, 'pool-tokens.json');
const STATE_FILE = path.join(DIR, 'm4-converter-state.json');

const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function sign(pq, b) {
  const ts = String(Math.floor(Date.now() / 1000)), ms = String(Date.now());
  const h = { 'x-timestamp': ts, 'x-signature': md5(ts + SALT + (b || '')), unix: ms };
  h['yy'] = md5(enc(pq) + '_' + (b || '') + '_' + md5(ms) + 'ooui');
  return h;
}
const mask = (s) => String(s || '').slice(0, 4) + '***';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (t) => { try { return JSON.parse(t); } catch (e) { return null; } };
const log = (m) => console.log(new Date().toISOString() + ' [converter] ' + m);

function readPool() { try { return JSON.parse(fs.readFileSync(POOL_TOKENS, 'utf8')); } catch (e) { return {}; } }
function writePool(p) { try { fs.writeFileSync(POOL_TOKENS, JSON.stringify(p, null, 2), 'utf8'); } catch (e) {} }
function readState() { try { const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); return j || {}; } catch (e) { return {}; } }
function writeState(s) { try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8'); } catch (e) {} }

async function hit(origin, method, p, body, token, gid) {
  const text = method === 'GET' ? '' : (body ? JSON.stringify(body) : '');
  const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, sign(p, text));
  if (gid) h['X-Group-Id'] = gid;
  if (text) h['content-type'] = 'application/json';
  try { const r = await fetch(origin + p, { method, headers: h, body: text || undefined }); return { status: r.status, txt: await r.text() }; } catch (e) { return { status: 0, txt: 'ERR ' + e.message }; }
}

async function freshToken(email) {
  const pool = readPool();
  const rec = pool[email] || {};
  const exp = Number(rec.expiresAtMs || 0);
  if (rec.accessToken && (!exp || exp - 60000 > Date.now())) return rec.accessToken;
  if (!rec.refreshToken) return rec.accessToken || null;
  try {
    const form = new URLSearchParams({ client_id: 'mcode-public', grant_type: 'refresh_token', refresh_token: rec.refreshToken, scope: 'agent.default', audience: 'agent-backend' }).toString();
    const r = await fetch('https://account.minimax.io/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.77' }, body: form });
    const j = await r.json().catch(() => null);
    if (j && j.access_token) {
      rec.accessToken = j.access_token; rec.refreshToken = j.refresh_token || rec.refreshToken;
      rec.expiresAtMs = Date.now() + Number(j.expires_in || 43200) * 1000;
      pool[email] = rec; writePool(pool);
      return rec.accessToken;
    }
  } catch (e) {}
  return rec.accessToken || null;
}

const creditService = createCreditService({
  dir: DIR, log, mask,
  readPoolTokens: readPool,
  writePoolTokens: writePool,
});

// 1) CLAIM check-in -> menambah type-2
async function claimCheckIn(email, token) {
  const p = '/minimax-cloud/api/v1/signin/claim?client=web&timezone_id=' + encodeURIComponent(TZ);
  const r = await hit(AGENT, 'POST', p, {}, token, '');
  const j = J(r.txt);
  const data = (j && j.data) || {};
  const code = j && j.base_resp ? Number(j.base_resp.status_code || 0) : 0;
  return { email: mask(email), ok: code === 0, code: code, points: data.points || 0, day: data.day_no || null, msg: (j && j.base_resp && j.base_resp.status_msg) || '' };
}

// 1b) probe "beli kredit pakai kredit" (creditCount) - satu-satunya jalur menukar type-2 -> type-1
async function probeCreditCount(token, gid) {
  const values = [1, 5, 10, 50, 100, 500, 1000, 5000, 10000, 50000, 100000, 1000000];
  const names = ['creditCount', 'credit_count', 'credits', 'count'];
  const out = [];
  for (const n of names) {
    for (const v of values) {
      const body = { biz_line: 2, purchase_channel: 3, use_balance: true };
      body[n] = v;
      const r = await hit(PLATFORM, 'POST', '/v1/api/openplatform/charge/credit/pay', body, token, gid);
      const j = J(r.txt);
      // Sukses HANYA bila ada base_resp.status_code=0 DAN checkout_url (tanpa ini
      // respons error tanpa base_resp ikut terhitung sukses = false positive).
      const code = j && j.base_resp ? Number(j.base_resp.status_code || 0) : -1;
      const msg = (j && j.base_resp && j.base_resp.status_msg) || (j && j.error) || '';
      const ok = code === 0 && !!(j && j.checkout_url);
      if (ok) { out.push({ param: n, value: v, code: code, url: true, msg: msg }); log('creditCount ' + n + '=' + v + ' -> sc=0 (checkout dibuat)'); }
      else if (!/illegal creditCount|invalid params/i.test(msg)) { out.push({ param: n, value: v, code: code, msg: msg.slice(0, 80) }); }
    }
  }
  return out;
}

// 2) satu siklus penuh
async function runCycle(opts) {
  const o = opts || {};
  const st = readState();
  const pool = readPool();
  const emails = Object.keys(pool);
  const n = Math.min(Number(o.limit || 8), emails.length);
  const start = Number(st.cursor || 0) % Math.max(1, emails.length);
  const picked = [];
  for (let i = 0; i < n; i++) picked.push(emails[(start + i) % emails.length]);
  const report = { at: Date.now(), claimed: [], converted: [], creditCountProbe: [], m4: null };

  // (1) claim check-in (type-2 top-up)
  if (o.claim !== false) {
    for (const email of picked) {
      const tok = await freshToken(email);
      if (!tok) continue;
      const c = await claimCheckIn(email, tok);
      if (c.ok && c.points) report.claimed.push(c);
    }
  }
  // (2) ledger
  await creditService.scan(picked.length);
  // (3) convert (type-2 -> type-1): endpoint resmi, order $0, probe creditCount
  const conv = await creditService.convertBatch(picked.length, null);
  report.converted = conv.map((r) => ({ email: r.email, ok: r.ok, mode: r.mode, type1: r.after && r.after.type1, type2: r.after && r.after.type2, steps: r.steps.length }));
  // (3b) probe creditCount pada satu akun (pada akun hasil claim)
  if (picked.length) {
    const email = picked[0];
    const tok = await freshToken(email);
    if (tok) {
      let gid = (creditService.ledger().accounts[email] || {}).gid;
      if (!gid) { const m = await hit(AGENT, 'POST', '/matrix/api/v1/commerce/get_membership_info', {}, tok, ''); gid = String((J(m.txt) || {}).op_group_id || ''); }
      report.creditCountProbe = await probeCreditCount(tok, gid);
    }
  }
  // (4) verifikasi M4 lewat relay
  try {
    const s = await fetch(RELAY + '/m4/status', { headers: { 'user-agent': 'MiniMax Code/3.1.77' } }).then((x) => x.json());
    report.m4 = { activated: s.activated, accountsWithMPlan: s.accountsWithMPlan, creditBacked: s.creditBacked || [] };
  } catch (e) { report.m4 = { error: String(e.message || e) }; }
  st.cursor = emails.length ? (start + n) % emails.length : 0;
  st.lastCycle = report;
  st.updatedAt = Date.now();
  writeState(st);
  return report;
}

// HTTP API
const server = http.createServer(async (req, res) => {
  const p = (req.url || '/').split('?')[0];
  const send = (code, obj) => { const b = JSON.stringify(obj); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(b); };
  try {
    if (p === '/health') return send(200, { ok: true, service: 'm4-converter', at: Date.now(), lastCycle: (readState().lastCycle || {}).at || 0 });
    if (p === '/state') return send(200, { ok: true, state: readState(), summary: creditService.summary() });
    if (p === '/run' && req.method === 'POST') {
      let body = ''; for await (const chunk of req) body += chunk;
      let b = {}; try { b = JSON.parse(body || '{}'); } catch (e) {}
      const r = await runCycle({ limit: b.limit || 8, claim: b.claim !== false });
      return send(200, { ok: true, report: r });
    }
    if (p === '/claim' && req.method === 'POST') {
      let body = ''; for await (const chunk of req) body += chunk;
      let b = {}; try { b = JSON.parse(body || '{}'); } catch (e) {}
      const pool = readPool(); const emails = Object.keys(pool).slice(0, Number(b.limit || 10));
      const out = [];
      for (const e of emails) { const tok = await freshToken(e); if (tok) out.push(await claimCheckIn(e, tok)); }
      return send(200, { ok: true, claimed: out });
    }
    send(404, { error: 'not found', paths: ['/health', '/state', '/run', '/claim'] });
  } catch (e) { send(500, { error: String(e.message || e) }); }
});

if (process.argv.includes('--once')) {
  const r = await runCycle({ limit: Number((process.argv[process.argv.indexOf('--once') + 1]) || 8) });
  console.log(JSON.stringify(r, null, 2));
  process.exit(0);
}
server.listen(PORT, '127.0.0.1', () => log('converter listen di http://127.0.0.1:' + PORT + ' | relay=' + RELAY));
const INTERVAL = Number(process.env.MM_CONVERTER_INTERVAL_MS || 900000);
setInterval(() => { runCycle({ limit: 8 }).catch((e) => log('siklus error: ' + e.message)); }, INTERVAL).unref();
log('scheduler tiap ' + Math.round(INTERVAL / 60000) + ' menit');

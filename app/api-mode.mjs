// api-mode.mjs - pendekatan MiniMax API (bukan M-Plan) untuk relay.
// Memakai kunci API sk-cp dari SATU akun dedicated pada host api.minimax.io:
//   - kredit type-1 terkumpul di satu akun (tidak tersebar ke ribuan akun),
//   - identitas upstream tetap -> conversation/session ID tidak berganti karena rotasi akun.
import crypto from 'node:crypto';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
export const API_BASE = process.env.POOL_RELAY_API_BASE || 'https://api.minimax.io';
export const API_ANTHROPIC_PATH = process.env.POOL_RELAY_API_ANTHROPIC_PATH || '/anthropic/v1/messages';
export const API_OPENAI_PATH = process.env.POOL_RELAY_API_OPENAI_PATH || '/v1/chat/completions';
const TTL = Number(process.env.POOL_RELAY_API_MODE_TTL || 300000);
const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function sign(pq, b) {
  const ts = String(Math.floor(Date.now() / 1000)), ms = String(Date.now());
  const h = { 'x-timestamp': ts, 'x-signature': md5(ts + SALT + (b || '')), unix: ms };
  h['yy'] = md5(enc(pq) + '_' + (b || '') + '_' + md5(ms) + 'ooui');
  return h;
}
const cache = { at: 0, data: null };

export function apiModeEnabled() {
  if (String(process.env.POOL_RELAY_API_MODE || '1') === '0') return false;
  return true;
}

export async function resolveApiMode(getSeed, opt) {
  const o = opt || {};
  if (!o.force && cache.data && Date.now() - cache.at < TTL) return cache.data;
  const seed = await getSeed();
  const out = {
    ready: false, account: seed ? String(seed.email || '').slice(0, 3) + '***' : null,
    type1: 0, skcp: '', base: API_BASE, reason: 'no_seed', at: Date.now()
  };
  if (!seed || !seed.accessToken) { cache.data = out; cache.at = Date.now(); return out; }
  try {
    const p1 = '/backend/account/token_plan_credit';
    const h = Object.assign({ Authorization: 'Bearer ' + seed.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, sign(p1, ''));
    if (seed.gid) h['X-Group-Id'] = seed.gid;
    const r = await fetch('https://platform.minimax.io' + p1, { headers: h, signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => null);
    const skcp = j && j.api_key ? String(j.api_key) : '';
    out.type1 = j ? Number(j.total_credits || 0) : 0;
    out.skcp = skcp;
    out.ready = !!(skcp && skcp.indexOf('sk-') === 0 && out.type1 > 0);
    out.reason = out.ready ? 'siap' : (skcp ? 'type1=0 (belum ada kredit berbayar)' : 'api_key_tidak_ada');
  } catch (e) { out.reason = 'error: ' + String((e && e.message) || e).slice(0, 90); }
  cache.data = out;
  cache.at = Date.now();
  return out;
}

export async function apiUpstream(mode, body, kind) {
  const p = kind === 'openai' ? API_OPENAI_PATH : API_ANTHROPIC_PATH;
  const headers = { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' };
  if (kind === 'openai') headers.Authorization = 'Bearer ' + mode.skcp;
  else { headers['x-api-key'] = mode.skcp; headers['anthropic-version'] = '2023-06-01'; }
  try {
    const r = await fetch(API_BASE + p, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { status: r.status, json: j, text: t.slice(0, 800), headers: r.headers };
  } catch (e) { return { status: 0, json: null, text: 'ERR ' + e.message }; }
}

export async function tryApiMode(path, upstreamBody, getSeed) {
  if (!apiModeEnabled()) return null;
  const mode = await resolveApiMode(getSeed, {});
  if (!mode || !mode.ready) return null;
  const kind = String(path || '').indexOf('chat/completions') !== -1 ? 'openai' : 'anthropic';
  const r = await apiUpstream(mode, upstreamBody, kind);
  if (r.status !== 200) return null;
  const ct = upstreamBody && upstreamBody.stream ? 'text/event-stream' : 'application/json';
  return { res: new Response(r.text, { status: 200, headers: { 'content-type': ct } }), account: mode.account, kind: kind };
}

export function apiModeStatus(mode) {
  return { ready: !!(mode && mode.ready), account: mode && mode.account, type1: mode && mode.type1, base: API_BASE, reason: mode && mode.reason, checkedAt: mode && mode.at };
}
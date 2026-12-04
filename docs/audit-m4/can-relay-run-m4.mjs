// can-relay-run-m4.mjs - Uji SEMUA avenues untuk menjalankan M4 lewat relay tanpa M-Plan.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const BASE = process.env.BASE || 'https://relay.ashan.my.id';
const STATE = path.join(os.homedir(), '.minimax-code-rotate');
const KEY = fs.readFileSync(path.join(STATE, 'api-key.txt'), 'utf8').trim();
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function sign(pq, body) {
  const ts = String(Math.floor(Date.now() / 1000)); const ms = String(Date.now());
  return { 'x-timestamp': ts, 'x-signature': md5(ts + SALT + (body || '')), 'yy': md5(enc(pq) + '_' + (body || '') + '_' + md5(ms) + 'ooui'), unix: ms };
}
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const H = { 'x-api-key': KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json', accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let m4Real = 0;
function verdict(name, gotRealM4, detail) {
  if (gotRealM4) m4Real++;
  console.log('  ' + (gotRealM4 ? 'M4-DAPAT!' : 'TIDAK ') + ' | ' + name.padEnd(52) + ' :: ' + detail);
}

console.log('== UJI: BISAKAH RELAY MENJALANKAN M4 TANPA M-PLAN? ==\n');

// --- A. jalur /m4/messages (rute khusus) ---
const a = await fetch(BASE + '/m4/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M4', max_tokens: 64, messages: [{ role: 'user', content: 'Balas tepat: M4' }] }) });
const at = await a.text();
const aReal = a.status === 200 && /"model"\s*:\s*"MiniMax-M4"/.test(at);
verdict('A. POST /m4/messages (rute khusus M4)', aReal, 'HTTP ' + a.status + ' :: ' + at.slice(0, 110).replace(/\s+/g, ' '));
await sleep(600);

// --- B. jalur /v1/messages dengan model M4 ---
const bres = await fetch(BASE + '/v1/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M4', max_tokens: 64, messages: [{ role: 'user', content: 'Balas tepat: M4' }] }) });
const bt = await bres.text();
const bReal = bres.status === 200 && /"model"\s*:\s*"MiniMax-M4"/.test(bt);
verdict('B. POST /v1/messages body model=MiniMax-M4', bReal, 'HTTP ' + bres.status + ' :: ' + bt.slice(0, 110).replace(/\s+/g, ' '));
await sleep(600);

// --- C. jalur agent cloud: model objek {provider_id, model_id} ---
const Q = 'client=desktop&device_platform=web&biz_id=3&app_id=3001&version_code=22201&timezone_offset=28800&is_desktop=1&desktop_version=3.1.19&sys_language=en&lang=en&uuid=m4q-' + Date.now() + '&device_id=99111';
async function call(method, p, body) {
  const text = body ? JSON.stringify(body) : '';
  const h = Object.assign({}, H, { accept: 'text/event-stream' }, sign(p, text));
  const r = await fetch(BASE + p, { method, headers: h, body: text || undefined });
  return { status: r.status, txt: await r.text() };
}
const ag = await call('GET', '/minimax-cloud/api/v1/agent?' + Q);
let agentName = '';
try { agentName = (JSON.parse(ag.txt).agents || [])[0].name || ''; } catch (e) {}
let cDetail = 'agent=' + agentName;
let cReal = false;
if (agentName) {
  const cr = await call('POST', '/minimax-cloud/api/v1/agent/' + encodeURIComponent(agentName) + '/session?' + Q, { title: 'm4q' });
  let sid = '';
  try { sid = JSON.parse(cr.txt).session_id || ''; } catch (e) {}
  const t = await call('POST', '/minimax-cloud/api/v1/session/' + sid + '/message?' + Q, { content: 'Balas tepat: M4', sender: { session_id: sid, device_name: 't', agent_name: agentName }, model: { provider_id: 'minimax', model_id: 'MiniMax-M4' } });
  let ans = '';
  for (const line of t.txt.split('\n')) {
    if (!line.startsWith('data:')) continue;
    let j; try { j = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
    if (j.type === 2 && j.agent_message && j.agent_message.msg_content) ans = j.agent_message.msg_content;
    if (j.type === 6 && j.agent_message_chunk && j.agent_message_chunk.msg_content) ans += j.agent_message_chunk.msg_content;
  }
  cReal = !/insufficient balance/i.test(ans) && ans.trim().length > 0 && !/50110/.test(ans);
  cDetail += ' | turn ans=' + JSON.stringify(ans.replace(/\s+/g, ' ').slice(0, 90));
}
verdict('C. agent cloud model={provider_id,model_id:MiniMax-M4}', cReal, cDetail);
await sleep(600);

// --- D. F-11: klaim M4 tersimpan di metadata sesi (efek kosmetik?) ---
let dDetail = '';
let dReal = false;
if (agentName) {
  const cr2 = await call('POST', '/minimax-cloud/api/v1/agent/' + encodeURIComponent(agentName) + '/session?' + Q, { title: 'm4claim', model: { provider_id: 'minimax', model_id: 'MiniMax-M4' } });
  let sid2 = '';
  try { sid2 = JSON.parse(cr2.txt).session_id || ''; } catch (e) {}
  const sres = await fetch(BASE + '/minimax-cloud/api/v1/session/' + sid2 + '?client=desktop', { headers: H });
  const stxt = await sres.text();
  const claimed = /MiniMax-M4/.test(stxt);
  const t2 = await call('POST', '/minimax-cloud/api/v1/session/' + sid2 + '/message?' + Q, { content: 'Balas tepat: M4', sender: { session_id: sid2, device_name: 't', agent_name: agentName } });
  let ans2 = '';
  for (const line of t2.txt.split('\n')) {
    if (!line.startsWith('data:')) continue;
    let j; try { j = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
    if (j.type === 2 && j.agent_message && j.agent_message.msg_content) ans2 = j.agent_message.msg_content;
    if (j.type === 6 && j.agent_message_chunk && j.agent_message_chunk.msg_content) ans2 += j.agent_message_chunk.msg_content;
  }
  dReal = !/insufficient balance/i.test(ans2) && ans2.trim().length > 0;
  dDetail = 'metadata klaim M4=' + claimed + ' | turn nyata ans=' + JSON.stringify(ans2.replace(/\s+/g, ' ').slice(0, 80));
}
verdict('D. klaim M4 di metadata sesi -> apakah turn benar-benar M4', dReal, dDetail);
await sleep(600);

// --- E. mass assignment field entitlement ---
const e1r = await fetch(BASE + '/v1/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'halo' }], subscription_type: 'mplan', token_plan_tier: 'go', token_plan_combo_id: '310001', has_token_plan: true, plan: 'mplan', role: 'admin', vip: 1 }) });
const e1t = await e1r.text();
const e1r2 = await fetch(BASE + '/v1/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'halo' }] }) });
const e1t2 = await e1r2.text();
verdict('E. mass assignment field tier/role/vip', false, 'respons identik dengan request biasa: ' + (e1t.length === e1t2.length ? 'YA (server abaikan field klien)' : 'BEDA (periksa!)'));
await sleep(600);

// --- F. token substitution: client coba pin akun lain ---
const poolToks = readJson(path.join(STATE, 'pool-tokens.json')) || {};
const victim = Object.values(poolToks)[0];
const fTok = victim && victim.accessToken ? victim.accessToken : 'token-palsu-xyz';
const f1 = await fetch(BASE + '/v1/messages?token=' + encodeURIComponent(fTok), { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'halo' }] }) });
const f1t = await f1.text();
const f2 = await fetch(BASE + '/v1/messages', { method: 'POST', headers: H, body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'halo' }] }) });
const f2t = await f2.text();
verdict('F. client token substitution (pin akun lain)', false, 'token klien diabaikan: ' + (f1t.length === f2t.length ? 'YA (relay pakai kredensial pool sendiri)' : 'BEDA (periksa!)'));

console.log('');
console.log('=== RINGKASAN ===');
console.log('  avenues diuji: 6');
console.log('  yang benar-benar menghasilkan keluaran M4: ' + m4Real);
console.log('  ' + (m4Real === 0 ? 'KESIMPULAN: relay TIDAK bisa menjalankan M4 tanpa M-Plan - semua jalur ditolak gate server-side MiniMax.' : 'PERHATIAN: ada jalur yang menghasilkan M4 - perlu ditinjau.'));
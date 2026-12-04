// test-relay.mjs - Uji Pool Relay (API saja).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const DIR = path.join(os.homedir(), '.minimax-code-rotate');
const KEY = fs.readFileSync(path.join(DIR, 'api-key.txt'), 'utf8').trim();
const BASE = 'http://127.0.0.1:' + (process.env.POOL_RELAY_PORT || 20260);
const checks = [];
const ok = (n, c, i) => { checks.push({ n, c: !!c }); console.log((c ? '  LULUS  ' : '  GAGAL  ') + n + (i ? '  -> ' + i : '')); };
const H = (e) => Object.assign({ 'x-api-key': KEY, 'content-type': 'application/json' }, e || {});

// 1) health tanpa auth
const h = await (await fetch(BASE + '/health')).json();
ok('GET /health (tanpa auth)', h.ok === true, 'pool=' + h.poolAccounts + ' key=' + h.apiKeyConfigured);

// 2) 401 tanpa key
const no = await fetch(BASE + '/v1/models');
ok('tanpa api key -> 401', no.status === 401, 'HTTP ' + no.status);

// 2b) app ASLI agent.minimax.io di-proxy. sejak hardening 2026-12-04 shell / butuh key
//     (auth gate global) -> tes dengan API key + cek anon ditolak.
const shNo = await fetch(BASE + '/', { headers: { accept: 'text/html' } });
ok('shell / tanpa key -> 401 (auth gate)', shNo.status === 401, 'HTTP ' + shNo.status);
const sh = await fetch(BASE + '/', { headers: { 'x-api-key': KEY, accept: 'text/html' } });
const sht = await sh.text();
ok('app asli agent.minimax.io (proxy, dgn key)', sh.status === 200 && /data-mavis-surface/.test(sht) && /data-mm-pool/.test(sht), 'HTTP ' + sh.status + ' len=' + sht.length);

// 2c) UI ringkas kita di /chat
const sh2 = await fetch(BASE + '/chat');
const sh2t = await sh2.text();
ok('UI ringkas /chat', sh2.status === 200 && /MiniMax Agent - Pool/.test(sh2t), 'HTTP ' + sh2.status);

// 3) api key benar -> 200
const m = await fetch(BASE + '/v1/models', { headers: { 'x-api-key': KEY } });
const mj = await m.json();
ok('api key pool -> 200', m.status === 200 && Array.isArray(mj.data), 'HTTP ' + m.status + ' model=' + (mj.data && mj.data[0] && mj.data[0].id));

// 4) agent list
const ag = await fetch(BASE + '/api/agent/agent', { headers: H() });
const agj = await ag.json();
ok('daftar agent (mode Cloud)', ag.status === 200 && agj.agents && agj.agents.length > 0, 'HTTP ' + ag.status + ' agent=' + (agj.agents && agj.agents[0] && agj.agents[0].name) + ' akun=' + agj.account);

// 5) buat sesi
const cr = await fetch(BASE + '/api/agent/session', { method: 'POST', headers: H(), body: JSON.stringify({ title: 'relay-test-' + Date.now() }) });
const crj = await cr.json();
ok('buat sesi cloud', cr.status === 200 && !!crj.session_id, 'HTTP ' + cr.status + ' sid=' + crj.session_id);

// 6) turn streaming (agent) -> kumpulkan teks
const res = await fetch(BASE + '/api/agent/turn', { method: 'POST', headers: H(), body: JSON.stringify({ session_id: crj.session_id, agent_name: crj.agent_name, content: 'Sebut 3 warna dalam satu kalimat.' }) });
ok('turn streaming (SSE)', res.status === 200 && (res.headers.get('content-type') || '').includes('event-stream'), 'HTTP ' + res.status);
const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ''; let think = ''; let ans = ''; let n = 0;
while (n < 400) {
  const { value, done } = await reader.read(); if (done) break;
  buf += dec.decode(value, { stream: true });
  const parts = buf.split('\n\n'); buf = parts.pop();
  for (const part of parts) {
    const line = part.trim(); if (!line.startsWith('data:')) continue;
    let j = null; try { j = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
    n++;
    if (j.type === 6 && j.agent_message_chunk) { if (j.agent_message_chunk.thinking_content) think += j.agent_message_chunk.thinking_content; if (j.agent_message_chunk.msg_content) ans += j.agent_message_chunk.msg_content; }
    if (j.type === 2 && j.agent_message && j.agent_message.role === 'assistant' && j.agent_message.msg_content) ans = j.agent_message.msg_content;
  }
}
await reader.cancel().catch(() => {});
ok('balasan agent diterima', ans.trim().length > 0, JSON.stringify(ans.slice(0, 120)));

// 7) history
const his = await fetch(BASE + '/api/agent/history?session=' + encodeURIComponent(crj.session_id), { headers: H() });
const hj = await his.json();
ok('riwayat sesi', his.status === 200 && hj.messages && hj.messages.length > 0, (hj.messages || []).length + ' pesan');

// 8) mode LLM (Anthropic-compatible, non-stream)
const llm = await fetch(BASE + '/v1/messages', { method: 'POST', headers: H(), body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'Balas satu kata: relay.' }] }) });
const lj = await llm.json().catch(() => null);
ok('mode LLM /v1/messages', llm.status === 200 && !!(lj && lj.content), 'HTTP ' + llm.status + ' ' + JSON.stringify(lj).slice(0, 90));

// 9) mode OpenAI-compatible
const oai = await fetch(BASE + '/v1/chat/completions', { method: 'POST', headers: H(), body: JSON.stringify({ model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'Balas satu kata: oai.' }] }) });
const oj = await oai.json().catch(() => null);
ok('mode OpenAI /v1/chat/completions', oai.status === 200 && !!(oj && oj.choices), 'HTTP ' + oai.status + ' ' + JSON.stringify(oj).slice(0, 90));

const bad = checks.filter((c) => !c.c).length;
console.log('\nHASIL: ' + (bad === 0 ? 'LULUS (' + checks.length + '/' + checks.length + ')' : 'GAGAL (' + bad + ' gagal)'));
process.exitCode = bad === 0 ? 0 : 1;

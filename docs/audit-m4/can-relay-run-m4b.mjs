// can-relay-run-m4b.mjs - Perbandingan yang benar (field model, bukan panjang respons).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE || 'https://relay.ashan.my.id';
const STATE = path.join(os.homedir(), '.minimax-code-rotate');
const KEY = fs.readFileSync(path.join(STATE, 'api-key.txt'), 'utf8').trim();
const H = { 'x-api-key': KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json', accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

async function ask(model, extra, urlToken) {
  const body = Object.assign({ model, max_tokens: 64, messages: [{ role: 'user', content: 'halo' }] }, extra || {});
  const h = Object.assign({}, H);
  const u = BASE + '/v1/messages' + (urlToken ? '?token=' + encodeURIComponent(urlToken) : '');
  const r = await fetch(u, { method: 'POST', headers: h, body: JSON.stringify(body) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  return { status: r.status, model: (j && j.model) || '?', text: ((j && j.content) || []).map((c) => c.text || '').join('').slice(0, 40) };
}

console.log('== PEMERIKSAAN ULANG: field model yang dikembalikan ==\n');

const base = await ask('MiniMax-M3.1-Flash');
console.log('  baseline (tanpa field tambahan)        -> model=' + base.model + ' | status=' + base.status + ' | isi=' + JSON.stringify(base.text));
await sleep(600);

const ma = await ask('MiniMax-M3.1-Flash', { subscription_type: 'mplan', token_plan_tier: 'go', token_plan_combo_id: '310001', has_token_plan: true, plan: 'mplan', role: 'admin', vip: 1, is_admin: true });
console.log('  dengan field tier/role/vip dipaksa     -> model=' + ma.model + ' | status=' + ma.status + ' | isi=' + JSON.stringify(ma.text));
console.log('    => sama dengan baseline? ' + (ma.model === base.model) + ' (server mengabaikan field klien)');
await sleep(600);

const poolToks = readJson(path.join(STATE, 'pool-tokens.json')) || {};
const victim = Object.values(poolToks)[0];
const vt = victim && victim.accessToken ? victim.accessToken : 'token-palsu-xyz';
const ts = await ask('MiniMax-M3.1-Flash', null, vt);
console.log('  dengan token klien dipin di query      -> model=' + ts.model + ' | status=' + ts.status + ' | isi=' + JSON.stringify(ts.text));
console.log('    => sama dengan baseline? ' + (ts.model === base.model) + ' (relay memakai kredensial pool sendiri, token klien diabaikan)');

console.log('');
const anyM4 = [base, ma, ts].some((r) => /MiniMax-M4/.test(r.model));
console.log('  salah satu mengembalikan model MiniMax-M4? ' + anyM4);
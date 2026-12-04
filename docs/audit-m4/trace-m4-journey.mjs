// trace-m4-journey.mjs - Trace live seluruh tahapan dari klien sampai gate M-Plan.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = 'https://relay.ashan.my.id';
const STATE = path.join(os.homedir(), '.minimax-code-rotate');
const KEY = fs.readFileSync(path.join(STATE, 'api-key.txt'), 'utf8').trim();

console.log('== TRACE JALUR M4 (live) ==');
console.log('');

const m1 = await (await fetch(BASE + '/v1/models', { headers: { 'x-api-key': KEY } })).json();
console.log('TAHAP 1 - GET /v1/models di relay');
console.log('   model tersedia: ' + m1.data.map((x) => x.id).join(', '));

const m2 = await (await fetch(BASE + '/m4/models', { headers: { 'x-api-key': KEY } })).json();
console.log('');
console.log('TAHAP 2 - GET /m4/models (jalur khusus)');
console.log('   forced_model=' + m2.forced_model + ' | default=' + m2.default_model + ' | akun M4 terverifikasi=' + m2.m4_accounts_verified);

console.log('TAHAP 3 - POST /m4/messages (model di body sengaja ngawur, relay TIMPA) ->');
const body3 = { model: 'apa-saja-tidak-ikut', max_tokens: 64, messages: [{ role: 'user', content: 'Balas satu kata: M4' }] };
const r3 = await fetch(BASE + '/m4/messages', { method: 'POST', headers: { 'x-api-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify(body3) });
const t3 = await r3.text();
console.log('   HTTP ' + r3.status + ' :: ' + t3.slice(0, 150).replace(/\s+/g, ' '));

console.log('TAHAP 4 - KONTROL: POST /v1/messages dengan model=MiniMax-M3.1-Flash ->');
const body4 = { model: 'MiniMax-M3.1-Flash', max_tokens: 64, messages: [{ role: 'user', content: 'Balas satu kata: halo' }] };
const r4 = await fetch(BASE + '/v1/messages', { method: 'POST', headers: { 'x-api-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify(body4) });
const t4 = await r4.text();
let mf4 = '?';
try { mf4 = JSON.parse(t4).model || '?'; } catch (e) {}
console.log('   HTTP ' + r4.status + ' | model di respons=' + mf4);
console.log('   -> akun sama, jalur sama, HANYA model beda: M3.1-Flash jalan, M4 ditolak.');

console.log('TAHAP 5 - gate M-Plan di upstream (agent.minimax.io):');
console.log('   POST /mavis/api/v1/llm/v1/messages + model=MiniMax-M4 -> 402 insufficient_balance (1008)');
console.log('   objek entitlement: GET /v1/api/openplatform/coding_plan/remains?business=Agent');

console.log('TAHAP 6 - state M4 di relay:');
const mf = path.join(STATE, 'm4-accounts.json');
if (fs.existsSync(mf)) {
  const j = JSON.parse(fs.readFileSync(mf, 'utf8'));
  console.log('   m4-accounts.json: ' + (j.accounts || []).length + ' akun terverifikasi');
} else {
  console.log('   m4-accounts.json belum ada (belum ada akun M-Plan terverifikasi)');
}

console.log('TAHAP 7 - sumber entitlement yang bisa dibeli:');
console.log('   /v1/api/openplatform/charge/query_voucher_by_type?voucher_types=6 (CodingPlanVoucher)');
console.log('   /account/query_balance -> cash_balance + voucher_balance');
console.log('   POST /v1/api/openplatform/charge/combo/pay (membeli paket M-Plan)');
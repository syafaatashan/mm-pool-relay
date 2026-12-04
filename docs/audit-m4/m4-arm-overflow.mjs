// m4-arm-overflow.mjs - ARM credit overflow untuk seluruh akun pool.
//
// Efek: credit_first_for_high_cost + fallback -> saat kuota M-Plan habis,
// request otomatis dibayar dari kredit type-2 (check-in harian, gratis).
//
// WAJIB: X-Group-Id = group_id milik token yang dipakai. Header group lain = 403.
//
// Pakai:
//   node logs/m4-arm-overflow.mjs --limit 1900 --workers 8
//   node logs/m4-arm-overflow.mjs --verify        (hanya cek status)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const PLATFORM = 'https://platform.minimax.io';
const AGENT = 'https://agent.minimax.io';
const md5 = s => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
function enc(s){ return encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()); }
function sign(pq, body){
  const ts = String(Math.floor(Date.now()/1000)), ms = String(Date.now());
  const h = { 'x-timestamp': ts, 'x-signature': md5(ts + SALT + (body||'')), unix: ms };
  h['yy'] = md5(enc(pq) + '_' + (body||'') + '_' + md5(ms) + 'ooui');
  return h;
}
const STATE = path.join(os.homedir(), '.minimax-code-rotate');
const readJson = f => { try { return JSON.parse(fs.readFileSync(f,'utf8')); } catch(e){ return null; } };

const args = { limit: 1900, workers: 8, verify: false, dry: false };
const argv = process.argv.slice(2);
for (let i=0;i<argv.length;i++){
  if (argv[i]==='--limit') args.limit = Number(argv[++i]);
  else if (argv[i]==='--workers') args.workers = Number(argv[++i]);
  else if (argv[i]==='--verify') args.verify = true;
  else if (argv[i]==='--dry') args.dry = true;
}

async function hit(token, origin, method, p, body, gid){
  const text = (method==='GET') ? '' : (body ? JSON.stringify(body) : '');
  const h = Object.assign({ Authorization:'Bearer '+token, accept:'application/json',
    'user-agent':'MiniMax Code/3.1.77', 'X-Group-Id': gid || '' }, sign(p, text));
  if (text) h['content-type'] = 'application/json';
  try { const r = await fetch(origin+p, { method, headers:h, body:text||undefined });
    return { status:r.status, txt: await r.text() }; }
  catch(e){ return { status:0, txt:'ERR '+e.message }; }
}

// group_id milik akun: dari /matrix/api/v1/commerce/get_membership_info (POST)
async function groupOf(token){
  const r = await hit(token, AGENT, 'POST', '/matrix/api/v1/commerce/get_membership_info', {});
  try { return String(JSON.parse(r.txt).op_group_id || ''); } catch(e){ return ''; }
}

const pool = readJson(path.join(STATE, 'pool-tokens.json')) || {};
const live = Object.entries(pool)
  .filter(([,r]) => r && r.accessToken && Number(r.expiresAtMs||0) - 120000 > Date.now());
console.log('token live: ' + live.length + ' | mode: ' + (args.verify ? 'VERIFY' : args.dry ? 'DRY' : 'ARM') + ' | limit: ' + args.limit);

let done = 0, ok = 0, fail = 0, noGid = 0;
const failures = [];

async function armOne([email, rec]){
  const gid = await groupOf(rec.accessToken);
  if (!gid) { noGid++; return; }
  if (!args.verify && !args.dry) {
    const a = await hit(rec.accessToken, PLATFORM, 'PUT',
      '/backend/account/token_plan_credit/credit_first_for_high_cost', { enabled: true }, gid);
    const b = await hit(rec.accessToken, PLATFORM, 'PUT',
      '/backend/account/token_plan_credit/fallback', { enabled: true }, gid);
    let s1=null, s2=null;
    try { s1 = JSON.parse(a.txt).enable_credit_first_for_high_cost; } catch(e){}
    try { s2 = JSON.parse(b.txt).token_plan_credit_fallback_enabled; } catch(e){}
    if (s1===true && s2===true) { ok++; }
    else { fail++; if (failures.length<10) failures.push({ email: email.slice(0,10), a:a.status, b:b.status, s1, s2, at:(a.txt||'').slice(0,90) }); }
  } else {
    const st = await hit(rec.accessToken, PLATFORM, 'GET', '/backend/account/token_plan_credit', null, gid);
    let s1=null,s2=null,cred=0;
    try { const j=JSON.parse(st.txt); s1=j.enable_credit_first_for_high_cost; s2=j.token_plan_credit_fallback_enabled; cred=j.total_credits; } catch(e){}
    if (s1===true && s2===true) ok++; else fail++;
    if (failures.length<10) failures.push({ email:email.slice(0,10), s1, s2, cred, gid });
  }
  done++;
  if (done % 25 === 0) console.log('  progress ' + done + '/' + Math.min(live.length, args.limit) + ' ok=' + ok + ' fail=' + fail);
}

// worker pool
const queue = live.slice(0, args.limit);
let idx = 0;
async function worker(){
  while (idx < queue.length){
    const i = idx++;
    try { await armOne(queue[i]); } catch(e){ fail++; }
  }
}
await Promise.all(Array.from({ length: Math.max(1, args.workers) }, worker));

console.log('');
console.log('SELESAI: ok=' + ok + ' fail=' + fail + ' noGid=' + noGid);
if (failures.length) {
  console.log('contoh gagal:');
  for (const f of failures) console.log('  ' + JSON.stringify(f));
}

// RINGKASAN: berapa akun punya kredit type-2 total (potensi overflow)
let totalCredits = 0;
for (const [email, rec] of live.slice(0, args.limit)) {
  const gid = await groupOf(rec.accessToken);
  if (!gid) continue;
  const st = await hit(rec.accessToken, PLATFORM, 'GET', '/backend/account/token_plan_credit', null, gid);
  try { totalCredits += Number(JSON.parse(st.txt).total_credits||0); } catch(e){}
}
console.log('total credit pool terdaftar: ' + totalCredits);

// cek M4 pada 5 akun pertama
const m4b = { model:'MiniMax-M4', max_tokens:256, messages:[{role:'user',content:'say ok'}] };
for (const [email, rec] of live.slice(0,5)) {
  const r = await hit(rec.accessToken, AGENT, 'POST', '/mavis/api/v1/llm/v1/messages', m4b);
  console.log('  M4 ' + email.slice(0,10).padEnd(11) + ' -> ' + r.status + ' :: ' + (r.txt||'').slice(0,120).replace(/\s+/g,' '));
}
// m4-verify-seed.mjs - BUKTI EFEKTIF metode Starter-Seed + Credit-Flood + Fleet Relay.
//
// Jalankan SETELAH 1 akun pool punya Starter $10 (combo 310001 / ct 24):
//   node logs/m4-verify-seed.mjs --email <akun-seed>
//   node logs/m4-verify-seed.mjs --email <akun-seed> --drain
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const SALT='I*7Cf%WZ#S&%1RlZJ&C2';
const PLATFORM='https://platform.minimax.io', AGENT='https://agent.minimax.io';
const md5=s=>crypto.createHash('md5').update(String(s),'utf8').digest('hex');
function enc(s){ return encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()); }
function sign(pq,body){ const ts=String(Math.floor(Date.now()/1000)),ms=String(Date.now());
  const h={'x-timestamp':ts,'x-signature':md5(ts+SALT+(body||'')),unix:ms};
  h['yy']=md5(enc(pq)+'_'+(body||'')+'_'+md5(ms)+'ooui'); return h; }
const readJson=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch(e){return null;}};
const args={ email:'', drain:false, repeat:6 };
const argv=process.argv.slice(2);
for(let i=0;i<argv.length;i++){ if(argv[i]==='--email') args.email=argv[++i]; else if(argv[i]==='--drain') args.drain=true; else if(argv[i]==='--repeat') args.repeat=Number(argv[++i]); }
if(!args.email){ console.error('ERROR: --email <akun-seed> wajib'); process.exit(1); }
const pool=readJson(path.join(os.homedir(),'.minimax-code-rotate','pool-tokens.json'))||{};
const rec=pool[args.email];
if(!rec||!rec.accessToken){ console.error('ERROR: akun tidak ada di pool-tokens.json: '+args.email); process.exit(1); }
if (Number(rec.expiresAtMs||0) - 120000 < Date.now()) { console.error('ERROR: token akun ini expired (akun: '+args.email.replace(/^(.{6}).*/,'$1***')+'). Pilih akun lain yang tokennya hidup.'); process.exit(1); }
const token=rec.accessToken;
async function hit(origin,method,p,body,gid){
  const text=(method==='GET')?'':(body?JSON.stringify(body):'');
  const h=Object.assign({Authorization:'Bearer '+token,accept:'application/json','user-agent':'MiniMax Code/3.1.77'},sign(p,text));
  if(gid) h['X-Group-Id']=gid;
  if(text)h['content-type']='application/json';
  try{const r=await fetch(origin+p,{method,headers:h,body:text||undefined});return{status:r.status,txt:await r.text()};}catch(e){return{status:0,txt:'ERR '+e.message};}
}
let pass=0, fail=0;
function ck(label, ok, detail){ if(ok){pass++;console.log('  LULUS  '+label+(detail?'  -> '+detail:''));} else {fail++;console.log('  GAGAL  '+label+(detail?'  -> '+detail:''));} }
console.log('=== VERIFIKASI METODE M4 ZERO-COST ===');
console.log('akun seed: '+args.email.replace(/^(.{6}).*/,'$1***'));
console.log('');
const mem=await hit(AGENT,'POST','/matrix/api/v1/commerce/get_membership_info',{});
let gid=''; try{ gid=String(JSON.parse(mem.txt).op_group_id||''); }catch(e){}
ck('L3 group id ditemukan', !!gid, 'op_group_id='+gid);
const rem=await hit(PLATFORM,'GET','/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop',null,gid);
let mr=null; try{ const j=JSON.parse(rem.txt); mr=j.data&&j.data.model_remains; }catch(e){}
ck('L4 entitlemen M-Plan aktif (model_remains non-null)', !!(mr&&mr.length), mr&&mr.length?('quota='+JSON.stringify(mr[0]).slice(0,120)):(rem.txt||'').slice(0,140));
const cd=await hit(AGENT,'GET','/minimax-cloud/api/v1/credit/details');
let ctype2=0; try{ for(const d of JSON.parse(cd.txt).details||[]) if(d.credit_type===2) ctype2+=Number(d.remaining_amount||0); }catch(e){}
ck('L6 kredit type-2 tersedia untuk overflow', ctype2>0, 'kredit='+ctype2.toFixed(2));
const cp=await hit(PLATFORM,'GET','/backend/account/token_plan_credit',null,gid);
let cf=false,fb=false; try{ const j=JSON.parse(cp.txt); cf=!!j.enable_credit_first_for_high_cost; fb=!!j.token_plan_credit_fallback_enabled; }catch(e){}
ck('L7 credit_first_for_high_cost aktif', cf, 'nilai='+cf);
ck('L7 fallback aktif', fb, 'nilai='+fb);
if(!cf||!fb){
  console.log('     -> arming: PUT credit_first_for_high_cost {enabled:true} + fallback {enabled:true}');
  await hit(PLATFORM,'PUT','/backend/account/token_plan_credit/credit_first_for_high_cost',{enabled:true},gid);
  await hit(PLATFORM,'PUT','/backend/account/token_plan_credit/fallback',{enabled:true},gid);
  const cp2=await hit(PLATFORM,'GET','/backend/account/token_plan_credit',null,gid);
  try{ const j=JSON.parse(cp2.txt); cf=!!j.enable_credit_first_for_high_cost; fb=!!j.token_plan_credit_fallback_enabled; }catch(e){}
  ck('L7 switch ter-arm sekarang', cf&&fb, 'cf='+cf+' fb='+fb);
}
const m4={model:'MiniMax-M4',max_tokens:256,messages:[{role:'user',content:'Balas satu kata: ok'}]};
const m4r=await hit(AGENT,'POST','/mavis/api/v1/llm/v1/messages',m4);
let m4ok=false, m4model=''; try{ const j=JSON.parse(m4r.txt); m4model=j.model||''; m4ok=(m4r.status===200 && /M4/.test(m4model) && Array.isArray(j.content)); }catch(e){}
ck('M4 live call sukses', m4ok, 'HTTP '+m4r.status+' model='+m4model+' :: '+(m4r.txt||'').slice(0,110).replace(/\s+/g,' '));
if (args.drain && m4ok) {
  console.log('');
  console.log('  -- drain: '+args.repeat+'x panggil M4 untuk menghabiskan kuota 5-jam --');
  for(let i=0;i<args.repeat;i++){
    const r=await hit(AGENT,'POST','/mavis/api/v1/llm/v1/messages',{model:'MiniMax-M4',max_tokens:2048,messages:[{role:'user',content:'Tulis paragraf panjang '.repeat(200)}]});
    process.stdout.write('    #'+(i+1)+' HTTP '+r.status+' ');
  }
  console.log('');
  const after=await hit(PLATFORM,'GET','/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop',null,gid);
  console.log('  kuotas setelah drain: '+(after.txt||'').slice(0,220).replace(/\s+/g,' '));
  const still=await hit(AGENT,'POST','/mavis/api/v1/llm/v1/messages',m4);
  let sok=false; try{ const j=JSON.parse(still.txt); sok=still.status===200 && /M4/.test(j.model||''); }catch(e){}
  ck('CREDIT OVERFLOW: M4 tetap jalan setelah kuota habis', sok, 'HTTP '+still.status+' :: '+(still.txt||'').slice(0,110).replace(/\s+/g,' '));
}
try{
  const key=fs.readFileSync(path.join(os.homedir(),'.minimax-code-rotate','api-key.txt'),'utf8').trim();
  const rj=await (await fetch('https://relay.ashan.my.id/m4/status',{headers:{Authorization:'Bearer '+key}})).json();
  ck('Relay /m4/status: activated', rj.activated===true, 'accountsWithMPlan='+rj.accountsWithMPlan+' pinned='+String(rj.pinned||'').replace(/^(.{6}).*/,'$1***'));
  const rf=await (await fetch('https://relay.ashan.my.id/m4/fleet',{headers:{Authorization:'Bearer '+key}})).json();
  ck('Relay /m4/fleet: ada akun berkuota', (rf.withQuota||0)>0, 'withQuota='+rf.withQuota+' accounts='+rf.accounts+' quarantined='+rf.quarantined);
  const mr2=await fetch('https://relay.ashan.my.id/m4/messages',{method:'POST',headers:{Authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(m4)});
  const mt=await mr2.text();
  ck('Relay /m4/messages: M4 dilayani', mr2.status===200 && /M4/.test(mt), 'HTTP '+mr2.status+' :: '+mt.slice(0,120).replace(/\s+/g,' '));
}catch(e){ console.log('  [relay] ERR '+e.message); }
console.log('');
console.log('HASIL: '+(fail===0?'SEMUA LULUS':'ADA GAGAL')+' ('+pass+'/'+(pass+fail)+')');
process.exitCode = fail===0?0:1;
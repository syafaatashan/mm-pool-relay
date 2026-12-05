// inspect-container-tokens.mjs - Ekstrak snapshot token container & uji ke MiniMax.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const DEF = 'E:/Minimax Code/Minimax-Cloud/bot-workspaces/deploy/nf-relay/secrets/.runtimefiles-def.json';
let rawDef = fs.readFileSync(DEF, 'utf8');
if (rawDef.charCodeAt(0) === 0xFEFF) rawDef = rawDef.slice(1);   // BOM
const def = JSON.parse(rawDef);
const rf = def.runtimeFiles || {};
console.log('runtime files:');
for (const k of Object.keys(rf)) console.log('  ' + k);
const entry = rf['/etc/mm/pool-tokens.json.gz'];
if (!entry) { console.log('tidak ada pool-tokens'); process.exit(0); }
let buf = Buffer.from(String(entry.data || ''), 'base64');
if (buf[0] === 0x1f && buf[1] === 0x8b) { buf = zlib.gunzipSync(buf); }
const j = JSON.parse(buf.toString('utf8'));
const emails = Object.keys(j);
const now = Date.now();
let live = 0, dead = 0, maxExp = 0;
for (const e of emails) { const exp = Number(j[e].expiresAtMs || 0); if (exp > now) live++; else dead++; if (exp > maxExp) maxExp = exp; }
console.log('akun snapshot: ' + emails.length + ' | token hidup: ' + live + ' | mati: ' + dead);
console.log('exp terakhir: ' + (maxExp ? new Date(maxExp).toISOString() : '-') + ' (sekarang ' + new Date(now).toISOString() + ')');
const pick = emails.find((e) => e.startsWith('lewisj')) || emails[0];
const rec = j[pick];
const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const p = '/minimax-cloud/api/v1/credit/details?credit_type=2&page_size=5';
const ts = String(Math.floor(Date.now() / 1000)), ms = String(Date.now());
const h = {
  'x-timestamp': ts, 'x-signature': md5(ts + SALT + ''), unix: ms,
  'yy': md5(enc(p) + '_' + '' + '_' + md5(ms) + 'ooui'),
  Authorization: 'Bearer ' + rec.accessToken, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77',
};
const r = await fetch('https://agent.minimax.io' + p, { headers: h });
const t = await r.text();
console.log('uji token container (' + pick.slice(0, 6) + '***) -> HTTP ' + r.status + ' | ' + t.slice(0, 160));
// seed container: apakah token seed masih hidup?
const se = rf['/etc/mm/m4-seed.json.gz'];
if (se) {
  let sb = Buffer.from(String(se.data || ''), 'base64');
  if (sb[0] === 0x1f && sb[1] === 0x8b) sb = zlib.gunzipSync(sb);
  const sj = JSON.parse(sb.toString('utf8'));
  const sr = await fetch('https://agent.minimax.io' + p, { headers: Object.assign({}, h, { Authorization: 'Bearer ' + sj.accessToken }) });
  const st2 = await sr.text();
  console.log('uji token SEED container (' + String(sj.email || '').slice(0, 6) + '***, exp ' + (sj.expiresAtMs ? new Date(Number(sj.expiresAtMs)).toISOString() : '-') + ') -> HTTP ' + sr.status + ' | ' + st2.slice(0, 160));
}
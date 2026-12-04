// extract-entitlement-schema.mjs - Skema kuota model_remains & logika pemilihan model dari asar.
import fs from 'node:fs';

const ASAR = 'C:/Users/M SYAFA\'AT ASHAN/AppData/Local/Programs/MiniMax Code/resources/app.asar';
const buf = fs.readFileSync(ASAR);
function ctx(at, len) {
  const s = Math.max(0, at - len), e = Math.min(buf.length, at + len);
  return buf.slice(s, e).toString('utf8').replace(/[\x00-\x08\x0e-\x1f]/g, ' ').replace(/\s+/g, ' ');
}
function hits(needle, max) {
  const pat = Buffer.from(needle, 'utf8');
  const out = [];
  let i = 0;
  while (out.length < max) {
    const at = buf.indexOf(pat, i);
    if (at === -1) break;
    out.push(at);
    i = at + 1;
  }
  return out;
}
for (const kw of ['function quotas', 'model_remains', 'queryPercent', 'end_time', 'quotaType', 'coding_plan/remains']) {
  const hs = hits(kw, 2);
  console.log('\n=== ' + kw + ' (' + hs.length + ') ===');
  for (const h of hs) console.log('  ' + ctx(h, 520));
}
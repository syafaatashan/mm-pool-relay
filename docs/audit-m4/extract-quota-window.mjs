// extract-quota-window.mjs - Fungsi quotaWindow + sisa projectQuotaWindows dari asar.
import fs from 'node:fs';

const ASAR = 'C:/Users/M SYAFA\'AT ASHAN/AppData/Local/Programs/MiniMax Code/resources/app.asar';
const buf = fs.readFileSync(ASAR);
function ctx(at, len) {
  const s = Math.max(0, at - len), e = Math.min(buf.length, at + len);
  return buf.slice(s, e).toString('utf8').replace(/[\x00-\x08\x0e-\x1f]/g, ' ').replace(/\s+/g, ' ');
}
function first(needle) {
  const at = buf.indexOf(Buffer.from(needle, 'utf8'));
  return at === -1 ? null : at;
}
const at1 = first('projectQuotaWindows');
if (at1 !== null) {
  console.log('=== projectQuotaWindows (konteks panjang) ===');
  console.log(ctx(at1, 1400));
}
const at2 = first('function quotaWindow');
if (at2 !== null) {
  console.log('\n=== quotaWindow ===');
  console.log(ctx(at2, 700));
}
const at3 = first('50110');
if (at3 !== null) {
  console.log('\n=== konteks 50110 ===');
  console.log(ctx(at3, 700));
}
// m4-convert-ledger.mjs - Jalur konversi type-2 (check-in) -> type-1 (Purchased-equivalent)
// di level relay (otoritas kredit pool).
//
// Prinsip:
//  - Type-1 ASLI MiniMax (pembelian) tidak pernah disentuh; dilaporkan terpisah.
//  - Konversi memindahkan saldo type-2 yang TIDAK terpakai menjadi type-1 relay,
//    dengan batas per akun (perAccountCap), rasio (ratio), dan masa berlaku yang
//    mengikuti batch asal (expire_at_ms) -> tidak ada kredit abadi dari saldo kedaluwarsa.
//  - type-1 hasil konversi DIPAKAI saat model high-cost (M4) dilayani -> saldo turun.
//  - Semua baris dicatat (audit trail) di m4-convert.json.
import fs from 'node:fs';
import path from 'node:path';

export function createConvertLedger(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log || (() => {});
  const rulesGet = (typeof o.rules === 'object' && o.rules && typeof o.rules.get === 'function') ? o.rules.get : (() => ({}));
  const FILE = path.join(dir, 'm4-convert.json');

  function cfg() {
    const rl = rulesGet() || {};
    const c = (rl.credit && rl.credit.conversion) || {};
    return {
      enabled: c.enabled !== false,
      ratio: Number(c.ratio || 1),
      perAccountCap: Number(c.perAccountCap || 5),
      expireDays: Number(c.expireDays || 0),   // 0 = ikut expire batch asal
    };
  }
  function read() {
    try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return (j && j.accounts) ? j : { accounts: {}, audit: [], updatedAt: 0 }; }
    catch (e) { return { accounts: {}, audit: [], updatedAt: 0 }; }
  }
  function write(j) {
    j.updatedAt = Date.now();
    try {
      const tmp = FILE + '.' + process.pid + '.' + Date.now() + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(j, null, 2), 'utf8');
      fs.renameSync(tmp, FILE);
    } catch (e) {}
    return j;
  }

  // Konversi satu akun.
  //  type1      : saldo type-1 ASLI MiniMax (dipakai sebagai info, tidak diutak-atik)
  //  type2      : saldo type-2 dari MiniMax (sumber)
  //  sourceExpireAtMs : expire batch type-2 terbaru (masa berlaku ikut)
  //  batchExpireAtMs  : expire batch type-2 TERLAMA yang diserap (dipakai utuh)
  function convertOne(email, type1, type2, batchExpireAtMs) {
    const c = cfg();
    const st = read();
    const prev = st.accounts[email] || { converted: 0, sourcePoints: 0, used: 0, rate: c.ratio, cap: c.perAccountCap, createdAt: 0, expiresAt: 0 };
    if (!c.enabled) return { email, converted: 0, skipped: 'disabled', ...prev };
    const sourceAvailable = Math.max(0, Number(type2 || 0) - Number(prev.sourcePoints || 0));
    const capRemaining = Math.max(0, Number(prev.cap || c.perAccountCap) - Number(prev.converted || 0));
    const convertible = Math.min(sourceAvailable, capRemaining);
    const amount = Math.floor(convertible * Number(c.ratio || 1));
    if (amount <= 0) return { email, converted: 0, skipped: 'habis', ...prev };
    const now = Date.now();
    const expiresAt = c.expireDays > 0 ? now + c.expireDays * 86400000 : Number(batchExpireAtMs || 0) || (now + 30 * 86400000);
    const rec = {
      email,
      converted: Number(prev.converted || 0) + amount,
      sourcePoints: Number(prev.sourcePoints || 0) + amount,
      used: Number(prev.used || 0),
      rate: c.ratio,
      cap: prev.cap || c.perAccountCap,
      type1Real: Number(type1 || 0),
      createdAt: prev.createdAt || now,
      lastConvertAt: now,
      expiresAt: Math.max(Number(prev.expiresAt || 0), expiresAt),
    };
    st.accounts[email] = rec;
    st.audit = (st.audit || []).concat([{ at: now, email, action: 'convert', amount, source: 'type2', expiresAt: rec.expiresAt }]).slice(-500);
    write(st);
    return { email, converted: amount, total: rec.converted, remaining: rec.converted - rec.used, expiresAt: rec.expiresAt };
  }

  // Konsumsi type-1 hasil konversi saat model high-cost dilayani.
  function consume(email, amount) {
    const st = read();
    const rec = st.accounts[email];
    if (!rec) return { from: 'none', remaining: 0 };
    const need = Number(amount || 0);
    const avail = Math.max(0, Number(rec.converted || 0) - Number(rec.used || 0));
    if (need > avail) return { from: 'none', remaining: avail };
    rec.used = Number(rec.used || 0) + need;
    st.accounts[email] = rec;
    st.audit = (st.audit || []).concat([{ at: Date.now(), email, action: 'consume', amount: need, source: 'converted-type1' }]).slice(-500);
    write(st);
    return { from: 'converted', remaining: Math.max(0, rec.converted - rec.used) };
  }

  function summary() {
    const st = read();
    const accs = Object.values(st.accounts || {});
    let converted = 0, used = 0, sourcePoints = 0, expired = 0;
    const now = Date.now();
    for (const a of accs) {
      converted += Number(a.converted || 0);
      used += Number(a.used || 0);
      sourcePoints += Number(a.sourcePoints || 0);
      if (a.expiresAt && Number(a.expiresAt) < now) expired++;
    }
    return {
      config: cfg(),
      accounts: accs.length,
      convertedTotal: r6(converted),
      usedTotal: r6(used),
      remainingTotal: r6(Math.max(0, converted - used)),
      sourcePoints: r6(sourcePoints),
      expiredAccounts: expired,
      file: FILE,
      perAccount: accs.slice(0, 20).map((a) => ({ email: String(a.email || '').slice(0, 2) + '***', converted: a.converted, used: a.used, remaining: r6(Number(a.converted || 0) - Number(a.used || 0)), expiresAt: a.expiresAt })),
      note: 'Type-1 hasil konversi milik relay (dari type-2 check-in). type-1 asli MiniMax dilaporkan terpisah; M4 asli tetap butuh type-1/M-Plan di sisi MiniMax.',
    };
  }
  function r6(n) { return Math.round(Number(n || 0) * 1e6) / 1e6; }

  return { convertOne, consume, summary, read, write, file: FILE, config: cfg };
}
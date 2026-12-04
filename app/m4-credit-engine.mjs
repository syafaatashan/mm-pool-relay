// m4-credit-engine.mjs - FITUR OWNER: konversi type-2 -> type-1 (equiv) di luar jalur resmi MiniMax.
//
// MiniMax tidak menyediakan konversi type-2 (Free/Check-in) -> type-1 (Purchased):
// type-2 hanya membayar M3.1-Flash, M4 menuntut type-1 atau M-Plan. Jadi konversi
// dilakukan DI DALAM SISTEM KITA: kredit type-2 yang melimpah di pool dijadikan
// "jaminan" (pledge) di atas satu paket type-1 yang dibeli, lalu M4 dialokasikan
// proporsional per akun agar satu akun tidak menghabiskan paket berbayar.
//
// Modul ini:
//   1) pledge()  : type-2 -> type-1-equivalent (rasio owner) + alokasi per akun
//   2) charge()  : hitung biaya M4 per request dari usage (harga API resmi MiniMax)
//   3) allowance(): sisa kapasitas M4 yang boleh dipakai tiap akun
import fs from 'node:fs';
import path from 'node:path';

export const M4_PRICE = { input: 0.80, output: 3.10, cacheRead: 0.05 }; // $/1M token (docs pricing MiniMax)
export const DEFAULTS = {
  enabled: true,
  ratio: 1.0,              // 1 kredit type-2 = 1 unit type-1-equivalent (dial.Atur owner)
  perAccountCap: 5.0,      // maksimum alokasi (unit) per akun
  prices: M4_PRICE,
  strict: false            // true: akun tanpa alokasi dilewati saat memilih kandidat M4
};

export function createCreditEngine(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log || (() => {});
  const mask = o.mask || ((s) => String(s));
  const FILE = path.join(dir, 'm4-credit-engine.json');

  function read() {
    try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return (j && j.accounts) ? j : { accounts: {}, updatedAt: 0 }; } catch (e) { return { accounts: {}, updatedAt: 0 }; }
  }
  function write(j) { try { fs.writeFileSync(FILE, JSON.stringify(j, null, 2), 'utf8'); } catch (e) {} }

  function cfg() {
    const rl = (o.rules && typeof o.rules.get === 'function') ? o.rules.get() : {};
    const c = (rl.credit && rl.credit.conversion) || {};
    return Object.assign({}, DEFAULTS, c, { prices: Object.assign({}, M4_PRICE, c.prices || {}) });
  }

  // 1) Konversi (pledge) type-2 -> type-1-equivalent untuk satu akun.
  function pledge(email, type1, type2) {
    const c = cfg();
    const st = read();
    const prev = st.accounts[email] || { usedReal: 0, usedPledge: 0, calls: 0 };
    const pledged = Math.min(Number(c.perAccountCap), Math.floor(Number(type2 || 0) * Number(c.ratio || 0)));
    st.accounts[email] = Object.assign({}, prev, {
      email: mask(email), type1: Number(type1 || 0), type2: Number(type2 || 0),
      pledged: pledged, at: Date.now()
    });
    st.updatedAt = Date.now();
    write(st);
    return st.accounts[email];
  }

  // 2) Biaya M4 dari usage upstream (harga resmi).
  function costOf(usage) {
    const c = cfg();
    const u = usage || {};
    const inTok = Number(u.input_tokens || 0);
    const outTok = Number(u.output_tokens || 0);
    const cacheTok = Number(u.cache_read_input_tokens || 0);
    const cost = (inTok / 1e6) * c.prices.input + (outTok / 1e6) * c.prices.output + (cacheTok / 1e6) * c.prices.cacheRead;
    return { cost: Math.round(cost * 1e6) / 1e6, tokens: { inTok, outTok, cacheTok } };
  }

  // 3) Potong alokasi akun (pakai type-1 dulu, lalu pledge type-2).
  function charge(email, usage) {
    const st = read();
    const a = st.accounts[email];
    if (!a) return null;
    const { cost, tokens } = costOf(usage);
    let from = 'pledge';
    if (a.usedReal + cost <= a.type1) { a.usedReal = Math.round((a.usedReal + cost) * 1e6) / 1e6; from = 'type1'; }
    else if (a.usedPledge + cost <= a.pledged) { a.usedPledge = Math.round((a.usedPledge + cost) * 1e6) / 1e6; from = 'pledge'; }
    else { a.overBudget = (a.overBudget || 0) + cost; from = 'over'; }
    a.calls = Number(a.calls || 0) + 1;
    a.lastCost = cost; a.lastTokens = tokens; a.lastUsed = Date.now();
    st.accounts[email] = a; st.updatedAt = Date.now(); write(st);
    return { email: mask(email), cost: cost, from: from, tokens: tokens, remaining: allowance(email) };
  }

  function allowance(email) {
    const st = read();
    const a = st.accounts[email];
    if (!a) return null;
    return Math.max(0, (Number(a.type1 || 0) - Number(a.usedReal || 0)) + (Number(a.pledged || 0) - Number(a.usedPledge || 0)));
  }

  // Ringkasan: kapasitas M4 keseluruhan (type-1 nyata + pledge type-2).
  function summary() {
    const st = read();
    const c = cfg();
    const accs = Object.values(st.accounts);
    const realType1 = accs.reduce((s, a) => s + Number(a.type1 || 0), 0);
    const poolType2 = accs.reduce((s, a) => s + Number(a.type2 || 0), 0);
    const pledged = accs.reduce((s, a) => s + Number(a.pledged || 0), 0);
    const usedReal = accs.reduce((s, a) => s + Number(a.usedReal || 0), 0);
    const usedPledge = accs.reduce((s, a) => s + Number(a.usedPledge || 0), 0);
    return {
      config: c,
      accounts: accs.length,
      realType1: realType1,
      poolType2: poolType2,
      pledgedType1: pledged,
      usedReal: Math.round(usedReal * 1e4) / 1e4,
      usedPledge: Math.round(usedPledge * 1e4) / 1e4,
      m4Capacity: Math.round((realType1 + pledged - usedReal - usedPledge) * 1e4) / 1e4,
      perAccount: accs.slice(0, 20).map((a) => { const used = (Number(a.usedReal || 0) + Number(a.usedPledge || 0)); return { email: a.email, type1: a.type1, type2: a.type2, pledged: a.pledged, used: Math.round(used * 1e4) / 1e4, remaining: allowanceOf(a) }; }),
      updatedAt: st.updatedAt || 0,
      note: 'Konversi type-2 -> type-1-equiv dilakukan di pembukuan owner (rasio di rules.credit.conversion). Entitlemen nyata M4 tetap butuh type-1/M-Plan di akun server; pledge type-2 membatasi + merationing pemakaian agar satu paket type-1 tidak habis oleh satu akun.'
    };
    function allowanceOf(a) {
      const real = Number(a.type1 || 0) - Number(a.usedReal || 0);
      const pled = Number(a.pledged || 0) - Number(a.usedPledge || 0);
      return Math.max(0, real + pled);
    }
  }

  return { pledge, charge, allowance, summary, costOf, config: cfg, file: FILE, read: read };
}

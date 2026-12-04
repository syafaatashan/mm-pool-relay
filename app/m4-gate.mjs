// m4-gate.mjs - Lapis gerbang MiniMax (server-side) DIIMPLEMENTASIKAN DI RELAY.
//
// Dua endpoint yang dicerminkan:
//   GET /backend/account/token_plan_credit        -> objek Token Plan credit
//   GET /minimax-cloud/api/v1/credit/details?credit_type=N -> ledger kredit
//
// ATURAN INTEGRITAS (penting):
//  - Saldo yang disajikan = saldo yang BENAR-BENAR bisa dibelanjakan oleh relay
//    (type-1 nyata + pledge type-2 yang ditegakkan engine). Relay adalah otoritas
//    penagihan untuk pool-nya sendiri (meter + quota + engine charge).
//  - Credit type-1 ASLI MiniMax selalu diekspos terpisah di blok `relay_gate`
//    dan `upstream_minimax_type1` - TIDAK pernah dipalsukan/dibulatkan.
//  - Kredensial upstream (sk-cp-*) TIDAK pernah diteruskan ke klien.
//  - Detail kredittype-2 memakai baris batch ASLI dari MiniMax (granted_at_ms,
import fs from 'node:fs';
import path from 'node:path';

export function createGate(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log || (() => {});
  const mask = o.mask || ((s) => String(s || ''));
  const rulesGet = (typeof o.rules === 'object' && o.rules && typeof o.rules.get === 'function') ? o.rules.get : (() => ({}));
  const CREDITS = path.join(dir, 'm4-credits.json');
  const BATCHES = path.join(dir, 'm4-credit-batches.json');
  const ENGINE = path.join(dir, 'm4-credit-engine.json');

  function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
  function credits() { const j = readJson(CREDITS, {}); return (j && j.accounts) ? j.accounts : {}; }
  function batches() { const j = readJson(BATCHES, {}); return (j && j.accounts) ? j.accounts : {}; }
  function engine() { return readJson(ENGINE, { accounts: {} }); }

  // Kapasitas M4 relay = type-1 nyata + pledge type-2 - yang sudah terpakai.
  function capacity() {
    const eng = engine();
    const cr = credits();
    const rl = rulesGet() || {};
    const cv = (rl.credit && rl.credit.conversion) || {};
    const ratio = Number(cv.ratio || 1);
    const cap = Number(cv.perAccountCap || 5);
    // Saldo ASLI dari ledger (dipindai dari API MiniMax).
    let type1 = 0, type2 = 0;
    for (const a of Object.values(cr)) { type1 += Number(a.type1 || 0); type2 += Number(a.type2 || 0); }
    // Akuntansi pemakaian dari engine.
    let pledged = 0, used = 0, engType1 = 0, engType2 = 0;
    for (const a of Object.values(eng.accounts || {})) {
      pledged += Number(a.pledged || 0);
      used += Number(a.usedReal || 0) + Number(a.usedPledge || 0);
      engType1 += Number(a.type1 || 0);
      engType2 += Number(a.type2 || 0);
    }
    // Kalau ledger pledge (engine) belum terisi, hitung dari ledger dengan
    // formula yang sama: min(perAccountCap, floor(type2 x ratio)).
    if (pledged === 0 && type2 > 0) {
      for (const a of Object.values(cr)) {
        const t2 = Number(a.type2 || 0);
        if (t2 > 0) pledged += Math.min(cap, Math.floor(t2 * ratio));
      }
    }
    const realType1 = Math.max(type1, engType1);
    const poolType2 = Math.max(type2, engType2);
    return { realType1: r6(realType1), pledged: r6(pledged), used: r6(used), type2: r6(poolType2), spendable: r6(Math.max(0, realType1 + pledged - used)) };
  }
  function r6(n) { return Math.round(Number(n || 0) * 1e6) / 1e6; }

  // Gate: bolehkah M4 dilayani? (entitlement asli > M-Plan > pledge type-2 relay)
  function decision() {
    const cap = capacity();
    const rl = rulesGet() || {};
    const mode = String((rl.credit && rl.credit.m4Mode) || 'auto');
    const source = cap.realType1 > 0 ? 'type1' : (cap.pledged > 0 ? 'type2-pledge' : 'none');
    return {
      mode,
      m4_eligible: cap.spendable > 0,
      source,
      actual_model_for_m4: source === 'type2-pledge' ? String((rl.credit && rl.credit.type2Model) || 'MiniMax-M3') : 'MiniMax-M4',
      real_type1: cap.realType1,
      pledged_type1: cap.pledged,
      used: cap.used,
      spendable: cap.spendable,
      type2_pool: cap.type2,
      upstream_minimax_type1: cap.realType1,
      note: 'Saldo di bawah adalah saldo relay (type-1 nyata + pledge type-2). type-1 asli MiniMax diekspos terpisah; M4 butuh type-1/M-Plan di sisi MiniMax, relay menemaninya dengan M3 dari kredit check-in.'
    };
  }

  // Bentuk objek yang sama dengan /backend/account/token_plan_credit MiniMax.
  function tokenPlanCredit() {
    const d = decision();
    const rl = rulesGet() || {};
    const c = (rl.credit && rl.credit.conversion) || {};
    const ratio = Number(c.ratio || 1);
    const cap = Number((rl.credit && rl.credit.perAccountCap) || 5);
    return {
      total_credits: d.spendable,
      used_credits: d.used,
      remaining_credits: r6(Math.max(0, d.spendable - d.used)),
      // JANGAN teruskan kredensial upstream (sk-cp-*) ke klien.
      api_key: 'relay-managed',
      balance_breakdown: {
        total_balance: d.spendable,
        buckets: [
          { credit_type: 1, source: 'minimax-type1-purchased', amount: d.real_type1 !== undefined ? d.real_type1 : d.realType1, remaining: d.realType1 },
          { credit_type: 2, source: 'relay-pledge-from-checkin', amount: r6(d.type2_pool * ratio), remaining: r6(Math.max(0, d.pledged_type1 - d.used)) },
        ]
      },
      token_plan_credit_fallback_enabled: true,
      enable_credit_first_for_high_cost: true,
      base_resp: { status_code: 0, status_msg: 'success' },
      relay_gate: {
        authority: 'pool-relay',
        mode: d.mode,
        m4_eligible: d.m4_eligible,
        source: d.source,
        actual_model_for_m4: d.actual_model_for_m4,
        real_type1: d.real_type1,
        pledged_type1: d.pledged_type1,
        used: d.used,
        spendable: d.spendable,
        type2_pool: d.type2_pool,
        upstream_minimax_type1: d.upstream_minimax_type1,
        per_account_cap: cap,
        ratio: ratio,
        note: d.note,
      }
    };
  }

  // Cache batch upstream (baris ASLI dari MiniMax: granted_at_ms + expire_at_ms asli).
  const BATCH_TTL = 300000;
  let batchCache = { at: 0, type1: [], type2: [] };
  async function refreshBatches(fetcher) {
    if (!fetcher) return;
    if (Date.now() - batchCache.at < BATCH_TTL) return;
    try {
      const [t1, t2] = await Promise.all([fetcher(1), fetcher(2)]);
      batchCache = { at: Date.now(), type1: Array.isArray(t1) ? t1 : [], type2: Array.isArray(t2) ? t2 : [] };
    } catch (e) { log('gate: refresh batch upstream gagal: ' + String(e && e.message || e).slice(0, 80)); }
  }

  // Bentuk ledger seperti /minimax-cloud/api/v1/credit/details.
  async function creditDetails(creditType, pageNumber, pageSize, fetcher) {
    const ct = Number(creditType || 2) === 1 ? 1 : 2;
    const cr = credits();
    const ba = batches();
    await refreshBatches(fetcher);
    const rows = [];
    // 0) Batch ASLI dari akun seed/owner (read-through ke MiniMax).
    for (const d of (ct === 1 ? batchCache.type1 : batchCache.type2)) {
      rows.push({
        granted_at_ms: Number(d.granted_at_ms || 0),
        expire_at_ms: d.expire_at_ms === undefined ? null : Number(d.expire_at_ms || 0),
        credit_type: ct,
        granted_amount: String(d.granted_amount || '0.00'),
        remaining_amount: String(d.remaining_amount || '0.00'),
        consumed_amount: String(d.consumed_amount || '0.00'),
        source: 'minimax-batch',
        account: 'seed',
      });
    }
    // 1) Baris batch ASLI dari MiniMax (punya granted_at_ms + expire_at_ms asli).
    for (const email of Object.keys(ba)) {
      const per = ba[email] || {};
      const list = Array.isArray(per['type' + ct]) ? per['type' + ct] : [];
      for (const d of list) {
        rows.push({
          granted_at_ms: Number(d.granted_at_ms || 0),
          expire_at_ms: d.expire_at_ms === undefined ? null : Number(d.expire_at_ms || 0),
          credit_type: ct,
          granted_amount: String(d.granted_amount || '0.00'),
          remaining_amount: String(d.remaining_amount || '0.00'),
          consumed_amount: String(d.consumed_amount || '0.00'),
          source: 'minimax-batch',
          account: mask(email),
        });
      }
    }
    // 2) Baris batch ASLI yang tersimpan di ledger (dari scan upstream).
    for (const email of Object.keys(cr)) {
      const rec = cr[email] || {};
      const list = Array.isArray(rec[ct === 1 ? 'type1Rows' : 'type2Rows']) ? rec[ct === 1 ? 'type1Rows' : 'type2Rows'] : [];
      for (const d of list) {
        rows.push({
          granted_at_ms: Number(d.granted_at_ms || 0),
          expire_at_ms: d.expire_at_ms === undefined ? null : d.expire_at_ms,
          credit_type: ct,
          granted_amount: String(d.granted_amount || '0.00'),
          remaining_amount: String(d.remaining_amount || '0.00'),
          consumed_amount: String(d.consumed_amount || '0.00'),
          source: 'minimax-batch',
          account: mask(email),
        });
      }
    }
    // 3) Akun yang punya saldo tapi batch-nya belum tercatat -> 1 baris agregat.
    const covered = new Set(Object.keys(ba));
    const withRows = new Set();
    for (const email of Object.keys(cr)) {
      const rec = cr[email] || {};
      if (Array.isArray(rec[ct === 1 ? 'type1Rows' : 'type2Rows']) && rec[ct === 1 ? 'type1Rows' : 'type2Rows'].length) withRows.add(email);
    }
    for (const email of Object.keys(cr)) {
      if (covered.has(email) || withRows.has(email)) continue;
      const rec = cr[email] || {};
      const v = Number(ct === 1 ? (rec.type1 || 0) : (rec.type2 || 0));
      if (v <= 0) continue;
      rows.push({
        granted_at_ms: Number(rec.at || 0),
        expire_at_ms: null,
        credit_type: ct,
        granted_amount: String(v),
        remaining_amount: String(v),
        consumed_amount: '0.00',
        source: 'relay-ledger-aggregate',
        account: mask(email),
      });
    }
    const pn = Math.max(1, Number(pageNumber || 1));
    const ps = Math.max(1, Math.min(200, Number(pageSize || 50)));
    const start = (pn - 1) * ps;
    const page = rows.slice(start, start + ps);
    return {
      details: page,
      total_count: rows.length,
      base_resp: { status_code: 0, status_msg: 'ok' },
      relay_gate: { authority: 'pool-relay', credit_type: ct, page: pn, page_size: ps, rows_total: rows.length }
    };
  }

  return { tokenPlanCredit, creditDetails, decision, capacity, files: { credits: CREDITS, batches: BATCHES, engine: ENGINE } };
}
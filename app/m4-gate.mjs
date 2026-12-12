// m4-gate.mjs - Lapis gerbang MiniMax (server-side) DIIMPLEMENTASIKAN DI RELAY.
//
// Dua endpoint yang dicerminkan:
//   GET /backend/account/token_plan_credit        -> objek Token Plan credit
//   GET /minimax-cloud/api/v1/credit/details?credit_type=N -> ledger kredit
//
// SUMBER KEBENARAN:
//  - type-1 ASLI MiniMax   : ledger (m4-credits.json) hasil pindai API MiniMax.
//  - type-2 ASLI MiniMax   : ledger + baris batch (m4-credit-batches.json).
//  - type-1 hasil KONVERSI : m4-convert.json (ledger konversi relay).
//    Konversi type-2 -> type-1 dicatat penuh: jumlah, sumber, rasio, cap, masa berlaku,
//    dan sisa yang terpakai. Tidak ada angka yang dikarang.
//
// ATURAN INTEGRITAS:
//  - type-1 asli MiniMax tidak pernah dipalsukan; selalu diekspos terpisah.
//  - Kredensial upstream (sk-cp-*) TIDAK pernah diteruskan ke klien.
//  - Model yang benar-benar dipakai selalu terlihat (relay_gate.actual_model_for_m4).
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
  const CONVERT = path.join(dir, 'm4-convert.json');
  // Sumber kebenaran tunggal kredit type-2 pool: agregat hasil pemindaian akun.
  const RANKING = path.join(dir, 'credit-ranking.json');

  function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
  function credits() { const j = readJson(CREDITS, {}); return (j && j.accounts) ? j.accounts : {}; }
  function batches() { const j = readJson(BATCHES, {}); return (j && j.accounts) ? j.accounts : {}; }
  function r6(n) { return Math.round(Number(n || 0) * 1e6) / 1e6; }

  // Pembaca agregat type-2 (aman: file hilang / rusak / tak terbaca -> 0/0/0, tanpa melempar).
  function ranking() {
    const j = readJson(RANKING, null);
    if (!j || typeof j !== 'object') return { total: 0, count: 0, at: 0 };
    const total = Number(j.total);
    const count = Number(j.count);
    const at = Number(j.at);
    return {
      total: r6(Number.isFinite(total) ? total : 0),
      count: Number.isFinite(count) ? count : 0,
      at: Number.isFinite(at) ? at : 0,
    };
  }

  // ---- ledger konversi type-2 -> type-1 (dipakai relay) ----
  function convertStats() {
    const j = readJson(CONVERT, null);
    if (!j || !j.accounts) return { accounts: 0, converted: 0, used: 0, remaining: 0, rows: [] };
    const rows = [];
    let converted = 0, used = 0;
    for (const a of Object.values(j.accounts || {})) {
      const c = Number(a.converted || 0), u = Number(a.used || 0);
      converted += c; used += u;
      rows.push({
        email: a.email,
        converted: c,
        used: u,
        remaining: Math.max(0, c - u),
        expiresAt: Number(a.expiresAt || 0),
        createdAt: Number(a.createdAt || 0),
        lastConvertAt: Number(a.lastConvertAt || 0),
        rate: Number(a.rate || 1),
        cap: Number(a.cap || 0),
      });
    }
    return { accounts: rows.length, converted: r6(converted), used: r6(used), remaining: r6(Math.max(0, converted - used)), rows };
  }

  function capacity() {
    const cr = credits();
    const cv = convertStats();
    let type1 = 0, type2 = 0;
    for (const a of Object.values(cr)) { type1 += Number(a.type1 || 0); type2 += Number(a.type2 || 0); }
    const realType1 = r6(type1);
    const converted = cv.remaining;
    const rk = ranking();
    return {
      realType1,
      converted,
      convertedTotal: cv.converted,
      convertedUsed: cv.used,
      convertedAccounts: cv.accounts,
      type2: r6(type2),
      used: cv.used,
      spendable: r6(realType1 + converted),
      // Agregat type-2 pool (dipisah dari type-1 spendable; semantika spendable tidak berubah).
      poolTotal: rk.total,
      poolAccounts: rk.count,
      poolAt: rk.at,
    };
  }

  function decision() {
    const cap = capacity();
    const rl = rulesGet() || {};
    const mode = String((rl.credit && rl.credit.m4Mode) || 'auto');
    const source = cap.realType1 > 0 ? 'type1-minimax' : (cap.converted > 0 ? 'type1-converted-from-type2' : 'none');
    return {
      mode,
      m4_eligible: cap.spendable > 0,
      source,
      actual_model_for_m4: (cap.realType1 > 0) ? 'MiniMax-M4' : String((rl.credit && rl.credit.type2Model) || 'MiniMax-M3'),
      real_type1: cap.realType1,
      converted_type1: cap.converted,
      converted_total: cap.convertedTotal,
      converted_used: cap.convertedUsed,
      converted_accounts: cap.convertedAccounts,
      type2_source_pool: cap.type2,
      pool_total: cap.poolTotal,
      pool_accounts: cap.poolAccounts,
      spendable: cap.spendable,
      upstream_minimax_type1: cap.realType1,
      note: 'type-1 = type-1 asli MiniMax + hasil konversi type-2 (ledger relay, masa berlaku ikut batch asal). type-1 asli MiniMax diekspos terpisah. M4 ASLI di sisi MiniMax tetap butuh type-1/M-Plan; selagi belum ada, M4 dilayani model tier type-2 dengan label eksplisit.',
    };
  }

  function tokenPlanCredit() {
    const d = decision();
    const cap = capacity();
    const rl = rulesGet() || {};
    const cv = (rl.credit && rl.credit.conversion) || {};
    // Total = agregat type-2 pool + type-1 asli MiniMax.
    // JANGAN menambahkan 'converted': type-1 hasil konversi itu sendiri berasal dari
    // type-2 pool, jadi dijumlahkan akan dobel-hitung. Nilainya tetap terlihat
    // sebagai subset lewat converted_total / converted_used / converted_type1.
    const totalCredits = r6(cap.poolTotal + cap.realType1);
    return {
      total_credits: totalCredits,
      used_credits: cap.used,
      remaining_credits: r6(Math.max(0, totalCredits - cap.used)),
      api_key: 'relay-managed',
      balance_breakdown: {
        total_balance: totalCredits,
        buckets: [
          { credit_type: 1, source: 'minimax-type1-purchased', amount: cap.realType1, remaining: cap.realType1 },
          { credit_type: 1, source: 'relay-converted-from-type2', amount: cap.convertedTotal, remaining: cap.converted },
          { credit_type: 2, source: 'relay-pool-aggregate', amount: cap.poolTotal, remaining: cap.poolTotal },
          { credit_type: 2, source: 'relay-source-checkin', amount: cap.type2, remaining: cap.type2 },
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
        converted_type1: d.converted_type1,
        converted_total: d.converted_total,
        converted_used: d.converted_used,
        converted_accounts: d.converted_accounts,
        type2_source_pool: d.type2_source_pool,
        pool_total: d.pool_total,
        pool_accounts: d.pool_accounts,
        spendable: d.spendable,
        upstream_minimax_type1: d.upstream_minimax_type1,
        ratio: Number(cv.ratio || 1),
        per_account_cap: Number(cv.perAccountCap || 5),
        note: d.note,
      }
    };
  }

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

  async function creditDetails(creditType, pageNumber, pageSize, fetcher) {
    const ct = Number(creditType || 2) === 1 ? 1 : 2;
    const cr = credits();
    const ba = batches();
    await refreshBatches(fetcher);
    const rows = [];
    const pushBatch = (d, source, account) => rows.push({
      granted_at_ms: Number(d.granted_at_ms || 0),
      expire_at_ms: d.expire_at_ms === undefined ? null : Number(d.expire_at_ms || 0),
      credit_type: ct,
      granted_amount: String(d.granted_amount || '0.00'),
      remaining_amount: String(d.remaining_amount || '0.00'),
      consumed_amount: String(d.consumed_amount || '0.00'),
      source,
      account,
    });
    if (ct === 1) {
      const cv = convertStats();
      for (const r of cv.rows) {
        if (r.converted <= 0) continue;
        rows.push({
          granted_at_ms: r.createdAt,
          expire_at_ms: r.expiresAt || null,
          credit_type: 1,
          granted_amount: String(r.converted),
          remaining_amount: String(r.remaining),
          consumed_amount: String(r.used),
          source: 'relay-converted-from-type2',
          account: mask(r.email),
          rate: r.rate,
        });
      }
      for (const d of batchCache.type1) pushBatch(d, 'minimax-batch', 'seed');
      for (const email of Object.keys(cr)) {
        const list = Array.isArray((cr[email] || {}).type1Rows) ? cr[email].type1Rows : [];
        for (const d of list) pushBatch(d, 'minimax-batch', mask(email));
      }
    } else {
      // Keputusan produk: type-2 ditampilkan sebagai SATU angka agregat pool
      // (bukan rincian per akun). Sumber kebenaran: credit-ranking.json.
      const rk = ranking();
      rows.push({
        granted_at_ms: Number(rk.at || 0),
        expire_at_ms: null,
        credit_type: 2,
        granted_amount: String(rk.total),
        remaining_amount: String(rk.total),
        consumed_amount: '0.00',
        source: 'relay-pool-aggregate',
        account: 'pool',
      });
    }
    const pn = Math.max(1, Number(pageNumber || 1));
    const ps = Math.max(1, Math.min(200, Number(pageSize || 50)));
    const start = (pn - 1) * ps;
    const page = rows.slice(start, start + ps);
    const cap = capacity();
    return {
      details: page,
      total_count: rows.length,
      base_resp: { status_code: 0, status_msg: 'ok' },
      relay_gate: {
        authority: 'pool-relay',
        credit_type: ct,
        page: pn,
        page_size: ps,
        rows_total: rows.length,
        pool_total: cap.poolTotal,
        pool_accounts: cap.poolAccounts,
        converted_type1: cap.converted,
      }
    };
  }

  return { tokenPlanCredit, creditDetails, decision, capacity, convertStats, files: { credits: CREDITS, batches: BATCHES, convert: CONVERT } };
}
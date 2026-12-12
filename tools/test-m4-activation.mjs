// test-m4-activation.mjs - Uji regresi untuk perbaikan aktivasi M-Plan (D1-D10).
//
// Uji memakai state file sementara (tmp) + stub fetch. Tidak menyentuh relay
// produksi, tidak memanggil MiniMax, tidak butuh API key.
//
// Menjalankan: node tools/test-m4-activation.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createActivator } from '../app/m4-activator.mjs';

const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail: detail || '' });
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  -> ' + detail : ''));
}

// ---- Stub fetch global: tirukan MiniMax (membership + remains + token_plan_credit).
// acctA: punya M-Plan (model_remains top-level). acctB: 2062 no subscription.
const ACCOUNTS = {
  'a@mplan.test': { quota: { weekly: 80 }, type1: 0, gid: 'gid-a' },
  'b@mplan.test': { quota: null, type1: 0, gid: 'gid-b' },
  'c@h3only.test': { quota: { weekly: 50, model: 'MiniMax-H3' }, type1: 0, gid: 'gid-c' },
};
let currentEmail = null;
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  const acct = ACCOUNTS[currentEmail] || { quota: null, type1: 0, gid: '' };
  const json = (obj, status) => ({ status: status || 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => obj, text: async () => JSON.stringify(obj), clone() { return this; } });
  if (u.indexOf('get_membership_info') !== -1) return json({ op_group_id: acct.gid, base_resp: { status_code: 0, status_msg: 'success' } });
  if (u.indexOf('coding_plan/remains') !== -1) {
    if (!acct.quota) return json({ base_resp: { status_code: 2062, status_msg: 'no active token plan subscription' } });
    const entry = { model_name: acct.quota.model || 'MiniMax-M4', current_weekly_remaining_percent: acct.quota.weekly, current_interval_remaining_percent: 100 };
    // BENTUK NYATA: model_remains di TOP-LEVEL (bukan j.data.*)
    return json({ model_remains: [entry], base_resp: { status_code: 0, status_msg: 'success' } });
  }
  if (u.indexOf('token_plan_credit') !== -1) return json({ total_credits: acct.type1, used_credits: 0, base_resp: { status_code: 0, status_msg: 'success' } });
  return json({ base_resp: { status_code: 404 } });
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm4-activation-test-'));
const pool = {};
for (const e of Object.keys(ACCOUNTS)) pool[e] = { accessToken: 'tok_' + e, refreshToken: '', expiresAtMs: Date.now() + 3600000 };

const act = createActivator({
  dir, log: () => {}, mask: (s) => s,
  readPoolTokens: () => pool,
  writePoolTokens: (m) => Object.assign(pool, m),
});

// Helper: jalankan verify() untuk satu akun (token dikunci ke akun itu).
async function verifyOne(email) {
  currentEmail = email;
  const st = act.readState();
  await act.verify([email]);
  return act.readState();
}

// --- UJI 1 (D9): akun dengan model_remains model LAIN (H3) tidak boleh dihitung punya kuota M-Plan.
let st = await verifyOne('c@h3only.test');
const h3 = st.fleet['c@h3only.test'] || {};
check('D9: model_remains non-M4 (H3) -> hasQuota=false', h3.hasQuota === false, 'hasQuota=' + JSON.stringify(h3.hasQuota));
check('D9: akun H3 tidak masuk st.accounts', !(st.accounts || []).includes('c@h3only.test'), JSON.stringify(st.accounts));

// --- UJI 2 (D4 + D1): akun ber-M-Plan terdeteksi DAN bertahan setelah tick berikutnya.
st = await verifyOne('a@mplan.test');
check('D4: akun M-Plan terdeteksi -> ada di st.accounts', (st.accounts || []).includes('a@mplan.test'), JSON.stringify(st.accounts));
check('D1/D4: pinned menunjuk akun M-Plan', st.pinned && st.pinned.email === 'a@mplan.test', JSON.stringify(st.pinned && st.pinned.email));
// Tick berikutnya: akun TIDAK ada di kandidat (window lain) -> harus tetap terverifikasi.
currentEmail = 'b@mplan.test';
await act.verify(['b@mplan.test']);
const st2 = act.readState();
check('D4: akun M-Plan TETAP di st.accounts setelah tick berikutnya', (st2.accounts || []).includes('a@mplan.test'), JSON.stringify(st2.accounts));
check('D4: status activated tetap true (tidak flip-flop)', act.status().activated === true, 'activated=' + act.status().activated);
check('D1: accountsWithMPlan dihitung dari daftar terverifikasi', act.status().accountsWithMPlan >= 1, 'n=' + act.status().accountsWithMPlan);

// --- UJI 3 (D4): akun tanpa langganan (2062) TIDAK boleh dihitung terverifikasi.
st = act.readState();
check('D4: akun 2062 tidak masuk st.accounts', !(st.accounts || []).includes('b@mplan.test'), JSON.stringify(st.accounts));

// --- UJI 4 (D7): kandidat M4 membawa gid -> X-Group-Id bisa dikirim.
const cands = await act.pickCandidates([]);
const aCand = cands.find((c) => c.email === 'a@mplan.test');
check('D7: kandidat M4 membawa gid', !!(aCand && aCand.gid), 'gid=' + (aCand ? aCand.gid : '(kandidat tidak ada)'));

// --- UJI 5 (D6): pool-relay tidak boleh menulis ke file state aktivator.
// M4_ACCOUNTS_FILE = <dir>/m4-accounts.json ; file served harus terpisah.
const src = fs.readFileSync(new URL('../app/pool-relay.mjs', import.meta.url), 'utf8');
check('D6: M4_SERVED_FILE terpisah dari m4-accounts.json', /const M4_SERVED_FILE = path\.join\(DIR, 'm4-served\.json'\)/.test(src), '');
check('D6: saveM4Accounts menulis ke M4_SERVED_FILE', /writeFileSync\(M4_SERVED_FILE/.test(src), '');
check('D6: tidak ada writeFileSync ke M4_ACCOUNTS_FILE', !/writeFileSync\(M4_ACCOUNTS_FILE/.test(src), '');

// --- UJI 6 (D2 + D8): gate + ticker harus mengecek seed & ledger penuh.
check('D2: gate Considering seedMPlan (quota M-Plan murni)', /seedMPlan/.test(src) && /has = credits > 0 \|\| accountsWithMPlan > 0 \|\| seedMPlan/.test(src), '');
check('D8: seed masuk kandidat ticker', /seed && seed\.email \? \[String\(seed\.email\)/.test(src), '');
check('D3: kandidat ticker dari ledger accounts.env', /readPoolAccounts\(process\.env\.MM_ROTATE_ACCOUNTS\)/.test(src), '');

// --- UJI 7 (D5): jendela verifikasi naik dari 12 ke 60.
const actSrc = fs.readFileSync(new URL('../app/m4-activator.mjs', import.meta.url), 'utf8');
check('D5: WIN default 60 (bukan 12)', /POOL_RELAY_M4_WIN \|\| 60/.test(actSrc), '');

// --- UJI 8 (D10): header model-actual memakai model NYATA dari upstream.
check('D10: header pakai model upstream (m4ActualModel)', /x-relay-model-actual', String\(m4ActualModel/.test(src), '');

// --- UJI 9: file state aktivator tetap utuh setelah penulisan.
const stateFile = path.join(dir, 'm4-accounts.json');
const raw = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
check('D6: file state aktivator punya field fleet+cursor+pinned', raw.fleet && raw.cursor !== undefined && 'pinned' in raw, 'keys=' + Object.keys(raw).join(','));

const failed = results.filter((r) => !r.ok);
console.log('\n=== ' + (results.length - failed.length) + '/' + results.length + ' uji lolos ===');
if (failed.length) { console.log('GAGAL:'); failed.forEach((f) => console.log(' - ' + f.name + ' ' + f.detail)); process.exit(1); }
process.exit(0);

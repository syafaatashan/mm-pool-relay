// test-m4-fleet.mjs - Uji deterministik fleet picker (kuota-terbuka + karantina).
// Pakai state & token SINTETIS - tidak menyentuh akun sungguhan.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createActivator } from '../m4-activator.mjs';

const TMP = path.join(os.tmpdir(), 'm4-fleet-test-' + Date.now());
fs.mkdirSync(TMP, { recursive: true });

const pool = {
  'fleet-a@outlook.com': { accessToken: 'fake-a', refreshToken: '', expiresAtMs: Date.now() + 3600000 },
  'fleet-b@outlook.com': { accessToken: 'fake-b', refreshToken: '', expiresAtMs: Date.now() + 3600000 },
  'fleet-c@outlook.com': { accessToken: 'fake-c', refreshToken: '', expiresAtMs: Date.now() + 3600000 },
};
fs.writeFileSync(path.join(TMP, 'pool-tokens.json'), JSON.stringify(pool, null, 2));

const state = {
  accounts: ['fleet-a@outlook.com', 'fleet-b@outlook.com', 'fleet-c@outlook.com'],
  pinned: null,
  updatedAt: Date.now(),
  fleet: {
    'fleet-a@outlook.com': { weeklyPct: 90, intervalPct: 100, unlimited: false, calls: 0 },
    'fleet-b@outlook.com': { weeklyPct: 50, intervalPct: 100, unlimited: false, calls: 0 },
    'fleet-c@outlook.com': { weeklyPct: 0, intervalPct: 0, unlimited: false, calls: 0 },
  },
};
fs.writeFileSync(path.join(TMP, 'm4-accounts.json'), JSON.stringify(state, null, 2));

const logs = [];
const act = createActivator({
  dir: TMP,
  log: (m) => logs.push(m),
  mask: (s) => String(s).slice(0, 6) + '***',
  readPoolTokens: () => JSON.parse(fs.readFileSync(path.join(TMP, 'pool-tokens.json'), 'utf8')),
  writePoolTokens: (m) => fs.writeFileSync(path.join(TMP, 'pool-tokens.json'), JSON.stringify(m, null, 2)),
});

let pass = 0, fail = 0;
function ck(label, ok, detail) {
  if (ok) { pass++; console.log('  LULUS  ' + label + (detail ? '  -> ' + detail : '')); }
  else { fail++; console.log('  GAGAL  ' + label + (detail ? '  -> ' + detail : '')); }
}

console.log('== TEST FLEET M-PLAN (state sintetis) ==');
console.log('');

const p1 = await act.pickCandidates([]);
const order1 = p1.map((c) => c.email.replace('fleet-', '').replace('@outlook.com', ''));
ck('pilih berdasarkan sisa kuota (90 > 50 > 0)', order1[0] === 'a' && order1[1] === 'b', 'urutan=' + order1.join(','));
ck('akun kuota 0 TIDAK dipilih', !order1.includes('c'), 'urutan=' + order1.join(','));

// KLASIFIKASI GATE:
//  402 tanpa 50110 = akun tidak punya langganan M-Plan -> TANPA karantina
//  50110            = kuota M-Plan habis -> karantina 30 menit
act.recordUse('fleet-a@outlook.com', 402, '{"type":"error","error":{"type":"insufficient_balance_error","message":"insufficient balance (1008)"}}');
const p2 = await act.pickCandidates([]);
const order2 = p2.map((c) => c.email.replace('fleet-', '').replace('@outlook.com', ''));
ck('402 (tanpa langganan) -> tidak dipilih lagi', !order2.includes('a'), 'urutan=' + order2.join(','));

const fs2 = act.fleetStatus();
const rowA = fs2.rows.find((r) => r.email === 'fleet-a@outlook.com');
ck('402 TIDAK dikarantina (bukan masalah kuota)', rowA && rowA.quarantined === false, 'quarantined=' + (rowA && rowA.quarantined));
ck('402 dicatat sebagai no-subscription', rowA && rowA.lastError === 'no-subscription', 'lastError=' + (rowA && rowA.lastError));
ck('402 tidak memaksa weeklyPct jadi 0', rowA && rowA.weeklyPct === 90, 'weeklyPct=' + (rowA && rowA.weeklyPct));
ck('fleet menghitung total panggilan', fs2.totalCalls === 1, 'totalCalls=' + fs2.totalCalls);

// 50110 = kuota M-Plan habis -> HARUS dikarantina
act.recordUse('fleet-b@outlook.com', 402, '{"type":"error","message":"50110: insufficient balance"}');
const rowB0 = act.fleetStatus().rows.find((r) => r.email === 'fleet-b@outlook.com');
ck('50110 -> dikarantina 30 menit', rowB0 && rowB0.quarantined === true, 'quarantinedUntil dalam ' + Math.round(((rowB0.quarantinedUntil || 0) - Date.now()) / 60000) + ' menit');
ck('50110 -> lastError=quota-exhausted', rowB0 && rowB0.lastError === 'quota-exhausted', 'lastError=' + (rowB0 && rowB0.lastError));
const p2b = await act.pickCandidates([]);
ck('akun 50110 tidak dipilih selagi dikarantina', !p2b.map((c) => c.email).includes('fleet-b@outlook.com'), 'kandidat=' + p2b.length);

act.recordUse('fleet-c@outlook.com', 200, '');
const p3 = await act.pickCandidates([]);
const rowC = act.fleetStatus().rows.find((r) => r.email === 'fleet-c@outlook.com');
ck('panggilan 200 menurunkan sisa kuota mingguan', rowC && rowC.weeklyPct === 0, 'weeklyPct=' + (rowC && rowC.weeklyPct));
ck('fleet: withQuota menghitung akun yang masih punya kuota', act.fleetStatus().withQuota === 0, 'withQuota=' + act.fleetStatus().withQuota);

const st = act.readState();
ck('state tetap menyimpan daftar akun', Array.isArray(st.accounts) && st.accounts.length === 3, 'accounts=' + (st.accounts || []).length);

fs.rmSync(TMP, { recursive: true, force: true });
console.log('');
console.log('HASIL: ' + (fail === 0 ? 'LULUS' : 'ADA GAGAL') + ' (' + pass + '/' + (pass + fail) + ')');
process.exitCode = fail === 0 ? 0 : 1;

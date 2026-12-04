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

act.recordUse('fleet-a@outlook.com', 402, 'insufficient balance (1008)');
const p2 = await act.pickCandidates([]);
const order2 = p2.map((c) => c.email.replace('fleet-', '').replace('@outlook.com', ''));
ck('akun kena 402 -> dikarantina, tidak dipilih lagi', !order2.includes('a'), 'urutan=' + order2.join(','));

const fs2 = act.fleetStatus();
const rowA = fs2.rows.find((r) => r.email === 'fleet-a@outlook.com');
ck('fleet mencatat karantina 30 menit', rowA && rowA.quarantined === true, 'quarantinedUntil dalam ' + Math.round(((rowA.quarantinedUntil || 0) - Date.now()) / 60000) + ' menit');
ck('fleet mencatat error terakhir', rowA && rowA.lastError === 'quota-exhausted', 'lastError=' + (rowA && rowA.lastError));
ck('fleet menghitung total panggilan', fs2.totalCalls === 1, 'totalCalls=' + fs2.totalCalls);

act.recordUse('fleet-b@outlook.com', 200, '');
const p3 = await act.pickCandidates([]);
const rowB = act.fleetStatus().rows.find((r) => r.email === 'fleet-b@outlook.com');
ck('panggilan 200 menurunkan sisa kuota mingguan', rowB && rowB.weeklyPct === 49, 'weeklyPct=' + (rowB && rowB.weeklyPct));
ck('fleet: withQuota menghitung akun yang masih punya kuota', act.fleetStatus().withQuota === 1, 'withQuota=' + act.fleetStatus().withQuota);

const st = act.readState();
ck('state tetap menyimpan daftar akun', Array.isArray(st.accounts) && st.accounts.length === 3, 'accounts=' + (st.accounts || []).length);

fs.rmSync(TMP, { recursive: true, force: true });
console.log('');
console.log('HASIL: ' + (fail === 0 ? 'LULUS' : 'ADA GAGAL') + ' (' + pass + '/' + (pass + fail) + ')');
process.exitCode = fail === 0 ? 0 : 1;

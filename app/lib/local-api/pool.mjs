// lib/local-api/pool.mjs - Kredensial dari POOL akun (bukan akun sesi app).
//
// Ini yang membuat "semua credit 1900+ akun" bisa dipakai lewat SATU api key:
// router memakai bearer akun POOL (terpilih dari ranking kredit terbesar) untuk
// setiap request ke server MiniMax, tanpa mengubah identitas akun yang sedang
// dipakai aplikasi. Kalau akun itu kehabisan kredit -> pindah ke akun berikutnya
// (ranking turun) -> ulangi request.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { loginWithPassword, refreshAccessToken } from '../oauth.mjs';

export const TOKENS_FILE = 'pool-tokens.json';
// MODE PENDING-TOKEN: saat aktif, akun tanpa token tidak pernah di-log ulang.
export const NO_LOGIN = String(process.env.POOL_RELAY_NO_LOGIN || '') === '1';
export const EXHAUSTED_FILE = 'exhausted-accounts.json';
export const RANKING_FILE = 'credit-ranking.json';

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}
function writeJson(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  } catch (e) { /* abaikan */ }
}

export function poolTokensPath(dir) { return path.join(dir, TOKENS_FILE); }
export function poolExhaustedPath(dir) { return path.join(dir, EXHAUSTED_FILE); }
export function poolRankingPath(dir) { return path.join(dir, RANKING_FILE); }

export function readPoolTokens(dir) { return readJson(poolTokensPath(dir), {}) || {}; }
export function writePoolTokens(dir, tokens) { writeJson(poolTokensPath(dir), tokens); }
export function readPoolExhausted(dir) { return readJson(poolExhaustedPath(dir), {}) || {}; }
export function writePoolExhausted(dir, map) { writeJson(poolExhaustedPath(dir), map || {}); }
// Gabungkan patch token ke pool-tokens.json TANPA menimpa update lain.
// Dipakai pemindai ranking: relay (check-in) juga menulis file yang sama,
// jadi menulis ulang peta penuh bisa membuang token yang baru didapat.
export function mergePoolTokens(dir, patch) {
  const map = readPoolTokens(dir);
  for (const [email, rec] of Object.entries(patch || {})) {
    if (!email || !rec) continue;
    map[email] = Object.assign({}, map[email] || {}, rec);
  }
  writeJson(poolTokensPath(dir), map);
  return map;
}
// Metadata ranking (count/total/at) tanpa memuat daftar akun.
export function readRankingMeta(dir) { const j = readJson(poolRankingPath(dir), null); return j || null; }
export function markPoolExhausted(dir, email, credit) {
  const map = readPoolExhausted(dir);
  map[email] = { credit: Number(credit || 0), at: Date.now() };
  writeJson(poolExhaustedPath(dir), map);
}
export function clearPoolExhausted(dir, email) {
  const map = readPoolExhausted(dir);
  if (map[email]) { delete map[email]; writeJson(poolExhaustedPath(dir), map); }
}

export function readPoolRanking(dir) {
  const j = readJson(poolRankingPath(dir), null);
  return j && Array.isArray(j.accounts) ? j.accounts : [];
}

// Pool kredensial (email|password). Default: %USERPROFILE%\Desktop\.env
export function readPoolAccounts(accountsFile) {
  const file = accountsFile || process.env.MM_ROTATE_ACCOUNTS || path.join(os.homedir(), 'Desktop', '.env');
  let raw = '';
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return { file, accounts: [] }; }
  const accounts = [];
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const i = s.indexOf('|');
    if (i <= 0) continue;
    const email = s.slice(0, i).trim();
    const password = s.slice(i + 1).trim();
    if (email.includes('@') && password) accounts.push({ email, password });
  }
  return { file, accounts };
}

// Token untuk satu akun pool (cache + refresh, login device-flow bila perlu).
// acc boleh null: akun ranked yang tidak ada di ledger (hanya punya token cache).
async function tokenFor(dir, acc, tokens) {
  const email = (acc && acc.email) || '';
  const rec = tokens[email] || {};
  const exp = Number(rec.expiresAtMs || 0);
  if (rec.accessToken && exp - Date.now() > 5 * 60 * 1000) return rec.accessToken;
  if (rec.refreshToken) {
    try {
      const c = await refreshAccessToken(rec.refreshToken);
      tokens[email] = { accessToken: c.accessToken, refreshToken: c.refreshToken, expiresAtMs: c.expiresAtMs, at: Date.now() };
      mergePoolTokens(dir, { [email]: tokens[email] });
      return c.accessToken;
    } catch (e) { /* refresh gagal -> login ulang */ }
  }
  // Tanpa password ledger tidak bisa login ulang -> token yang ada dipakai apa adanya.
  if (!acc || !acc.password) return rec.accessToken || '';
  // MODE PENDING-TOKEN (keputusan owner 2026-12-11): akun tanpa token TIDAK
  // di-log ulang. Akun dianggap pending-token, dilewati, dan otomatis dipakai
  // begitu tokennya muncul di pool-tokens.json (sinkron laptop -> volume).
  if (NO_LOGIN) return rec.accessToken || '';
  const r = await loginWithPassword(acc.email, acc.password);
  if (!r || !r.ok || !r.accessToken) throw new Error('login pool gagal: ' + String(r && r.msg).slice(0, 80));
  tokens[acc.email] = { accessToken: r.accessToken, refreshToken: r.refreshToken || '', expiresAtMs: r.expiresAtMs, at: Date.now() };
  mergePoolTokens(dir, { [acc.email]: tokens[acc.email] });
  return r.accessToken;
}

// Ambil kredensial pool: ranking kredit terbesar -> terkecil, skip yang habis.
export async function poolCredential(dir, opts = {}) {
  const { exclude = [], minCredit = 20, accountsFile, log } = opts;
  const ranking = readPoolRanking(dir);
  const exhausted = readPoolExhausted(dir);
  const { accounts } = readPoolAccounts(accountsFile);
  const byEmail = new Map(accounts.map((a) => [a.email, a]));
  const tokens = readPoolTokens(dir);
  const skip = new Set(exclude.map((e) => String(e).toLowerCase()));
  // Kandidat = ranking (kredit terbesar -> terkecil) DIGABUNG dengan sisa ledger.
  //以前: kalau ranking ada, akun tanpa ranking HILANG dari rotasi.
  // Sekarang seluruh 1900 akun ledger tetap ikut rotasi; yang punya ranking
  // didahulukan (kredit terbesar dulu), sisanya menyusul dari belakang.
  const seen = new Set();
  const candidates = [];
  for (const c of ranking) {
    const email = String(c.email || '');
    if (!email || seen.has(email)) continue;
    seen.add(email);
    candidates.push({ email: email, credit: Number(c.credit || 0), ranked: true });
  }
  for (const a of accounts) {
    const email = String(a.email || '');
    if (!email || seen.has(email)) continue;
    seen.add(email);
    candidates.push({ email: email, credit: 0, ranked: false });
  }
  for (const c of candidates) {
    const email = String(c.email || '');
    if (!email) continue;
    if (skip.has(email.toLowerCase())) continue;
    if (exhausted[email]) continue;
    const acc = byEmail.get(email);
    const rec = tokens[email] || {};
    // Akun ranked tanpa password ledger tetap bisa dipakai kalau tokennya ada.
    if (!acc && !rec.accessToken) continue;
    const credit = Number(c.credit || 0);
    // Akun yang SUDAH TERUKUR dan kreditnya <= minCredit -> tandai habis, jangan dicoba.
    if (c.ranked && credit <= minCredit) { markPoolExhausted(dir, email, credit); continue; }
    let token = '';
    try { token = await tokenFor(dir, acc || { email: email }, tokens); }
    catch (e) { if (log) log('pool ' + email.slice(0, 4) + ' login gagal, dilewati'); continue; }
    // Akun tanpa token (pending-token) HARUS dilewati, bukan menggagalkan request.
    if (!token) {
      if (log) log('pool ' + email.slice(0, 4) + ' pending-token (tanpa token, tidak di-log ulang) -> dilewati');
      continue;
    }
    if (log) log('pakai akun pool ' + email.slice(0, 4) + '***@' + email.split('@')[1] + ' (kredit type2 ' + credit + ')');
    return { email, token, credit };
  }
  return null;
}

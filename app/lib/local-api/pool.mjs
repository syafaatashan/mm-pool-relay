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
async function tokenFor(dir, acc, tokens) {
  const rec = tokens[acc.email] || {};
  const exp = Number(rec.expiresAtMs || 0);
  if (rec.accessToken && exp - Date.now() > 5 * 60 * 1000) return rec.accessToken;
  if (rec.refreshToken) {
    try {
      const c = await refreshAccessToken(rec.refreshToken);
      tokens[acc.email] = { accessToken: c.accessToken, refreshToken: c.refreshToken, expiresAtMs: c.expiresAtMs, at: Date.now() };
      writePoolTokens(dir, tokens);
      return c.accessToken;
    } catch (e) { /* refresh gagal -> login ulang */ }
  }
  const r = await loginWithPassword(acc.email, acc.password);
  if (!r || !r.ok || !r.accessToken) throw new Error('login pool gagal: ' + String(r && r.msg).slice(0, 80));
  tokens[acc.email] = { accessToken: r.accessToken, refreshToken: r.refreshToken || '', expiresAtMs: r.expiresAtMs, at: Date.now() };
  writePoolTokens(dir, tokens);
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
  const candidates = ranking.length
    ? ranking
    : accounts.map((a) => ({ email: a.email, credit: 0 }));
  for (const c of candidates) {
    const email = String(c.email || '');
    if (!email) continue;
    if (skip.has(email.toLowerCase())) continue;
    if (exhausted[email]) continue;
    const acc = byEmail.get(email);
    if (!acc) continue;
    const credit = Number(c.credit || 0);
    if (credit > 0 && credit <= minCredit) { markPoolExhausted(dir, email, credit); continue; }
    let token = '';
    try { token = await tokenFor(dir, acc, tokens); }
    catch (e) { if (log) log('pool ' + email.slice(0, 4) + ' login gagal, dilewati'); continue; }
    if (log) log('pakai akun pool ' + email.slice(0, 4) + '***@' + email.split('@')[1] + ' (kredit type2 ' + credit + ')');
    return { email, token, credit };
  }
  return null;
}

// lib/local-api/fallback.mjs - Klasifikasi error + cooldown akun.
//
// Semantik ditiru dari accountFallback.js 9router (open-sse/services/accountFallback.js):
//   - error TEKS (kredit/quota/rate limit) -> akun bermasalah -> cooldown + rotasi
//   - status 401/402/403/404 -> cooldown panjang (2 menit)
//   - status 429 -> backoff eksponensial (2 dtk x 2^n, maks 5 menit, maks level 15)
//   - 4xx lain (400/406/...) -> REQUEST-SCOPED: kredensial sehat, jangan evict akun
//   - 5xx / error lain -> cooldown transien 30 detik tanpa rotasi akun
//
// State cooldown disimpan ke file supaya bertahan saat app/worker restart.
import fs from 'node:fs';
import path from 'node:path';

export const BACKOFF_CONFIG = { base: 2000, max: 5 * 60 * 1000, maxLevel: 15 };
export const TRANSIENT_COOLDOWN_MS = 30 * 1000;
export const COOLDOWN = { long: 2 * 60 * 1000, short: 5 * 1000 };

export const ERROR_RULES = [
  { text: 'no credentials', cooldownMs: COOLDOWN.long },
  { text: 'request not allowed', cooldownMs: COOLDOWN.short },
  { text: 'improperly formed request', cooldownMs: COOLDOWN.long },
  { text: 'insufficient credit', backoff: true },
  { text: 'credit balance is too low', backoff: true },
  { text: 'insufficient balance', backoff: true },
  { text: 'fewer than 1,000 credits', backoff: true },
  { text: 'credit_exhausted', backoff: true },
  { text: 'quota exceeded', backoff: true },
  { text: 'rate limit', backoff: true },
  { text: 'too many requests', backoff: true },
  { text: 'capacity', backoff: true },
  { text: 'overloaded', backoff: true },
  { status: 401, cooldownMs: COOLDOWN.long },
  { status: 402, cooldownMs: COOLDOWN.long },
  { status: 403, cooldownMs: COOLDOWN.long },
  { status: 404, cooldownMs: COOLDOWN.long },
  { status: 429, backoff: true },
];

export function getQuotaCooldown(backoffLevel = 0) {
  const level = Math.max(0, backoffLevel - 1);
  return Math.min(BACKOFF_CONFIG.base * Math.pow(2, level), BACKOFF_CONFIG.max);
}

export function checkFallbackError(status, errorText, backoffLevel = 0) {
  const lower = errorText ? String(errorText).toLowerCase() : '';
  for (const rule of ERROR_RULES) {
    if (rule.text && lower && lower.includes(rule.text)) {
      if (rule.backoff) {
        const newLevel = Math.min(backoffLevel + 1, BACKOFF_CONFIG.maxLevel);
        return { shouldFallback: true, cooldownMs: getQuotaCooldown(newLevel), newBackoffLevel: newLevel };
      }
      return { shouldFallback: true, cooldownMs: rule.cooldownMs };
    }
    if (rule.status && rule.status === status) {
      if (rule.backoff) {
        const newLevel = Math.min(backoffLevel + 1, BACKOFF_CONFIG.maxLevel);
        return { shouldFallback: true, cooldownMs: getQuotaCooldown(newLevel), newBackoffLevel: newLevel };
      }
      return { shouldFallback: true, cooldownMs: rule.cooldownMs };
    }
  }
  if (status >= 400 && status < 500 && status !== 401 && status !== 402 && status !== 403 && status !== 429) {
    return { shouldFallback: false, cooldownMs: 0, requestScoped: true };
  }
  return { shouldFallback: true, cooldownMs: TRANSIENT_COOLDOWN_MS };
}

export class AccountCooldowns {
  constructor(stateFile) {
    this.stateFile = stateFile;
    this.accounts = {};
    this.load();
  }
  load() {
    try {
      const raw = fs.readFileSync(this.stateFile, 'utf8');
      const j = JSON.parse(raw);
      this.accounts = (j && j.accounts) || {};
    } catch (e) { this.accounts = {}; }
  }
  save() {
    try {
      fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
      fs.writeFileSync(this.stateFile, JSON.stringify({ accounts: this.accounts }, null, 2), 'utf8');
    } catch (e) { /* abaikan */ }
  }
  key(accountKey) { return String(accountKey || 'active'); }
  entry(accountKey) { return this.accounts[this.key(accountKey)] || null; }
  backoffLevel(accountKey) { const e = this.entry(accountKey); return e ? Number(e.backoffLevel || 0) : 0; }
  isUnavailable(accountKey) {
    const e = this.entry(accountKey);
    return !!(e && e.cooldownUntil && e.cooldownUntil > Date.now());
  }
  cooldownUntil(accountKey) { const e = this.entry(accountKey); return e ? Number(e.cooldownUntil || 0) : 0; }
  clear(accountKey) {
    const k = this.key(accountKey);
    if (this.accounts[k]) { delete this.accounts[k]; this.save(); }
  }
  // Catat kegagalan: hitung cooldown dari level backoff akun ini.
  markFailure(accountKey, status, errorText) {
    const level = this.backoffLevel(accountKey);
    const r = checkFallbackError(status, errorText, level);
    if (!r.shouldFallback) return r;
    const k = this.key(accountKey);
    this.accounts[k] = {
      cooldownUntil: Date.now() + r.cooldownMs,
      backoffLevel: r.newBackoffLevel ?? level,
      lastError: { status, message: String(errorText || '').slice(0, 200), at: Date.now() },
    };
    this.save();
    return r;
  }
}

// m4-activator.mjs - Aktivasi M-Plan sisi server: verifikasi kuota, refresh token, pin otomatis.
//
// Tanggung jawab:
//  1) cek kuota M-Plan (coding_plan/remains) tiap akun kandidat
//  2) refresh OAuth token akun bila kedaluwarsa (biar M4 tidak mati tiap 12 jam)
//  3) pin otomatis akun dengan kuota paling besar ke state m4-accounts.json
//  4) rotasi otomatis saat kuota akun terpakai habis; status lewat /m4/status
//
// Semua yang dilakukan di sini READ-ONLY ke entitlement MiniMax - tidak mengubah langganan.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const ACCOUNT_BASE = 'https://account.minimax.io';
const PLATFORM_ORIGIN = 'https://platform.minimax.io';
const TOKEN_URL = ACCOUNT_BASE + '/oauth2/token';
const CLIENT_ID = 'mcode-public';
const SCOPE = 'agent.default';
const AUDIENCE = 'agent-backend';
const REMAINS_PATH = '/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop';

const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export function signHeaders(pathWithQuery, bodyText) {
  const ts = String(Math.floor(Date.now() / 1000));
  const ms = String(Date.now());
  return {
    'x-timestamp': ts,
    'x-signature': md5(ts + SALT + (bodyText || '')),
    'yy': md5(enc(pathWithQuery) + '_' + (bodyText || '') + '_' + md5(ms) + 'ooui'),
    unix: ms,
  };
}

export function createActivator(opts) {
  const { dir, log, mask, readPoolTokens, writePoolTokens } = opts;
  const STATE_FILE = path.join(dir, 'm4-accounts.json');
  let state = null;
  let lastVerify = 0;
  const VERIFY_MS = Number(process.env.POOL_RELAY_M4_VERIFY_MS || 15 * 60 * 1000);
  const TOKEN_SKEW = 120000;

  function readState() {
    try {
      const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (j && Array.isArray(j.accounts)) return j;
    } catch (e) {}
    return { accounts: [], pinned: null, updatedAt: 0 };
  }

  function writeState(s) {
    state = s;
    try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8'); } catch (e) {}
  }

  async function quotaOf(token) {
    try {
      const r = await fetch(PLATFORM_ORIGIN + REMAINS_PATH, {
        headers: Object.assign({ accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.17' }, signHeaders(REMAINS_PATH, '')),
        method: 'GET',
      });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      const br = (j && j.base_resp) || {};
      const code = Number(br.status_code || 0);
      const rem = j && j.data && Array.isArray(j.data.model_remains) ? j.data.model_remains : null;
      if (!rem || !rem.length) {
        return { active: false, hasQuota: false, code, msg: String(br.status_msg || ''), weeklyPct: null, intervalPct: null };
      }
      let weekly = null, interval = null, weeklyUnlimited = false, intervalUnlimited = false, modelName = '';
      for (const it of rem) {
        if (!it || typeof it !== 'object') continue;
        if (!modelName) modelName = String(it.model_name || '');
        const wp = it.current_weekly_remaining_percent;
        const ip = it.current_interval_remaining_percent;
        if (wp !== undefined && wp !== null) weekly = Number(wp);
        if (ip !== undefined && ip !== null) interval = Number(ip);
        if (it.current_weekly_status === 3) weeklyUnlimited = true;
        if (it.current_interval_status === 3) intervalUnlimited = true;
      }
      const unlimited = weeklyUnlimited || intervalUnlimited;
      const usable = unlimited || (weekly !== null && weekly > 0) || (weekly === null && interval !== null && interval > 0);
      return { active: !!usable, hasQuota: true, unlimited, weeklyPct: weekly, intervalPct: interval, modelName, code, msg: String(br.status_msg || '') };
    } catch (e) {
      return { active: false, hasQuota: false, error: String((e && e.message) || e).slice(0, 120) };
    }
  }

  async function refreshOAuth(email, refreshToken) {
    try {
      const body = new URLSearchParams({
        client_id: CLIENT_ID, grant_type: 'refresh_token', refresh_token: refreshToken,
        scope: SCOPE, audience: AUDIENCE,
      }).toString();
      const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.17' }, body });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      if (!j || !j.access_token) {
        return { ok: false, msg: String((j && (j.error_description || j.error)) || ('HTTP ' + r.status)).slice(0, 140) };
      }
      const pool = readPoolTokens() || {};
      const rec = pool[email] || {};
      rec.accessToken = j.access_token;
      rec.refreshToken = j.refresh_token || refreshToken;
      rec.expiresAtMs = Date.now() + Number(j.expires_in || 43200) * 1000;
      pool[email] = rec;
      writePoolTokens(pool);
      return { ok: true, token: j.access_token, expiresAtMs: rec.expiresAtMs };
    } catch (e) {
      return { ok: false, msg: String((e && e.message) || e).slice(0, 140) };
    }
  }

  async function freshToken(email) {
    const pool = readPoolTokens() || {};
    const rec = pool[email];
    if (!rec || !rec.accessToken) return null;
    const exp = Number(rec.expiresAtMs || 0);
    if (exp && exp - TOKEN_SKEW > Date.now()) return rec.accessToken;
    if (!rec.refreshToken) return null;
    const rr = await refreshOAuth(email, rec.refreshToken);
    if (rr.ok) { log('M4 token di-refresh: ' + mask(email)); return rr.token; }
    log('M4 refresh gagal untuk ' + mask(email) + ': ' + rr.msg);
    return null;
  }

  async function verify(candidates) {
    const st = readState();
    // Kandidat: akun terverifikasi + potongan pool yang dirotasi (cursor) supaya
    // semua akun pool tersisir bertahap, bukan hanya 12 pertama.
    const all = (candidates && candidates.length) ? candidates : st.accounts;
    const WIN = 12;
    const start = Number(st.cursor || 0) % Math.max(1, all.length);
    const list = [];
    for (let i = 0; i < Math.min(WIN, all.length); i++) list.push(all[(start + i) % all.length]);
    const cursor = all.length ? (start + WIN) % all.length : 0;
    const found = [];
    for (const email of list) {
      const tok = await freshToken(email);
      if (!tok) continue;
      const q = await quotaOf(tok);
      if (q.hasQuota) {
        found.push({ email, quota: q });
        log('M-Plan aktif: ' + mask(email) + ' weekly=' + q.weeklyPct + '% interval=' + q.intervalPct + '%' + (q.unlimited ? ' unlimited' : ''));
      }
    }
    found.sort((a, b) => (b.quota.weeklyPct || 0) - (a.quota.weeklyPct || 0));
    const pinned = found[0] || null;
    const accounts = found.map((f) => f.email);
    writeState({ accounts, pinned: pinned ? { email: pinned.email, quota: pinned.quota, checkedAt: Date.now() } : null, updatedAt: Date.now(), cursor });
    lastVerify = Date.now();
    return { accounts, pinned, cursor };
  }

  async function ensureFresh() {
    const st = readState();
    if (!st.pinned || !st.pinned.email) return null;
    const tok = await freshToken(st.pinned.email);
    if (!tok) {
      writeState({ accounts: st.accounts.filter((e) => e !== st.pinned.email), pinned: null, updatedAt: Date.now() });
      return null;
    }
    return { email: st.pinned.email, token: tok };
  }

  function markExhausted(email) {
    const st = readState();
    const accounts = st.accounts.filter((e) => e !== email);
    const pinned = st.pinned && st.pinned.email === email ? null : st.pinned;
    writeState({ accounts, pinned, updatedAt: Date.now() });
    log('M4 kuota habis untuk ' + mask(email) + ' -> dilepas dari daftar');
  }

  function status() {
    const st = state || readState();
    return {
      activated: !!(st.pinned && st.pinned.email),
      pinned: st.pinned ? { email: st.pinned.email, quota: st.pinned.quota, checkedAt: st.pinned.checkedAt } : null,
      accountsWithMPlan: (st.accounts || []).length,
      accounts: st.accounts || [],
      updatedAt: st.updatedAt || 0,
      lastVerifyAt: lastVerify || 0,
      verifyIntervalMs: VERIFY_MS,
    };
  }

  return { readState, writeState, quotaOf, refreshOAuth, freshToken, verify, ensureFresh, markExhausted, status, STATE_FILE };
}

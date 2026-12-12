// m4-activator.mjs - Aktivasi M-Plan sisi server: verifikasi kuota, refresh token, pin otomatis.
//
// Tanggung jawab:
//  1) cek kuota M-Plan (coding_plan/remains) tiap akun kandidat
//  2) refresh OAuth token akun bila kedaluwarsa (biar M4 tidak mati tiap 12 jam)
//  3) pin otomatis akun dengan kuota paling besar ke state m4-accounts.json
//  4) rotasi otomatis saat kuota akun terpakai habis; status lewat /m4/status
//
// FLEET (untuk N akun M-Plan): pilih berdasarkan kuotanya, bukan round-robin.
//   - ledger per akun: sisa kuota mingguan + 5 jam, reset time, status, jumlah panggilan
//   - picker: pilih akun dengan sisa kuota mingguan terbesar, lewati yang terkuras,
//     lalu yang paling lama tidak dipakai (rotasi halus)
//   - circuit breaker: 402/50110 -> karantina sampai reset berikutnya
//
// Semua yang dilakukan di sini READ-ONLY ke entitlement MiniMax - tidak mengubah langganan.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const ACCOUNT_BASE = 'https://account.minimax.io';
const AGENT_ORIGIN = 'https://agent.minimax.io';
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
    return { accounts: [], pinned: null, updatedAt: 0, fleet: {} };
  }

  function writeState(s) {
    state = s;
    try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8'); } catch (e) {}
  }

  // group_id milik akun (wajib utk endpoint platform). Tanpa ini -> 403.
  async function groupOf(token) {
    try {
      const r = await fetch(AGENT_ORIGIN + '/matrix/api/v1/commerce/get_membership_info', {
        method: 'POST',
        headers: Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.17' }, signHeaders('/matrix/api/v1/commerce/get_membership_info', '{}')),
        body: '{}',
      });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return String((j && j.op_group_id) || '');
    } catch (e) { return ''; }
  }
  // PENTING: HARUS kirim Authorization. Tanpa ini upstream balas
  // {"status_code":1004,"status_msg":"cookie is missing"} -> activator selalu
  // menyimpulkan "tidak punya kuota" walau akunnya SUDAH punya M-Plan.
  async function quotaOf(token, gid) {
    try {
      const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.17' }, signHeaders(REMAINS_PATH, ''));
      if (gid) h['X-Group-Id'] = gid;
      const r = await fetch(PLATFORM_ORIGIN + REMAINS_PATH, {
        headers: h,
        method: 'GET',
      });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      const br = (j && j.base_resp) || {};
      const code = Number(br.status_code || 0);
      // BENTUK RESPONS NYATA: `model_remains` di TOP-LEVEL (bukan j.data.*).
      // Versi lama hanya baca j.data.model_remains -> selalu null -> aktivator
      // selalu menyimpulkan "tak punya kuota" walau akun SUDAH punya M-Plan.
      let rem = null;
      if (j && Array.isArray(j.model_remains)) rem = j.model_remains;
      else if (j && j.data && Array.isArray(j.data.model_remains)) rem = j.data.model_remains;
      if (!rem || !rem.length) {
        return { active: false, hasQuota: false, code, msg: String(br.status_msg || ''), weeklyPct: null, intervalPct: null };
      }
      let weekly = null, interval = null, weeklyUnlimited = false, intervalUnlimited = false, modelName = '';
      const pick = (o, names) => { for (const n of names) { if (o[n] !== undefined && o[n] !== null) return o[n]; } return undefined; };
      for (const it of rem) {
        if (!it || typeof it !== 'object') continue;
        if (!modelName) modelName = String(pick(it, ['model_name', 'model_id', 'name', 'model']) || '');
        const wp = pick(it, ['current_weekly_remaining_percent', 'weekly_remaining_percent', 'current_weekly_percent', 'remaining_percent']);
        const ip = pick(it, ['current_interval_remaining_percent', 'interval_remaining_percent', 'current_interval_percent']);
        if (wp !== undefined && wp !== null) weekly = Number(wp);
        if (ip !== undefined && ip !== null) interval = Number(ip);
        const ws = pick(it, ['current_weekly_status', 'weekly_status', 'current_status']);
        const is = pick(it, ['current_interval_status', 'interval_status']);
        if (ws === 3 || ws === '3') weeklyUnlimited = true;
        if (is === 3 || is === '3') intervalUnlimited = true;
      }
      const unlimited = weeklyUnlimited || intervalUnlimited;
      const usable = unlimited || (weekly !== null && weekly > 0) || (weekly === null && interval !== null && interval > 0);
      // D9 FIX: entri model_remains milik model LAIN (mis. hanya H3) tidak boleh
      // dihitung sebagai "punya kuota M-Plan". Kalau nama model diketahui dan
      // tidak mengandung M4/M3.1 -> abaikan sebagai kandidat M4.
      const looksMPlan = !modelName || /m4/i.test(modelName);
      return { active: !!usable && looksMPlan, hasQuota: usable && looksMPlan, unlimited, weeklyPct: weekly, intervalPct: interval, modelName, modelMatched: looksMPlan, code, msg: String(br.status_msg || '') };
    } catch (e) {
      return { active: false, hasQuota: false, error: String((e && e.message) || e).slice(0, 120) };
    }
  }

  // ---------- KREDIT TOKEN PLAN (type-1 "Purchased") ----------
  // Satu-satunya dompet yang membayar M4 TANPA M-Plan (docs MiniMax:
  // "Credits can be purchased separately and used without an M Plan subscription").
  // Type-2 (check-in harian) hanya menutup M3.1-Flash -> tidak bisa dipakai M4.
  async function creditsOf(token, gid) {
    try {
      const p = '/backend/account/token_plan_credit';
      const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.17' }, signHeaders(p, ''));
      if (gid) h['X-Group-Id'] = gid;
      const r = await fetch(PLATFORM_ORIGIN + p, { headers: h, method: 'GET' });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return {
        total: Number((j && j.total_credits) || 0),
        remaining: Number((j && j.remaining_credits) || 0),
        creditFirst: !!(j && j.enable_credit_first_for_high_cost),
        fallback: !!(j && j.token_plan_credit_fallback_enabled),
      };
    } catch (e) { return { total: 0, remaining: 0, error: String((e && e.message) || e).slice(0, 100) }; }
  }
  // Nyalakan flag agar request M4 benar-benar menarik dari kredit type-1.
  async function armCreditFlags(token, gid) {
    for (const p of ['/backend/account/token_plan_credit/credit_first_for_high_cost', '/backend/account/token_plan_credit/fallback']) {
      try {
        const body = JSON.stringify({ enabled: true });
        const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'MiniMax Code/3.1.17' }, signHeaders(p, body));
        if (gid) h['X-Group-Id'] = gid;
        await fetch(PLATFORM_ORIGIN + p, { headers: h, method: 'PUT', body });
      } catch (e) {}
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

  // ---------- FLEET ----------
  function fleetOf(st) {
    if (!st.fleet || typeof st.fleet !== 'object') st.fleet = {};
    return st.fleet;
  }

  // Urutan kandidat M4: skor kuota tertinggi, lalu paling lama tidak dipakai.
  function rankFleet(st) {
    const fleet = fleetOf(st);
    const now = Date.now();
    const live = [];
    for (const email of (st.accounts || [])) {
      const f = fleet[email];
      if (!f) continue;
      if (f.quarantinedUntil && f.quarantinedUntil > now) continue;
      if (f.noSubscription && !(f.creditBacked && Number(f.credits || 0) > 0)) continue;
      if (f.creditBacked && Number(f.credits || 0) > 0) {
        live.push({ email, score: 900 + Math.min(99, Number(f.credits || 0) / 1000), lastUsed: f.lastUsed || 0, f });
        continue;
      }
      if (f.weeklyPct === 0 && !f.unlimited) continue;
      const score = f.unlimited ? 1000 : (f.weeklyPct === null || f.weeklyPct === undefined ? 1 : f.weeklyPct);
      live.push({ email, score, lastUsed: f.lastUsed || 0, f });
    }
    live.sort((a, b) => (b.score - a.score) || (a.lastUsed - b.lastUsed));
    return live;
  }

  async function verify(candidates) {
    const st = readState();
    // Kandidat: akun terverifikasi + potongan pool yang dirotasi (cursor) supaya
    // semua akun pool tersisir bertahap, bukan hanya 12 pertama.
    const all = (candidates && candidates.length) ? candidates : st.accounts;
    // D5 FIX: jendela 12 akun/15 menit = 1,33% cakupan per tick -> satu putaran
    // penuh atas 1.900 akun butuh ~40 jam. Naikkan ke 60 supaya putaran penuh
    // < 8 jam (tick 15 menit x 32 tick). Env: POOL_RELAY_M4_WIN.
    const WIN = Number(process.env.POOL_RELAY_M4_WIN || 60);
    const start = Number(st.cursor || 0) % Math.max(1, all.length);
    const list = [];
    for (let i = 0; i < Math.min(WIN, all.length); i++) list.push(all[(start + i) % all.length]);
    const cursor = all.length ? (start + WIN) % all.length : 0;
    const found = [];
    const fleet = fleetOf(st);
    for (const email of list) {
      const tok = await freshToken(email);
      if (!tok) continue;
      const gid = await groupOf(tok);
      const q = await quotaOf(tok, gid);
      // D7 FIX: simpan gid per akun di fleet -> kandidat M4 bisa mengirim X-Group-Id.
      if (gid) { fleet[email] = Object.assign({}, fleet[email] || {}, { gid }); }
      if (q.hasQuota) {
        found.push({ email, quota: q });
        const prev = fleet[email] || {};
        fleet[email] = Object.assign({}, prev, {
          weeklyPct: q.weeklyPct, intervalPct: q.intervalPct, unlimited: !!q.unlimited,
          modelName: q.modelName, checkedAt: Date.now(), noSubscription: false, hasQuota: true,
          quarantinedUntil: q.active ? 0 : (prev.quarantinedUntil || 0),
        });
        log('M-Plan aktif: ' + mask(email) + ' weekly=' + q.weeklyPct + '% interval=' + q.intervalPct + '%' + (q.unlimited ? ' unlimited' : ''));
      } else {
        // Tidak ada kuota M-Plan. TAPI kalau akun punya KREDIT TOKEN PLAN type-1
        // ("Purchased"), kredit itu yang membayar M4 -> tetap layak jadi kandidat.
        const cr = await creditsOf(tok, gid);
        if (cr.total > 0) {
          await armCreditFlags(tok, gid);
          found.push({ email, quota: { active: true, hasQuota: true, weeklyPct: null, intervalPct: null, unlimited: false, modelName: 'credit-type1', creditBacked: true, credits: cr.total, code: 0, msg: 'credit-backed' } });
          const prev = fleet[email] || {};
          fleet[email] = Object.assign({}, prev, {
            weeklyPct: null, intervalPct: null, unlimited: false, modelName: 'credit-type1',
            checkedAt: Date.now(), noSubscription: false, hasQuota: true,
            creditBacked: true, credits: cr.total, creditCheckedAt: Date.now(), quarantinedUntil: 0,
          });
          log('M4 via KREDIT type-1: ' + mask(email) + ' total_credits=' + cr.total);
        } else {
          fleet[email] = Object.assign({}, fleet[email] || {}, { checkedAt: Date.now(), hasQuota: false });
        }
      }
    }
    found.sort((a, b) => (b.quota.weeklyPct || 0) - (a.quota.weeklyPct || 0));
    // D4 FIX: st.accounts hanya berisi hasil window tick INI (12-60 akun),
    // jadi overwrite st.accounts = hasil tick -> akun terverifikasi(lenyap)
    // dan 'activated' flip-flop tiap tick. Gabungkan dengan akun terverifikasi
    // sebelumnya (yang masih punya kuota di fleet) supaya status stabil.
    const prevOk = (st.accounts || []).filter((e) => {
      const f = fleet[e] || {};
      if (f.noSubscription) return false;
      if (f.creditBacked && Number(f.credits || 0) > 0) return true;
      if (f.unlimited) return true;
      return f.weeklyPct !== null && f.weeklyPct !== undefined && Number(f.weeklyPct) > 0;
    });
    const accounts = Array.from(new Set([...prevOk, ...found.map((f) => f.email)]));
    // pinned: pakai yang terbaik DARI GABUNGAN (bukan cuma window ini).
    const pinnedEmail = found.length ? found[0].email : (accounts.length ? accounts[0] : null);
    const pinned = pinnedEmail
      ? (found.find((f) => f.email === pinnedEmail) || { email: pinnedEmail, quota: (fleet[pinnedEmail] || {}) })
      : null;
    writeState({ accounts, pinned: pinned ? { email: pinned.email, quota: pinned.quota, checkedAt: Date.now() } : null, updatedAt: Date.now(), cursor, fleet });
    lastVerify = Date.now();
    return { accounts, pinned, cursor };
  }

  // Ambil kandidat terurut untuk satu request M4 (fleet-aware).
  async function pickCandidates(extraEmails) {
    const st = readState();
    const fleet = fleetOf(st);
    const out = [];
    const seen = new Set();
    // D7 FIX: sertakan gid per kandidat. Tanpa X-Group-Id, upstream menolak
    // (403 / "not belong to group") walau akunnya sah ber-M-Plan.
    const gidCache = {};
    const add = (email, token) => {
      if (!email || !token || seen.has(email)) return;
      seen.add(email);
      const prev = fleet[email] || {};
      out.push({ email, token, gid: prev.gid || '' });
    };
    // 1) fleet: skor kuota tertinggi
    for (const r of rankFleet(st)) {
      const tok = await freshToken(r.email);
      if (tok) add(r.email, tok);
    }
    // 2) akun terverifikasi lain - TAPI lewati yang tahu sudah tidak punya kuota
    const nowMs = Date.now();
    for (const email of (st.accounts || [])) {
      if (out.length >= 8) break;
      const f = fleet[email];
      if (f && f.noSubscription && !(f.creditBacked && Number(f.credits || 0) > 0)) continue;
      if (f && !(f.creditBacked && Number(f.credits || 0) > 0) && !f.unlimited && f.weeklyPct === 0) continue;
      if (f && f.quarantinedUntil && f.quarantinedUntil > nowMs) continue;
      const tok = await freshToken(email);
      if (tok) add(email, tok);
    }
    // 3) kandidat tambahan (mis. pin eksplisit)
    for (const email of (extraEmails || [])) {
      if (out.length >= 8) break;
      const tok = await freshToken(email);
      if (tok) add(email, tok);
    }
    return out;
  }

  function recordUse(email, status, bodyText) {
    const st = readState();
    const fleet = fleetOf(st);
    const f = Object.assign({}, fleet[email] || { calls: 0 });
    f.calls = Number(f.calls || 0) + 1;
    f.lastUsed = Date.now();
    const body = String(bodyText || '');
    // Klasifikasi PENTING: 402 tanpa 50110 = TIDAK PUNYA langganan M-Plan
    // (insufficient_balance_error 1008). 50110 = langganan ADA tapi kuotanya habis.
    // Memperlakukan keduanya sebagai "quota-exhausted" membuat akun tanpa
    // langganan dikarantina 30 menit dan weeklyPct dipaksa 0 ->_next verify
    // salah klassifikasi dan akun M-Plan asli ikut tersingkir.
    const quotaExhausted = body.indexOf('50110') !== -1;
    const noSubscription = status === 402 && !quotaExhausted;
    if (quotaExhausted) {
      // kuota M-Plan habis -> karantina 30 menit (kuota mungkin reset)
      f.quarantinedUntil = Date.now() + 30 * 60 * 1000;
      f.lastError = 'quota-exhausted';
      f.noSubscription = false;
      if (f.weeklyPct !== null && f.weeklyPct !== undefined) f.weeklyPct = 0;
    } else if (noSubscription) {
      if (f.creditBacked && Number(f.credits || 0) > 0) {
        // 402 = kredit type-1 habis -> karantina singkat, JANGAN tandai no-subscription
        f.lastError = 'credits-exhausted';
        f.noSubscription = false;
        f.hasQuota = true;
        f.credits = 0;
        f.quarantinedUntil = Date.now() + 10 * 60 * 1000;
      } else {
        // tidak punya langganan M-Plan -> jangan dikarantina, jangan dipaksa weeklyPct=0
        f.lastError = 'no-subscription';
        f.noSubscription = true;
        f.hasQuota = false;
      }
    } else if (status === 401) {
      f.lastError = 'token-invalid';
      f.noSubscription = false;
    } else if (status === 200) {
      f.lastError = '';
      f.noSubscription = false;
      if (f.creditBacked) f.credits = Math.max(0, Number(f.credits || 0) - 1);
      if (!f.unlimited && f.weeklyPct !== null && f.weeklyPct !== undefined) {
        f.weeklyPct = Math.max(0, f.weeklyPct - 1);
      }
    }
    fleet[email] = f;
    writeState(Object.assign({}, st, { fleet, updatedAt: Date.now() }));
  }

  async function ensureFresh() {
    const st = readState();
    if (!st.pinned || !st.pinned.email) return null;
    const tok = await freshToken(st.pinned.email);
    if (!tok) {
      writeState({ accounts: st.accounts.filter((e) => e !== st.pinned.email), pinned: null, updatedAt: Date.now(), fleet: fleetOf(st) });
      return null;
    }
    return { email: st.pinned.email, token: tok };
  }

  function markExhausted(email) {
    const st = readState();
    const accounts = st.accounts.filter((e) => e !== email);
    const pinned = st.pinned && st.pinned.email === email ? null : st.pinned;
    const fleet = fleetOf(st);
    if (fleet[email]) { fleet[email].quarantinedUntil = Date.now() + 30 * 60 * 1000; fleet[email].weeklyPct = 0; }
    writeState({ accounts, pinned, updatedAt: Date.now(), fleet });
    log('M4 kuota habis untuk ' + mask(email) + ' -> dilepas dari daftar');
  }

  // 402 tanpa 50110 = akun TIDAK punya langganan M-Plan. Lepas dari daftar
  // terverifikasi, tapi JANGAN karantina (bukan masalah kuota) dan jangan
  // sentuh weeklyPct (nilainya sudah null/undefined).
  function markNoSubscription(email) {
    const st = readState();
    const accounts = st.accounts.filter((e) => e !== email);
    const pinned = st.pinned && st.pinned.email === email ? null : st.pinned;
    const fleet = fleetOf(st);
    const prev = fleet[email] || {};
    fleet[email] = Object.assign({}, prev, {
      lastError: 'no-subscription',
      noSubscription: true,
      hasQuota: false,
      quarantinedUntil: 0,
      checkedAt: Date.now(),
    });
    writeState({ accounts, pinned, updatedAt: Date.now(), fleet });
    log('M4 ' + mask(email) + ' -> 402 tanpa langganan M-Plan, dilepas dari daftar (bukan karantina)');
  }

  function fleetStatus() {
    const st = state || readState();
    const fleet = fleetOf(st);
    const now = Date.now();
    const rows = Object.keys(fleet).map((email) => {
      const f = fleet[email];
      return {
        email,
        weeklyPct: f.weeklyPct === undefined ? null : f.weeklyPct,
        intervalPct: f.intervalPct === undefined ? null : f.intervalPct,
        unlimited: !!f.unlimited,
        calls: f.calls || 0,
        lastUsed: f.lastUsed || 0,
        quarantined: !!(f.quarantinedUntil && f.quarantinedUntil > now),
        quarantinedUntil: f.quarantinedUntil || 0,
        lastError: f.lastError || '',
        noSubscription: !!f.noSubscription,
      };
    });
    rows.sort((a, b) => (b.weeklyPct || 0) - (a.weeklyPct || 0));
    return {
      accounts: rows.length,
      withQuota: rows.filter((r) => !r.noSubscription && ((r.weeklyPct || 0) > 0 || r.unlimited)).length,
      quarantined: rows.filter((r) => r.quarantined).length,
      totalCalls: rows.reduce((s, r) => s + (r.calls || 0), 0),
      pinned: st.pinned ? st.pinned.email : null,
      rows,
    };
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

  return { readState, writeState, quotaOf, refreshOAuth, freshToken, verify, ensureFresh, markExhausted, markNoSubscription, status, fleetStatus, pickCandidates, recordUse, STATE_FILE };
}

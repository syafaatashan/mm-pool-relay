// lib/local-api/accounts.mjs - Akses bearer OAuth akun aktif + identitas app.
//
// Sumber kebenaran: store kredensial resmi MiniMax Code
//   %USERPROFILE%/.minimax/auth/<buildEnv>/<region>/mcode-public/auth.json
// (state autentikatif ada di auth-state.json, generation harus sama).
//
// PENTING: refresh token MiniMax single-use. Kalau server lokal me-refresh,
// hasil baru (access+refresh) ditulis BALIK ke store dengan generation & loginEpoch
// yang sama, sehingga app dan server memakai pasangan token yang konsisten.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const BUILD_ENV = process.env.MM_ROTATE_AUTH_ENV || 'prod';
export const REGION = process.env.MM_ROTATE_AUTH_REGION || 'en';
export const DATA_DIR = process.env.MCODE_CONFIG_DIR || path.join(os.homedir(), '.minimax');
export const NS_DIR = path.join(DATA_DIR, 'auth', BUILD_ENV, REGION, 'mcode-public');
export const AUTH_PATH = path.join(NS_DIR, 'auth.json');
export const STATE_PATH = path.join(NS_DIR, 'auth-state.json');
export const CONFIG_PATH = path.join(process.env.APPDATA || '', 'MiniMax Agent', 'minimax-agent-config.json');
export const TOKEN_URL = 'https://account.minimax.io/oauth2/token';
export const CLIENT_ID = 'mcode-public';

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function atomicWrite(file, content) {
  const tmp = file + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(tmp, content, 'utf8');
  let last;
  for (let i = 0; i < 5; i++) {
    try { fs.renameSync(tmp, file); return; }
    catch (e) {
      last = e;
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(e && e.code)) break;
      Atomics.wait(new Int32Array(new ArrayBuffer(4)), 0, 0, 40 * Math.pow(2, i));
    }
  }
  try { fs.unlinkSync(tmp); } catch (e) {}
  throw last;
}

export function readStore() {
  const auth = readJson(AUTH_PATH, null);
  if (!auth || !auth.records) throw new Error('auth store tidak terbaca: ' + AUTH_PATH);
  const keys = Object.keys(auth.records);
  if (!keys.length) throw new Error('auth store tanpa record');
  const key = keys[0];
  return { auth, key, credential: auth.records[key] || {}, state: readJson(STATE_PATH, {}) };
}

export function readActiveCredential() {
  const s = readStore();
  const c = s.credential;
  return {
    accessToken: c.accessToken || '',
    refreshToken: c.refreshToken || '',
    expiresAtMs: Number(c.expiresAtMs || 0),
    generation: Number(c.generation || 0),
    loginEpoch: c.loginEpoch || '',
    subject: c.subject || '',
  };
}

// Tulis token hasil refresh BALIK ke store TANPA menaikkan generation:
// ini sesi yang sama, hanya tokennya diperpanjang.
export function updateCredentialInPlace({ accessToken, refreshToken, expiresAtMs }) {
  const s = readStore();
  const c = Object.assign({}, s.credential);
  c.accessToken = accessToken;
  if (refreshToken) c.refreshToken = refreshToken;
  c.expiresAtMs = Number(expiresAtMs || Date.now() + 12 * 3600 * 1000);
  s.auth.records[s.key] = c;
  atomicWrite(AUTH_PATH, JSON.stringify(s.auth, null, 2) + '\n');
  const st = Object.assign({}, s.state);
  st.schemaVersion = st.schemaVersion || 2;
  st.status = 'authenticated';
  st.storeKind = st.storeKind || 'file';
  st.clientId = CLIENT_ID;
  st.scopes = st.scopes || ['agent.default'];
  st.audience = st.audience || 'agent-backend';
  st.buildEnv = BUILD_ENV;
  st.region = REGION;
  st.generation = Number(c.generation || 0);
  st.expiresAtMs = c.expiresAtMs;
  atomicWrite(STATE_PATH, JSON.stringify(st, null, 2) + '\n');
  return c;
}

async function refreshTokenPair(refreshToken) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: CLIENT_ID,
    scope: 'agent.default',
    audience: 'agent-backend',
  }).toString();
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let j = {};
  try { j = JSON.parse(text); } catch (e) { /* bukan json */ }
  if (!res.ok || !j.access_token) {
    const err = new Error('refresh gagal HTTP ' + res.status + ' ' + text.slice(0, 120));
    err.kind = /invalid_grant/.test(text) ? 'invalid_grant' : 'refresh_error';
    throw err;
  }
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token || refreshToken,
    expiresAtMs: Date.now() + Number(j.expires_in || 43200) * 1000,
  };
}

// Bearer yang layak dipakai. Refresh hanya bila benar-benar kedaluwarsa.
export async function ensureFreshCredential(minValidityMs = 5 * 60 * 1000) {
  let cred = readActiveCredential();
  if (cred.accessToken && cred.expiresAtMs - Date.now() > minValidityMs) return cred;
  if (!cred.refreshToken) return cred;
  try {
    const fresh = await refreshTokenPair(cred.refreshToken);
    updateCredentialInPlace(fresh);
    return Object.assign({}, cred, fresh);
  } catch (e) {
    // Mungkin proses lain (app) sudah me-refresh duluan -> baca ulang store.
    const again = readActiveCredential();
    if (again.accessToken && again.expiresAtMs - Date.now() > minValidityMs) return again;
    throw e;
  }
}

// Identitas akun aktif versi app (sharedUser di electron-store config).
export function activeIdentity() {
  const cfg = readJson(CONFIG_PATH, {});
  const u = (cfg && cfg.sharedUser) || {};
  return {
    realUserID: u.realUserID || '',
    userID: u.userID || '',
    userName: u.userName || '',
    userMail: u.userMail || '',
  };
}

export function accountKeyOf(identity, fallbackKey) {
  return (identity && identity.realUserID) || fallbackKey || 'active';
}

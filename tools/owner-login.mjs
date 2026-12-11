// tools/owner-login.mjs - Login akun OWNER relay (kiflyr@gmail.com) secara resmi.
//
// MENGAPA INI PERLU ADA:
//   Relay butuh kredensial SENDIRI untuk akun owner supaya akun itu jadi
//   AKUN UTAMA relay (identitas UI + pemilik sesi utama). Kredensial relay
//   TIDAK boleh diambil dari app desktop owner: refresh token MiniMax itu
//   single-use, jadi kalau relay memakainya, sesi app desktop ikut rusak.
//
// ALUR (tanpa password masuk ke chat/log/repo):
//   1) skrip meminta device code ke MiniMax (OAuth device flow, TANPA password)
//   2) skrip menampilkan URL + kode; owner membuka di browser, login sebagai
//      akun owner, lalu menyetujui di halaman resmi MiniMax
//   3) skrip menukar device code -> access+refresh token, lalu mengirimnya ke
//      relay lewat POST /owner/credential (butuh API key pool)
//   4) relay menyimpannya di store kredensialnya sendiri (/app/state/owner-cred.json)
//      danriting balik ke sana saat token di-refresh.
//
// TOKEN TIDAK PERNAH DICETAK. Yang dicetak hanya status dan kode perangkat.
//
// JALAN:
//   node tools/owner-login.mjs
// OPSIONAL:
//   POOL_RELAY_URL=https://relay.ashan.my.id node tools/owner-login.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RELAY = process.env.POOL_RELAY_URL || 'https://relay.ashan.my.id';
const KEY_FILE = process.env.POOL_RELAY_KEY_FILE || path.join(HERE, '..', 'secrets', 'api-key.txt');
const CLIENT_ID = 'mcode-public';
const BASE = 'https://account.minimax.io';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';

const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function readKey() {
  try {
    const k = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[A-Za-z0-9_-]{16,}$/.test(k)) return k;
  } catch (e) { }
  return '';
}

// Token admin endpoint kendali (keputusan Bunny 2026-12-11 20:57).
// /owner/credential dikunci token admin; nilainya tidak pernah dicetak.
// Sumber: env POOL_RELAY_ADMIN_TOKEN atau secrets/admin-token.txt.
function readAdminToken() {
  const fromEnv = String(process.env.POOL_RELAY_ADMIN_TOKEN || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const p = path.join(HERE, '..', 'secrets', 'admin-token.txt');
    const t = fs.readFileSync(p, 'utf8').trim();
    if (/^[A-Za-z0-9_-]{16,}$/.test(t)) return t;
  } catch (e) { }
  return '';
}

async function main() {
  const key = readKey();
  if (!key) {
    console.error('[x] API key pool tidak ditemukan di: ' + KEY_FILE);
    console.error('    Buat dulu secrets/api-key.txt (isi: 32 byte hex).');
    process.exit(2);
  }
  const crypto = await import('node:crypto');
  const verifier = b64u(crypto.randomBytes(64));
  const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());

  console.log('== minta device code ke MiniMax ==');
  const dcRes = await fetch(BASE + '/oauth2/device/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: new URLSearchParams({
      client_id: CLIENT_ID, scope: 'agent.default', audience: 'agent-backend',
      code_challenge: challenge, code_challenge_method: 'S256'
    }).toString(),
    signal: AbortSignal.timeout(25000),
  });
  const dc = await dcRes.json().catch(() => null);
  if (!dc || !dc.device_code) {
    console.error('[x] device code gagal: HTTP ' + dcRes.status);
    process.exit(1);
  }
  const url = dc.verification_uri_complete || (dc.verification_uri + '?user_code=' + encodeURIComponent(dc.user_code));
  console.log('');
  console.log('  BUKA DI BROWSER : ' + url);
  console.log('  KODE           : ' + dc.user_code);
  console.log('  LOGIN SEBAGAI  : akun owner relay (kiflyr@gmail.com)');
  console.log('  Setelah disetujui, skrip ini lanjut otomatis.');
  console.log('');

  const deadline = Date.now() + Number(dc.expires_in || 300) * 1000;
  let token = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, Number(dc.interval || 3) * 1000));
    const tkRes = await fetch(BASE + '/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'user-agent': UA },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: dc.device_code, client_id: CLIENT_ID, code_verifier: verifier
      }).toString(),
      signal: AbortSignal.timeout(25000),
    });
    const tk = await tkRes.json().catch(() => null);
    if (tk && tk.access_token) { token = tk; break; }
  }
  if (!token) {
    console.error('[x] device code kedaluwarsa / belum disetujui.');
    process.exit(1);
  }
  console.log('[ok] token diterima (tidak dicetak).');

  console.log('== pasang ke relay ==');
  const admin = readAdminToken();
  if (!admin) {
    console.error('[x] token admin tidak ditemukan (env POOL_RELAY_ADMIN_TOKEN atau secrets/admin-token.txt).');
    console.error('    Endpoint /owner/credential dikunci token admin sejak 2026-12-11.');
    process.exit(2);
  }
  const res = await fetch(RELAY + '/owner/credential', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'x-relay-admin': admin },
    body: JSON.stringify({
      email: 'kiflyr@gmail.com',
      accessToken: token.access_token,
      refreshToken: token.refresh_token || '',
      expiresAtMs: Date.now() + Number(token.expires_in || 43200) * 1000
    }),
    signal: AbortSignal.timeout(30000),
  });
  const out = await res.json().catch(() => ({}));
  console.log('[relay] HTTP ' + res.status + ' -> ' + JSON.stringify(out));

  const st = await fetch(RELAY + '/owner/status', { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(30000) });
  const sto = await st.json().catch(() => ({}));
  console.log('[relay] owner/status HTTP ' + st.status + ' -> ' + JSON.stringify(sto));
  if (res.status === 200) console.log('[ok] akun owner terpasang sebagai akun utama relay.');
}
main().catch((e) => { console.error('[x] ' + String((e && e.message) || e)); process.exit(1); });

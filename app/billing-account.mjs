// billing-account.mjs - pilih akun BILLING (type-1 + sk-cp) TERPISAH dari akun yang sedang login.
// Self-contained: refresh token sendiri via OAuth MiniMax bila accessToken kedaluwarsa.
import crypto from 'node:crypto';

const OAUTH = 'https://account.minimax.io/oauth2/token';
const UA = 'MiniMax Code/3.1.77';
let deps = { DIR: '.', rules: null, m4Seed: null };

export function configureBilling(d) { deps = Object.assign({}, deps, d || {}); }

async function refreshTok(rec) {
  if (!rec || !rec.refreshToken) return null;
  try {
    const form = new URLSearchParams({
      client_id: 'mcode-public', grant_type: 'refresh_token', refresh_token: rec.refreshToken,
      scope: 'agent.default', audience: 'agent-backend'
    }).toString();
    const r = await fetch(OAUTH, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: form, signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => null);
    if (j && j.access_token) {
      rec.accessToken = j.access_token;
      rec.refreshToken = j.refresh_token || rec.refreshToken;
      rec.expiresAtMs = Date.now() + Number(j.expires_in || 43200) * 1000;
      return j.access_token;
    }
  } catch (e) {}
  return null;
}

export async function apiModeAccount() {
  if (!deps.rules || !deps.m4Seed) return null;
  let email = null;
  try { const r = deps.rules.get(); email = (r && r.apiMode && r.apiMode.account) || null; } catch (e) {}
  let pool = {};
  try { pool = deps.readPoolTokens ? deps.readPoolTokens() : {}; } catch (e) { pool = {}; }
  let seedEmail = null;
  try { const s = await deps.m4Seed(); seedEmail = s && s.email ? String(s.email) : null; } catch (e) {}
  const pick = async (em) => {
    const rec = pool[em];
    if (!rec || !rec.accessToken) return null;
    let tok = rec.accessToken;
    if (!rec.expiresAtMs || rec.expiresAtMs - 60000 < Date.now()) {
      const rr = await refreshTok(rec);
      if (rr) tok = rr;
    }
    return { email: em, accessToken: tok, gid: rec.gid || null, expiresAtMs: rec.expiresAtMs };
  };
  if (email && pool[email]) return pick(email);
  const emails = Object.keys(pool).filter((e) => e !== seedEmail && pool[e] && pool[e].accessToken);
  for (const em of emails) { const p2 = await pick(em); if (p2) return p2; }
  return null;
}
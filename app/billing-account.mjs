// billing-account.mjs - pilih akun BILLING (type-1 + sk-cp) yang TERPISAH dari akun login.
// Dipakai relay untuk pendekatan MiniMax API: satu akun memegang kredit -> kredit terkumpul,
// identitas upstream tetap -> conversation/session ID tidak berganti karena rotasi akun.
let deps = { DIR: '.', rules: null, m4Seed: null, refreshEntitled: null };

export function configureBilling(d) { deps = Object.assign({}, deps, d || {}); }

export async function apiModeAccount() {
  if (!deps.rules || !deps.m4Seed) return null;
  let email = null;
  try { const r = deps.rules.get(); email = (r && r.apiMode && r.apiMode.account) || null; } catch (e) {}
  let pool = {};
  try { pool = deps.poolMod ? deps.poolMod.readPoolTokens(deps.DIR) : (deps.readPoolTokens ? deps.readPoolTokens(deps.DIR) : {}); } catch (e) { pool = {}; }
  let seedEmail = null;
  try { const s = await deps.m4Seed(); seedEmail = s && s.email ? String(s.email) : null; } catch (e) {}
  const pick = async (em) => {
    const rec = pool[em];
    if (!rec || !rec.accessToken) return null;
    let tok = rec.accessToken;
    if (!rec.expiresAtMs || rec.expriesAtMs - 60000 < Date.now()) {
      try { const rr = deps.refreshEntitled ? await deps.refreshEntitled(rec) : null; if (rr) tok = rr; } catch (e) {}
    }
    return { email: em, accessToken: tok, gid: rec.gid || null, expiresAtMs: rec.expiresAtMs };
  };
  if (email && pool[email]) return pick(email);
  let rank = [];
  try { rank = deps.poolMod ? deps.poolMod.readPoolRanking(deps.DIR) : []; } catch (e) { rank = []; }
  const cands = rank.filter((a) => a && a.email && a.email !== seedEmail && pool[a.email]);
  cands.sort((a, b) => Number(b.credit || 0) - Number(a.credit || 0));
  for (const c of cands) { const p2 = await pick(c.email); if (p2) return p2; }
  const anyEmail = Object.keys(pool).find((e) => e !== seedEmail && pool[e] && pool[e].accessToken);
  if (anyEmail) return pick(anyEmail);
  return null;
}
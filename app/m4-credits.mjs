// m4-credits.mjs - Layanan backend konversi kredit type-2 (Free/Check-in) -> type-1 (Purchased).
//
// Fakta platform (hasil probe 2026-12-04):
//   - MiniMax TIDAK punya endpoint konversi type-2 -> type-1 (45 kombinasi, 3 host, semua 404).
//   - type-2 (check-in 400/hari) hanya membayar M3.1-Flash; M4 menuntut type-1 atau M-Plan.
//   - type-1 lahir dari: pembelian paket kredit, gift card, kode promo, atau saldo akun
//     (use_balance=true => checkout $0 tanpa bayar).
//
// Modul ini karena itu:
//   1) menyimpan LEDGER per akun: type1 / type2 / cash / voucher / credit
//   2) mencoba endpoint konversi resmi MiniMax otomatis (kalau suatu saat diaktifkan)
//   3) bila akun punya saldo (cash/voucher/credit) >= harga paket => membuat order
//      token_credit dengan use_balance=true => type-1 masuk TANPA pembayaran
//   4) mengembalikan daftar akun yang berubah -> relay memverifikasi ulang & mengaktifkan M4
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';
const AGENT = 'https://agent.minimax.io';
const PLATFORM = 'https://platform.minimax.io';
const CREDIT_PACK = { combo_id: 330002, combo_type: 102001, quantity: 1, purchase_channel: 3, biz_line: 2, cycle_type: 1 };
const PRICE = 5;

const md5 = (s) => crypto.createHash('md5').update(String(s), 'utf8').digest('hex');
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function sign(pq, b) {
  const ts = String(Math.floor(Date.now() / 1000)), ms = String(Date.now());
  const h = { 'x-timestamp': ts, 'x-signature': md5(ts + SALT + (b || '')), unix: ms };
  h['yy'] = md5(enc(pq) + '_' + (b || '') + '_' + md5(ms) + 'ooui');
  return h;
}

export function createCreditService(opts) {
  const o = opts || {};
  const dir = o.dir || process.cwd();
  const log = o.log || (() => {});
  const mask = o.mask || ((s) => String(s));
  const readPoolTokens = o.readPoolTokens || (() => ({}));
  const writePoolTokens = o.writePoolTokens || null;
  // Pemulihan token: kalau refresh_token gagal (single-use / invalid_grant),
  // panggil login ulang dengan email+password lewat callback ini.
  const loginAccount = typeof o.loginAccount === 'function' ? o.loginAccount : null;
  const LEDGER = path.join(dir, 'm4-credits.json');

  // Target konversi resmi MiniMax. Per 2026-12-04 semuanya 404; daftar ini
  // disimpan supaya saat MiniMax mengaktifkannya, konversi jalan otomatis.
  const CONVERT_TARGETS = [
    { path: '/backend/account/credit/convert_to_token_plan', bodies: [{ amount: 400 }, { amount: 400, credit_type: 2 }, { credit_amount: 400 }] },
    { path: '/backend/account/token_plan_credit/convert', bodies: [{ amount: 400 }] },
    { path: '/backend/account/credit/convert_to_token_credit', bodies: [{ amount: 400 }] },
    { path: '/backend/account/credit/convert', bodies: [{ amount: 400 }] },
    { path: '/backend/account/op_credit/convert_to_token_plan', bodies: [{ amount: 400 }] },
  ];

  function readLedger() {
    try { const j = JSON.parse(fs.readFileSync(LEDGER, 'utf8')); return (j && j.accounts) ? j : { accounts: {}, cursor: 0, attempts: [] }; }
    catch (e) { return { accounts: {}, cursor: 0, attempts: [] }; }
  }
  function writeLedger(j) {
    try { fs.writeFileSync(LEDGER, JSON.stringify(j, null, 2), 'utf8'); } catch (e) {}
  }

  async function hit(origin, method, p, body, token, gid) {
    const text = method === 'GET' ? '' : (body ? JSON.stringify(body) : '');
    const h = Object.assign({ Authorization: 'Bearer ' + token, accept: 'application/json', 'user-agent': 'MiniMax Code/3.1.77' }, sign(p, text));
    if (gid) h['X-Group-Id'] = gid;
    if (text) h['content-type'] = 'application/json';
    try { const r = await fetch(origin + p, { method, headers: h, body: text || undefined }); return { status: r.status, txt: await r.text() }; } catch (e) { return { status: 0, txt: 'ERR ' + e.message }; }
  }
  const J = (t) => { try { return JSON.parse(t); } catch (e) { return null; } };

  // Token OAuth pool berumur 12 jam -> refresh otomatis (sama seperti aktivator).
  async function freshToken(email) {
    const pool = readPoolTokens() || {};
    const rec = pool[email] || {};
    const exp = Number(rec.expiresAtMs || 0);
    if (rec.accessToken && (!exp || exp - 60000 > Date.now())) return rec.accessToken;
    if (rec.refreshToken) try {
      const form = new URLSearchParams({ client_id: 'mcode-public', grant_type: 'refresh_token', refresh_token: rec.refreshToken, scope: 'agent.default', audience: 'agent-backend' }).toString();
      const r = await fetch('https://account.minimax.io/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'MiniMax Code/3.1.77' }, body: form });
      const j = await r.json().catch(() => null);
      if (j && j.access_token) {
        rec.accessToken = j.access_token;
        rec.refreshToken = j.refresh_token || rec.refreshToken;
        rec.expiresAtMs = Date.now() + Number(j.expires_in || 43200) * 1000;
        pool[email] = rec;
        if (writePoolTokens) writePoolTokens(pool);
        return rec.accessToken;
      }
    } catch (e) {}
    // Refresh token gagal -> login ulang (butuh email+password).
    if (loginAccount) {
      try {
        const lg = await loginAccount(email);
        if (lg && lg.accessToken) {
          rec.accessToken = lg.accessToken;
          rec.refreshToken = lg.refreshToken || rec.refreshToken || '';
          rec.expiresAtMs = Number(lg.expiresAtMs || (Date.now() + 43200000));
          rec.at = Date.now();
          pool[email] = rec;
          if (writePoolTokens) writePoolTokens(pool);
          return rec.accessToken;
        }
      } catch (e) {}
    }
    return rec.accessToken || null;
  }

  async function gidOf(token) {
    const r = await hit(AGENT, 'POST', '/matrix/api/v1/commerce/get_membership_info', {}, token, '');
    return String((J(r.txt) || {}).op_group_id || '');
  }

  // Saldo lengkap satu akun: type-1 (Purchased) + type-2 (Free/Check-in) + dompet.
  async function balances(email, token, gid) {
    const out = { email: mask(email), type1: 0, type2: 0, type2Records: 0, cash: 0, voucher: 0, credit: 0, available: 0, at: Date.now(), error: null };
    const tpc = J((await hit(PLATFORM, 'GET', '/backend/account/token_plan_credit', null, token, gid)).txt);
    if (tpc) { out.type1 = Number(tpc.total_credits || 0); out.cf = !!tpc.enable_credit_first_for_high_cost; out.fb = !!tpc.token_plan_credit_fallback_enabled; }
    // WAJIB: cf/fb harus ON SEBELUM membaca detail kredit. Kalau keduanya OFF,
    // MiniMax tidak mengembalikan detail kredit sama sekali -> type2 = 0 palsu
    // (terbukti di container relay: 80 akun hasil scan type2=0, cf=false, fb=false).
    if (!out.cf || !out.fb) {
      await hit(PLATFORM, 'PUT', '/backend/account/token_plan_credit/credit_first_for_high_cost', { enabled: true }, token, gid);
      await hit(PLATFORM, 'PUT', '/backend/account/token_plan_credit/fallback', { enabled: true }, token, gid);
      out.cf = true; out.fb = true;
      out.armed = true;
    }
    // Baris batch ASLI (granted_at_ms + expire_at_ms) disimpan supaya gerbang relay
    // bisa menyajikan ledger dengan masa berlaku yang jujur.
    const rowOf = (d) => ({
      granted_at_ms: Number(d.granted_at_ms || 0),
      expire_at_ms: (d.expire_at_ms === undefined || d.expire_at_ms === null) ? null : Number(d.expire_at_ms || 0),
      granted_amount: String(d.granted_amount || '0.00'),
      remaining_amount: String(d.remaining_amount || '0.00'),
      consumed_amount: String(d.consumed_amount || '0.00'),
    });
    const det = J((await hit(AGENT, 'GET', '/minimax-cloud/api/v1/credit/details?credit_type=2&page_size=100', null, token, '')).txt);
    if (det && Array.isArray(det.details)) {
      out.type2Records = det.details.length;
      out.type2 = det.details.reduce((s, d) => s + Number(d.remaining_amount || 0), 0);
      out.type2Rows = det.details.map(rowOf);
    }
    const det1 = J((await hit(AGENT, 'GET', '/minimax-cloud/api/v1/credit/details?credit_type=1&page_size=100', null, token, '')).txt);
    if (det1 && Array.isArray(det1.details)) {
      out.type1Records = det1.details.length;
      out.type1Rows = det1.details.map(rowOf);
    }
    const w = J((await hit(PLATFORM, 'GET', '/account/query_balance', null, token, gid)).txt);
    if (w && w.base_resp && w.base_resp.status_code === 0) {
      out.cash = Number(w.cash_balance || 0); out.voucher = Number(w.voucher_balance || 0);
      out.credit = Number(w.credit_balance || 0); out.available = Number(w.available_amount || 0);
    }
    return out;
  }

  // Konversi type-2 -> type-1 untuk satu akun.
  //  A) coba endpoint konversi resmi MiniMax (auto-kalau aktif)
  //  B) kalau akun punya saldo >= harga, buat order token_credit dengan use_balance=true ($0)
  async function convertOne(email, token, gid) {
    const res = { email: mask(email), at: Date.now(), steps: [], before: null, after: null, ok: false, mode: null, checkout: null };
    const g = gid || await gidOf(token);
    res.before = await balances(email, token, g);
    if (res.before.type1 > 0) {
      res.ok = true; res.mode = 'already-type1';
      res.steps.push({ step: 'cek', note: 'akun sudah punya type-1=' + res.before.type1 + ' -> tidak perlu konversi' });
      res.after = res.before;
      return res;
    }
    // A) endpoint konversi resmi
    for (const t of CONVERT_TARGETS) {
      for (const b of t.bodies) {
        const r = await hit(PLATFORM, 'POST', t.path, b, token, g);
        const j = J(r.txt);
        const code = j && j.base_resp ? Number(j.base_resp.status_code || 0) : 0;
        const ok = code === 0 && r.status === 200;
        res.steps.push({ step: 'convert', path: t.path, body: b, http: r.status, code: code, ok: ok });
        if (ok) { res.ok = true; res.mode = 'official-endpoint'; break; }
      }
      if (res.ok) break;
    }
    // B) pembelian $0 dengan saldo akun (use_balance) -> type-1 masuk
    if (!res.ok) {
      const bal = res.before.cash + res.before.voucher + res.before.credit + res.before.available;
      if (bal >= PRICE) {
        const body = Object.assign({}, CREDIT_PACK, { use_balance: true });
        const r = await hit(PLATFORM, 'POST', '/v1/api/openplatform/charge/token_credit/pay', body, token, g);
        const j = J(r.txt);
        const code = j && j.base_resp ? Number(j.base_resp.status_code || 0) : 0;
        res.steps.push({ step: 'buy-with-balance', http: r.status, code: code, msg: j && j.base_resp ? j.base_resp.status_msg : '', url: j && j.checkout_url ? 'ada' : 'tidak' });
        if (code === 0) { res.ok = true; res.mode = 'balance-purchase'; res.checkout = (j && j.checkout_url) || null; }
      } else {
        res.steps.push({ step: 'buy-with-balance', skipped: true, note: 'saldo akun ' + bal.toFixed(2) + ' < harga ' + PRICE + ' -> tidak bisa order $0' });
      }
    }
    res.after = await balances(email, token, g);
    if (res.after.type1 > 0) res.ok = true;
    log('konversi ' + res.email + ': mode=' + (res.mode || 'gagal') + ' type1 ' + (res.before ? res.before.type1 : '?') + ' -> ' + (res.after ? res.after.type1 : '?') + ' (type2=' + (res.after ? res.after.type2 : '?') + ')');
    return res;
  }

  // Scan ledger untuk N akun pool (rotasi cursor) - hanya baca.
  async function scan(limit) {
    const pool = readPoolTokens() || {};
    const emails = Object.keys(pool);
    const led = readLedger();
    const n = Math.min(Number(limit || 12), emails.length || 0);
    const start = Number(led.cursor || 0) % Math.max(1, emails.length);
    const picked = [];
    for (let i = 0; i < n; i++) picked.push(emails[(start + i) % emails.length]);
    const results = [];
    for (const email of picked) {
      const tok = await freshToken(email);
      if (!tok) continue;
      let g = led.accounts[email] && led.accounts[email].gid;
      if (!g) g = await gidOf(tok);
      const b = await balances(email, tok, g);
      led.accounts[email] = Object.assign({}, led.accounts[email] || {}, b, { gid: g });
      results.push(b);
    }
    led.cursor = emails.length ? (start + n) % emails.length : 0;
    led.updatedAt = Date.now();
    led.attempts = (led.attempts || []).slice(-50);
    writeLedger(led);
    return results;
  }

  async function convertBatch(limit, onlyEmail) {
    const pool = readPoolTokens() || {};
    const led = readLedger();
    let list = onlyEmail ? [onlyEmail] : Object.keys(pool);
    if (!onlyEmail) list = list.slice(0, Math.min(Number(limit || 6), list.length));
    const out = [];
    for (const email of list) {
      const tok = await freshToken(email);
      if (!tok) continue;
      let g = led.accounts[email] && led.accounts[email].gid;
      if (!g) g = await gidOf(tok);
      const r = await convertOne(email, tok, g);
      led.accounts[email] = Object.assign({}, led.accounts[email] || {}, r.after || {}, { gid: g, lastConvert: r.at, lastConvertMode: r.mode });
      led.attempts = (led.attempts || []).concat([{ at: r.at, email: r.email, mode: r.mode, ok: r.ok, type1: r.after ? r.after.type1 : null, type2: r.after ? r.after.type2 : null }]).slice(-50);
      out.push(r);
    }
    led.updatedAt = Date.now();
    writeLedger(led);
    return out;
  }

  function summary() {
    const led = readLedger();
    const accounts = Object.values(led.accounts || {});
    const withType1 = accounts.filter((a) => Number(a.type1 || 0) > 0);
    return {
      accounts: accounts.length,
      totalType1: withType1.reduce((s, a) => s + Number(a.type1 || 0), 0),
      totalType2: accounts.reduce((s, a) => s + Number(a.type2 || 0), 0),
      accountsWithType1: withType1.map((a) => ({ email: a.email, type1: a.type1, type2: a.type2, at: a.at })),
      recentAttempts: (led.attempts || []).slice(-10),
      updatedAt: led.updatedAt || 0,
      note: 'Konversi type-2 (Free/Check-in) -> type-1 (Purchased). MiniMax per 2026-12-04 tidak menyediakan endpoint konversi (45 probe, 3 host, 404); jalur sah: pembelian paket kredit / gift card / kode promo / saldo (use_balance). Modul ini mencoba endpoint resmi otomatis + order $0 bila saldo cukup.'
    };
  }

  return { scan, convertOne, convertBatch, balances, summary, ledger: readLedger, file: LEDGER, PRICE: PRICE };
}

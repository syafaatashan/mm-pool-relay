// lib/cloud-pool.mjs - Mode Cloud: pakai credit pool tanpa ganti-ganti akun.
//
// FAKTA PENTING (terbukti live 2026-12-02):
//   Sesi cloud di server MiniMax DIMILIKI akun yang membuatnya.
//   Bukti: GET /minimax-cloud/api/v1/session/{id} dengan bearer pool -> 200;
//         dengan bearer akun lain -> base_resp 1406010061 'session ownership denied'.
//   => Agar credit pool dipakai di mode Cloud, SESI HARUS DIBUAT dengan bearer pool,
//      dan semua request ke sesi itu harus memakai bearer pool yang sama.
//
// Alur (sama dengan mode Local: pemanggil tidak pernah ganti akun):
//   1) Panggil ensureCloudSession(): ambil akun pool dengan kredit type2 terbesar
//      -> buat sesi cloud lewat POST /minimax-cloud/api/v1/agent/{agent}/session
//         memakai bearer pool.
//   2) Semua request sesi (message/remote-message/read) memakai bearer pool.
//   3) Kalau upstream 402/kredit habis -> tandai akun itu habis, pindah ke akun
//      pool berikutnya (ranking turun), buat sesi baru, ulangi.
import crypto from 'node:crypto';

export const CLOUD_ORIGIN = 'https://agent.minimax.io';
export const SALT = 'I*7Cf%WZ#S&%1RlZJ&C2';

function md5(s) { return crypto.createHash('md5').update(String(s), 'utf8').digest('hex'); }

export function signHeaders(url, body, now) {
  const ts = String(Math.floor(now / 1000));
  const at = url.pathname + url.search;
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const yy = md5(enc(at) + '_' + (body === undefined ? '' : JSON.stringify(body)) + '_' + md5(String(now)) + 'ooui');
  const xs = md5(ts + SALT + (body === undefined ? '' : JSON.stringify(body)));
  return { yy, 'x-timestamp': ts, 'x-signature': xs };
}

export class CloudPool {
  constructor(opts = {}) {
    this.cloud = opts.cloud;
    this.pool = opts.pool;
    this.log = opts.log || (() => {});
    this.minCredit = Number(opts.minCredit || 20);
    this.sessions = new Map();      // localSessionId -> { sid, agentName, email }
    this.exhausted = new Map();     // email -> { credit, at }
  }

  markExhausted(email, credit) {
    this.exhausted.set(email, { credit: Number(credit || 0), at: Date.now() });
    this.log('akun pool ' + String(email).slice(0, 6) + '*** credit type2 = ' + credit + ' -> habis');
  }
  isExhausted(email) {
    const e = this.exhausted.get(email);
    return !!e;
  }

  // Header untuk request ke API cloud memakai bearer akun pool.
  buildHeaders(token, url, body, now) {
    const s = signHeaders(url, body, now);
    return Object.assign({
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'MiniMaxCode',
    }, s);
  }

  async call({ token, path, method = 'GET', body, timeoutMs = 30000 }) {
    const url = new URL(CLOUD_ORIGIN + path);
    url.searchParams.set('client', 'desktop');
    const now = Date.now();
    const res = await fetch(url.toString(), {
      method,
      headers: this.buildHeaders(token, url, body, now),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* bukan json */ }
    return { status: res.status, json, text };
  }

  // Deteksi error kredit di balasannya (HTTP 402/403 atau base_resp != 0).
  static creditError(res) {
    if (res.status === 402 || res.status === 403) return { credit: true, text: 'HTTP ' + res.status };
    const br = res.json && res.json.base_resp;
    if (br && Number(br.status_code) !== 0) {
      const m = String(br.status_msg || '');
      const credit = /insufficient|credit|quota|balance|exhaust/i.test(m);
      return { credit, text: m.slice(0, 120) || ('code ' + br.status_code) };
    }
    const si = res.json && res.json.statusInfo;
    if (si && Number(si.code) !== 0) {
      const m = String(si.message || si.msg || '');
      const credit = /insufficient|credit|quota|balance|exhaust/i.test(m);
      return { credit, text: m.slice(0, 120) || ('code ' + si.code) };
    }
    return null;
  }

  // Daftar agent milik sebuah akun pool.
  async agentsOf(email, token) {
    const res = await this.call({ token, path: '/minimax-cloud/api/v1/agent' });
    if (!res.ok) return [];
    const agents = (res.json && (res.json.agents || (res.json.data && res.json.data.agents))) || [];
    return agents.map((a) => String(a.name)).filter(Boolean);
  }

  // Buat sesi cloud di akun pool. Return { sid, agentName, email }.
  async createSession(email, token, title) {
    const agents = await this.agentsOf(email, token);
    if (!agents.length) throw new Error('tidak ada agent cloud untuk ' + email);
    const agentName = agents[0];
    const res = await this.call({
      token,
      method: 'POST',
      path: '/minimax-cloud/api/v1/agent/' + encodeURIComponent(agentName) + '/session',
      body: { title: title || ('pool-' + Date.now()) },
    });
    if (!res.ok) {
      const e = new Error('gagal buat sesi cloud di ' + email + ' (HTTP ' + res.status + ')');
      e.res = res;
      throw e;
    }
    const sid = String((res.json && res.json.session_id) || (res.json && res.json.session && res.json.session.session_id) || '');
    if (!sid) throw new Error('sesi cloud tanpa session_id');
    return { sid, agentName, email };
  }
}

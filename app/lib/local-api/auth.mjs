import path from 'node:path';
// lib/local-api/auth.mjs - Auth key untuk endpoint lokal /v1.
//
// Kompatibel dengan 9router: key dibaca dari Authorization: Bearer, x-api-key,
// x-goog-api-key, atau ?key=. Bila file api-key.txt tidak ada -> endpoint hanya
// boleh dipakai dari loopback tanpa key (default app).
import fs from 'node:fs';
import crypto from 'node:crypto';

export const API_KEY_FILE = 'api-key.txt';

export function readApiKey(dir) {
  try {
    const raw = fs.readFileSync(path.join(dir, API_KEY_FILE), 'utf8').trim();
    return /^[A-Za-z0-9_-]{16,}$/.test(raw) ? raw : null;
  } catch (e) { return null; }
}

export function ensureApiKey(dir) {
  const existing = readApiKey(dir);
  if (existing) return existing;
  const key = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, API_KEY_FILE), key + '\n', 'utf8');
  } catch (e) { /* abaikan */ }
  return key;
}

export function extractKey(req, url) {
  const h = req.headers || {};
  const auth = h.authorization || h.Authorization || '';
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  if (h['x-api-key']) return String(h['x-api-key']).trim();
  if (h['x-goog-api-key']) return String(h['x-goog-api-key']).trim();
  try { const u = url || new URL(req.url, 'http://127.0.0.1'); return u.searchParams.get('key'); } catch (e) { return null; }
}

export function isLoopback(req) {
  const addr = (req.socket && req.socket.remoteAddress) || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1' || addr === '';
}

export function isAuthorized(req, configuredKey, url, extraKeys) {
  if (!configuredKey) return isLoopback(req);
  const given = extractKey(req, url);
  if (!given) return false;
  const accepted = [configuredKey].concat(Array.isArray(extraKeys) ? extraKeys.filter(Boolean) : []);
  const a = Buffer.from(String(given));
  for (const k of accepted) {
    const b = Buffer.from(String(k));
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

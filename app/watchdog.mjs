// watchdog.mjs - penjaga relay + named tunnel Cloudflare (URL TETAP).
// URL publik: https://relay.ashan.my.id  (tunnel mm-relay-pool, fc8b5406-f494-4ec9-baf8-416d3009c940)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOGS = path.join(HERE, 'logs');
const PORT = Number(process.env.POOL_RELAY_PORT || 20260);
const CF = path.join(HERE, 'bin', 'cloudflared.exe');
const CF_CONFIG = path.join(HERE, 'cloudflared-config.yml');
const TUNNEL_PID_FILE = path.join(LOGS, 'tunnel-named.pid');
const KEY_FILE = path.join(os.homedir(), '.minimax-code-rotate', 'api-key.txt');
const PUBLIC_URL = process.env.POOL_RELAY_PUBLIC_URL || 'https://relay.ashan.my.id';

const log = (m) => {
  const line = new Date().toISOString() + ' [watchdog] ' + m + '\n';
  try { fs.appendFileSync(path.join(LOGS, 'watchdog.log'), line); } catch (e) {}
  process.stdout.write(line);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = async (url, ms) => {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); return r.status < 500; } catch (e) { return false; }
};
const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
function publish() {
  let key = ''; try { key = fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch (e) {}
  try { fs.writeFileSync(path.join(HERE, 'PUBLIC-URL.txt'), PUBLIC_URL, 'utf8'); } catch (e) {}
  try { fs.writeFileSync(path.join(HERE, 'share-url.txt'), PUBLIC_URL + '/?key=' + key, 'utf8'); } catch (e) {}
}
// Tunnel laptop adalah SATU-SATUNYA konektor di laptop untuk named tunnel yang
// SAMA dengan yang dipakai container Northflank. Kalau relay laptop mati tapi
// cloudflared tetap hidup, Cloudflare tetap mengarahkan traffic ke connector itu
// -> 502 untuk SELURUH domain, даже padahal primary Northflank sehat.
// Jadi: relay tidak sehat = tunnel DIMATIKAN (primary Northflank tetap melayani).
function stopTunnel(reason) {
  let pid = 0;
  try { pid = parseInt(fs.readFileSync(TUNNEL_PID_FILE, 'utf8').trim(), 10) || 0; } catch (e) {}
  if (pid && pidAlive(pid)) {
    try { process.kill(pid); log('tunnel dimatikan (' + reason + ') - Cloudflare tidak lagi arahkan ke laptop'); } catch (e) { log('gagal matikan tunnel: ' + e.message); }
  }
}

async function ensureRelay() {
  if (await alive('http://127.0.0.1:' + PORT + '/health', 5000)) return true;
  log('relay mati -> nyalakan ulang');
  try {
    const p = spawn('cmd.exe', ['/c', path.join(HERE, 'pool-relay.cmd')], { detached: true, stdio: 'ignore', windowsHide: true });
    p.unref();
  } catch (e) { log('gagal start relay: ' + e.message); return false; }
  for (let i = 0; i < 40; i++) { await sleep(1000); if (await alive('http://127.0.0.1:' + PORT + '/health', 5000)) { log('relay hidup lagi'); return true; } }
  log('relay masih mati setelah 40 detik');
  return false;
}
async function ensureTunnel() {
  let pid = 0;
  try { pid = parseInt(fs.readFileSync(TUNNEL_PID_FILE, 'utf8').trim(), 10) || 0; } catch (e) {}
  if (pid && pidAlive(pid)) { publish(); return true; }
  log('named tunnel mati -> jalankan ulang');
  let p = null;
  try {
    p = spawn(CF, ['tunnel', '--no-autoupdate', '--config', CF_CONFIG, 'run'], { detached: true, stdio: 'ignore', windowsHide: true });
    p.unref();
  } catch (e) { log('gagal start tunnel: ' + e.message); return false; }
  try { fs.writeFileSync(TUNNEL_PID_FILE, String(p.pid), 'utf8'); } catch (e) {}
  await sleep(8000);
  const ok = pidAlive(p.pid);
  if (ok) { publish(); log('named tunnel hidup (pid ' + p.pid + ') -> ' + PUBLIC_URL); }
  return ok;
}
log('watchdog aktif - URL TETAP: ' + PUBLIC_URL);
publish();
for (;;) {
  try {
    const healthy = await ensureRelay();
    if (!healthy) {
      stopTunnel('relay tidak sehat');
    } else {
      await ensureTunnel();
    }
  } catch (e) { log('error: ' + e.message); }
  await sleep(30000);
}

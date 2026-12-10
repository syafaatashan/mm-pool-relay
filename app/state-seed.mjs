// state-seed.mjs - Seed file state container dari runtimeFiles Northflank.
//
// Northflank mengirim runtimeFiles sebagai base64 gzip di /etc/mm/*.gz:
//   accounts.env, api-key.txt, tunnel-credentials.json, app-rotation-set.json,
//   pool-tokens.json, credit-ranking.json
//
// MASALAH PERSISTENSI YANG DISELESAIKAN (dibuktikan 2026-12-10):
//   entrypoint lama SELALU menimpa /app/state/pool-tokens.json dengan isi
//   runtimeFile. Isi runtimeFile itu 1350 token yang SEMUA SUDAH KEDALUWARSA
//   (kedaluwarsa 2026-11-28). Jadi setiap restart container:
//     - 1357 token segar yang sudah didapat relay DIHAPUS,
//     - relay harus login ulang semua akun sebelum rotasi jalan lagi.
//   Hilangnya state = rotasi selalu mulai dari nol.
//
// ATURAN VOLATILITAS:
//   STATIC   -> selalu ditulis ulang (idempotent, isinya identik).
//   VOLATILE -> tidak ditimpa kalau sudah ada; digabung (live menang per key).
//               credit-ranking.json & m4-accounts.json: yang lebih BARU menang.
//
// Yang dicetak hanya NAMA file + ukuran byte. Isi file tidak pernah dicetak.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const STATIC = new Set(['accounts.env', 'api-key.txt', 'tunnel-credentials.json', 'app-rotation-set.json']);
const VOLATILE = new Set(['pool-tokens.json', 'credit-ranking.json', 'exhausted-accounts.json', 'm4-accounts.json', 'owner-cred.json', 'user-oauth.json']);
const MERGE_MAPS = new Set(['pool-tokens.json', 'exhausted-accounts.json']);

const srcDir = process.argv[2] || '/etc/mm';
const dstDir = process.argv[3] || '/app/state';

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
function writeJson(f, o) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2), 'utf8');
  fs.renameSync(tmp, f);
}
function writeRaw(f, buf) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, f);
}
function stampOf(o) {
  if (!o || typeof o !== 'object') return 0;
  for (const k of ['at', 'savedAt', 'updatedAt', 'ts']) {
    const v = Number(o[k] || 0);
    if (v) return v;
  }
  return 0;
}
function mergeMap(live, seed) {
  const out = Object.assign({}, seed || {});
  for (const [k, v] of Object.entries(live || {})) out[k] = v;
  return out;
}

let ok = 0, fail = 0;
let names = [];
try { names = fs.readdirSync(srcDir).filter((n) => n.endsWith('.gz')); } catch (e) { names = []; }

for (const name of names) {
  const base = name.replace(/\.gz$/, '');
  const src = path.join(srcDir, name);
  const dst = path.join(dstDir, base);
  let buf;
  try {
    buf = zlib.gunzipSync(fs.readFileSync(src));
  } catch (e) {
    // mungkin bukan gzip -> pakai apa adanya
    try { buf = fs.readFileSync(src); } catch (e2) { fail++; console.log('state: ' + base + ' GAGAL dibaca'); continue; }
  }
  const exists = fs.existsSync(dst) && fs.statSync(dst).size > 0;

  if (STATIC.has(base)) {
    writeRaw(dst, buf);
    console.log('state: ' + base + ' ditulis (' + buf.length + ' B)');
    ok++;
    continue;
  }

  if (VOLATILE.has(base)) {
    if (!exists) {
      writeRaw(dst, buf);
      console.log('state: ' + base + ' di-seed (' + buf.length + ' B)');
      ok++;
      continue;
    }
    if (MERGE_MAPS.has(base)) {
      const live = readJson(dst);
      const seedJ = readJson(src) || (() => { try { return JSON.parse(buf.toString('utf8')); } catch (e) { return null; } })();
      if (live && seedJ && typeof live === 'object' && typeof seedJ === 'object') {
        const merged = mergeMap(live, seedJ);
        writeJson(dst, merged);
        console.log('state: ' + base + ' digabung (live ' + Object.keys(live).length + ' + seed ' + Object.keys(seedJ).length + ' = ' + Object.keys(merged).length + ')');
      } else {
        console.log('state: ' + base + ' dipertahankan (tidak bisa digabung)');
      }
      ok++;
      continue;
    }
    // credit-ranking.json / m4-accounts.json / owner-cred.json: yang lebih BARU menang.
    // owner-cred.json di-refresh runtime oleh relay (refresh token single-use) ->
    // versi live yang lebih baru harus dipertahankan, bukan ditimpa runtimeFile lama.
    const live = readJson(dst);
    let seedJ = null;
    try { seedJ = JSON.parse(buf.toString('utf8')); } catch (e) {}
    if (live && seedJ && stampOf(seedJ) > stampOf(live)) {
      writeJson(dst, seedJ);
      console.log('state: ' + base + ' diganti (seed lebih baru)');
    } else {
      console.log('state: ' + base + ' dipertahankan (versi live)');
    }
    ok++;
    continue;
  }

  // Tidak dikenal -> tulis sebagai static (perilaku lama).
  writeRaw(dst, buf);
  console.log('state: ' + base + ' ditulis (' + buf.length + ' B, tidak dikenal -> static)');
  ok++;
}

console.log('state-seed: ' + ok + ' file diproses, ' + fail + ' gagal');
process.exit(0);

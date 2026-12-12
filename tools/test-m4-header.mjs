// test-m4-header.mjs - Uji regresi D11: header x-relay-model-actual TIDAK BOLEH hilang.
//
// BUG YANG DIUJI (D11):
//   Di handleAnthropic, `const jj = JSON.parse(txt)` berada DI DALAM blok try,
//   lalu `jj.model` dipakai lagi DI LUAR blok itu pada setHeader
//   x-relay-model-actual. Di JS `const` punya scope blok -> ReferenceError
//   -> tertelan `catch (e) {}` -> header hilang tanpa jejak.
//
// KONDISI PEMICU (terukur live):
//   Header hilang saat m4ActualModel null, yaitu jalur GENERIK (pool upstream,
//   model M3.1-Flash)._urlsama saat M4 asli dilayani m4ActualModel terisi
//   sehinggaJJ tidak pernah dievaluasi -> bug tidak terlihat. Karena itu uji
//   ini MENCAKUP DUA JALUR.
//
// Dampak nyata: sesudah deploy 9243d6d respons live kehilangan header
// x-relay-model-actual yang justru dibutuhkan sebagai bukti M4 asli.
//
// Uji ini mengeksekusi FUNGSI HANDLER YANG ASLI dari file source (dibaca dari
// disk, diekstrak utuh, dijalankan dengan stub) - bukan hanya mencocokkan regex.
//
// Menjalankan: node tools/test-m4-header.mjs [path-file-source]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2] ? path.resolve(process.argv[2]) : path.join(HERE, '..', 'app', 'pool-relay.mjs');
const src = fs.readFileSync(SRC, 'utf8');

const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail: detail || '' });
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  -> ' + detail : ''));
}

function extractFunction(name) {
  const start = src.indexOf('async function ' + name + '(');
  if (start === -1) throw new Error('fungsi tidak ditemukan: ' + name);
  const next = src.indexOf('async function ', start + 10);
  const region = src.slice(start, next === -1 ? src.length : next);
  const close = region.lastIndexOf('}');
  if (close === -1) throw new Error('penutup fungsi tidak ditemukan: ' + name);
  return region.slice(0, close + 1);
}

let fnAnthropic = null;
try {
  fnAnthropic = extractFunction('handleAnthropic');
} catch (e) {
  check('D11: fungsi handleAnthropic bisa diekstrak dari source', false, String(e && e.message));
}

function makeRes() {
  const headers = {};
  return {
    headers, statusCode: null, body: null,
    setHeader(k, v) { headers[String(k).toLowerCase()] = String(v); },
    writeHead(code) { this.statusCode = code; },
    end(payload) { this.body = payload; },
  };
}

const NAMES = [
  'req', 'res', 'opts', 'bodyOf', 'tenantOf', 'usageMeter', 'rules',
  'm4HasEntitlement', 'm4Upstream', 'm4Candidates', 'poolUpstream',
  'cors', 'sseStart', 'sniffUsage', 'creditEngine', 'ensurePledge',
  'ensureConverted', 'convertLedger', 'log', 'DEFAULT_MODEL', 'reqPath',
  'json', 'errBody',
];

function upstreamBody(model) {
  return {
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    async text() { return JSON.stringify({ model: model, content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 3, output_tokens: 2 } }); },
    clone() { return this; },
  };
}

// Skenario: 'm4' (entitlemen ada, M4 dilayani) atau 'generic' (pool biasa).
function makeValues(scenario) {
  const isM4 = scenario === 'm4';
  const m4Res = upstreamBody('MiniMax-M4');
  const poolRes = upstreamBody('MiniMax-M3.1-Flash');
  return {
    req: { url: '/v1/messages' },
    bodyOf: async () => JSON.stringify({ model: isM4 ? 'MiniMax-M4' : 'MiniMax-M3.1-Flash', messages: [{ role: 'user', content: 'ok' }], max_tokens: 64 }),
    tenantOf: () => 'tenant-test',
    usageMeter: { quotaOf: () => ({ exceededAny: false }), config: () => ({ enabled: false, enforce: false }), record: () => ({ cost: 0, totalTokens: 0 }) },
    rules: { evaluate: () => ({ wantsM4: isM4, model: 'MiniMax-M4', allowFallback: false, fallbackModel: '', reason: isM4 ? 'alias:minimax-m4' : 'none' }) },
    m4HasEntitlement: async () => isM4,
    m4Upstream: async () => ({ status: 200, res: m4Res, text: '', account: 'a@test', actualModel: 'MiniMax-M4' }),
    m4Candidates: async () => ['a@test'],
    poolUpstream: async () => ({ status: 200, res: poolRes, text: '', account: 'b@test', actualModel: 'MiniMax-M3.1-Flash' }),
    cors: () => {},
    sseStart: async () => {},
    sniffUsage: () => ({ getReader: () => ({ read: async () => ({ done: true }) }) }),
    creditEngine: { config: () => ({ enabled: false }), costOf: () => ({ cost: 0 }) },
    ensurePledge: async () => {},
    ensureConverted: async () => {},
    convertLedger: { consume: () => null },
    log: () => {},
    DEFAULT_MODEL: 'MiniMax-M3.1-Flash',
    reqPath: () => '/v1/messages',
    json: (res, code, payload) => { res.statusCode = code; res.body = JSON.stringify(payload); },
    errBody: () => ({}),
  };
}

async function runScenario(scenario) {
  // eslint-disable-next-line no-new-func
  const factory = new Function(...NAMES, 'return (' + fnAnthropic + ')');
  const values = makeValues(scenario);
  const handler = factory(...NAMES.map((n) => values[n]));
  const res = makeRes();
  await handler(values.req, res, {});
  return res.headers;
}

if (fnAnthropic) {
  // --- UJI 1: jalur M4 (entitlemen ada). Header wajib = model nyata M4.
  try {
    const h = await runScenario('m4');
    check('D11: jalur M4 -> header x-relay-model-actual = MiniMax-M4', h['x-relay-model-actual'] === 'MiniMax-M4', 'nilai=' + String(h['x-relay-model-actual']));
    check('D11: jalur M4 -> tidak ada header fallback palsu', h['x-relay-fallback'] === undefined, 'fallback=' + String(h['x-relay-fallback']));
  } catch (e) {
    check('D11: jalur M4 jalan tanpa exception', false, String(e && e.message));
  }
  // --- UJI 2: jalur GENERIK (m4ActualModel null). INI pemicu bug D11.
  try {
    const h = await runScenario('generic');
    check('D11: jalur generik -> header x-relay-model-actual = MiniMax-M3.1-Flash', h['x-relay-model-actual'] === 'MiniMax-M3.1-Flash', 'nilai=' + String(h['x-relay-model-actual']));
  } catch (e) {
    check('D11: jalur generik jalan tanpa exception', false, String(e && e.message));
  }
}

// --- Penjaga statis: pola berbahaya tidak boleh kembali.
check('D11: tidak ada pola const jj = JSON.parse (bug scope blok)', !/const jj = JSON\.parse/.test(src), '');
check('D11: jj di-hoist dengan let jj = null;', /let jj = null;/.test(src), '');
check('D10: header pakai model upstream (m4ActualModel)', /x-relay-model-actual', String\(m4ActualModel/.test(src), '');
check('D11: akses jj di header aman (jj && jj.model)', /jj && jj\.model/.test(src), '');

const failed = results.filter((r) => !r.ok);
console.log('\n=== ' + (results.length - failed.length) + '/' + results.length + ' uji lolos ===');
if (failed.length) { console.log('GAGAL:'); failed.forEach((f) => console.log(' - ' + f.name + ' ' + f.detail)); process.exit(1); }
process.exit(0);
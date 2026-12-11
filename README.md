# Pool Relay - AKSES WEB `https://agent.minimax.io/` DARI SEMUA DEVICE

Relay HTTP terpisah (proses Node) yang menyajikan **app asli MiniMax Code**
(`https://agent.minimax.io/`) di domain sendiri, dengan **inject token pool** sehingga
seluruh device otomatis login sebagai **akun pool** (kredit dibayar dari pool 1900 akun).

Tidak menyentuh `app.asar` sama sekali -> install ulang app aman, crash mustahil.

## Isi folder

| File | Fungsi |
|---|---|
| `pool-relay.mjs` | Server relay: proxy app asli + API kompatibel + UI ringkas |
| `app-proxy.mjs` | Modul proxy app asli (inject Authorization + token client) |
| `web/index.html` | UI chat ringkas (cadangan, ada di `/chat`) |
| `start-relay.ps1` | Nyalakan relay + tunnel publik (idempoten) |
| `stop-relay.ps1` | Hentikan relay + tunnel |
| `test-relay.mjs` | Uji API relay (12 pemeriksaan) |
| `test-public.mjs` | Uji E2E lewat URL tunnel publik (key pool asli, tidak dicetak) |
| `bin/cloudflared.exe` | Cloudflare quick tunnel (portable, tanpa install) |
| `PUBLIC-URL.txt` | URL publik terbaru (tanpa key) |
| `share-url.txt` | URL publik + `?key=` (siap dikirim ke HP) |
| `logs/` | Log relay, log tunnel, log uji |

## Yang bisa diakses

| Path | Isi |
|---|---|
| `/` | **APP ASLI MiniMax Code** (100% sama dengan agent.minimax.io) |
| `/chat` | UI chat ringkas (cadangan) |
| `/health` | Status pool: jumlah akun, total kredit |
| `/app-status` | Akun pool yang dipakai app-proxy + sisa kreditnya (disamarkan) |
| `/v1/models` | Daftar model (API key pool) - memuat `MiniMax-M4` |
| `/v1/messages` | Anthropic-compatible (streaming/non-stream) |
| `/v1/chat/completions` | OpenAI-compatible |
| `/m4/models` | Daftar model + model yang dipaksakan jalur M4 |
| `/m4/messages` | Anthropic-compatible, **model dipaksa `MiniMax-M4`** |
| `/m4/chat/completions` | OpenAI-compatible, **model dipaksa `MiniMax-M4`** |
| `/api/agent/agent|turn|session|history` | Endpoint agent cloud |

Alias `/models` juga dilayani (sekarang ikut butuh API key, sebelumnya bocor tanpa key).

Semua request di luar daftar itu (mis. `/v1/api/*`, `/minimax-cloud/*`, `/mavis/*`,
`/_next/*`) diteruskan ke **https://agent.minimax.io** apa adanya.

## Menjalankan

```powershell
cd 'E:\Minimax Code\Minimax-Cloud\bot-workspaces\deploy\pool-relay'
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-relay.ps1
```

Script menyalakan relay di `127.0.0.1:20260`, menyalakan `cloudflared`, lalu menulis
`PUBLIC-URL.txt` + `share-url.txt` dan **menyalin URL lengkap ke clipboard**.

Cek cepat:

```powershell
Invoke-RestMethod 'http://127.0.0.1:20260/health'
node .\test-relay.mjs
node .\test-public.mjs
```

## Pakai dari HP / device lain

1. Buka `share-url.txt` (berisi `https://....trycloudflare.com/?key=...`).
2. Kirim tautannya ke HP (WA/Telegram) lalu buka di browser HP.
3. Halaman **langsung login sebagai akun pool** - tidak perlu login manual,
   tidak perlu verifikasi, tidak perlu install apa pun.
4. Setelah itu cukup buka URL polosnya (tanpa `?key=`) - token sudah tersimpan
   di localStorage device itu.

## Cara kerja (inject, bukan bikin ulang)

`app-proxy.mjs` melakukan 5 hal:

1. **Header `Authorization: Bearer <oauth token pool>`** disisipkan ke setiap request
   ke `agent.minimax.io`. Diuji: header ini menang atas header `token` milik app,
   sehingga API web asli membalas 200 sebagai akun pool.
2. **HTML disisipi `<script>`** yang menulis `_token` + `user_detail_agent` ke
   localStorage (bentuknya sama dengan yang dipakai app asli), plus patch
   `fetch`/XHR/EventSource supaya host `agent-stream.minimax.io` dialihkan ke
   origin kita. Tanpa patch ini host stream membalas 401 dan app logout.
3. **`POST /v1/api/user/renewal`** dijawab relay sendiri (token yang sama).
   Endpoint ini menentukan status login app; kalau gagal app tampil "Sign in".
4. **Akun pool di-pin** di `%USERPROFILE%\.minimax-code-rotate\app-proxy-account.json`
   supaya sesi cloud tetap milik akun yang sama (menghindari "session ownership denied").
   Kalau upstream membalas 401/402/403, relay otomatis pindah ke akun pool lain.
   Kredit dicek tiap 60 detik; begitu sisa <= `POOL_RELAY_APP_MIN_CREDIT` (default 50)
   relay sudah pindah ke akun berikutnya **sebelum** kredit benar-benar habis.
5. **Peta sesi** `app-proxy-sessions.json` (session id -> akun pemilik): task lama
   tetap dilayani akunnya sendiri walau akun default sudah berganti, jadi tidak
   perlu mengulang dari awal.
6. **Jalur API tidak memakai akun milik app-proxy** (dicek via pin) -> dua jalur
   tidak menguras akun yang sama.
7. **Aset statis** (`cdn.hailuo.ai`) tetap diambil browser langsung - tidak lewat tunnel.

### Rotasi jalur API

| Mode | Env | Perilaku |
|---|---|---|
| richest-first (default) | `POOL_RELAY_ROTATE=0` | satu akun dipakai sampai kredit habis, lalu lanjut akun berikut |
| rotasi | `POOL_RELAY_ROTATE=1` | tiap request pakai akun berbeda -> kredit langsung tersebar ke banyak akun |

Catatan rotasi: baru 54 dari 1900 akun yang tokennya sudah tersimpan; sisanya
login OAuth saat pertama dipakai (request pertama jadi sedikit lebih lambat).

## Model M4 (`MiniMax-M4`)

Relay sudah mendukung model **M4**. ID model yang dipakai: `MiniMax-M4`
(bukan `M4` - upstream menolak `M4` dengan `unknown model 'M4' (2013)`).

### Bukti ID model (dari upstream `https://agent.minimax.io`)

| Sumber | Hasil |
|---|---|
| `GET /mavis/api/v1/models?region=en&buildEnv=prod` | `providers[0].config.models` = `MiniMax-M3`, `MiniMax-M3.1-Flash`, **`MiniMax-M4`** (`name: "M4"`, context 400000/1M, thinking `forced_on`) |
| `GET /minimax-cloud/api/v1/config?client=web` | `models[0].model_id` = **`MiniMax-M4`**, `display_name` = `M4` |
| `POST /mavis/api/v1/llm/v1/messages` | `model=MiniMax-M4` -> HTTP 402 (model **dikenali**, lalu kena billing); `model=M4` -> HTTP 400 `unknown model 'M4' (2013)`; `model=MiniMax-M4-TidakAda` -> HTTP 400 unknown model |

Skrip buktinya: `logs/probe-m4-models.mjs`, `logs/probe-m4-live.mjs`.

### PENTING: M4 dibayar dari kuota M-Plan, bukan credit pool

Credit type2 (dipakai M3 / M3.1-Flash) **tidak bisa membayar M4**.
M4 memakai *M-Plan weekly limit* (subscription), sedangkan credit type2 itu paket
kredit biasa - keduanya dompet terpisah di sisi MiniMax. Bukti: semua 269 akun
pool bertoken diuji:

```
266x HTTP 402  {"type":"insufficient_balance_error","message":"insufficient balance (1008)"}
  3x HTTP 401  "invalid access token"
  0x HTTP 200  (tidak ada akun pool yang bisa menjalankan M4)
```

Selama tidak ada akun **M-Plan** di pool, request M4 dijawab `402` - itu jawaban
upstream, bukan bug relay. Skrip: `logs/scan-m4-accounts.mjs`.

### Cara pakai

| Rute | Perilaku |
|---|---|
| `GET /m4/models` | daftar model + `forced_model: MiniMax-M4` |
| `POST /m4/messages` | Anthropic-compatible, **model dari body DITIMPA** jadi `MiniMax-M4` |
| `POST /m4/chat/completions` | OpenAI-compatible, **model dari body DITIMPA** jadi `MiniMax-M4` |

Auth sama seperti endpoint lain: `x-api-key`, `Authorization: Bearer <key>`, atau `?key=`.

```powershell
$key = (Get-Content "$env:USERPROFILE\.minimax-code-rotate\api-key.txt" -Raw).Trim()
Invoke-RestMethod 'http://127.0.0.1:20260/m4/messages' -Method Post `
  -Headers @{ 'x-api-key' = $key } -ContentType 'application/json' `
  -Body '{"model":"apa-saja","max_tokens":64,"messages":[{"role":"user","content":"Balas satu kata: halo."}]}'
```

Field `model` di body **diabaikan** - hasilnya selalu `MiniMax-M4`.

### Bukti tambahan: langganan M-Plan (subscription)

Endpoint resmi MiniMax untuk sisa kuota langganan:
`GET /v1/api/openplatform/coding_plan/remains?business=Agent` (origin
`platform.minimax.io`). Hasil scan 120 akun pool:

```
117x  status_code 2062  "no active token plan subscription"
  3x  HTTP 401
  0x  akun dengan model_remains aktif
```

Artinya **tidak ada satu pun akun pool yang punya langganan M-Plan/Token Plan**.
Skrip: `logs/scan-mplan-subs.mjs`.

### Mengaktifkan M4 begitu ada akun M-Plan

```
node logs/activate-m4-account.mjs <email>            # verifikasi + tulis state lokal
node logs/activate-m4-account.mjs <email> --deploy   # + tulis service-body.json Northflank
```

Skrip ini menguji dulu apakah akun tersebut benar-benar bisa menjalankan M4
(HTTP 200). Kalau tidak, ia berhenti dengan exit code 2 dan **tidak** menulis
apa pun - jadi tidak ada akun non-M-Plan yang ikut ter-pin. Kalau berhasil:

1. `m4-accounts.json` (folder state) ditulis -> relay lokal langsung pakai akun itu.
2. `--deploy` menambah env `POOL_RELAY_M4_ACCOUNT` + runtime file
   `m4-accounts.json.gz` ke `nf-relay/secrets/service-body.json` (repo GitHub
   publik, file ini di-gitignore).
3. Restart relay (lokal: `start-relay.ps1`; Northflank: delete + create service).

### Menambahkan akun M-Plan ke pool

1. Tambahkan akun ke pool (`.env` = `email|password`) supaya tokennya tersimpan di
   `pool-tokens.json`, atau pin langsung via env:

   ```
   POOL_RELAY_M4_ACCOUNT=email@domain.com
   ```

2. Restart relay. Relay mencoba kandidat akun (pin > daftar terverifikasi > pool
   ranking) dan otomatis **berpindah akun** kalau upstream balas 401/402/403.

3. Akun yang pernah berhasil disimpan di `m4-accounts.json` (folder state) supaya
   request berikutnya langsung ke akun itu.

### Rotasi akun di jalur LLM

`/v1/messages` dan `/v1/chat/completions` sudah pakai rotasi akun juga: kalau
upstream balas 401 (token kadaluarsa) / 402 (kredit habis) / 403, relay otomatis
ganti ke akun pool berikutnya (maks `POOL_RELAY_LLM_TRY`, default 3). Sebelumnya
satu request = satu akun, jadi 401 dari satu akun kadaluarsa langsung sampai ke klien.
Akun yang balas 401 dicatat dan dikeluarkan dari rotasi selama
`POOL_RELAY_BAD_ACCOUNT_TTL_MS` (default 20 menit).

Error yang dikembalikan ke klien adalah yang **paling informatif**: 400/402
(level request / dana) menang atas 401/403 (level akun). Jadi permintaan M4
selalu dijawab `402 insufficient balance` - bukan `401` yang menyesatkan.

`/api/agent/session` juga mencoba beberapa akun (`POOL_RELAY_AGENT_TRY`,
default 4), karena sebagian akun pool belum punya daftar agent atau tokennya
mati - sebelumnya percobaan pertama gagal langsung jadi `502`.

## Mode akses: FAIL-CLOSED (mode terbuka dihapus 2026-12-10)

Env `POOL_RELAY_OPEN=1` **dihapus permanen** (kode, Dockerfile, dan runtime env Northflank).
Alasannya: relay ini terekspos publik di internet, dan mode terbuka membuat *surface app*
(proxy ke `agent.minimax.io`) bisa dipakai siapa saja memakai kredensial pool owner -
open proxy plus pengurasan kredit pool.

- Semua path **wajib** API key pool (`x-api-key`, `Authorization: Bearer`, `?key=`) atau
  cookie sesi relay (`mm_pool_sid`).
- Publik tanpa key hanya: `/health` (respons minimal: ok / service / authRequired /
  poolTurnMode), `/chat` (shell HTML statis, **tanpa** cookie sesi), dan `/favicon.ico`.
- Cookie sesi **tidak lagi** diberikan ke pengunjung anonim di `/chat` (2026-12-10:
  itu bypass gate API key untuk semua path lain).
- Yang tetap aktif: rate limit per IP, anti-CSRF `Origin` lintas-host (403), HSTS,
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, cookie httpOnly+Secure.

Verifikasi: `logs/test-open-mode.mjs` (skenario 1 default = 8/10 endpoint 401 fail-closed).

## Keamanan relay (audit 2026-12-04)

Relay ini terekspos publik di `https://relay.ashan.my.id`, jadi auth boundary-nya diperketat:

| Kontrol | Detail |
|---|---|
| Auth gate global | Hanya `/health` (respons minimal), `/chat` (shell statis), `/favicon.ico` yang publik. Semua path lain wajib API key pool atau cookie sesi. Tidak ada lagi bypass mode terbuka. |
| Cookie sesi | `mm_pool_sid` = HMAC-SHA256(API_KEY, exp), httpOnly + SameSite=Lax, TTL 7 hari. Diperoleh lewat `/?key=<key>` yang me-redirect ke `/` (key hilang dari URL). |
| `/health` publik | Tidak lagi membocorkan `poolAccounts` / `poolTotalCredit`; detail hanya bila terotorisasi. |
| Rate limit | 120 request/menit per IP (HTTP 429 + `Retry-After`). |
| Anti-CSRF | Request dengan header `Origin` lintas-host -> HTTP 403. |
| Halaman login | Browser tanpa key diarahkan ke `web/login.html`; klien API tetap dapat JSON 401. |

Temuan yang sudah ditutup (lihat `logs/FINDINGS-m4-mplan.md`):
sebelum patch, `/minimax-cloud/api/v1/agent`, `/minimax-cloud/api/v1/credit/details`,
`/minimax-cloud/api/v1/sidebar/session/tree`, `/v1/api/user/info`, `/matrix/api/v1/user/profile`,
dan `/v1/api/user/renewal` (mint JWT 7 hari untuk akun identity) semuanya balas **200 tanpa API key** -
relay jadi open proxy yang memakai kredit 1900 akun pool. Verifikasi: `logs/test-auth-gate.mjs` (25/25),
`logs/verify-live-hardening.mjs` (20/20 live).

## Aktivasi M-Plan sisi server (m4-activator.mjs)

Relay bisa mencari, memverifikasi, mem-refresh, mem-pin, dan merotasi akun M-Plan sendiri:
- `quotaOf()` - cek kuota tiap akun via `GET /v1/api/openplatform/coding_plan/remains?business=Agent`
  (`model_remains` ada + sisa mingguan > 0 = punya M-Plan; `status_code 2062` = tidak punya).
- `refreshOAuth()` - refresh token OAuth yang lewat (12 jam) via `POST https://account.minimax.io/oauth2/token`,
  ditulis balik ke `pool-tokens.json`.
- `verify()` - putar kandidat (cursor rotasi supaya semua pool tersisir), pin akun kuota terbesar ke `m4-accounts.json`.
- `markExhausted()` - saat upstream balas 402 atau 50110, akun dilepas dari daftar, coba yang berikutnya.
- Ticker otomatis tiap 15 menit (`POOL_RELAY_M4_TICK_MS`).

Route baru:
| Route | Fungsi |
|---|---|
| `GET /m4/status` | status aktivasi: akun terpinned, sisa kuota, jumlah akun M-Plan |
| `POST /m4/verify` | verifikasi kandidat sekarang (rotasi cursor) |

Scanner sisi laptop: `logs/scan-mplan-untested.py --batch N --workers 8 --save-tokens --write-state --deploy`
(device-code login pakai email+password dari `.env`, cek M-Plan per akun, tulis state + sinkron ke bundle Northflank).

Harga M-Plan (katalog resmi via `GET /public/api/openplatform/charge/combo/products?biz_line=2&cycle_type=1&resource_package_type=7`):
Starter $10 (310001) - Go $22 (320001) - Explore $55 - Build $132 - Scale $200.
Team Plan $10-$132 **tidak** menyertakan M4 (hanya M3.1-Flash). Tidak ada kartu trial.
Rincian lengkap: `logs/JALUR-M4-AKTIVASI.md`.

## Gate token admin (keputusan Bunny 2026-12-11 20:57)

Mode terbuka (`POOL_RELAY_OPEN=1`) membuka endpoint **LLM dan status** tanpa API key
(permintaan owner). Endpoint **kendali** - yang bisa mengubah identitas owner, kredit,
atau posture keamanan relay - dikunci dengan *token admin* terpisah:

| Path | Kenapa dikunci |
|---|---|
| `POST /owner/credential`, `POST /owner/device/*` | pasang/segarkan kredensial owner -> takeover identitas owner |
| `GET/POST /m4/seed`, `POST /m4/verify`, `POST /m4/fleet` | suntik / pin akun M-Plan |
| `GET/POST /relay/credits*` | baca ledger, pindai, pledge, konversi kredit |
| `POST /pool/ranking/refresh` | paksa pindai 1.900 akun (memakai kuota) |
| `POST /relay/checkin/run`, `POST /relay/convert`, `POST /relay/mint-main` | check-in / konversi kredit / sesi utama owner |
| `POST /relay/security`, `/relay/gate`, `/relay/api-mode`, `/m4/rules*`, `/m4/budget`, `/m4/convert/owner`, `/m4/usage*` | ubah posture / budget / aturan relay |

- Token dibaca dari **volume persisten** `relay-state` -> `/app/state/admin-token`,
  diisi runtime dari runtimeFile `/etc/mm/admin-token.gz` (sumber: `secrets/admin-token.txt`, di-gitignore).
- Kirim lewat header `x-relay-admin: <token>` (atau `Authorization: Bearer <token>`).
- **Fail-closed**: kalau token tidak terpasang, semua endpoint kendali balas 401.
- Nilai token tidak pernah masuk log/artifak/laporan - yang direkam hanya panjang + fingerprint 8 hex.

## Variabel lingkungan

| Variabel | Default | Arti |
|---|---|---|
| `POOL_RELAY_PORT` | `20260` | port relay |
| `POOL_RELAY_HOST` | `127.0.0.1` | bind address |
| `POOL_RELAY_API_KEY` | dari `api-key.txt` | key klien relay |
| `POOL_RELAY_OPEN` | `0` (Dockerfile) | `1` = mode terbuka: endpoint LLM + status tanpa API key; endpoint kendali tetap dikunci token admin |
| `POOL_RELAY_MIN_CREDIT` | `20` | minimum kredit akun pool |
| `POOL_RELAY_TURN_TIMEOUT_MS` | `150000` | batas total satu turn agent |
| `POOL_RELAY_TURN_IDLE_MS` | `45000` | batas hening stream |
| `MM_ROTATE_DIR` | `~\.minimax-code-rotate` | folder state pool |
| `POOL_RELAY_M4_ACCOUNT` | - | pin 1 akun pool yang punya kuota M-Plan (dipakai jalur `/m4/*`) |
| `POOL_RELAY_M4_CANDIDATES` | `6` | jumlah akun kandidat yang dicoba untuk M4 |
| `POOL_RELAY_LLM_TRY` | `3` | jumlah akun pool dicoba untuk `/v1/*` (401/402/403 -> ganti akun) |
| `POOL_RELAY_AGENT_TRY` | `4` | jumlah akun pool dicoba untuk buat sesi agent cloud |
| `POOL_RELAY_LLM_ORIGIN` | `https://agent.minimax.io` | override origin endpoint LLM (khusus uji lokal dengan mock server) |
| `POOL_RELAY_M4_TICK_MS` | `900000` | interval aktivator M-Plan (verifikasi kuota + refresh token) |
| `POOL_RELAY_M4_VERIFY_MS` | `900000` | interval pengukuran kuota M-Plan |

## Skrip uji M4

| Skrip | Fungsi |
|---|---|
| `logs/probe-m4-models.mjs` | Ambil daftar model + config dari upstream (bukti ID M4) |
| `logs/probe-m4-live.mjs` | Uji nyata POST ke upstream dengan beberapa kandidat model ID |
| `logs/probe-m4-billing.mjs` | Bedakan credit type2 vs kuota M-Plan |
| `logs/scan-m4-accounts.mjs` | Scan seluruh akun pool: mana yang bisa menjalankan M4 |
| `logs/test-m4-relay.mjs` | 11 pemeriksaan rute M4 + regresi rute lama (relay lokal) |
| `logs/mock-m4-server.mjs` + `logs/test-m4-mock.mjs` | Uji E2O dengan mock upstream (bukti HTTP 200 + model dipaksa) |
| `logs/apply-m4-patch*.mjs` | Skrip patch idempoten yang dipasang ke `pool-relay.mjs` |
| `logs/scan-mplan-subs.mjs` | Cek langganan M-Plan/Token Plan aktif per akun (endpoint `coding_plan/remains`) |
| `logs/activate-m4-account.mjs` | Verifikasi + pin akun M-Plan (lokal dan/atau Northflank) |
| `logs/test-m4-domain.mjs` | 8 pemeriksaan M4 + regresi lewat domain publik `relay.ashan.my.id` |
| `logs/probe-m4-plan.mjs` / `logs/probe-m4-membership.mjs` | Probe endpoint paket/kuota di upstream |
| `logs/test-auth-gate.mjs` | 25 cek auth gate relay sendiri (lokal) |
| `logs/verify-live-hardening.mjs` | 20 cek auth gate via domain publik (live) |
| `logs/audit-relay-surface.mjs` | Audit permukaan relay (dengan & tanpa key) |
| `logs/audit-critical-anon.mjs` | Dampak akses anonim (mint token, turn agent, bocor kredit) |
| `logs/audit-jwt-upstream.mjs` | Cek apakah JWT hasil mint sah langsung ke upstream |
| `logs/audit-entitlement-surface.mjs` | Permukaan entitlement (voucher/balance/combo) |
| `logs/test-ab-ent-07*.mjs` | Uji AB-ENT-07: M4 via jalur lain (model string vs objek, header override, config agent) |
| `logs/FINDINGS-m4-mplan.md` | Laporan temuan audit M-Plan/M4 |
| `logs/DISCLOSURE-minimax-m4.md` | Draft responsible disclosure untuk MiniMax Security Center |

## Task terjadwal

Task Windows **"MiniMaxPoolRelay"** jalan saat logon (delay 30 detik) ->
memanggil `start-relay.ps1`. Verified idempoten: setelah dijalankan tidak ada
proses ganda dan URL tidak berubah.

## URL permanen (named tunnel Cloudflare)

Domain sendiri, tidak berubah lagi:

```
https://relay.ashan.my.id
```

- Tunnel: `mm-relay-pool` (id `fc8b5406-f494-4ec9-baf8-416d3009c940`, account `Kiflyr@gmail.com's Account`)
- Ingress: `relay.ashan.my.id` -> `http://127.0.0.1:20260`
- Credentials: `cloudflared-config.yml` + `cloudflared-fc8b5406-*.json` (salinan lokal)
- DNS: CNAME `relay.ashan.my.id` -> `<tunnel-id>.cfargotunnel.com` (proxied)
- `watchdog.mjs` menjalankan ulang tunnel kalau mati; URL tetap sama.

## Deploy Northflank (aktif 24 jam, laptop boleh mati)

Project `mm-pool-relay` (region europe-west) berisi service `pool-relay`:
relay + named tunnel Cloudflare berjalan di container, jadi `https://relay.ashan.my.id`
tetap hidup walau laptop mati/tidur.

| Komponen | Nilai |
|---|---|
| Project | `mm-pool-relay` (UID 6b11240be03e60b9d7e022ef) |
| Service | `pool-relay` (combined: build dari Git) |
| Plan | `nf-compute-10` (0,1 vCPU / 256 MB) |
| Repo | `github.com/syafaatashan/mm-pool-relay` (kode saja, tanpa rahasia) |
| Bundle | `deploy/nf-relay/` (Dockerfile + entrypoint.sh + app/) |
| Secret | lewat `runtimeFiles` (state pool + kredensial tunnel, gzip+base64) |

Arsitektur: **Northflank = utama** (24/7), **laptop = standby** (tunnel lokal ikut
connect ke named tunnel yang sama; Cloudflare membagi beban ke两者).

Catatan:
- Semua path di modul pool harus `path.join()` (bukan `dir + '\\' + file`) agar jalan di Linux.
- Secret (akun 1900 + password + token tunnel) TIDAK masuk repo; dikirim sebagai runtime file.
- Rebuild: commit + push, lalu `northflank delete service` + `create service combined`
  (repo publik tidak punya webhook build).

## Mengganti akun utama

```powershell
python .\set-main-account.py <email>          # device-flow login, lalu jadi identitas terkunci
python .\set-main-account.py <email> --token-file <file.json>   # pakai token dari file
```

Akun tsb jadi: identitas UI terkunci (app-identity.json), akun pin (app-proxy-account.json),
dan masuk daftar merge (app-extra-accounts.json). Restart relay setelahnya.

## Task terjadwal & watchdog

| Komponen | Fungsi |
|---|---|
| `watchdog.mjs` | Penjaga relay + tunnel (cek tiap 60 detik, auto-restart) |
| task `MiniMaxPoolRelay` | Jalankan `start-relay.ps1` tiap 10 menit (schtasks) |
| `HKCU\...\Run` | Jalankan `run-start-relay.cmd` saat login (fallback) |

## 24/7 (Northflank = utama)

- **Project** `mm-pool-relay` (region europe-west) → service `pool-relay`
  (plan `nf-compute-10`), rebuild dari repo `syafaatashan/mm-pool-relay`.
- Container menjalankan relay + `cloudflared` (named tunnel `mm-relay-pool`) →
  `https://relay.ashan.my.id` tetap hidup walau laptop mati/tidur.
- **Sudah dibuktikan**: tunnel laptop dimatikan, lalu `/health` OK dan
  prompt (buat sesi → turn 1 → turn 2 lanjut sesi sama) LULUS lewat domain.
- Rebuild manual: commit + push, lalu
  `northflank delete service` + `create service combined`
  (repo publik tanpa webhook build).

### Penting: satu file untuk dua tempat

`pool-relay.mjs` dipakai lokal maupun di container. Lokasi modul pool:

```
const DIST = process.env.POOL_RELAY_LIB || path.join(HERE, '..', 'electron-rotate', 'dist', ...);
```

Di container: `POOL_RELAY_LIB=/app` (folder yang berisi `lib/`), dan `app/lib/`
harus berisi `local-api/pool.mjs`, `local-api/auth.mjs`, `cloud-pool.cjs`, dll.
Jangan menyalin `pool-relay.mjs` lokal ke bundle tanpa mempertahankan patch ini.

### Split-brain 2 connector (laptop + Northflank)

Domain dilayani dua connector → device yang sama bisa jatuh ke instance berbeda.
Karena itu mapping device→akun **deterministik** (hash uuid → index ke daftar akun
`.env` yang sama di kedua instance) → agent-list & pembuatan sesi selalu akun sama.
Kalau tidak, muncul `403 session ownership denied`.

## Catatan operasional

- **URL quick tunnel berubah setiap tunnel direstart.** Ambil URL terbaru dari
  `PUBLIC-URL.txt` / `share-url.txt` atau jalankan `start-relay.ps1` lagi
  (URL otomatis ke clipboard). Untuk URL tetap: *named tunnel* Cloudflare
  (butuh akun + domain) - lihat `README-CLOUD-MODE.md` di folder electron-rotate.
- **DNS `trycloudflare.com` butuh ~1 menit** setelah tunnel dibuat;
  `start-relay.ps1` menunggu URL benar-benar bisa diakses.
- **Cloudflare membatasi pembuatan quick tunnel** (429) -> skrip retry 4x, jeda 30 detik.
- **Server MiniMax kadang tidak menutup stream SSE** meski turn selesai;
  relay menutup stream sendiri setelah pesan final assistant diterima
  (+ batas timeout dan idle supaya UI tidak menggantung).
- Semua request keluar tetap ke `https://agent.minimax.io` (server asli).

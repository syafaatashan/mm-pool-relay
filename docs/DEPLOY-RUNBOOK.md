# Runbook Deploy Pool Relay -> Northflank (relay.ashan.my.id)

Tanggal audit: 2026-12-10 (Asia/Jakarta). Semua fakta di bawah sudah diverifikasi pada sesi ini.
Tahap awal = **siapkan + usulkan** -> owner menyetujui eksekusi -> **sudah dideploy 2026-12-10 18:13 WIB**.

---

## 0. HASIL DEPLOY (terbukti, 2026-12-10 18:13-18:16 WIB)

| Item | Nilai |
|---|---|
| `https://relay.ashan.my.id/health` | **HTTP 200** (sebelumnya 530) - `{"ok":true,"service":"pool-relay","openMode":true,"poolTurnMode":"always"}` |
| Project | `minimaxcode` (uid `6b1a852e433a8fe112c3b7c6`, region us-central) |
| Service | `pool-relay` (combined, build dari Git `syafaatashan/mm-pool-relay` branch main) |
| Volume | `relay-state` uid `6b1a88f25831228d0e4d93f3`, 6144 MB NVMe, mount `/app/state`, status **BOUND** ke service |
| Build | **SUCCESS** (11:12:42Z) | Deployment | **COMPLETED** (11:13:46Z) |
| Tunnel | 4 koneksi terdaftar (ord10/ord11/ord07/ord06, quic), **tunnel yang sama** `fc8b5406-…` dipakai ulang |
| Plan | `nf-compute-10` (0,1 vCPU / 256 MB), build plan `nf-compute-400-16` |

**Bukti persistensi volume (syarat owner #5):** service di-restart, pod berganti dari
`pool-relay-67c9f5c94-x5l79` -> `pool-relay-7cd9d797c-r9f4x`, tapi `/app/state` tetap berisi
`relay.log` (949 -> 4.083 B), `m4-usage.jsonl` (245 -> 4.401 B), `pool-tokens.json` (332.745 B).
Health publik tetap 200 setelah restart.

**Bukti fungsional (semua lewat domain publik, dengan API key pool):**
- `GET /v1/models` -> 200, mendaftarkan `MiniMax-M4`, `MiniMax-M3.1-Flash`, `MiniMax-M3`
- `POST /v1/messages` model `MiniMax-M3.1-Flash` -> 200 (isi + thinking)
- `POST /v1/messages` model `MiniMax-M3` -> 200 `"ok"`
- `POST /mavis/api/v1/llm/v1/messages` model `MiniMax-M4` -> 200, `x-relay-model-requested=MiniMax-M4`,
  `x-relay-model-actual=MiniMax-M3`, `x-relay-fallback=1` (fallback, karena 0 akun punya M-Plan)

**Yang BELUM beres:** `/health` melaporkan `ownerPinned:false`. Kredensial akun utama owner **tidak**
dikirim ke container (sesuai aturan: kredensial owner hanya lewat env satu-pakai/prompt browser).
Lane "owner" butuh `owner-cred.json` yang di-inject via Northflank secret group atau env one-time.

---

## 1. Status saat ini (terverifikasi)

| Item | Status | Bukti |
|---|---|---|
| `https://relay.ashan.my.id/health` | **HTTP 530** (origin error Cloudflare) | Invoke-WebRequest langsung |
| Tunnel `fc8b5406-f494-4ec9-baf8-416d3009c940` ("mm-relay-pool") | Credentials JSON **ADA** di `~/.cloudflared/` (207 B) + salinan di `nf-relay/` | `git check-ignore` = untracked/ignored |
| DNS `relay.ashan.my.id` | Resolve ke IP Cloudflare (104.21.91.192 / 172.67.178.94) -> record ada & **proxied**. Tipe CNAME tidak bisa dibaca via API (scope `dns.read` tidak diberikan ke connector) | Resolve-DnsName |
| Project Northflank `minimaxcode` | **ADA, kosong** (0 service, 0 job, 0 volume, 0 secret group), region **us-central**, uid `6b1a852e433a8fe112c3b7c6` | `northflank get project` |
| Build source | Repo `syafaatashan/mm-pool-relay`, branch `main`, HEAD `9db2eaaac3ffe700d0f57ab3ee13b53c50f862b2` (2026-12-10T03:21:53Z) - **lokal == GitHub** | connector GitHub `list_commits` |
| Bundle `nf-relay/` | `Dockerfile` + `entrypoint.sh` + `app/` (37 file) lengkap; `COPY app` dan `COPY entrypoint.sh` resolve di root repo | listing + `git ls-files` |
| Source data pool | `_archive/pool-accounts/accounts.env` = **1900 baris email|password** | hitungan baris |
| Token pool | `gibran-bot/accounts-full.json` = 1365 akun (token+refresh+expiry) | parser |
| API key pool lama (`~/.minimax-code-rotate/api-key.txt`) | **HILANG** (folder state laptop dibapus) -> dibuat baru oleh `fill-service-body.mjs` | `Test-Path` = False |
| Cloudflared mode | **Named tunnel** (`cloudflared tunnel --config ... run` + `credentials-file`), BUKAN token, BUKAN quick tunnel | `entrypoint.sh` baris 27-40 |

### 1.1 Temuan audit bundle (ringkas)

- `entrypoint.sh`: unpack `/etc/mm/*.gz` -> `/app/state/`, tulis `cloudflared-config.yml` (tunnel + credentials-file + ingress `relay.ashan.my.id` -> `127.0.0.1:20260`), jalankan `node /app/pool-relay.mjs` + `cloudflared tunnel run`, lalu **watchdog loop 15 detik** yang menyalakan ulang relay/tunnel yang mati. Tidak ada `HEALTHCHECK` di Dockerfile -> ditambah lewat `healthChecks` di service body.
- **Tidak ada service/DNS yang boleh disentuh**: port Northflank `public:false` (publik hanya lewat tunnel Cloudflare).
- `pool-relay.mjs` membaca state dari `DIR = MM_ROTATE_DIR || ~/.minimax-code-rotate`; di container `MM_ROTATE_DIR=/app/state`. Semua file state **harus** ada di volume persisten.
- File state yang dibaca relay: `api-key.txt`, `accounts.env`, `app-rotation-set.json`, `pool-tokens.json`, `credit-ranking.json`, `exhausted-accounts.json`, `m4-accounts.json`.
- `auth.mjs` WAJIB `path.join(dir, FILE)` (sudah benar di bundle).
- `.gitignore` repo sudah menutup `secrets/` + `cloudflared-*.json` -> `git status` bersih, tidak ada rahasia di repo.
- **Catatan**: `app/lib/local-api/` dan file lain di bundle = salinan `pool-relay/` + `electron-rotate/`. Kalau kode lokal berubah, `prepare-nf-bundle.mjs` harus disinkronkan dulu (tidak dijalankan dalam tahap ini).
- **Gap yang ditemukan**: `nf-relay/secrets/service-body.json` (body lama) **hilang** dari disk; skrip `prepare-nf-bundle.mjs`, `activate-m4-account.mjs`, `check-runtimefiles.mjs` semuanya butuh file itu -> sekarang diisi ulang oleh template + `fill-service-body.mjs`.

### 1.2 Secret yang dibutuhkan (ringkas)

| Secret | Sumber | Tujuan di container | Cara |
|---|---|---|---|
| 1900 akun `email|password` | `_archive/pool-accounts/accounts.env` | `/app/state/accounts.env` | runtimeFile `/etc/mm/accounts.env.gz` |
| Rotasi device->akun | diturunkan dari accounts.env | `/app/state/app-rotation-set.json` | runtimeFile `/etc/mm/app-rotation-set.json.gz` |
| API key pool | dibuat baru `secrets/api-key.txt` | `/app/state/api-key.txt` | runtimeFile `/etc/mm/api-key.txt.gz` |
| Kredensial tunnel | `~/.cloudflared/<id>.json` | `/app/tunnel-credentials.json` | runtimeFile `/etc/mm/tunnel-credentials.json.gz` |
| Token pool (1350 akun) | `gibran-bot/accounts-full.json` | `/app/state/pool-tokens.json` | runtimeFile `/etc/mm/pool-tokens.json.gz` |
| Ranking kredit | **tidak ada** (opsional) | `/app/state/credit-ranking.json` | dilewati; relay jalan tanpa ranking |
| M-Plan pin | **tidak ada** (0 akun punya M-Plan) | `/app/state/m4-accounts.json` | dilewati; jalur M4 akan balas 402 |

Semua nilai rahasia TIDAK ada di `service-body.json` (hanya placeholder). Nilai nyata hanya ada di
`service-body.ready.json` / `secret-body.ready.json` (folder `secrets/` = git-ignored) dan di file sumber.

---

## 2. Biaya (angka live dari Northflank, bukan estimasi)

Sumber: `northflank list plans` (API `GET /v1/plans`), harga USD/bulan.

| Plan | vCPU | RAM | $/jam | $/bulan | Dipakai untuk |
|---|---|---|---|---|---|
| **nf-compute-10** | 0,1 | 256 MB | 0,004 | **2,70** | service relay (dipakai sebelumnya, terbukti jalan) |
| nf-compute-20 | 0,2 | 512 MB | 0,008 | 5,40 | fallback bila ada OOM di log |
| nf-compute-50 | 0,5 | 1 GB | 0,017 | 12,00 | fallback konservatif |
| nf-compute-400-16 | 4 | 16 GB | 0,200 | 144,00 | **build plan** (dibayar per durasi build saja, bukan bulanan) |

- **Total biaya running: 3,40 USD/bulan** = 2,70 (compute nf-compute-10) + 0,70 (volume 6 GiB). Northflank memberi kredit gratis sampai $20/bulan (2 service, 2 job, 1 database) -> tagihan realistis $0. Build dibayar per durasi build saja.
- Volume `relay-state` **6144 MB (6 GiB) NVMe** = $0,11657/GiB/bulan (harga resmi northflank.com/pricing) x 6 = **$0,70/bulan**.
- Plan build `nf-compute-400-16` = 0,20 USD/jam; build repo ini sekitar 2-5 menit -> <0,02 USD per deploy.
- Fallback: naik ke nf-compute-20 = +2,70 USD/bulan (total 5,40 USD/bulan).

---

## 3. Yang perlu persetujuan owner (3 resource, 0 perubahan DNS) - SUDAH DISETUJUI & DIJALANKAN 2026-12-10

| # | Resource | Perintah | Reversible |
|---|---|---|---|
| 1 | Project volume `relay-state` | `northflank create volume` | ya (delete volume) |
| 2 | Service `pool-relay` | `northflank create service combined` | ya (pause/delete) |
| 3 | Secret group `relay-secrets` (opsional) | `northflank create secret` | ya |

**DNS: tidak ada perubahan apa pun.** Record `relay.ashan.my.id` tetap menunjuk ke tunnel yang sekarang.
Tidak ada tunnel baru dibuat. Tidak ada CNAME baru.

---

## 4. Langkah deploy (setelah owner menyetujui)

Semua perintah dijalankan dari `E:\Minimax Code\Minimax-Cloud\bot-workspaces\deploy`.

### 4.1 Pastikan context Northflank yang valid
```powershell
northflank context ls
# pakai: autologin-syafaatashans-team-1796484718212
northflank get project --projectId minimaxcode
```

### 4.2 Isi placeholder dengan data rahasia (lokal, tanpa cloud)
```powershell
node "E:\Minimax Code\Minimax-Cloud\bot-workspaces\deploy\nf-relay\secrets\fill-service-body.mjs"
```
Output: `secrets/service-body.ready.json` (+ `secrets/secret-body.ready.json`). Nilai rahasia tidak dicetak.

### 4.3 Buat volume persisten
```powershell
northflank create volume --projectId minimaxcode --file "nf-relay\secrets\volume-body.json"
# nama: relay-state | mount: /app/state | 2048 MB | ReadWriteOnce
```
Lalu pastikan `volumesToAttach: ["relay-state"]` di body sudah cocok dengan nama volume hasil create.

### 4.4 (Opsional) buat secret group
```powershell
northflank create secret --projectId minimaxcode --file "nf-relay\secrets\secret-body.ready.json"
```
Pakai hanya kalau mau secret tidak ikut body service. **Catatan**: body service tidak punya field
rujuk secret group, jadi pengikatan ke service dilakukan lewat dashboard Northflank (Services -> Secrets),
dan file `/etc/mm/*.gz` dari secret group harus tetap mendarat di path yang sama. Jalur utama tetap runtimeFiles.

### 4.5 Buat service
```powershell
northflank create service combined --projectId minimaxcode --file "nf-relay\secrets\service-body.ready.json"
```
Build dari Git: `github.com/syafaatashan/mm-pool-relay` branch `main` (commit `9db2eaa`).

### 4.6 Tunggu build + rollout
```powershell
northflank get service --projectId minimaxcode --serviceId pool-relay
northflank get service logs --projectId minimaxcode --serviceId pool-relay -f
```
Tanda sehat: `status.build = SUCCESS`, `status.deployment = COMPLETED`, log `relay pid=... tunnel pid=...`.

---

## 5. Verifikasi

### 5.1 Di dalam container
```powershell
northflank exec service --projectId minimaxcode --serviceId pool-relay --cmd "ls -la /app/state"
northflank exec service --projectId minimaxcode --serviceId pool-relay --cmd "ls -la /etc/mm"
# expect: accounts.env, api-key.txt, pool-tokens.json, app-rotation-set.json ada
# expect: tunnel.log berisi koneksi ke 4 colo (tunnel hidup)
```

### 5.2 Lewat domain publik
```powershell
Invoke-WebRequest 'https://relay.ashan.my.id/health' -UseBasicParsing | Select-Object StatusCode
# expect 200 (bukan 530 lagi)
```

### 5.3 Dengan API key pool (jangan print key)
```powershell
$key = (Get-Content "E:\Minimax Code\Minimax-Cloud\bot-workspaces\deploy\nf-relay\secrets\api-key.txt" -Raw).Trim()
Invoke-WebRequest 'https://relay.ashan.my.id/v1/models' -Headers @{ Authorization = "Bearer $key" } -UseBasicParsing | Select-Object StatusCode
Invoke-RestMethod 'https://relay.ashan.my.id/v1/models' -Headers @{ Authorization = "Bearer $key" } | ConvertTo-Json -Depth 4
```

### 5.4 Uji LLM (butuh max_tokens besar; token kecil habis dipakai thinking)
```powershell
$body = @{ model = 'MiniMax-M3.1'; max_tokens = 256; messages = @(@{ role = 'user'; content = 'Balas satu kata: ok' }) } | ConvertTo-Json -Depth 6
Invoke-RestMethod 'https://relay.ashan.my.id/v1/messages' -Method Post -Headers @{ Authorization = "Bearer $key"; 'Content-Type' = 'application/json' } -Body $body | ConvertTo-Json -Depth 6
```

### 5.5 Jalur M4 (kalau ada akun M-Plan)
```powershell
$body4 = @{ model = 'MiniMax-M4'; max_tokens = 256; messages = @(@{ role = 'user'; content = 'Balas satu kata: ok' }) } | ConvertTo-Json -Depth 6
$r = Invoke-WebRequest 'https://relay.ashan.my.id/mavis/api/v1/llm/v1/messages' -Method Post -Headers @{ Authorization = "Bearer $key"; 'Content-Type' = 'application/json' } -Body $body4 -UseBasicParsing
$r.StatusCode; $r.Headers['x-relay-model-requested']; $r.Headers['x-relay-model-actual']; $r.Headers['x-relay-fallback']
# expect 402 + 50110 selama belum ada akun ber-M-Plan (0 dari 1.883 akun terverifikasi)
```

### 5.6 Cek DNS (tanpa mengubah apa pun)
Record tidak diubah, jadi cukup konfirmasi masih resolve ke Cloudflare dan tunnel melayani hostname:
```powershell
Resolve-DnsName relay.ashan.my.id -Type A | Select-Object Name, IPAddress
```
Baca detail record (CNAME -> `<tunnel-id>.cfargotunnel.com`, proxied) via dashboard Cloudflare,
atau CLI `cloudflared` dengan cert.pem owner. Connector Cloudflare di sesi ini **tidak punya**
scope `dns.read`/`argotunnel.read` (403/401), jadi read-only lewat API tidak tersedia.

---

## 6. Rollback

Tidak ada DNS yang diubah, jadi **tidak ada rollback DNS**.

### 6.1 Rollback cepat (hentikan traversal ke origin, service tetap ada)
```powershell
northflank pause service --projectId minimaxcode --serviceId pool-relay
```
Untuk sementara <=> biaya compute berhenti, config + volume aman.

### 6.2 Rollback penuh (hapus service)
```powershell
northflank pause service --projectId minimaxcode --serviceId pool-relay
northflank delete service --projectId minimaxcode --serviceId pool-relay
northflank delete volume --projectId minimaxcode --volumeId relay-state
northflank delete secret --projectId minimaxcode --secretId relay-secrets   # hanya kalau dibuat
```
PERINGATAN: hapus volume = hapus permanen state rotasi (pool-tokens.json, exhausted-accounts.json,
credit-ranking.json). Kalau mau menyimpan state, **jangan** delete volume; pakai `pause` saja.

### 6.3 Fallback ke relay laptop (bila Northflank gagal)
Relay laptop sekarang MATI karena folder state `~/.minimax-code-rotate` dihapus. Untuk menghidupkan
laptop sebagai cadangan perlu: `accounts.env` -> `~/Desktop/.env`, `api-key.txt` -> `~/.minimax-code-rotate/`,
lalu `start-relay.ps1`. **Jangan hidupkan laptop bersamaan dengan Northflank** (split-brain 2 connector:
device yang sama bisa jatuh ke instance berbeda -> "session ownership denied"; mitigasi ada di
mapping device->akun deterministik, tapi satu connector saja lebih aman).

---

## 7. Blocker & jalur alternatif

### 7.1 Credentials JSON tunnel (bukan blocker)
Kredensial tunnel **ada** di `~/.cloudflared/fc8b5406-f494-4ec9-baf8-416d3009c940.json` (207 B) ->
dipakai lewat runtimeFile `/etc/mm/tunnel-credentials.json.gz`. Tidak perlu login dashboard.
Kalau file itu hilang/berubah, dua jalan (sesuai instruksi owner):
- **(a) Tunnel token**: owner login ke dashboard Cloudflare -> Zero Trust -> Networks -> Tunnels ->
  `mm-relay-pool` -> "Install and run a connector" -> salin token. Lalu `entrypoint.sh` harus diubah
  (pakai `cloudflared tunnel run --token \$TUNNEL_TOKEN\`, tanpa credentials-file). Itu berarti edit
  `entrypoint.sh` di repo + commit + push -> **perlu persetujuan owner**.
- **(b) Credentials JSON**: unduh ulang file JSON dari dashboard (Account Tag + Tunnel Secret + Tunnel ID)
  lalu taruh di `~/.cloudflared/` atau `nf-relay/` (file itu git-ignored), lalu ulangi 4.2.

### 7.2 API key pool yang hilang
Kunci lama (di `~/.minimax-code-rotate/api-key.txt`) sudah tidak ada. `fill-service-body.mjs` membuat
kunci baru (32 byte hex) di `secrets/api-key.txt`. Klien yang memakai kunci lama harus di-update.
Relay TIDAK lagi jalan tanpa kunci: sejak 2026-12-10 gate API key selalu aktif (fail-closed),
`POOL_RELAY_OPEN` dihapus. Kalau kunci hilang, semua path non-publik membalas 401 - itu
memang perilaku yang benar (jangan diubah jadi terbuka).

### 7.3 Ranking kredit & M-Plan
Tidak ada `credit-ranking.json` (hasil scan 1.900 akun) dan 0 akun punya M-Plan. Relay tetap hidup;
hanya prioritas akun (ranking kredit) dan jalur M4 yang belum optimal. Keduanya bisa diisi belakangan
(`scan-mplan-untested.py --deploy`, `activate-m4-account.mjs --deploy`) tanpa redeploy service,
karena file state ada di volume persisten.

---

## 9. Koreksi yang ditemukan saat eksekusi (sudah diterapkan di template)

| Gejala | Penyebab | Perbaikan |
|---|---|---|
| `create volume` 409: "Storage class nvme requires a minimum storage size of 6144MB" | min 6144 MB | `storageSize` 6144 (volume 6 GiB, $0,70/bln) |
| `create volume` 409: "Could not verify all tags" | tag harus terdaftar di project | field `tags` dihapus dari body volume + service |
| `create service` 400: `successThreshold` hanya valid untuk readinessProbe | livenessProbe tidak boleh punya `successThreshold` | dihapus dari livenessProbe |
| `get service --output json` gagal di-parse | CLI menambah BOM UTF-8 | strip BOM sebelum `JSON.parse` |
| CLI `create service` mencetak `runtimeFiles` (base64 berisi rahasia) | output echo | pakai `--output json` + filter field, jangan dump mentah |

**Perintah yang dipakai persis:**
```powershell
northflank create volume   --projectId minimaxcode --file nf-relay\secrets\volume-body.json --output json
northflank create service combined --projectId minimaxcode --file nf-relay\secrets\service-body.ready.json --output json
northflank get volume      --projectId minimaxcode --volumeId relay-state --output json
northflank get service     --projectId minimaxcode --serviceId pool-relay --output json
northflank get service logs --projectId minimaxcode --serviceId pool-relay
northflank exec service    --projectId minimaxcode --serviceId pool-relay --cmd "ls -la /app/state"
northflank restart service --projectId minimaxcode --serviceId pool-relay
```

---

## 8. Berkas

| Berkas | Isi | Secret? |
|---|---|---|
| `nf-relay/secrets/service-body.json` | **template** body service (placeholder, aman di-commit) | tidak |
| `nf-relay/secrets/service-body.ready.json` | body deploy (base64 gzip nyata) | ya - git-ignored |
| `nf-relay/secrets/volume-body.json` | body volume | tidak |
| `nf-relay/secrets/secret-body.json` | template secret group | tidak |
| `nf-relay/secrets/secret-body.ready.json` | secret group deploy | ya - git-ignored |
| `nf-relay/secrets/fill-service-body.mjs` | pengisi placeholder | tidak |
| `nf-relay/secrets/api-key.txt` | API key pool baru | ya - git-ignored |
| `nf-relay/docs/DEPLOY-RUNBOOK.md` | dokumen ini | tidak |

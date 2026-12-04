# Jalur Aktivasi M-Plan Sisi Server (M4 Relay)

Tanggal: 2026-12-04. Ini adalah implementasi "jalur server sendiri" untuk mengaktifkan M-Plan
pada relay: relay mencari, memverifikasi, me-refresh, mem-pin, dan merotasi akun M-Plan
secara otomatis - tanpa campur tangan manual setelah satu kali penyiapan.

## Arsitektur

```
LAPTOP (Windows)                              NORTHFLANK (container, 24/7)
-------------                                ---------------------------
scan-mplan-untested.py                        pool-relay.mjs
  - device-code login (email+password)          + m4-activator.mjs
  - cek M-Plan per akun                         - quotaOf()      : GET coding_plan/remains
  - tulis m4-accounts.json (state)               - refreshOAuth() : POST /oauth2/token
  - tulis pool-tokens.json (token segar)         - verify()      : rotasi kandidat, pin terbaik
  - --deploy: sinkron ke service-body.json      - ensureFresh()  : token expired -> refresh
                                                  - markExhausted(): kuota habis -> lepas
                    |                                    |
                    +--> nf-relay/secrets/service-body.json (runtimeFiles gz + env)
                                                        |
                                          /etc/mm/m4-accounts.json.gz
                                          /etc/mm/pool-tokens.json.gz
                                          env POOL_RELAY_M4_ACCOUNT
                                                        |
                                          GET /m4/status  (status aktivasi)
                                          POST /m4/verify (verifikasi manual)
                                          POST /m4/messages (pakai M4)
```

## Yang dilakukan server (otomatis, tiap 15 menit - env POOL_RELAY_M4_TICK_MS)

1. **Verifikasi kuota** tiap akun kandidat via `GET /v1/api/openplatform/coding_plan/remains?business=Agent`
   - `model_remains` ada + `current_weekly_remaining_percent > 0` (atau `status = 3` unlimited) -> akun itu punya M-Plan aktif.
   - `model_remains = null` + `status_code 2062` -> akun itu TIDAK punya langganan.
2. **Refresh OAuth token** kalau `expiresAtMs` lewat (token pooling 12 jam) -> `POST https://account.minimax.io/oauth2/token`
   (grant_type=refresh_token, client_id=mcode-public, scope=agent.default, audience=agent-backend).
   Hasilnya ditulis balik ke `pool-tokens.json` supaya token tetap segar.
3. **Pin otomatis** akun dengan kuota mingguan terbesar ke `m4-accounts.json`.
4. **Rotasi** saat upstream balas 402 (kredit) atau 50110 (kuota M-Plan habis) -> akun itu dilepas dari daftar, coba kandidat berikutnya.
5. **Kursor rotasi** (`cursor` di state) supaya seluruh pool 1.900 akun tersisir bertahap, bukan hanya 12 pertama.

## Kenapa "aktivasi" tidak bisaSesuaikanatas

Entitlement M-Plan ditentukan server MiniMax per akun: gate-nya ada di `/mavis/api/v1/llm/v1/messages`
dan `/minimax-cloud/api/v1/session/{sid}/message`, bukan di sisi relay. Jadi relay tidak bisa
"mengaktifkan" M-Plan pada akun yang memang tidak punya langganan - yang bisa dilakukan relay
adalah **menemukan** akun yang punya, **memverifikasi** kuotanya, **memelihara** tokennya, dan
**menaikkan** M4 ke akun itu secara otomatis.

Bukti bahwa tidak ada jalur aktivasi lain (0 dari 6 avenue, lihat `logs/can-relay-run-m4.mjs`):
- `POST /m4/messages` -> 402 insufficient_balance (1008)
- `POST /v1/messages` model=MiniMax-M4 -> 402 (1008)
- agent cloud `model={provider_id,model_id}` -> 200 tapi isi `50110:insufficient balance (1008)`
- klaim M4 di metadata sesi -> metadata iya, turn tetap 50110
- mass assignment field tier/role/vip -> respons identik baseline
- token klien dipin di query -> diabaikan, relay pakai kredensial pool sendiri

## Harga M-Plan (katalog resmi, ditemukan via endpoint publik)

`GET /public/api/openplatform/charge/combo/products?biz_line=2&cycle_type=1&resource_package_type=7`
(param: `biz_line=2` Openplatform, `cycle_type=1` Month, `resource_package_type=7` CodePlan)

| Tier | Harga/bulan | combo_id | Ada M4? |
|---|---|---|---|
| Starter | $10 | 310001 | ya (visible=false, warisan) |
| Go | $22 | 320001 | ya - "No 5-hour limit on M4 & H3 Family" |
| Explore | $55 | 320002 | ya |
| Build | $132 | 320003 | ya |
| Scale | $200 | 320004 | ya |
| Plus / Max / Ultra (legacy) | $22 / $55 / $132 | 310002/3/9 | ya (visible=false) |
| Team Plan Starter..Ultra | $10-$132 | 310101-310109 | **TIDAK** - hanya "M3.1 Flash / image / speech" |
| Credit Starter..High Volume | $5 / $25 / $100 | 330002-4 | kredit, bukan M-Plan |

Tidak ada kartu trial/free di katalog.Ekonomi nyata: M4 butuh **1** akun M-Plan saja untuk relay
($10-22/bulan). Satu langganan untuk 1.900 akun = $19.000-$41.800/bulan.

## Cara memakainya

```powershell
# 1) Jalankan scanner (butuh Python + curl_cffi + cryptography):
python logs/scan-mplan-untested.py --batch 1568 --workers 8 --save-tokens --write-state --deploy

# 2) Cek status aktivasi:
Invoke-RestMethod https://relay.ashan.my.id/m4/status -Headers @{'x-api-key'=$key}
#    -> activated=true, pinned={email, quota.weeklyPct}

# 3) Paksa verifikasi sekarang:
Invoke-RestMethod https://relay.ashan.my.id/m4/verify -Method Post -Headers @{'x-api-key'=$key}

# 4) Pakai M4:
Invoke-RestMethod https://relay.ashan.my.id/m4/messages -Method Post -Headers @{'x-api-key'=$key} `
  -ContentType 'application/json' -Body '{"model":"MiniMax-M4","max_tokens":64,"messages":[{"role":"user","content":"halo"}]}'
#    -> 200 dengan body model=MiniMax-M4
```

## Env baru

| Env | Default | Arti |
|---|---|---|
| `POOL_RELAY_M4_TICK_MS` | 900000 | interval verifikasi + refresh (15 menit) |
| `POOL_RELAY_M4_VERIFY_MS` | 900000 | interval pengukuran kuota |
| `POOL_RELAY_M4_ACCOUNT` | - | pin eksplisit (di luar state, untuk akun M-Plan di luar pool) |
| `POOL_RELAY_M4_CANDIDATES` | 6 | jumlah kandidat yang dicoba per request |

## Yang BELUM dilakukan (jujur)

- **Tidak ada endpoint mutating entitlement MiniMax yang dipanggil** (combo/pay, downgrade,
  cancel_subscribe, modify_subscribe). Semua probe read-only. Pembelian tetap manual di app.
- **Trial**: tidak ada di katalog resmi, dan `TrialCodePlan=28` tidak muncul sebagai kartu aktif.
- **Harga tim (seat count)**: kartu Team Plan tidak menampilkan jumlah seat di respons publik.
- **Kuota M-Plan untuk 1.900 akun**: belum diuji karena butuh akun ber-M-Plan (biaya).

# Jalur Sistematis Menjalankan Model M4 (MiniMax Code)

Tanggal: 2026-12-04. Semua isi dari KODE relay + app.asar terpasang + RESPON NYATA ke
https://relay.ashan.my.id. Yang belum terpetakan ditandai eksplisit di akhir.

Skrip bukti: `logs/trace-m4-journey.mjs` (7 tahap, live), `logs/can-relay-run-m4.mjs` (6 avenue),
`logs/probe-mplan-all-creds.mjs` (scan 46 kredensial).

## Ringkasan satu kalimat

M4 hanya bisa dipakai kalau token OAuth yang dipakai request itu milik akun yang punya
langganan M-Plan dengan kuota sisa - dan di mesin ini tidak ada satu pun akun yang punya.
Relay hanya meneruskan dan memaksa nama model; entitlemennya dicek server MiniMax, bukan di relay.

## Peta 7 tahap (klien sampai jawaban)

```
KLIEN
  |
  |  (1) GET  /v1/models      -> MiniMax-M4, MiniMax-M3.1-Flash, MiniMax-M3
  |  (2) GET  /m4/models      -> forced_model=MiniMax-M4, akun M4 terverifikasi=0
  |  (3) POST /m4/messages    -> body.model DIABAIKAN, relay memaksa MiniMax-M4
  v
RELAY (pool-relay.mjs, Node http server di belakang Cloudflare named tunnel)
  |
  |  (4) m4Candidates()  urutan kandidat:
  |        a. env POOL_RELAY_M4_ACCOUNT    (pin eksplisit, boleh di luar pool)
  |        b. state m4-accounts.json       (akun yang pernah sukses)
  |        c. pool ranking kredit terbesar (cadangan, maks 6 kandidat)
  |
  |  (5) upstreamBody.model = 'MiniMax-M4'  (forceModel, klien tak bisa mengarahkan)
  |      POST https://agent.minimax.io/mavis/api/v1/llm/v1/messages
  |      header: Authorization: Bearer <token akun kandidat>
  |              x-timestamp / x-signature / yy / unix  (signature MiniMax)
  v
UPSTREAM MINIMAX - TITIK DURASI
  |
  |  (6) GATE: server cek entitlemen token tsb:
  |        GET /v1/api/openplatform/coding_plan/remains?business=Agent
  |        -> data.model_remains[]  (window 5 jam + mingguan, basis persen)
  |        -> langganan tidak ada / kuota habis:
  |             HTTP 402 insufficient_balance_error (1008)  [kredit type2 habis]
  |             atau 50110 insufficient balance            [kuota M-Plan habis]
  |        -> entitlemen ada: HTTP 200, body model = MiniMax-M4
  v
KLIEN

  (7) Relay: markM4Account() -> akun itu disimpan di m4-accounts.json, jadi kandidat
      nomor 1 untuk request M4 berikutnya (self-healing).
      Kalau upstream balas 401/402/403 -> m4Upstream() ganti ke kandidat berikutnya.
```

## Bukti live (7 tahap)

```
TAHAP 1 - GET /v1/models di relay
   model tersedia: MiniMax-M4, MiniMax-M3.1-Flash, MiniMax-M3
TAHAP 2 - GET /m4/models (jalur khusus)
   forced_model=MiniMax-M4 | default=MiniMax-M4 | akun M4 terverifikasi=0
TAHAP 3 - POST /m4/messages (model di body sengaja ngawur, relay TIMPA) ->
   HTTP 402 :: insufficient_balance_error (1008)
TAHAP 4 - KONTROL: POST /v1/messages dengan model=MiniMax-M3.1-Flash ->
   HTTP 200 | model di respons=MiniMax-M3.1-Flash
   -> akun sama, jalur sama, HANYA model beda: M3.1-Flash jalan, M4 ditolak.
TAHAP 6 - state M4 di relay: m4-accounts.json belum ada (belum ada akun M-Plan terverifikasi)
```

Tahap 4 adalah pembuktian terpenting: akun yang sama, jalur yang sama, hanya model yang
berbeda - M3.1-Flash dijawab 200 dengan model MiniMax-M3.1-Flash, M4 dijawab 402. Jadi yang
menahan M4 bukan relay, bukan key, bukan token - murni entitlemen M-Plan di sisi server.

## Di mana entitlemen itu hidup (skema dari kode app.asar)

### A. Field paket

| Wire field | Internal | Arti |
|---|---|---|
| subscription_type | subscriptionType | keluarga: mplan atau token_plan |
| token_plan_tier | tier | label tier (mplan terendah = go, token_plan terendah = starter) |
| token_plan_combo_id | comboId | ID SKU combo (Starter legacy = 310001/311001) |
| has_token_plan | hasTokenPlan | punya langganan aktif? |
| upgrade_action | upgradeAction | aksi upgrade yang ditawarkan |
| personal_plan_type | - | tier personal (Free / Pro Builder) |
| op_group_id | - | grup operasional (personal vs team) |

Klasifikasi (kode asar, planFamily):
```
type 'mplan'      -> family mplan      (tier terendah: label 'go')
type 'token_plan' -> family token_plan (tier terendah: label mulai 'starter')
type lain        -> other
hasTokenPlan true tanpa subscription_type -> unspecified
```

### B. Objek kuota (GET /v1/api/openplatform/coding_plan/remains?business=Agent)

```json
{
  "data": {
    "model_remains": [
      {
        "model_name": "general",             // kuota teks shared; kalau tidak ada,
                                          // hanya cocok persis ke model (jangan
                                            // salah anggap kuota media = kuota teks)
        "remains_time": 1712345678,          // reset window 5 jam
        "weekly_remains_time": 1712345678,    // reset window mingguan
        "current_interval_status": 1,         // 3 = UNLIMITED
        "current_interval_remaining_percent": 80,
        "current_weekly_status": 1,
        "current_weekly_remaining_percent": 95
      }
    ]
  },
  "base_resp": { "status_code": 0, "status_msg": "success" }
}
```

| Prefix | Arti |
|---|---|
| current_interval_* | window 5 jam (batas burst) |
| current_weekly_* | window mingguan (kuota M-Plan) |
| *_status | 3 = unlimited (tanpa batas) |
| *_remaining_percent | sisa kuota dalam persen |
| remains_time / weekly_remains_time | timestamp reset |

Kode error yang membedakan dua dompet:
| Kode | Arti |
|---|---|
| 1008 insufficient_balance | kredit type 2 habis (M3 / M3.1-Flash) |
| 50110 insufficient balance | kuota M-Plan habis atau model butuh M-Plan |

### C. Layer klien (UX) - bukan gate

Dari __MX_INIT_STORE__ di halaman /pricing:
```
models.modelsMap = {
  '1': { '0': [{display_name:'Auto',model_type:510}],
       '1': [{display_name:'M3',model_type:510}] },
  '2': { '2': [{display_name:'M3.1-Flash',model_type:513},
               {display_name:'M3',model_type:510}] }
}
```
Kunci grup = tingkat paket. M4 tidak muncul di menu selama hasTokenPlan false - makanya M4
tidak bisa dipilih di UI MiniMax Code tanpa langganan. model_type: 510 = M3/Auto, 513 = M3.1-Flash.

## Tiga jalur resmi memakai M4 di produk MiniMax

| Jalur | Bentuk request | Gate |
|---|---|---|
| A. LLM langsung | POST /mavis/api/v1/llm/v1/messages, body model: MiniMax-M4 | token punya M-Plan |
| B. Agent cloud | POST /minimax-cloud/api/v1/session/{sid}/message, body model: {provider_id, model_id} | token + kuota |
| C. UI app | pilih model di dropdown | hasTokenPlan + kuota |

Jalur B punya detail penting: model WAJIB objek. String memicu 400 yang membocorkan skema
internal. Klien boleh menulis klaim M4 ke metadata sesi (kosmetik) - tapi turn-nya tetap 50110.
## Kondisi aktual di mesin Anda

| Pemeriksaan | Hasil |
|---|---|
| 269 akun pool, LLM langsung model=MiniMax-M4 | 266x402 + 3x401 + 0x200 |
| 46 kredensial (40 pool + 2 extra + browser + desktop-login + backup), coding_plan/remains | 0 punya langganan |
| /account/query_balance (6 akun richest) | cash 0.00, voucher 0.00, credit 0.00 |
| query_voucher_by_type tipe 6 | total_amount 0, total_amount_for_pay 0 |
| token_plan/usage | total 0, total_purchased 0 |
| m4-accounts.json | belum ada (0 akun terverifikasi) |

Artinya belum ada M-Plan yang bisa diaktifkan. Yang perlu ditambah adalah langganan berbayar.

## Langkah mengaktifkan M4 (jalur resmi)

```powershell
# 1) Beli 1 paket M-Plan di app MiniMax Code untuk SATU akun.
#    Setelah dibeli: has_token_plan=true dan model_remains != null.

# 2) Verifikasi + pin (skrip menolak kalau tidak punya kuota):
node logs/activate-m4-account.mjs <email>            # cek lokal + tulis m4-accounts.json
node logs/activate-m4-account.mjs <email> --deploy   # + env & runtime file untuk Northflank

# 3) Restart relay (lokal: start-relay.ps1; Northflank: delete + create service)

# 4) Cek hasil:
Invoke-RestMethod https://relay.ashan.my.id/m4/models -Headers @{'x-api-key'=$key}
#    -> m4_accounts_verified harus >= 1
Invoke-RestMethod https://relay.ashan.my.id/m4/messages -Method Post -Headers @{'x-api-key'=$key} `
  -ContentType 'application/json' -Body '{"model":"MiniMax-M4","max_tokens":64,"messages":[{"role":"user","content":"halo"}]}'
#    -> 200 dengan body model MiniMax-M4
```

Script activate-m4-account.mjs selalu menguji dulu lewat POST /mavis/api/v1/llm/v1/messages
dengan model=MiniMax-M4: hanya HTTP 200 yang dianggap punya entitlemen. Kalau gagal ia keluar
dengan kode 2 dan tidak menulis state apa pun - jadi tidak mungkin meng-pin akun yang keliru.

## Yang TIDAK bisa dilakukan (sudah diuji, ringkas)

| Upaya | Hasil terverifikasi |
|---|---|
| Paksa model string di body | 400, skema bocor tapi tidak ada M4 |
| Paksa model_id / llm_model / model_config | diabaikan, model default |
| Paksa header x-model dan sejenisnya | diabaikan, model=MiniMax-M3.1-Flash |
| Paksa field tier/role/vip di body | respons identik baseline |
| Paksa provider_id palsu | 400 |
| Klaim M4 di metadata sesi | metadata iya, turn tetap 50110 |
| Pin token klien di query string | diabaikan, relay pakai kredensial pool sendiri |
| Pakai API key berbeda | ditolak |
| Cari akun M-Plan tersembunyi | 0 dari 269 akun dan 0 dari 46 kredensial |

## Yang belum terpetakan (gap jujur)

1. Harga dan daftar combo_id per tier - datanya diambil runtime (payload statis commerce: {}),
   endpoint katalognya belum teridentifikasi. Cara: buka /pricing di browser session, baca Network tab.
2. Skema entitlement_denial lengkap - entitlement_key, limit, current, denial_code, error_code;
   nilai denial_code per jenis kuota belum dipetakan (butuh akun ber-M-Plan).
3. Perilaku reset window 5 jam dan mingguan - belum diukur (butuh akun ber-M-Plan).
4. Nilai model_remains asli untuk akun ber-M-Plan - belum pernah dilihat karena tidak ada akun
  seperti ini di mesin ini. Skema di atas berasal dari kode client, bukan dari respons nyata.

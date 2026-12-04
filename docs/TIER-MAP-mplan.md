# Peta Sistem Tier M-Plan MiniMax Code

Tanggal: 2026-12-04. Metode: reverse engineering app.asar terpasang (baca saja) + probe read-only ke upstream.
Semua fakta di bawah dari KODE atau RESPON NYATA, bukan asumsi. Gap ada di bagian akhir.

## 1. Dua kantong biaya yang terpisah

| Kantong | Dipakai oleh | Batas | Sumber |
|---|---|---|---|
| Credit type 2 | M3, M3.1-Flash | per-grant, ada expire_at_ms | /minimax-cloud/api/v1/credit/details |
| M-Plan weekly limit | M4 (flagship) | mingguan | config upstream + denial 1008 |
| Cash balance | pembelian | available_amount | /account/query_balance |
| Voucher balance | pembelian | voucher_balance | /account/query_balance |

Bukti pemisahan: dengan akun yang punya 11.000 credit type 2 tersisa, model=MiniMax-M4 tetap
menjawab 402 insufficient_balance_error (1008) sementara model=MiniMax-M3.1-Flash menjawab 200
dengan isi normal. Credit type2 tidak bisa membayar M4.

## 2. Field tier (nama wire -> nama internal)

Dipetakan dari kode asar (PLAN_FIELD_SOURCES):

| Wire field | Nama internal | Arti |
|---|---|---|
| subscription_type | subscriptionType | keluarga paket: mplan atau token_plan |
| token_plan_tier | tier | label tier (mis. go, starter) |
| token_plan_combo_id | comboId | ID SKU combo |
| has_token_plan | hasTokenPlan | punya langganan aktif? |
| upgrade_action | upgradeAction | aksi upgrade yang ditawarkan |
| suggest_plan_key | - | kunci paket yang disarankan |
| suggest_limit | - | batas kuota paket yang disarankan |
| suggest_combo_id | - | combo ID yang disarankan |
| suggest_billing_period | - | Month atau Year |
| personal_plan_type | - | tier personal (free/pro builder) |
| op_group_id | - | grup operasional (workspace/team) |
| entitlement_key | - | kunci kuota yang ditolak |
| limit / current | - | batas dan pemakaian saat denial |

## 3. Klasifikasi tier (logika kode asar)

planFamily(plan):
  type = plan.subscriptionType?.trim().toLowerCase()
  mplan       -> family mplan
  token_plan  -> family token_plan
  type lain yang terdefinisi -> other
  hasTokenPlan === true  -> unspecified (respons lama tanpa subscription_type)
  hasTokenPlan === false -> other
  selain itu -> unknown

isLowestTier:
  mplan      : label === 'go'
  token_plan : label.startsWith('starter')

LEGACY_STARTER_COMBO_IDS = Set(['310001','311001'])  // Token Plan Starter bulanan + tahunan

Consequence: comboId dipakai hanya untuk mendeteksi tier terendah saat subscriptionType tidak
diketahui. Komentar kode menyebut nilainya konsisten dengan rate-limit tier di open platform
(coding_plan_tier.go).

## 4. Endpoint

### Read-only (aman diprobe)

| Method | Path | Origin | Fungsi |
|---|---|---|---|
| GET | /v1/api/openplatform/coding_plan/remains?business=Agent | platform.minimax.io | sisa kuota langganan |
| GET | /v1/api/openplatform/charge/token_plan/usage | platform.minimax.io | riwayat pemakaian |
| GET | /v1/api/openplatform/charge/charge_record/query | platform.minimax.io | riwayat transaksi |
| GET | /v1/api/openplatform/charge/query_voucher_by_type?voucher_types=6 | platform.minimax.io | voucher (6=CodingPlanVoucher) |
| GET | /v1/api/openplatform/charge/credit_auto_billing/query | platform.minimax.io | status auto-billing |
| GET | /account/query_balance | platform.minimax.io | cash + voucher + credit balance |
| GET | /matrix/api/v1/commerce/get_membership_info | agent.minimax.io | info keanggotaan (404 saat diprobe) |
| GET | /minimax-cloud/api/v1/credit/details | agent.minimax.io | rincian credit type per grant |

### Mutating (dipetakan saja, TIDAK dieksekusi)

| Method | Path | Fungsi |
|---|---|---|
| POST | /v1/api/openplatform/charge/combo/pay | beli paket |
| POST | /v1/api/openplatform/charge/credit/pay | beli credit |
| POST | /v1/api/openplatform/charge/token_credit/pay | beli token credit |
| POST | /v1/api/openplatform/charge/team/token_plan/pay | beli token plan tim |
| POST | /v1/api/openplatform/charge/team/token_plan/modify_subscribe | ubah langganan tim |
| POST | /v1/api/openplatform/charge/combo/downgrade | turunkan tier |
| POST | /v1/api/openplatform/charge/combo/cancel_subscribe | batalkan langganan |
| POST | /v1/api/openplatform/charge/combo/change_preview | pratinjau perubahan |
| POST | /v1/api/openplatform/charge/cancel_combo | batalkan combo |

Alur purchase (dari kode asar):
  payment.getBalance(e)                          -> GET  /account/query_balance
  payment.queryVoucherByType({voucher_types: 6}) -> GET  /v1/api/openplatform/charge/query_voucher_by_type
  payment.buy({combo_id, ...})                   -> POST /v1/api/openplatform/charge/combo/pay
  subscribe.previewChange({combo_id})           -> POST /v1/api/openplatform/charge/combo/change_preview

Provider pembayaran: Stripe (internasional) atau AliPay (CN), dipilih lewat flag region.
Enum voucher: CodingPlanVoucher = 6. Enum status bayar: NotPaid = 0, Paid = 1.
Redirect callback membawa query: type=SUCCESS|FAIL, operation=BUY_CREDITS|BUY_TOKEN_PLAN,
tab=credits|individual__monthly|individual__credits|yearly, combo_id, business=Agent.

## 5. Titik enforcement

Dari komentar kode asar (diterjemahkan):
  'Gate server-side adalah SATU-SATUNYA titik enforcement; di sini hanya lapisan UX.
   Field tak dikenal diomit sebagian, record tak dikenali atau JSON ilegal mengembalikan undefined,
   tidak pernah throw.'

Artinya field plan_key, suggest_plan_key, suggest_limit, suggest_combo_id, suggest_billing_period
dipakai untuk MERANCANG pesan error dan up-selling di sisi klien - BUKAN gate.
Gate sesungguhnya ada di server yang mengembalikan entitlement_denial / error 1008.

Consequence untuk audit: mass-assignment field tier di body tidak akan memberi M-Plan, karena
server mengabaikan field klien dan mengecek langganan sendiri. Terverifikasi - bagian 6.

## 6. Bentuk request message turn agent cloud (temuan)

Field model di body turn bertipe OBJEK (api_common.ModelSelectionInput), bukan string:

  {
    content : 'halo',
    sender  : { session_id, device_name, agent_name },
    model   : { provider_id: 'minimax', model_id: 'MiniMax-M4', effort: 'max' }
  }

| Bentuk | Respons | Interpretasi |
|---|---|---|
| model = string MiniMax-M4 | 400 bind body failed, Mismatch type api_common.ModelSelectionInput | bentuk salah, skema bocor |
| {provider_id, model_id} | 200 | dipakai sungguhan |
| {minimax, MiniMax-M3.1-Flash} | 200, Halo | honored |
| {minimax, MiniMax-M3} | 200, Halo | honored |
| {minimax, MiniMax-M4} | 200, 50110 insufficient balance (1008) | M4 dipilih, quota ditolak server |
| {minimax, MiniMax-M4, effort max} | 200, 50110 | effort diterima, tetap denied |
| {minimax, MiniMax-M4-TidakAda} | 400 | model tidak dikenal |
| {palsu, MiniMax-M4} | 400 | provider tidak dikenal |

Teknologi model M4 (dari /minimax-cloud/api/v1/config): thinking_config.mode=forced_on,
context_limit=400000, opsi context 1000000 (label higher_usage), effort_options =
default/low/medium/high/xhigh/max, default_effort=default, supported_variants = kosong dan thinking.

## 7. Status quo langganan (hasil scan)

| Scan | Cakupan | Hasil |
|---|---|---|
| LLM langsung model=MiniMax-M4 | 269 akun pool bertoken | 266x 402 (1008), 3x 401, 0x 200 |
| coding_plan/remains | 120 akun pool | 117x 2062 no active token plan subscription, 3x 401, 0 model_remains |
| Semua sumber kredensial | 46 (40 pool + 2 extra + browser + desktop-login + backup) | 40x 2062, 4x 401, 2x 2062, 0 punya M-Plan |
| /account/query_balance | 6 akun richest | cash 0.00, voucher 0.00, credit 0.00 |
| query_voucher_by_type tipe 6 | 6 akun richest | total_amount 0, total_amount_for_pay 0 |
| token_plan/usage | 6 akun richest | total 0, total_purchased 0 |

Kesimpulan: tidak ada akun M-Plan di mesin ini, termasuk akun login desktop. M4 tidak bisa
dijalankan sampai ada langganan berbayar. Tidak ditemukan jalur gratis - dan tidak ada bukti
bahwa jalur gratis ada di sisi server, karena gate-nya kuat di server.

## 7b. Menu model per tier (dari halaman /pricing, lewat app-proxy relay)

Halaman GET /pricing (200, 73.658 byte) memuat window.__MX_INIT_STORE__ dengan peta model
per grup langganan:

```
models.modelsMap = {
  '1': {
    '0': [ { display_name: 'Auto',        model_type: 510 } ],
    '1': [ { display_name: 'M3',          model_type: 510 } ]
  },
  '2': {
    '2': [ { display_name: 'M3.1-Flash',  model_type: 513 },
           { display_name: 'M3',          model_type: 510 } ]
  }
}
```

Temuan penting:
1. M4 TIDAK MUNCUL di menu model untuk akun tanpa M-Plan. Kunci grup menentukan model yang boleh
   dipilih - jadi gating tier ada juga di lapisan klien (cocok dengan kode asar: gate server-side
   yang sesungguhnya, klien cuma lapisan UX).
2. model_type = identitas internal model: 510 = M3 (dan Auto), 513 = M3.1-Flash. M4 punya
   model_type sendiri yang tidak muncul tanpa langganan M-Plan.
3. commerce: {} di payload statis -> data harga diambil saat runtime via API, bukan di SSR.
   Itu sebabnya HTML /pricing tidak memuat harga/combo_id (cobaan parsing $2/$32/$34 ternyata
   artefak RSC Next.js, bukan harga).
4. Endpoint katalog harga belum teridentifikasi. Kandidat yang belum diuji: path di bawah /mavis/api/
   atau /minimax-cloud/api/v1/ yang dipanggil halaman pricing saat runtime.

Skrip: logs/probe-mplan-pricing-page.mjs, logs/grep-pricing-tiers.mjs, logs/grep-model-type.mjs.
Artefak mentah: logs/pricing-page-_pricing.txt.

## 8. Yang BELUM TERPETAKAN (gap jujur)

1. Harga dan daftar combo_id per tier - MASIH belum terpetakan. Halaman /pricing sudah diambil
   (73 KB, lihat bagian 7b) tapi datanya di-fetch runtime, tidak ada di HTML (commerce kosong di
   payload statis). Perlu: (a) buka /pricing di browser session + baca Network tab, atau (b) fuzz
   path /mavis/api/* dan /minimax-cloud/api/v1/* yang dipanggil halaman pricing saat runtime.
2. Apakah coding_plan/remains punya endpoint kembar untuk business lain (OpenPlatform) - belum
   diuji comprehensif.
3. Skema entitlement_denial lengkap - dari kode: entitlement_key, limit, current, denial_code,
   error_code, message. Nilai denial_code per jenis kuota belum dipetakan.
4. Perilaku quota window M-Plan (reset mingguan dan batas 5 jam yang disebut di config upstream)
   - belum diuji karena butuh akun yang punya langganan.
5. Apakah ada endpoint inspeksi paket aktif selain coding_plan/remains di agent.minimax.io - belum
   dipetakan tuntas.
6. Race condition pada gate kuota - belum diuji (butuh beban paralel terukur).

## 9. Cara menutup gap

| Gap | Langkah | Alat |
|---|---|---|
| Harga dan combo_id | buka /subscribe/token-plan di browser session MiniMax Code, baca Network tab | chrome-devtools MCP |
| Skema entitlement_denial | pancing denial di akun ber-M-Plan (butuh langganan) | agent cloud |
| Race gate kuota | burst paralel ke /mavis/api/v1/llm/v1/messages dengan M4, ukur ordering | PoC paralel |
| Endpoint paket alternatif | fuzz path /v1/api/openplatform/charge/* read-only | wordlist |
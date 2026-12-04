# Klasifikasi Gate M-Plan (402 vs 50110) — Referensi Cepat

Tanggal: 04 Des 2026. Perbaikan di `m4-activator.mjs` + `pool-relay.mjs`.

## Masalah

`recordUse()` dan pemanggil di `m4Upstream()` memperlakukan **semua HTTP 402** sebagai
"kuota habis". Padahal MiniMax memakai dua kode berbeda:

| Sinyal | Arti | Tindakan yang benar |
|---|---|---|
| HTTP 402 + body `insufficient balance (1008)` | Akun **tidak punya** langganan M-Plan | Lepas dari daftar. **Jangan** karantina, **jangan** paksa `weeklyPct = 0` |
| HTTP 402 + body mengandung `50110` | Akun **punya** langganan, kuotanya habis | Karantina 30 menit + `weeklyPct = 0` |

Dampak bug lama (terukur live sebelum patch):
- 5 dari 6 akun di `/m4/fleet` dikarantina selama 30 menit padahal tidak pernah punya langganan
- `weeklyPct` dipaksa `0` → akun M-Plan asli ikut tersingkir dari kandidat
- log "kuota habis" menyesatkan untuk akun yang memang belum punya plan
- `/m4/fleet` melaporkan `withQuota` yang menghitung akun tanpa langganan

## Perbaikan

```js
// pool-relay.mjs (m4Upstream)
const quotaExhausted = t.indexOf('50110') !== -1;
if (quotaExhausted) activator.markExhausted(cred.email);       // karantina 30 menit
else if (res.status === 402) activator.markNoSubscription(cred.email);  // tanpa karantina

// m4-activator.mjs (recordUse)
const quotaExhausted = body.indexOf('50110') !== -1;
const noSubscription = status === 402 && !quotaExhausted;
```

Fungsi baru `markNoSubscription()`: melepas akun dari daftar terverifikasi, sets
`lastError='no-subscription'`, `noSubscription=true`, `hasQuota=false`,
`quarantinedUntil=0` (reset, bukan tambah).

code>rankFleet()</code> dan <code>pickCandidates()</code> kini melewati akun `noSubscription`.
<code>verify()</code> me-reset flag itu saat kuota terdeteksi (akun kembali punya langganan).
<code>fleetStatus()</code> mengekspos `noSubscription` per baris dan `withQuota` hanya menghitung
akun yang benar-benar punya kuota.

## Bukti live (relay.ashan.my.id)

```
SEBELUM  quarantined=5   lastError=quota-exhausted
SESUDAH  quarantined=0   lastError=no-subscription   noSubscription=True
```

Test: `logs/test-m4-fleet.mjs` → **13/13 LULUS** (asumsi lama ditulis ulang).
Regresi: `test-relay.mjs` → **13/13 LULUS**.

## Catatan: kenapa 50110 dan bukan 1008

Body 402 dari upstream MiniMax (terverifikasi live):
```
{"type":"error","error":{"type":"insufficient_balance_error","message":"insufficient balance (1008)"},
 "request_id":"0761906e..."}
```
Body ini **tidak** mengandung `50110`. Kode `50110` muncul pada jalur agent-cloud
(`/minimax-cloud/api/v1/session/{sid}/message`) — bukan pada `/mavis/api/v1/llm/v1/messages`.
Jadi untuk jalur LLM, `402` selalu berarti "tidak punya langganan" kecuali body secara
eksplisit menyebut `50110`.

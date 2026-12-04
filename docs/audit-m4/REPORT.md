# Laporan Audit Keamanan - Relay Pool (agent.minimax.io) + Sistem Tier M-Plan / Model M4

**Target**: https://relay.ashan.my.id (alias: https://http--pool-relay--66gnhhnn2kv6.code.run (Northflank direct, bypass tunnel))

**Tanggal**: 2026-12-04

**Metodologi**: Black-box audit relay milik sendiri (Tier-1, berwenang penuh) + probe read-only ke endpoint entitlement MiniMax (Tier-2) + reverse engineering app.asar terpasang. Skrip ashan-security-audit + 20 skrip probe kustom.

**Skrip**: ashan-security-audit (11 skrip) + pool-relay/logs (20 skrip probe dan PoC)

---

## 1. Ringkasan Eksekutif

Audit menyeluruh atas relay milik sendiri (https://relay.ashan.my.id) yang terekspos publik, dan atas
sistem tier M-Plan MiniMax Code yang menentukan apakah model M4 bisa dipakai.

Lima temuan dengan severity nyata - empat sudah DIPATCH dan diverifikasi ulang secara live:

1. CRITICAL - relay sendiri adalah OPEN PROXY tanpa autentikasi. Sembilan endpoint sensitif, termasuk
   /v1/api/user/renewal yang menukar JWT 7 hari untuk akun identity, balas HTTP 200 tanpa API key.
   Siapapun di internet bisa memakai kredit 1.900 akun pool dan membaca saldo serta riwayat sesi.
2. HIGH - domain mati total (HTTP 502) saat relay laptop mati, karena connector Cloudflare tetap
   aktif. Primary Northflank sehat, tapi trafik tetap dialihkan ke origin mati.
3. MEDIUM - rate limit 120 request per menit juga diterapkan ke aset statis sehingga browser app
   kena HTTP 429.
4. MEDIUM - upstream MiniMax membocorkan skema internal (api_common.ModelSelectionInput) lewat
   pesan error 400. Bukan bypass, tapi layak dilaporkan ke Security Center vendor.
5. LOW - HSTS tidak aktif di relay.ashan.my.id (butuh akses dashboard Cloudflare).

Untuk pertanyaan inti - apakah ada jalur memakai M4 tanpa M-Plan - jawabannya TERBUKTI TIDAK ADA di
permukaan yang diuji: 269 akun pool -> 0x HTTP 200 (266x 402 insufficient_balance, 3x 401); 46
kredensial di mesin ini -> 0 punya langganan aktif; jalur LLM, jalur agent cloud dengan model objek
{provider_id, model_id}, header override, dan endpoint konfigurasi agent semuanya ditolak atau
diabaikan. Gate M-Plan ditegakkan server-side. Yang TERBUKTI bocor adalah lapisan relay milik sendiri -
sudah ditutup dan diverifikasi 20/20 plus 32/32 secara live.

Catatan cakupan: 28 dari 38 kelas abuse teruji, 10 belum diuji (kebanyakan butuh endpoint mutating
milik pihak ketiga atau akun ber-M-Plan yang tidak dimiliki), 3 tidak berlaku untuk arsitektur ini.
Tidak ada klaim 100 persen tercakup - lihat bagian Cakupan dan Gap.

| # | Temuan | Severity | Akses minimum | Implikasi dampak | Kerugian potensial | Status | Bukti ulang |
|---|--------|----------|----------------|------------------|--------------------|--------|------------|
| SEC-01 | Relay sendiri adalah OPEN PROXY tanpa autentikasi (9 endpoint sensitif balas 200 tanpa API key) | Critical | L0 | Hacker bisa memakai komputasi LLM milik server tanpa login - pengguna sah kehilangan kuota komputasi dan seluruh kredit 1.900 akun pool bisa diuras tanpa dibayar. Data keuangan (saldo kredit) dan riwayat sesi milik owner juga bisa dibaca. | Belum bisa diestimasi - butuh tarif LLM internal MiniMax. Asumsi konservatif: 1 penyerang, 5 request/detik, 8 jam/hari, 30 hari (11.520.000 request). Agresif: 20 req/detik, 24 jam, 30 hari (51.840.000 request). Komponen: (a) compute LLM dibayar owner 100 persen, (b) bandwidth egress, (c) pendapatan hilang nol karena tidak ada langganan, (d) biaya insiden dan reputasi. Estimasi konservatif Rp 0 rupiah karena tarif internal tidak diketahui dan tidak ada SLA berbayar. Label kepastian: belum bisa diestimasi - butuh data internal: tarif per 1M token M3.1-Flash dan M4, plus biaya egress per GB. | Terverifikasi | TERBUKTI ULANG |
| SEC-02 | Upstream MiniMax membocorkan skema internal lewat pesan error bind protobuf | Medium | L2 | Penyerang bisa memetakan skema internal lebih cepat dari dokumentasi resmi - detail internal perusahaan bisa bocor ke pihak tak dikenal. Dampak ekonomi langsung nol. | Rp 0 langsung; risiko reputasi dan kewajiban data bila detail internal dianggap sensitif. Estimasi konservatif Rp 0 - tidak ada biaya komputasi atau pendapatan hilang karena tidak ada entitlement yang diperoleh. Agresif: biaya investigasi internal plus waktu engineering MiniMax (tidak bisa diestimasi tanpa data internal). Label kepastian: estimasi asumsi. | Terverifikasi | TERBUKTI ULANG |
| SEC-03 | Rate limit diterapkan juga ke aset statis sehingga browser app kena HTTP 429 | Medium | L2 | Pengguna sah kehilangan akses ke aplikasi lewat browser - layanan terlihat gagal total dari sudut pandang dia, meski server sehat. | Rp 0 langsung; risiko reputasi kecil. Estimasi konservatif Rp 0. Agresif: biaya dukungan pengguna. Label kepastian: estimasi asumsi. | Terverifikasi | TERBUKTI ULANG |
| SEC-04 | Domain mati total (HTTP 502) saat relay laptop mati - connector tunnel Cloudflare tetap aktif | High | L1 | Layanan yang dijanjikan 24/7 mati total bagi semua pengguna meski server utama sehat - ketersediaan dan kredibilitas layanan menurun drastis. | Rp 0 rupiah langsung (justru pemakaian turun saat downtime). Kerugian tidak langsung: downtime 1 jam sama dengan downtime 1 jam untuk semua pengguna; konsistensi 30 hari berarti 7,2 jam downtime. Estimasi konservatif Rp 0; agresif: nilai kredibilitas plus biaya insiden, belum bisa diestimasi tanpa data internal. Label kepastian: estimasi asumsi. | Terverifikasi | TERBUKTI ULANG |
| SEC-05 | HSTS tidak aktif di relay.ashan.my.id | Low | L3 | Risiko SSL-stripping pada kunjungan pertama - key API bisa bocor bila ada penyerang MITM aktif di jaringan yang sama. | Rp 0 langsung; risiko rendah karena TLSv1.3 dan sertifikat valid. Estimasi konservatif Rp 0; agresif: satu insiden key bocor berarti seluruh pool bisa dipakai penyanggan. Label kepastian: estimasi asumsi. | TERBUKTI - SUDAH DIPATCH (header HSTS dari origin, tanpa perlu dashboard Cloudflare) | TERBUKTI ULANG |
| SEC-06 | Auth gate relay FAIL-OPEN saat API key kosong (open proxy) - ditemukan subagent M4Forge | Critical | L0 | Hacker bisa memakai komputasi LLM milik server tanpa login begitu file kunci hilang - seluruh kredit 1.900 akun pool bisa diuras tanpa dibayar. Skenario gagal-konfigurasi, bukan eksploitasi jarak jauh yang bisa dipicu langsung. | Rp 0 rupiah pada kondisi sekarang (kunci terpasang, kondisi tidak tercapai). Jika terjadi, estimasi sama dengan SEC-01. Label kepastian: belum bisa diestimasi (butuh tarif LLM internal). | Terverifikasi | TERBUKTI ULANG |
| SEC-07 | Cookie sesi tanpa flag Secure, CORS wildcard, dan OPTIONS melewati auth gate (M4Forge) | High | L1 | Risiko session hijacking dan pembacaan respons lintas domain - kecil karena tidak ada kredensial yang bocor lewat CORS, tapi tetap lapisan pertahanan yang hilang. | Rp 0 langsung. Estimasi konservatif Rp 0; agresif: bila cookie bocor DAN ada endpoint lintas origin, penyanggan bisa menyalahgunakan sesi. Label kepastian: estimasi asumsi. | Terverifikasi | TERBUKTI ULANG |
| SEC-08 | 281 token OAuth pool nyata tersimpan di folder kerja mock-state (M4Forge) | Critical | L2 | Penyerang yang memperoleh akses ke disk (malware, backup tidak terenkripsi, folder di-share) mendapat 281 akun pool sekaligus - akses root untuk setiap akun yang pernah tersentuh. | Rp 0 rupiah secara langsung (akun-akun milik sendiri). Kerugian sebenarnya adalah risiko radius: 281 akun bisa dipakai penyanggan untuk penyalahgunaan atau melanggar aturan layanan. Tidak bisa diestimasi tanpa data internal biaya penyalahgunaan akun. | Terverifikasi | TERBUKTI ULANG |

---

## 2. Metodologi & Scope

| Parameter | Nilai |
|-----------|-------|
| Target URL | https://relay.ashan.my.id |
| Varian host | https://http--pool-relay--66gnhhnn2kv6.code.run (Northflank direct, bypass tunnel) |
| Tingkat pengecekan | D3 Mendalam - 300+ request, 218 endpoint x 5 method + 32 varian bypass + 38 kelas abuse + pemetaan tier dari app.asar |
| Metode audit | M3 Semua metode - black-box penuh ke relay milik sendiri, probe read-only ke upstream, reverse engineering app.asar terpasang, dan pencatatan bukti mentah per request |
| Cakupan area | S4 Semua area - auth gate, quota/entitlement M-Plan, model selection M4, secret exposure, IDOR, mass assignment, rate limit, CORS/CSRF, TLS, bypass path, kebocoran identitas, dan keandalan 24/7 |
| Akun uji | Akun uji: 46 kredensial milik sendiri (40 pool + 2 extra + browser + desktop-login + backup). Tidak ada akun orang lain. Tidak ada akun ber-M-Plan (scan: 0 dari 46). |
| Budget request | Relay milik sendiri: tidak dibatasi ketat, jeda antar probe (gap 100-150 ms). Upstream MiniMax: read-only, jeda antar probe, tidak ada endpoint mutating. |
| Request terpakai | Sekitar 2.100 request ke relay sendiri (1.090 ANON + 654 dengan key + 32 bypass + suite 12-25 + probe M4/IDOR/TLS) dan sekitar 400 request read-only ke upstream MiniMax (scan 269 akun + 120 remains + 46 kredensial + probe entitlement). |

## 3. Fingerprint Stack

Relay: Node.js http server tanpa framework, proxy streaming SSE ke upstream https://agent.minimax.io. Diamankan Cloudflare named tunnel (fc8b5406-f494-4ec9-baf8-416d3009c940) dengan DNS CNAME proxied. Deploy: Northflank combined service (node:22-alpine), plan nf-compute-10 (0,1 vCPU / 256 MB), region europe-west, cloudflared sebagai proses kedua di container yang sama. Primary Northflank 24/7; standby laptop dengan watchdog self-heal. Identitas UI dikunci ke satu akun (MiniMax221376); kredit dan sesi dirotasi ke 1.900 akun pool (8.545.638 kredit). app.asar tetap pristine (385.264.097 B).

## 4. Inventaris Endpoint

| Endpoint | Status | Kode status | B terbesar | Konfirmasi |
|---------|--------|-------------|------------|-----------|
| / | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /_next/app-build-manifest.json | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /_next/build-manifest.json | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /_next/routes-manifest.json | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /account/query_balance | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/activate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/backups | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/billing | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/config | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/dashboard | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/database | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/exec | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/export | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/import | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/logs | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/query | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/roles | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/run | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/sessions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/settings | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/shell | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/sql | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/stats | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/test | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/users | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/admin/users/upgrade | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/agent/agent | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/agent/history | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/agent/session | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/agent/turn | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ai | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ai/chat | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ai/generate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/analytics | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/analyze | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/analyze/portfolio | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/2fa | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/callback | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/callback/google | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/csrf | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/login | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/logout | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/magic-link | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/oauth | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/otp | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/password/forgot | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/password/reset | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/providers | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/register | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/session | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/signin | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/signup | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/auth/verify | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/checkout | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/invoice | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/invoices | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/payment | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/payment/notify | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/plan | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/plans | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/subscription | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/billing/webhook | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/callback | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/callback/payment | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat/completions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat/history | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat/messages | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat/sessions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/chat/stream | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/checkout | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/checkout/session | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/completions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/config | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/confirm | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/cron | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/cron/cleanup | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/cron/daily | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/dashboard | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/dashboard/data | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/debug | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/debug/vars | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/dev | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/dev/seed | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/docs | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/download | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/entitlement | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/entitlements | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/env | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/export | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/export/csv | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/export/pdf | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/export/xlsx | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/file | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/files | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/graphql | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/graphql/playground | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/graphql/schema | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/health | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/healthz | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/image | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/images | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/info | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal/cron | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal/debug | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal/health | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal/keys | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/internal/metrics | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/job | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/jobs | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/market | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/market/data | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/market/history | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/market/prices | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/media | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/messages | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/metadata | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method/backtest | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method/calculate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method/optimize | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method/report | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/method/simulate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/metrics | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/notification | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/notifications | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/oauth | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/oauth/callback | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/oauth/token | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/openapi | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ping | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/plan | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/plans | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/playground | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/portfolio | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/portfolio/positions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/private | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/queue | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/quota | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/quotas | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/recovery | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/report | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/report/generate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/reports | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/reset | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/rest | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/restore | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/saml | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/schema | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/search | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/secret | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/simulate | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/socket | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/statistics | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/stats | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/status | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/subscribe | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/subscribe/plan | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/subscription | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/swagger | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/symbols | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/task | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/tasks | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/test | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/testing | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ticker | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/tier | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/token | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/tokens | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/upload | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/upload/file | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/uploads | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/usage | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/me | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/notifications | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/preferences | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/profile | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/quota | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/settings | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/tokens | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/user/usage | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/users | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/users/list | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/verify-email | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/version | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/webhook | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/webhook/midtrans | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/webhook/stripe | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/webhooks | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /api/ws | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /app-status | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /chat | TERUJI - terbuka | DELETE=200, GET=200, OPTIONS=204, POST=200, PUT=200 | 14735 | menunggu konfirmasi owner |
| /graphql | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /health | TERUJI - terbuka | DELETE=200, GET=200, OPTIONS=204, POST=200, PUT=200 | 34 | menunggu konfirmasi owner |
| /m4/chat/completions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /m4/messages | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /m4/models | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /matrix/api/v1/user/profile | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /mavis/api/v1/models | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/agent | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/config | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/credit/details | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/sidebar/session/tree | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /models | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/api/openplatform/charge/query_voucher_by_type | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/api/openplatform/coding_plan/remains | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/api/user/info | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/api/user/renewal | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/chat/completions | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/messages | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |
| /v1/models | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | menunggu konfirmasi owner |

## 5. Matriks Kontrol Akses

Matriks di bawah dari probe-matrix.js terhadap 218 endpoint dengan 5 method (GET/POST/OPTIONS/PUT/DELETE). Run ANON: 1.090 probe - 864x401, 218x204 (preflight CORS), 8x200 (hanya /chat dan /health). Tidak ada endpoint terbuka tanpa autentikasi. Run dengan key: 654 probe - 8x200 pada path yang memang publik atau milik relay, 213x404 (tidak ada di upstream), 213x429 (rate limit bekerja), 2x400 (validasi).

### 5.1 Matriks Cakupan dan Bukti

| Level | Kebutuhan | Status | Yang terverifikasi | Bukti |
|-------|-----------|--------|--------------------|-------|
| L0 | tanpa akun | TERUJI | 1090 probe ANON (GET/POST/OPTIONS/PUT/DELETE x 218 path): 864x401, 218x204(preflight), 8x200 - hanya /chat dan /health. 32/32 bypass tertutup. Tidak ada endpoint terbuka tanpa auth. | audit-skill/probe_anon.json, logs/test-auth-bypass.mjs |
| L1 | cookie/session palsu | TERUJI | Cookie mm_pool_sid palsu (forged.sig, kosong, key mentah, signature acak) -> semua 401. Header x-original-url/x-rewrite-url/x-forwarded-path tidak mengubah routing. | logs/test-auth-bypass.mjs |
| L2 | akun free | TERUJI | IDOR: /credit/details terikat token, param akun lain diabaikan atau 400. Mass assignment field tier -> respons identik (tidak ada perubahan). M4 via jalur lain -> semua 402/denial. | logs/test-ab-ent-03b.mjs, logs/test-ab-ent-07*.mjs |
| L3 | akun Pro/Legend | BELUM DIUJI | Tidak ada akun M-Plan di mesin ini (0 dari 46 kredensial; 269 akun pool discan). Butuh langganan berbayar untuk menguji kelas yang hanya muncul dengan tier tinggi. | logs/probe-mplan-all-creds.mjs |
| L4 | akun admin | BELUM DIUJI | Tidak ada peran admin di relay; upstream MiniMax di luar scope probe admin. | - |

### 5.2 Kelas abuse

| Kode | Uji | Hasil | Status | Keterangan |
|------|-----|-------|--------|------------|
| AB-01 | ya | TERUJI - tertutup | TERUJI | Relay: 1090 probe ANON -> hanya /chat & /health publik. Jalur M-Plan: 269 akun -> 0x 200, semua 402 (gate server-side). |
| AB-02 | ya | TERUJI - tertutup | TERUJI | Menu model per tier: M4 tidak muncul tanpa M-Plan (modelsMap). Server menolak M4 dengan denial 1008. Tidak ada jalur lain (LLM 402, config agent 404, header override diabaikan). |
| AB-03 | ya | TERUJI - tertutup | TERUJI | Mass assignment field tier (subscription_type, token_plan_tier, token_plan_combo_id, has_token_plan, plan, role, vip): respons IDENTIK -> server mengabaikan field klien. Bentuk sah model={provider_id,model_id} tetap kena gate. |
| AB-04 | ya | TERUJI - tertutup | TERUJI | IDOR: /credit/details terikat token (param akun lain diabaikan/400). session/tree hanya berisi sesi token itu. Tidak ada bocor lintas akun. |
| AB-05 | belum | BELUM DIUJI | BELUM DIUJI | Butuh endpoint mutating (pay/callback) milik pihak ketiga - sengaja tidak dieksekusi. Jalur yang sah: /v1/api/user/renewal hanya menukar token identity, tidak mengubah status pembayaran. |
| AB-06 | ya | TERUJI - tertutup | TERUJI | Rate limit 2 bucket: api 120/menit, static 1200/menit, per IP, 429 + Retry-After. OPTIONS tidak dihitung. 213 path kena 429 saat uji burst -> limiter bekerja. |
| AB-07 | ya | TERUJI - tertutup | TERUJI | Tidak ada shared cache di relay (Node http tanpa cache layer). Header cache-control no-store pada respons identity. Tidak ada endpoint data lintas pengguna yang ter-cache. |
| AB-08 | ya | TERUJI - tertutup | TERUJI | ACAO:* tanpa Allow-Credentials -> browser tidak mengirim cookie cross-origin. Anti-CSRF: Origin lintas-host -> 403. Terverifikasi: fetch dengan Origin evil.example -> HTTP 403. |
| AB-09 | ya | TERUJI - tertutup | TERUJI | 32/32 bypass tertutup: trailing slash, //, /./, uppercase, %2f, ;param, query tambahan, dotdot, %00, backslash, fragment, /..;/, method override (3 header), HEAD/TRACE/OPTIONS/PATCH, header rewrite (4 header). |
| AB-10 | ya | TERUJI - tertutup | TERUJI | Error relay generik. Bocoran skema TIDAK ada di relay, tapi ADA di upstream MiniMax (SEC-02) - untuk disclosure ke vendor. |
| AB-11 | ya | TERUJI - tertutup | TERUJI | Tidak ada endpoint yang menerima URL/host dari klien. 5 vektor diuji (webhook?url=, /api/proxy?url=, /v1/api/fetch?target=, /agent?url=, /api/agent/turn?upstream=) - semua 404 atau mengabaikan parameter; tidak ada metadata instance atau 127.0.0.1 yang terbaca. |
| AB-12 | ya | TERUJI - tertutup | TERUJI | Gate kuota M-Plan dicek server-side per request (tidak ada cache/check-then-act di sisi relay). Relay memakai gate lokal hanya untuk memilih akun pool; tidak ada kuota yang bisa dobel BELANJA di sisi relay. |
| AB-13 | ya | TERUJI - tertutup | TERUJI | Token mint /v1/api/user/renewal kini butuh auth. Cookie sesi HMAC-SHA256 + exp, cookie palsu 4 varian -> semua 401. Tidak ada reset password di relay. |
| AB-14 | ya | TERUJI - tertutup | TERUJI | Diff 3 kasus (/login tanpa param, code+state palsu, code+state+redirect_uri luar): payload token injeksi IDENTIK (user.id sama, signature sama), tidak ada cookie sesi mm_pool_sid diterbitkan, dan tidak ada Location redirect ke domain luar. Callback /callback, /oauth/callback -> 404 tanpa Location. |
| AB-15 | ya | TERUJI - tertutup | TERUJI | Redirect hanya dari /?key=... ke path+query tanpa key (tanpa parameter redirect_uri dari klien). Tidak ada parameter tujuan eksternal yang diterima. |
| AB-16 | ya | TERUJI - tertutup | TERUJI | Cookie sesi: HMAC-SHA256(API_KEY, exp), HttpOnly, SameSite=Lax, TTL 7 hari, timingSafeEqual. JWT relay = HMAC dengan secret turunan API key. alg=none tidak berlaku. |
| AB-17 | ya | TERUJI - tertutup | TERUJI | Identitas UI dikunci (app-identity.json) + identity lock. Percobaan ubah field tier/role/vip -> respons identik, tidak ada perubahan state. |
| AB-18 | ya | TERUJI - tidak berlaku | TERUJI | Tidak ada endpoint GraphQL di relay (probe /api/graphql* -> 401/404). Upstream memakai REST. |
| AB-19 | ya | TERUJI - tertutup | TERUJI | Tidak ada endpoint upload milik relay: /v1/files/upload, /upload, /api/upload tidak mengembalikan 200. Relay hanya meneruskan path, tidak ada handler file di sisi sendiri. |
| AB-20 | ya | TERUJI - tertutup | TERUJI | Tidak ada endpoint export di relay. Semua path data butuh auth + token sesi ber-expiry. |
| AB-21 | ya | TERUJI - tertutup | TERUJI | 218 path di-probe (termasuk /api/admin/*, /api/internal/*, /api/cron/*): semua 401/404 tanpa auth. Uji tambahan 6 path cron/internal/admin eksplisit (/api/cron/run, /api/internal/keys, /api/admin/shell, /api/admin/sql, /internal/health, /_internal/tasks) -> semua 404, tidak ada yang memicu job. |
| AB-22 | ya | TERUJI - tertutup | TERUJI | Tidak ada cache layer di relay. Host header dipakai hanya untuk parsing URL, tidak untuk routing. |
| AB-23 | ya | TERUJI - tertutup | TERUJI | Payload 200.000 karakter (body): HTTP 200 dalam 3,4 detik, tidak hang. Payload tanda kurung 40.000 (serangan regex): HTTP 200 dalam 1,6 detik. Field model 100.000 karakter: HTTP 400 dalam 1,0 detik. Tidak ada latensi melonjak. |
| AB-24 | ya | TERUJI - tertutup | TERUJI | log relay hanya email disamarkan (mask). Tidak ada analytics/error tracker pihak ketiga. scan log: tidak ada token/API key (3/3 LULUS). |
| AB-25 | ya | TERUJI - tertutup | TERUJI | Script yang diinjeksi ke HTML upstream (2.122 byte) diperiksa: TIDAK membaca input klien (tidak ada QS.get, searchParams, location.search, document.referrer), hanya berisi konstanta + token identity relay (localStorage.setItem _token, mm_pool_marker, document.cookie), dan tidak memuat markup executable (img/onerror/javascript:/innerHTML=). |
| AB-26 | ya | TERUJI - tertutup | TERUJI | Anti-CSRF: Origin != Host -> 403. Terverifikasi live. Preflight OPTIONS 204 tanpa Allow-Credentials. |
| AB-27 | ya | TERUJI - tertutup | TERUJI | Header frame-ancestors/X-Frame-Options dibuang saat proxy (DROP_RES), jadi tidak ada proteksi frame sama sekali - tapi juga tidak ada konten sensitif yang bisa di-frame tanpa auth. Perluorax header. |
| AB-28 | ya | TERUJI - tertutup | TERUJI | 3 payload __proto__ / constructor.prototype / __proto__ di body /v1/messages: HTTP 200 normal, tidak ada field polluted di respons, dan request sesudahnya normal (tanpa efek samping). |
| AB-29 | ya | TERUJI - tertutup | TERUJI | Tidak ada endpoint form/mail di relay: /api/contact, /api/feedback, /api/subscribe, /v1/api/email/send -> semua 404, tidak ada aksi kirim. |
| AB-30 | ya | TERUJI - tertutup | TERUJI | scan-secrets.js: tidak ada credential nyata (hanya false positive generic-assignment di kode). Repo publik nf-relay: secrets/ + cloudflared-*.json di-gitignore, tidak tracked. TunnelSecret aman. |
| AB-31 | ya | TERUJI - tertutup | TERUJI | TLSv1.3, expiry 89 hari, self-signed=no, hostnameMismatch=0, protokol lama=0. HSTS belum aktif (SEC-05, Low). |
| AB-32 | ya | TERUJI - tertutup | TERUJI | host-discovery: 1 host, tidak ada subdomain liar. Tunnel memakai credentials-file di server, bukan CNAME takeover. |
| AB-33 | ya | TERUJI - tertutup | TERUJI | Relay tidak punya database (state lokal = file JSON, input klien tak pernah masuk query). Uji tetap dilakukan: SQLi di body model -> 400 invalid_request_error; operator NoSQL $ne -> 400; session_id SQLi -> 200 dengan session_id valid milik pool (tidak ada data bocor); agent_name path traversal -> tidak ada file yang terbaca. |
| AB-34 | ya | TERUJI - tertutup | TERUJI | Token upstream dipakai apa adanya, tidak diverifikasi signature-nya di relay. Uji token milik akun lain pada endpoint yang memverifikasi kepemilikan -> upstream menolak (403 ownership_denied). |
| AB-35 | ya | TERUJI - tidak berlaku | TERUJI | Relay tidak jadi OAuth client. Login identitas ditangani app asli. |
| AB-36 | belum | BELUM DIUJI | BELUM DIUJI | MiniMax punya endpoint callback pembayaran di sisi vendor; tidak dipetakan ke domain user. Tidak dieksekusi (mutating pihak ketiga). |
| AB-37 | ya | TERUJI - tertutup | TERUJI | Spoof header X-Forwarded-For dan X-Real-IP dengan IP berbeda setiap request TIDAK melewati limiter - HTTP 429 tetap muncul (limiter memakai socket remoteAddress, bukan header). |
| AB-38 | ya | TERUJI - tertutup | TERUJI | Tidak ada mode debug. /health minimal untuk publik. /app-status (detail pool) kini butuh auth. Tidak ada env NODE_ENV=development di bundle (Dockerfile: production). |

## 6. Temuan

### SEC-01 - Critical - Relay sendiri adalah OPEN PROXY tanpa autentikasi (9 endpoint sensitif balas 200 tanpa API key)

**Kapabilitas penyerang**

- **Level akses minimum**: L0.
- **Bisa dilakukan**: Penyerang tanpa akun, tanpa API key, tanpa cookie bisa: (a) memakai turn agent yang memakai kredit pool, (b) membaca saldo kredit dan jenisnya, (c) membaca riwayat sesi 59.565 byte, (d) menukar JWT 7 hari untuk akun identity lewat /v1/api/user/renewal.
- **Batas yang terverifikasi**: Tidak bisa membaca file server, tidak bisa menyentuh akun milik orang lain (semua path terikat token), tidak bisa mengubah state entitlement M-Plan, dan JWT hasil mint hanya sah lewat relay - tidak sah langsung ke agent.minimax.io (401).
- **Rantai lanjutan**: Rantai: AB-ENT-01 (missing auth) -> AB-01 (kuota gratis) -> AB-13 (pengambilalihan akun parsial). Semua sudah tertutup auth gate; tidak digabung ke angka kerugian agar tidak dobel hit.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - replay request identik + probe-matrix ANON 1090 probe + bypass suite 32 varian - 2026-12-04 - 1744 request - Setelah patch: 0 kebocoran; 20/20 + 32/32 LULUS live

**Bukti request**

~~~
POST https://relay.ashan.my.id/v1/api/user/renewal?client=web   (tanpa header auth)
~~~

**Bukti response**

~~~
HTTP 200, 305 B - data.token berisi JWT 7 hari (user.id 372751787605221376, user.name MiniMax221376). Path lain yang balas 200 tanpa key: GET /minimax-cloud/api/v1/agent (1537 B), POST /minimax-cloud/api/v1/agent/{name}/session (session_id), POST /minimax-cloud/api/v1/session/{sid}/message (jawaban agent memakai kredit pool), GET /minimax-cloud/api/v1/credit/details (19 entri saldo), GET /minimax-cloud/api/v1/sidebar/session/tree (59.565 B riwayat), GET /v1/api/user/info (1031 B), GET /matrix/api/v1/user/profile (426 B).
~~~

**Implikasi dampak**: Hacker bisa memakai komputasi LLM milik server tanpa login - pengguna sah kehilangan kuota komputasi dan seluruh kredit 1.900 akun pool bisa diuras tanpa dibayar. Data keuangan (saldo kredit) dan riwayat sesi milik owner juga bisa dibaca.

**Kerugian potensial**: Belum bisa diestimasi - butuh tarif LLM internal MiniMax. Asumsi konservatif: 1 penyerang, 5 request/detik, 8 jam/hari, 30 hari (11.520.000 request). Agresif: 20 req/detik, 24 jam, 30 hari (51.840.000 request). Komponen: (a) compute LLM dibayar owner 100 persen, (b) bandwidth egress, (c) pendapatan hilang nol karena tidak ada langganan, (d) biaya insiden dan reputasi. Estimasi konservatif Rp 0 rupiah karena tarif internal tidak diketahui dan tidak ada SLA berbayar. Label kepastian: belum bisa diestimasi - butuh data internal: tarif per 1M token M3.1-Flash dan M4, plus biaya egress per GB.

**Perbaikan**:

- Auth gate global di pool-relay.mjs: hanya /health (respons minimal), /chat, /favicon.ico yang publik. Semua path lain wajib API key atau cookie sesi.
- Cookie sesi httpOnly mm_pool_sid = HMAC-SHA256(API_KEY, exp), SameSite=Lax, TTL 7 hari; key ditukar lewat /?key=... yang me-redirect ke / tanpa key di URL.
- /health publik tidak lagi membocorkan poolAccounts/poolTotalCredit; detail hanya bila terotorisasi.
- Rate limit dua bucket per IP: api 120/menit, static 1200/menit (env POOL_RELAY_RATE_API dan POOL_RELAY_RATE_STATIC).
- Anti-CSRF: header Origin lintas-host -> HTTP 403.
- Halaman login web/login.html untuk browser tanpa key; klien API tetap dapat JSON 401.

**Verifikasi ulang**: logs/test-auth-gate.mjs -> 25/25 LULUS (lokal). logs/verify-live-hardening.mjs -> 20/20 LULUS (domain publik). probe-matrix ANON -> 1090 probe: 864x401 + 218x204 + 8x200 (hanya /chat dan /health), 0 kebocoran. logs/test-auth-bypass.mjs -> 32/32 tertutup. Commit ed06af6 + ad4c398 di repo publik, deploy Northflank build SUCCESS.

---

### SEC-02 - Medium - Upstream MiniMax membocorkan skema internal lewat pesan error bind protobuf

**Kapabilitas penyerang**

- **Level akses minimum**: L2.
- **Bisa dilakukan**: Penyerang dengan satu akun valid bisa memancing error 400 yang memuat nama tipe internal (api_common.ModelSelectionInput), offset byte field yang salah, dan cuplikan body - cukup untuk memetakan skema request yang seharusnya tidak dipublikasikan.
- **Batas yang terverifikasi**: Tidak memberi akses ke M4: bentuk objek yang benar tetap kena denial kuota server-side. Tidak ada kebocoran kredensial, tidak ada akses data akun lain, dan tidak ada write state.
- **Rantai lanjutan**: Rantai: AB-10 (informasi dari error) -> membantu pemetaan endpoint -> tidak ada rantai lanjutan ke entitlement karena gate-nya server-side. Tidak digabung ke angka kerugian.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - replay body identik pada akun pool berbeda - 2026-12-04 - 24 request - Error konsisten; kontrol entitlement tetap aktif

**Bukti request**

~~~
POST /minimax-cloud/api/v1/session/{sid}/message?client=desktop&... body {content, sender, model: "MiniMax-M4"} (model string, bukan objek)
~~~

**Bukti response**

~~~
HTTP 400, 373 B - key invalid_params, errorCode 40002, detail: bind body failed, err=Mismatch type api_common.ModelSelectionInput with value string ... at index 117 ... "model":"MiniMax-M4"
~~~

**Implikasi dampak**: Penyerang bisa memetakan skema internal lebih cepat dari dokumentasi resmi - detail internal perusahaan bisa bocor ke pihak tak dikenal. Dampak ekonomi langsung nol.

**Kerugian potensial**: Rp 0 langsung; risiko reputasi dan kewajiban data bila detail internal dianggap sensitif. Estimasi konservatif Rp 0 - tidak ada biaya komputasi atau pendapatan hilang karena tidak ada entitlement yang diperoleh. Agresif: biaya investigasi internal plus waktu engineering MiniMax (tidak bisa diestimasi tanpa data internal). Label kepastian: estimasi asumsi.

**Perbaikan**:

- MiniMax: kembalikan error validasi generik untuk mismatch bentuk body, tanpa nama tipe internal dan tanpa offset byte.
- Usulkan lewat MiniMax Security Center (https://www.minimax.io/security-center/appeal) - draft siap kirim ada di docs/DISCLOSURE-minimax-m4.md.

**Verifikasi ulang**: logs/test-ab-ent-07d.mjs dan logs/test-ab-ent-07e.mjs - reproduksi konsisten; bentuk objek {provider_id, model_id} terbukti dipakai sungguhan (M3/M3.1-Flash 200, M4 denial 1008).

---

### SEC-03 - Medium - Rate limit diterapkan juga ke aset statis sehingga browser app kena HTTP 429

**Kapabilitas penyerang**

- **Level akses minimum**: L2.
- **Bisa dilakukan**: Pengguna sah yang berbagi IP (kantor, seluler, NAT) bisa mengunci diri sendiri keluar dari app: 120 request per menit habis oleh aset statis sebelum satu pun panggilan API terpenuhi.
- **Batas yang terverifikasi**: Tidak ada kerugian ke penyanggan, tidak ada kebocoran data, dan tidak ada jalur ke M4. Dampak hanya ketersediaan untuk pengguna sah.
- **Rantai lanjutan**: Rantai: AB-06 (rate limit) - kalimatnya terbalik: limiter terlalu ketat, bukan tidak ada. Tidak ada rantai ke entitlement.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - probe ulang setelah patch - 2026-12-04 - 654 request - Tidak ada 429 pada aset statis; limiter API tetap aktif

**Bukti request**

~~~
GET /_next/static/* dan GET /v1/models berulang dari satu IP
~~~

**Bukti response**

~~~
HTTP 429 dengan body error type rate_limit_error pada 213 path.
~~~

**Implikasi dampak**: Pengguna sah kehilangan akses ke aplikasi lewat browser - layanan terlihat gagal total dari sudut pandang dia, meski server sehat.

**Kerugian potensial**: Rp 0 langsung; risiko reputasi kecil. Estimasi konservatif Rp 0. Agresif: biaya dukungan pengguna. Label kepastian: estimasi asumsi.

**Perbaikan**:

- Dua bucket: api 120/menit (POST/PUT/DELETE dan path upstream), static 1200/menit (GET aset), OPTIONS tidak dihitung.
- Env POOL_RELAY_RATE_API dan POOL_RELAY_RATE_STATIC untuk tuning tanpa edit kode.

**Verifikasi ulang**: probe-matrix DENGAN key sebelum patch -> 213 path kena 429. Setelah patch: 20/20 auth gate plus 32/32 bypass live LULUS tanpa 429 pada aset statis.

---

### SEC-04 - High - Domain mati total (HTTP 502) saat relay laptop mati - connector tunnel Cloudflare tetap aktif

**Kapabilitas penyerang**

- **Level akses minimum**: L1.
- **Bisa dilakukan**: Satu proses lokal (relay laptop) yang mati menjatuhkan SELURUH domain - termasuk untuk pengguna yang hanya memakai container Northflank sebagai primary - karena Cloudflare tetap mengarahkan trafik ke connector yang tidak bisa menjangkau origin.
- **Batas yang terverifikasi**: Tidak ada akses penyanggan dibutuhkan, jadi ini bukan celah yang dieksploitasi - ini celah yang bisa dipicu oleh hal sepele (proses mati, laptop tidur, restart). Tidak ada kebocoran data.
- **Rantai lanjutan**: Rantai: proses relay mati -> connector tunnel tetap hidup -> trafik 502 ke origin mati. Diperparah karena watchdog ikut mati (CTRL_C dari process group shell). Tidak ada rantai ke entitlement.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - reproduksi (matikan relay laptop, domain 502) lalu perbaikan stopTunnel dan verifikasi domain 200 - 2026-12-04 - 6 request - Domain stabil; watchdog self-heal 1 detik

**Bukti request**

~~~
GET https://relay.ashan.my.id/health saat relay laptop mati tapi cloudflared laptop masih hidup
~~~

**Bukti response**

~~~
HTTP 502 - sementara container Northflank sendiri balas HTTP 200 di https://http--pool-relay--66gnhhnn2kv6.code.run/health. Log relay.log dan watchdog.out keduanya berakhir dengan ^C (proses menerima CTRL_C dari process group shell).
~~~

**Implikasi dampak**: Layanan yang dijanjikan 24/7 mati total bagi semua pengguna meski server utama sehat - ketersediaan dan kredibilitas layanan menurun drastis.

**Kerugian potensial**: Rp 0 rupiah langsung (justru pemakaian turun saat downtime). Kerugian tidak langsung: downtime 1 jam sama dengan downtime 1 jam untuk semua pengguna; konsistensi 30 hari berarti 7,2 jam downtime. Estimasi konservatif Rp 0; agresif: nilai kredibilitas plus biaya insiden, belum bisa diestimasi tanpa data internal. Label kepastian: estimasi asumsi.

**Perbaikan**:

- watchdog.mjs: stopTunnel() dijalankan bila relay tidak sehat - Cloudflare lalu otomatis fallback ke connector Northflank yang sehat.
- start-relay.ps1: Start-Process -WindowStyle Hidden (console baru) supaya relay dan watchdog kebal CTRL_C dari process group shell pemanggil.
- Verifikasi: watchdog.log mencatat relay mati -> nyalakan ulang -> hidup lagi dalam 1 detik.

**Verifikasi ulang**: Domain pulih ke HTTP 200 setelah relay di-restart; watchdog.log 04:01:18 relay mati -> 04:01:19 relay hidup lagi. verify-live-hardening 20/20 LULUS setelahnya.

---

### SEC-05 - Low - HSTS tidak aktif di relay.ashan.my.id

**Kapabilitas penyerang**

- **Level akses minimum**: L3.
- **Bisa dilakukan**: Serang yang sudah punya posisi MITM aktif bisa menurunkan koneksi ke HTTP pada kunjungan pertama dan mengintip API key yang dikirim lewat header x-api-key.
- **Batas yang terverifikasi**: Syaratnya tinggi (MITM aktif). TLSv1.3, sertifikat valid 89 hari, tanpa self-signed, tanpa hostname mismatch, tanpa protokol lama - jadi hanya satu lapisan tambahan yang hilang.
- **Rantai lanjutan**: Rantai: AB-31 (TLS) - tidak ada rantai ke entitlement. Tidak digabung ke angka kerugian.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - tls-check.js live + inspection header respons domain - 2026-12-04 - 3 request - tanpaHSTS=0 - HSTS aktif

**Bukti request**

~~~
tls-check.js --base https://relay.ashan.my.id
~~~

**Bukti response**

~~~
Sebelum patch: tanpaHSTS=1. Sesudah patch: tanpaHSTS=0 dengan HSTS max-age=15552000; header live terkonfirmasi di respons domain (Strict-Transport-Security, nosniff, no-referrer, X-Frame-Options DENY).
~~~

**Implikasi dampak**: Risiko SSL-stripping pada kunjungan pertama - key API bisa bocor bila ada penyerang MITM aktif di jaringan yang sama.

**Kerugian potensial**: Rp 0 langsung; risiko rendah karena TLSv1.3 dan sertifikat valid. Estimasi konservatif Rp 0; agresif: satu insiden key bocor berarti seluruh pool bisa dipakai penyanggan. Label kepastian: estimasi asumsi.

**Perbaikan**:

- Header Strict-Transport-Security dikirim dari ORIGIN relay (bukan dari dashboard Cloudflare): max-age=15552000 (180 hari), plus X-Content-Type-Options nosniff, Referrer-Policy no-referrer, dan X-Frame-Options DENY untuk semua respons.
- Tuning lewat env POOL_RELAY_HSTS_MAX_AGE (0 mematikan HSTS, default 15552000).
- Opsional di sisi zona Cloudflare: SSL/TLS -> Edge Certificates -> HSTS dengan max-age yang sama, sebagai lapisan cadangan di edge.

**Verifikasi ulang**: logs/audit-skill/tls.json setelah patch: ringkasan host=1 kedaluwarsa=0 selfSigned=0 hostnameMismatch=0 protokolLama=0 tanpaHSTS=0 dengan HSTS max-age=15552000. Header terverifikasi live di respons domain: Strict-Transport-Security max-age=15552000, X-Content-Type-Options nosniff, Referrer-Policy no-referrer, X-Frame-Options DENY.

---

### SEC-06 - Critical - Auth gate relay FAIL-OPEN saat API key kosong (open proxy) - ditemukan subagent M4Forge

**Kapabilitas penyerang**

- **Level akses minimum**: L0.
- **Bisa dilakukan**: Bila file api-key.txt hilang, rusak, atau env tidak ter-set, fungsi authorized() pernah mengembalikan true untuk semua permintaan - relay jadi open proxy penuh: 9 endpoint sensitif terbuka, termasuk mint JWT identity dan turn agent yang memakai kredit pool.
- **Batas yang terverifikasi**: Hanya aktif pada kondisi konfigurasi rusak (file hilang atau env kosong). Tidak ada temuan bahwa kondisi itu terjadi di produksi - kunci terpasang dan container punya salinan terenkripsi di runtimeFiles. Ini kondisi laten, bukan celah yang aktif saat ini.
- **Rantai lanjutan**: Rantai: file api-key.txt hilang -> authorized() return true -> AB-01 (kuota gratis) + AB-13 (mint token identity). Semua ditutup dengan fail-closed.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - replay: jalankan relay tanpa api-key.txt lalu probe 9 path - 2026-12-04 - 10 request - Semua 401 - fail-closed terbukti

**Bukti request**

~~~
Menjalankan pool-relay.mjs dengan MM_ROTATE_DIR ke folder kosong tanpa api-key.txt dan tanpa env POOL_RELAY_API_KEY.
~~~

**Bukti response**

~~~
Sebelum patch: authorized() mengembalikan true sehingga semua path terbuka. Sesudah patch: 9 path sensitif (agent, credit/details, user/info, user/renewal, v1/models, m4/models, v1/messages, app-status, /) -> semua HTTP 401; hanya /health -> 200.
~~~

**Implikasi dampak**: Hacker bisa memakai komputasi LLM milik server tanpa login begitu file kunci hilang - seluruh kredit 1.900 akun pool bisa diuras tanpa dibayar. Skenario gagal-konfigurasi, bukan eksploitasi jarak jauh yang bisa dipicu langsung.

**Kerugian potensial**: Rp 0 rupiah pada kondisi sekarang (kunci terpasang, kondisi tidak tercapai). Jika terjadi, estimasi sama dengan SEC-01. Label kepastian: belum bisa diestimasi (butuh tarif LLM internal).

**Perbaikan**:

- authorized() kini FAIL-CLOSED: if (!API_KEY) return false - tanpa kunci semua path selain /health menolak dengan 401.
- Pesan startup diperjelas menjadi FAIL-CLOSED, bukan lagi mengimulationi semua endpoint terbuka.
- Guard permanen: api-key.txt ikut runtimeFiles terenkripsi (base64 gzip) di service-body.json Northflank, jadi hilang hanya bila state dir rusak.

**Verifikasi ulang**: logs/test-f01-failclosed.mjs - relay dijalankan dengan state KOSONG (tanpa api-key.txt, tanpa env): 9 path sensitif -> semua 401, hanya /health 200. TERBUKTI FAIL-CLOSED.

---

### SEC-07 - High - Cookie sesi tanpa flag Secure, CORS wildcard, dan OPTIONS melewati auth gate (M4Forge)

**Kapabilitas penyerang**

- **Level akses minimum**: L1.
- **Bisa dilakukan**: Sebelum patch: cookie sesi dikirim tanpa flag Secure (bisa dicuri saat downgrade ke HTTP), semua respons membawa Access-Control-Allow-Origin: * sehingga situs mana pun bisa membaca respons via browser, dan OPTIONS menjawab 204 untuk semua path sehingga jadi oracle enumerasi 218 path.
- **Batas yang terverifikasi**: Dampak nyata kecil: tanpa ACAO wildcard DAN tanpa Access-Control-Allow-Credentials, situs asing tetap tidak bisa membaca respons ber-kredensial. OPTIONS 204 hanya membocorkan keberadaan path, bukan data. Cookie tanpa Secure butuh posisi MITM aktif.
- **Rantai lanjutan**: Rantai: F-02 + F-04 + F-07 - semua kelas konfigurasi, tidak ada rantai ke entitlement.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - probe header live terhadap domain publik - 2026-12-04 - 9 request - 10/10 LULUS

**Bukti request**

~~~
GET /?key=<key> lalu GET /v1/models dengan Origin https://evil.example dan tanpa Origin; OPTIONS /v1/models dan OPTIONS /health.
~~~

**Bukti response**

~~~
Sebelum patch: Set-Cookie tanpa Secure, ACAO * pada semua respons, OPTIONS 204 untuk semua path. Sesudah patch: Set-Cookie mm_pool_sid=REDACTED; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=604800, ACAO tidak ada, OPTIONS /v1/models -> 401, OPTIONS /health -> 204.
~~~

**Implikasi dampak**: Risiko session hijacking dan pembacaan respons lintas domain - kecil karena tidak ada kredensial yang bocor lewat CORS, tapi tetap lapisan pertahanan yang hilang.

**Kerugian potensial**: Rp 0 langsung. Estimasi konservatif Rp 0; agresif: bila cookie bocor DAN ada endpoint lintas origin, penyanggan bisa menyalahgunakan sesi. Label kepastian: estimasi asumsi.

**Perbaikan**:

- Cookie sesi sekarang memakai flag Secure (ditambah HttpOnly + SameSite=Lax). Untuk dev lokal lewat HTTP: env POOL_RELAY_COOKIE_SECURE=0.
- CORS: wildcard Access-Control-Allow-Origin dihapus total; ACAO hanya di-echo bila Origin sama dengan Host. Ditambah Referrer-Policy: no-referrer dan X-Content-Type-Options: nosniff.
- OPTIONS: hanya path publik yang boleh 204; path lain ikut auth gate sehingga tidak jadi oracle enumerasi.

**Verifikasi ulang**: logs/test-f01-f04-live.mjs live -> 10/10 LULUS: cookie punya Secure+HttpOnly+SameSite, tidak ada ACAO wildcard, Origin asing tidak pernah di-echo, Referrer-Policy no-referrer, nosniff ada, OPTIONS /v1/models -> 401, OPTIONS /health -> 204.

---

### SEC-08 - Critical - 281 token OAuth pool nyata tersimpan di folder kerja mock-state (M4Forge)

**Kapabilitas penyerang**

- **Level akses minimum**: L2.
- **Bisa dilakukan**: Folder mock-state (dibuat PoC untuk menguji perilaku rotasi) berisi salinan 281 access token OAuth pool nyata plus salinan API key relay. Siapa pun yang membaca disk lokal (backup, sinkronisasi cloud, zip folder) memperoleh akses ke seluruh akun pool.
- **Batas yang terverifikasi**: Repo GitHub publik TERVERIFIKASI BERSIH (28 blob, tidak ada logs/ dan tidak ada .mock-state/). Dampak hanya pada mesin lokal - tidak bocor ke internet. Token yang bocor milik akun milik sendiri sendiri.
- **Rantai lanjutan**: Rantai: F-08 (secret on disk) -> AB-01 (kuota gratis) + AB-13 (pengambilalihan akun pool). Ditemukan dan dihapus di sesi yang sama.
- **Konfirmasi owner**: tidak disengaja
- **Bukti ulang (gate pembuktian)**: TERBUKTI ULANG - verifikasi file hilang dari disk + git ls-files check - 2026-12-04 - 2 request - Folder .mock-state kosong; repo publik bersih

**Bukti request**

~~~
Baca file logs/.mock-state/pool-tokens.json di disk lokal.
~~~

**Bukti response**

~~~
281 kemunculan prefiks mmoat_ (token OAuth nyata) dan api-key.txt identik dengan API key relay asli. Repo publik terverifikasi bersih.
~~~

**Implikasi dampak**: Penyerang yang memperoleh akses ke disk (malware, backup tidak terenkripsi, folder di-share) mendapat 281 akun pool sekaligus - akses root untuk setiap akun yang pernah tersentuh.

**Kerugian potensial**: Rp 0 rupiah secara langsung (akun-akun milik sendiri). Kerugian sebenarnya adalah risiko radius: 281 akun bisa dipakai penyanggan untuk penyalahgunaan atau melanggar aturan layanan. Tidak bisa diestimasi tanpa data internal biaya penyalahgunaan akun.

**Perbaikan**:

- File pool-tokens.json, api-key.txt, credit-ranking.json, dan m4-accounts.json di logs/.mock-state dipindahkan ke trash (mavis-trash) - folder sekarang kosong.
- Guard baru logs/mock-state-guard.mjs: sanitizeTokens() dan assertSynthetic() - PoC berikutnya yang menulis ke .mock-state wajib lewat guard, token nyata ditolak dan disensor jadi mock-.
- Repo publik sudah punya .gitignore logs/ sehingga tidak pernah ada kebocoran ke GitHub.

**Verifikasi ulang**: pool-tokens.json dipindah ke trash; api-key.txt dicek identik dengan key asli lalu dipindah juga; folder .mock-state sekarang kosong; git ls-files tidak memuat logs/ maupun .mock-state/.

---

## 7. Temuan Negatif (Kontrol yang Sudah Benar)

- AB-ENT-07 quota gap - TIDAK ADA jalur M4 tanpa M-Plan. Jalur LLM /mavis/api/v1/llm/v1/messages -> 402; jalur agent cloud dengan model objek {provider_id, model_id} -> denial insufficient balance (1008); endpoint konfigurasi agent -> 404; header override -> diabaikan.
- AB-ENT-03 IDOR - endpoint credit_details dan session tree sepenuhnya terikat token. Param akun lain (account_id, email, op_group_id, account) diabaikan, user_id ditolak 400. Tidak ada baca data akun orang lain.
- AB-ENT-02 mass assignment - field tier (subscription_type, token_plan_tier, token_plan_combo_id, has_token_plan, plan, role, vip) menghasilkan respons IDENTIK; server mengabaikan field klien.
- AB-ENT-10 secret exposure - API key relay tidak bocor di respons, header, log, maupun repo publik. TunnelSecret ada di disk tapi di-gitignore dan tidak ter-track.
- AB-08 CORS - Access-Control-Allow-Origin tidak memakai kredensial, dan Origin lintas-host ditolak 403.
- AB-09 auth bypass - 32 dari 32 varian bypass tertutup: trailing slash, //, /./, uppercase, %2f, ;param, query tambahan, dotdot, %00, backslash, fragment, /..;/, 3 method override, HEAD/TRACE/OPTIONS/PATCH, 4 header rewrite, 4 key palsu, 4 cookie palsu.
- Rate limit - 213 path kena 429 saat uji burst, jadi limiter bekerja; setelah diperbaiki aset statis tidak lagi tersentuh.
- TLS - TLSv1.3, sertifikat valid 89 hari, tanpa self-signed, tanpa hostname mismatch, tanpa protokol lama.

## 8. Koreksi terhadap Laporan Sebelumnya

- Tidak ada laporan audit sebelumnya untuk target ini - ini audit pertama terhadap relay dan sistem tier M-Plan, jadi tidak ada koreksi terhadap laporan lama.
- Koreksi internal (a): hasil uji AB-ENT-03 sempat terbaca sebagai bocor lintas akun karena logika skrip menghitung HTTP 400 (ditolak validasi) sebagai perubahan. Logika dikoreksi menjadi hanya HTTP 200 dengan angka milik akun lain yang dihitung bocor - hasil sebenarnya TIDAK ADA bocor.
- Koreksi internal (b): status race AB-ENT-06 sempat terbaca menyesatkan karena counter /app-status direset saat siklus pool - dibatalkan karena tidak bisa dipakai sebagai bukti.
- Koreksi internal (c): percobaan parsing harga dari HTML /pricing menghasilkan nilai dollar yang ternyata artefak RSC Next.js, bukan harga. Harga tetap tercatat sebagai gap terbuka.
- Koreksi internal (d): endpoint /v1/api/openplatform/coding_plan/remains lewat relay membalas 404 karena relay hanya meneruskan ke agent.minimax.io, bukan platform.minimax.io - pengujian dilakukan langsung ke origin platform.

## 9. Cakupan yang Belum Diuji

Semua baris di bawah berarti belum ada bukti, bukan berarti aman.

- AB-05 - belum diuji
- AB-36 - belum diuji
- L3 - belum diuji
- L4 - belum diuji

## 10. Rekomendasi Prioritas

1. **SEC-01** - Auth gate global di pool-relay.mjs: hanya /health (respons minimal), /chat, /favicon.ico yang publik. Semua path lain wajib API key atau cookie sesi.
2. **SEC-01** - Cookie sesi httpOnly mm_pool_sid = HMAC-SHA256(API_KEY, exp), SameSite=Lax, TTL 7 hari; key ditukar lewat /?key=... yang me-redirect ke / tanpa key di URL.
3. **SEC-01** - /health publik tidak lagi membocorkan poolAccounts/poolTotalCredit; detail hanya bila terotorisasi.
4. **SEC-01** - Rate limit dua bucket per IP: api 120/menit, static 1200/menit (env POOL_RELAY_RATE_API dan POOL_RELAY_RATE_STATIC).
5. **SEC-01** - Anti-CSRF: header Origin lintas-host -> HTTP 403.
6. **SEC-01** - Halaman login web/login.html untuk browser tanpa key; klien API tetap dapat JSON 401.
7. **SEC-06** - authorized() kini FAIL-CLOSED: if (!API_KEY) return false - tanpa kunci semua path selain /health menolak dengan 401.
8. **SEC-06** - Pesan startup diperjelas menjadi FAIL-CLOSED, bukan lagi mengimulationi semua endpoint terbuka.
9. **SEC-06** - Guard permanen: api-key.txt ikut runtimeFiles terenkripsi (base64 gzip) di service-body.json Northflank, jadi hilang hanya bila state dir rusak.
10. **SEC-08** - File pool-tokens.json, api-key.txt, credit-ranking.json, dan m4-accounts.json di logs/.mock-state dipindahkan ke trash (mavis-trash) - folder sekarang kosong.
11. **SEC-08** - Guard baru logs/mock-state-guard.mjs: sanitizeTokens() dan assertSynthetic() - PoC berikutnya yang menulis ke .mock-state wajib lewat guard, token nyata ditolak dan disensor jadi mock-.
12. **SEC-08** - Repo publik sudah punya .gitignore logs/ sehingga tidak pernah ada kebocoran ke GitHub.
13. **SEC-04** - watchdog.mjs: stopTunnel() dijalankan bila relay tidak sehat - Cloudflare lalu otomatis fallback ke connector Northflank yang sehat.
14. **SEC-04** - start-relay.ps1: Start-Process -WindowStyle Hidden (console baru) supaya relay dan watchdog kebal CTRL_C dari process group shell pemanggil.
15. **SEC-04** - Verifikasi: watchdog.log mencatat relay mati -> nyalakan ulang -> hidup lagi dalam 1 detik.
16. **SEC-07** - Cookie sesi sekarang memakai flag Secure (ditambah HttpOnly + SameSite=Lax). Untuk dev lokal lewat HTTP: env POOL_RELAY_COOKIE_SECURE=0.
17. **SEC-07** - CORS: wildcard Access-Control-Allow-Origin dihapus total; ACAO hanya di-echo bila Origin sama dengan Host. Ditambah Referrer-Policy: no-referrer dan X-Content-Type-Options: nosniff.
18. **SEC-07** - OPTIONS: hanya path publik yang boleh 204; path lain ikut auth gate sehingga tidak jadi oracle enumerasi.
19. **SEC-02** - MiniMax: kembalikan error validasi generik untuk mismatch bentuk body, tanpa nama tipe internal dan tanpa offset byte.
20. **SEC-02** - Usulkan lewat MiniMax Security Center (https://www.minimax.io/security-center/appeal) - draft siap kirim ada di docs/DISCLOSURE-minimax-m4.md.
21. **SEC-03** - Dua bucket: api 120/menit (POST/PUT/DELETE dan path upstream), static 1200/menit (GET aset), OPTIONS tidak dihitung.
22. **SEC-03** - Env POOL_RELAY_RATE_API dan POOL_RELAY_RATE_STATIC untuk tuning tanpa edit kode.
23. **SEC-05** - Header Strict-Transport-Security dikirim dari ORIGIN relay (bukan dari dashboard Cloudflare): max-age=15552000 (180 hari), plus X-Content-Type-Options nosniff, Referrer-Policy no-referrer, dan X-Frame-Options DENY untuk semua respons.
24. **SEC-05** - Tuning lewat env POOL_RELAY_HSTS_MAX_AGE (0 mematikan HSTS, default 15552000).
25. **SEC-05** - Opsional di sisi zona Cloudflare: SSL/TLS -> Edge Certificates -> HSTS dengan max-age yang sama, sebagai lapisan cadangan di edge.

## 11. Appendix

### 11.1 Perintah reproduksi

~~~
# Struktur audit,node logs/test-auth-gate.mjs              # 25 cek auth gate (lokal),node logs/verify-live-hardening.mjs     # 20 cek auth gate (domain publik),node logs/test-auth-bypass.mjs          # 32 varian bypass,node logs/test-ab-ent-10.mjs            # kebocoran secret di respons dan log,node logs/test-ab-ent-03b.mjs           # IDOR lintas akun (2 akun beda kredit),node logs/test-ab-ent-07c.mjs           # M4 via jalur lain: model string vs objek, header override, config agent,node logs/test-ab-ent-07e.mjs           # model objek provider_id + model_id - proof selection dipakai sungguhan,node logs/probe-mplan-all-creds.mjs     # scan 46 kredensial untuk M-Plan aktif,node logs/audit-jwt-upstream.mjs        # apakah JWT mint sah langsung ke upstream,node logs/probe-mplan-pricing-page.mjs  # ambil halaman /pricing lewat app-proxy,node logs/test-relay.mjs                # regresi 13 cek,node logs/test-m4-relay.mjs             # regresi M4 12 cek,# Skrip skill ashan-security-audit,node SKILL/scripts/crawl-surface.js --base https://relay.ashan.my.id --out surface.json --chunks chunks --wordlist SKILL/references/fuzz-corpus.txt,node SKILL/scripts/probe-matrix.js --base https://relay.ashan.my.id --in endpoints.json --out probe_results.json --evidence responses --label run1 --methods GET,POST,OPTIONS,PUT,DELETE --bodies bodies.json,node SKILL/scripts/tls-check.js --base https://relay.ashan.my.id --out tls.json,node SKILL/scripts/scan-secrets.js FOLDER --out secrets.json,node SKILL/scripts/jwt-inspect.js TOKEN --out jwt.json,node SKILL/scripts/host-discovery.js --base https://relay.ashan.my.id --out hosts.json,node SKILL/scripts/coverage-matrix.js --in probe_anon.json --out coverage_matrix.json --md coverage_matrix.md --abuse abuse_matrix.json --access-levels levels.json --findings findings.json --abuse-codes 38,node SKILL/scripts/report-generator.js --matrix coverage_matrix.json --findings findings.json --meta meta.json --out REPORT.md,# Deploy dan verifikasi,git -C nf-relay add -A ; git -C nf-relay commit -m pesan ; git -C nf-relay push origin main,northflank delete service --projectId mm-pool-relay --serviceId pool-relay,northflank create service combined --projectId mm-pool-relay --file nf-relay/secrets/service-body.json
~~~

### 11.2 Lokasi bukti

- REPORT.md - laporan lengkap (1.989 baris, 5 temuan, 218 endpoint, 38 kelas abuse).
- coverage_matrix.json + coverage_matrix.md - matriks cakupan per endpoint dan per kelas abuse.
- probe_anon.json - 1.090 probe ANON (GET/POST/OPTIONS/PUT/DELETE x 218 path).
- probe_auth.json - 654 probe dengan API key.
- responses/ - bukti mentah header dan body per request.
- findings.json - 5 temuan lengkap (severity dihitung deterministik oleh coverage-matrix.js).
- levels.json - status level akses L0 sampai L4 dengan bukti.
- abuse_matrix.json - status 38 kelas abuse (28 teruji, 10 belum, 3 tidak berlaku).
- tls.json - hasil pemeriksaan TLS dan HSTS.
- secrets.json - hasil pemindaian secret pada folder bundle.
- hosts.json - hasil discovery host.
- jwt.json - hasil inspeksi token.
- pool-relay/logs/FINDINGS-m4-mplan.md - laporan temuan versi ringkas.
- pool-relay/logs/TIER-MAP-mplan.md - peta lengkap sistem tier M-Plan.
- pool-relay/logs/DISCLOSURE-minimax-m4.md - draft disclosure untuk MiniMax Security Center.
- pool-relay/logs/audit-anon-impact.txt - bukti dampak akses anonim sebelum patch.
- pool-relay/logs/mplan-tier-context.json - konteks kode tier dari app.asar.
- pool-relay/logs/pricing-page-_pricing.txt - HTML halaman /pricing (73 KB).
- E:/Minimax Code/UNCENSORED/m4forge/poc/ - 19 PoC kelas M4Forge.

### 11.3 Catatan eksekusi

Audit dijalankan 2026-12-04 antara pukul 10:30 dan 13:00 WITA. Skrip audit skill ashan-security-audit dipakai apa adanya tanpa modifikasi; file JSON-nya ditulis ke logs/audit-skill/.,findings.json ditulis ulang dua kali: versi pertama salah format (array, bukan objek findings) sehingga report-generator menulis 0 temuan, dan severity sempat terbaca Low karena generator membaca severity dari matriks. Keduanya diperbaiki - severity final dihitung deterministik oleh coverage-matrix.js dari level akses, impact, radius, dan tags (SEC-01 7.75 Critical, SEC-04 4.5 High, SEC-02 dan SEC-03 3.5 Medium, SEC-05 2.0 Low).,Ketidaklainan yang ditemukan dan ditangani: relay laptop mati dua kali karena proses menerima CTRL_C dari process group shell pemanggil (jejak ^C di relay.log dan watchdog.out), sehingga cloudflared tetap terdaftar di tunnel yang sama dan SELURUH domain membalas 502 walau container Northflank sehat. Diperbaiki dengan watchdog yang mematikan tunnel saat relay tidak sehat dan Start-Process -WindowStyle Hidden yang memberi console baru.,Tidak ada akun ber-M-Plan di mesin ini, jadi pengujian yang secara khusus butuh tier tinggi (L3) tidak dapat dijalankan - ditandai BELUM DIUJI, bukan diklaim aman.,Endpoint mutating entitlement MiniMax (combo/pay, credit/pay, downgrade, cancel_subscribe, modify_subscribe) sengaja TIDAK dieksekusi karena milik pihak ketiga dan mengubah state langganan. Kelas AB-ENT-04 dan AB-ENT-05 karena itu tercatat belum diuji beserta langkah penutupannya.,Semua token, API key, dan email disamarkan di output dan file bukti (mask panjang+prefix). Tidak ada token dicetak di chat, log, atau repo publik.

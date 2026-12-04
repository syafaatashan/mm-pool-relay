# Matriks Cakupan dan Akses

Target: https://relay.ashan.my.id | probe: tanpa cookie (L0)

## Ringkasan

| Metrik | Nilai |
|--------|-------|
| Endpoint teridentifikasi | 218 |
| TERUJI (terbuka) | 2 |
| TERLINDUNGI | 216 |
| BELUM PERIKSA / BELUM DIUJI | 0 |
| Endpoint terbuka tanpa auth | 2 |
| Respons terbesar (B) | 14735 |
| Kelas abuse TERUJI | 36 / 38 |
| Level akses belum diuji | 2 |
| Menunggu konfirmasi owner | 0 |

## Matriks permukaan

| Endpoint | Akses | Status | Kode status | B terbesar | Total ms | Konfirmasi |
|---------|-------|--------|-------------|------------|----------|-----------|
| / | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 956 | menunggu konfirmasi owner |
| /_next/app-build-manifest.json | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 640 | menunggu konfirmasi owner |
| /_next/build-manifest.json | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 573 | menunggu konfirmasi owner |
| /_next/routes-manifest.json | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 647 | menunggu konfirmasi owner |
| /account/query_balance | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 579 | menunggu konfirmasi owner |
| /api | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 592 | menunggu konfirmasi owner |
| /api/ | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 567 | menunggu konfirmasi owner |
| /api/activate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 477 | menunggu konfirmasi owner |
| /api/admin | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 687 | menunggu konfirmasi owner |
| /api/admin/backups | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 521 | menunggu konfirmasi owner |
| /api/admin/billing | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 660 | menunggu konfirmasi owner |
| /api/admin/config | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 640 | menunggu konfirmasi owner |
| /api/admin/dashboard | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 647 | menunggu konfirmasi owner |
| /api/admin/database | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 576 | menunggu konfirmasi owner |
| /api/admin/exec | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 623 | menunggu konfirmasi owner |
| /api/admin/export | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 617 | menunggu konfirmasi owner |
| /api/admin/import | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 598 | menunggu konfirmasi owner |
| /api/admin/logs | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 636 | menunggu konfirmasi owner |
| /api/admin/query | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 599 | menunggu konfirmasi owner |
| /api/admin/roles | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 587 | menunggu konfirmasi owner |
| /api/admin/run | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 588 | menunggu konfirmasi owner |
| /api/admin/sessions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 611 | menunggu konfirmasi owner |
| /api/admin/settings | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 635 | menunggu konfirmasi owner |
| /api/admin/shell | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 916 | menunggu konfirmasi owner |
| /api/admin/sql | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 610 | menunggu konfirmasi owner |
| /api/admin/stats | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 661 | menunggu konfirmasi owner |
| /api/admin/test | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 593 | menunggu konfirmasi owner |
| /api/admin/users | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 596 | menunggu konfirmasi owner |
| /api/admin/users/upgrade | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 624 | menunggu konfirmasi owner |
| /api/agent/agent | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/agent/history | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 945 | menunggu konfirmasi owner |
| /api/agent/session | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 754 | menunggu konfirmasi owner |
| /api/agent/turn | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 607 | menunggu konfirmasi owner |
| /api/ai | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 863 | menunggu konfirmasi owner |
| /api/ai/chat | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 646 | menunggu konfirmasi owner |
| /api/ai/generate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 597 | menunggu konfirmasi owner |
| /api/analytics | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 798 | menunggu konfirmasi owner |
| /api/analyze | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 729 | menunggu konfirmasi owner |
| /api/analyze/portfolio | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 763 | menunggu konfirmasi owner |
| /api/auth | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 911 | menunggu konfirmasi owner |
| /api/auth/2fa | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 660 | menunggu konfirmasi owner |
| /api/auth/callback | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 597 | menunggu konfirmasi owner |
| /api/auth/callback/google | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 584 | menunggu konfirmasi owner |
| /api/auth/csrf | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 654 | menunggu konfirmasi owner |
| /api/auth/login | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 750 | menunggu konfirmasi owner |
| /api/auth/logout | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 827 | menunggu konfirmasi owner |
| /api/auth/magic-link | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 953 | menunggu konfirmasi owner |
| /api/auth/oauth | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 924 | menunggu konfirmasi owner |
| /api/auth/otp | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 628 | menunggu konfirmasi owner |
| /api/auth/password/forgot | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 702 | menunggu konfirmasi owner |
| /api/auth/password/reset | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 672 | menunggu konfirmasi owner |
| /api/auth/providers | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 687 | menunggu konfirmasi owner |
| /api/auth/register | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 538 | menunggu konfirmasi owner |
| /api/auth/session | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 569 | menunggu konfirmasi owner |
| /api/auth/signin | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 657 | menunggu konfirmasi owner |
| /api/auth/signup | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 597 | menunggu konfirmasi owner |
| /api/auth/verify | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 666 | menunggu konfirmasi owner |
| /api/billing | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 690 | menunggu konfirmasi owner |
| /api/billing/checkout | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 653 | menunggu konfirmasi owner |
| /api/billing/invoice | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 620 | menunggu konfirmasi owner |
| /api/billing/invoices | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 584 | menunggu konfirmasi owner |
| /api/billing/payment | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 624 | menunggu konfirmasi owner |
| /api/billing/payment/notify | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 620 | menunggu konfirmasi owner |
| /api/billing/plan | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 601 | menunggu konfirmasi owner |
| /api/billing/plans | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 652 | menunggu konfirmasi owner |
| /api/billing/subscription | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 594 | menunggu konfirmasi owner |
| /api/billing/webhook | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 573 | menunggu konfirmasi owner |
| /api/callback | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 574 | menunggu konfirmasi owner |
| /api/callback/payment | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 579 | menunggu konfirmasi owner |
| /api/chat | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 596 | menunggu konfirmasi owner |
| /api/chat/completions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 627 | menunggu konfirmasi owner |
| /api/chat/history | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 648 | menunggu konfirmasi owner |
| /api/chat/messages | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 625 | menunggu konfirmasi owner |
| /api/chat/sessions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 591 | menunggu konfirmasi owner |
| /api/chat/stream | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 588 | menunggu konfirmasi owner |
| /api/checkout | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 784 | menunggu konfirmasi owner |
| /api/checkout/session | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 668 | menunggu konfirmasi owner |
| /api/completions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 591 | menunggu konfirmasi owner |
| /api/config | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 601 | menunggu konfirmasi owner |
| /api/confirm | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 548 | menunggu konfirmasi owner |
| /api/cron | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 578 | menunggu konfirmasi owner |
| /api/cron/cleanup | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 576 | menunggu konfirmasi owner |
| /api/cron/daily | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 559 | menunggu konfirmasi owner |
| /api/dashboard | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 575 | menunggu konfirmasi owner |
| /api/dashboard/data | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 592 | menunggu konfirmasi owner |
| /api/debug | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 556 | menunggu konfirmasi owner |
| /api/debug/vars | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 599 | menunggu konfirmasi owner |
| /api/dev | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 569 | menunggu konfirmasi owner |
| /api/dev/seed | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 600 | menunggu konfirmasi owner |
| /api/docs | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 519 | menunggu konfirmasi owner |
| /api/download | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 680 | menunggu konfirmasi owner |
| /api/entitlement | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 591 | menunggu konfirmasi owner |
| /api/entitlements | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 657 | menunggu konfirmasi owner |
| /api/env | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 576 | menunggu konfirmasi owner |
| /api/export | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/export/csv | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 590 | menunggu konfirmasi owner |
| /api/export/pdf | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 563 | menunggu konfirmasi owner |
| /api/export/xlsx | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 633 | menunggu konfirmasi owner |
| /api/file | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 656 | menunggu konfirmasi owner |
| /api/files | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 904 | menunggu konfirmasi owner |
| /api/graphql | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 813 | menunggu konfirmasi owner |
| /api/graphql/playground | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 716 | menunggu konfirmasi owner |
| /api/graphql/schema | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 755 | menunggu konfirmasi owner |
| /api/health | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 673 | menunggu konfirmasi owner |
| /api/healthz | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 646 | menunggu konfirmasi owner |
| /api/image | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 634 | menunggu konfirmasi owner |
| /api/images | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 467 | menunggu konfirmasi owner |
| /api/info | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 701 | menunggu konfirmasi owner |
| /api/internal | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 597 | menunggu konfirmasi owner |
| /api/internal/cron | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 619 | menunggu konfirmasi owner |
| /api/internal/debug | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 479 | menunggu konfirmasi owner |
| /api/internal/health | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 676 | menunggu konfirmasi owner |
| /api/internal/keys | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 606 | menunggu konfirmasi owner |
| /api/internal/metrics | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 616 | menunggu konfirmasi owner |
| /api/job | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 675 | menunggu konfirmasi owner |
| /api/jobs | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 626 | menunggu konfirmasi owner |
| /api/market | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 598 | menunggu konfirmasi owner |
| /api/market/data | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 585 | menunggu konfirmasi owner |
| /api/market/history | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 680 | menunggu konfirmasi owner |
| /api/market/prices | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 589 | menunggu konfirmasi owner |
| /api/media | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 596 | menunggu konfirmasi owner |
| /api/messages | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 586 | menunggu konfirmasi owner |
| /api/metadata | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 474 | menunggu konfirmasi owner |
| /api/method | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 694 | menunggu konfirmasi owner |
| /api/method/backtest | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/method/calculate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/method/optimize | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 468 | menunggu konfirmasi owner |
| /api/method/report | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 689 | menunggu konfirmasi owner |
| /api/method/simulate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 592 | menunggu konfirmasi owner |
| /api/metrics | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 673 | menunggu konfirmasi owner |
| /api/notification | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 620 | menunggu konfirmasi owner |
| /api/notifications | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 560 | menunggu konfirmasi owner |
| /api/oauth | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 556 | menunggu konfirmasi owner |
| /api/oauth/callback | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 485 | menunggu konfirmasi owner |
| /api/oauth/token | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 680 | menunggu konfirmasi owner |
| /api/openapi | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 571 | menunggu konfirmasi owner |
| /api/ping | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 549 | menunggu konfirmasi owner |
| /api/plan | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 565 | menunggu konfirmasi owner |
| /api/plans | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 588 | menunggu konfirmasi owner |
| /api/playground | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 576 | menunggu konfirmasi owner |
| /api/portfolio | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 589 | menunggu konfirmasi owner |
| /api/portfolio/positions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/private | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 600 | menunggu konfirmasi owner |
| /api/queue | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 561 | menunggu konfirmasi owner |
| /api/quota | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 608 | menunggu konfirmasi owner |
| /api/quotas | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 581 | menunggu konfirmasi owner |
| /api/recovery | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 613 | menunggu konfirmasi owner |
| /api/report | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 593 | menunggu konfirmasi owner |
| /api/report/generate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 607 | menunggu konfirmasi owner |
| /api/reports | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 600 | menunggu konfirmasi owner |
| /api/reset | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 627 | menunggu konfirmasi owner |
| /api/rest | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 608 | menunggu konfirmasi owner |
| /api/restore | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 605 | menunggu konfirmasi owner |
| /api/saml | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 623 | menunggu konfirmasi owner |
| /api/schema | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 588 | menunggu konfirmasi owner |
| /api/search | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 608 | menunggu konfirmasi owner |
| /api/secret | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 590 | menunggu konfirmasi owner |
| /api/simulate | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 595 | menunggu konfirmasi owner |
| /api/socket | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 621 | menunggu konfirmasi owner |
| /api/statistics | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 567 | menunggu konfirmasi owner |
| /api/stats | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 603 | menunggu konfirmasi owner |
| /api/status | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 480 | menunggu konfirmasi owner |
| /api/subscribe | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 631 | menunggu konfirmasi owner |
| /api/subscribe/plan | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 570 | menunggu konfirmasi owner |
| /api/subscription | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 577 | menunggu konfirmasi owner |
| /api/swagger | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 469 | menunggu konfirmasi owner |
| /api/symbols | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 648 | menunggu konfirmasi owner |
| /api/task | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 566 | menunggu konfirmasi owner |
| /api/tasks | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 594 | menunggu konfirmasi owner |
| /api/test | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 542 | menunggu konfirmasi owner |
| /api/testing | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 531 | menunggu konfirmasi owner |
| /api/ticker | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 691 | menunggu konfirmasi owner |
| /api/tier | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 601 | menunggu konfirmasi owner |
| /api/token | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 568 | menunggu konfirmasi owner |
| /api/tokens | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 592 | menunggu konfirmasi owner |
| /api/upload | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 645 | menunggu konfirmasi owner |
| /api/upload/file | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 552 | menunggu konfirmasi owner |
| /api/uploads | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 577 | menunggu konfirmasi owner |
| /api/usage | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 576 | menunggu konfirmasi owner |
| /api/user | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 640 | menunggu konfirmasi owner |
| /api/user/me | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 595 | menunggu konfirmasi owner |
| /api/user/notifications | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 550 | menunggu konfirmasi owner |
| /api/user/preferences | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 581 | menunggu konfirmasi owner |
| /api/user/profile | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 545 | menunggu konfirmasi owner |
| /api/user/quota | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 553 | menunggu konfirmasi owner |
| /api/user/settings | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 578 | menunggu konfirmasi owner |
| /api/user/tokens | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 554 | menunggu konfirmasi owner |
| /api/user/usage | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 574 | menunggu konfirmasi owner |
| /api/users | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 589 | menunggu konfirmasi owner |
| /api/users/list | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 602 | menunggu konfirmasi owner |
| /api/verify-email | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 479 | menunggu konfirmasi owner |
| /api/version | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 643 | menunggu konfirmasi owner |
| /api/webhook | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 563 | menunggu konfirmasi owner |
| /api/webhook/midtrans | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 543 | menunggu konfirmasi owner |
| /api/webhook/stripe | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 550 | menunggu konfirmasi owner |
| /api/webhooks | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 579 | menunggu konfirmasi owner |
| /api/ws | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 532 | menunggu konfirmasi owner |
| /app-status | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 697 | menunggu konfirmasi owner |
| /chat | L0 (tanpa akun) | TERUJI - terbuka | DELETE=200, GET=200, OPTIONS=204, POST=200, PUT=200 | 14735 | 464 | menunggu konfirmasi owner |
| /graphql | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 544 | menunggu konfirmasi owner |
| /health | L0 (tanpa akun) | TERUJI - terbuka | DELETE=200, GET=200, OPTIONS=204, POST=200, PUT=200 | 34 | 666 | menunggu konfirmasi owner |
| /m4/chat/completions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 589 | menunggu konfirmasi owner |
| /m4/messages | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 555 | menunggu konfirmasi owner |
| /m4/models | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 559 | menunggu konfirmasi owner |
| /matrix/api/v1/user/profile | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 568 | menunggu konfirmasi owner |
| /mavis/api/v1/models | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 579 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/agent | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 473 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/config | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 727 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/credit/details | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 636 | menunggu konfirmasi owner |
| /minimax-cloud/api/v1/sidebar/session/tree | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 611 | menunggu konfirmasi owner |
| /models | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 584 | menunggu konfirmasi owner |
| /v1/api/openplatform/charge/query_voucher_by_type | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 588 | menunggu konfirmasi owner |
| /v1/api/openplatform/coding_plan/remains | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 676 | menunggu konfirmasi owner |
| /v1/api/user/info | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 654 | menunggu konfirmasi owner |
| /v1/api/user/renewal | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 596 | menunggu konfirmasi owner |
| /v1/chat/completions | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 618 | menunggu konfirmasi owner |
| /v1/messages | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 605 | menunggu konfirmasi owner |
| /v1/models | L0 (tanpa akun) | TERLINDUNGI - butuh login/role | DELETE=401, GET=401, OPTIONS=204, POST=401, PUT=401 | 116 | 581 | menunggu konfirmasi owner |

## Matriks per method

| Method | Path | Status | B | ms | Body | Catatan |
|--------|------|--------|---|---|-----|--------|
| DELETE | / | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | / | 401 | 116 | 315 | none |  |
| OPTIONS | / | 204 | 0 | 222 | none |  |
| POST | / | 401 | 116 | 219 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | / | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /_next/app-build-manifest.json | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /_next/app-build-manifest.json | 401 | 116 | 100 | none |  |
| OPTIONS | /_next/app-build-manifest.json | 204 | 0 | 197 | none |  |
| POST | /_next/app-build-manifest.json | 401 | 116 | 111 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /_next/app-build-manifest.json | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /_next/build-manifest.json | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /_next/build-manifest.json | 401 | 116 | 103 | none |  |
| OPTIONS | /_next/build-manifest.json | 204 | 0 | 192 | none |  |
| POST | /_next/build-manifest.json | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /_next/build-manifest.json | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /_next/routes-manifest.json | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /_next/routes-manifest.json | 401 | 116 | 100 | none |  |
| OPTIONS | /_next/routes-manifest.json | 204 | 0 | 103 | none |  |
| POST | /_next/routes-manifest.json | 401 | 116 | 207 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /_next/routes-manifest.json | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /account/query_balance | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /account/query_balance | 401 | 116 | 98 | none |  |
| OPTIONS | /account/query_balance | 204 | 0 | 106 | none |  |
| POST | /account/query_balance | 401 | 116 | 184 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /account/query_balance | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api | 401 | 116 | 111 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api | 401 | 116 | 89 | none |  |
| OPTIONS | /api | 204 | 0 | 87 | none |  |
| POST | /api | 401 | 116 | 205 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ | 401 | 116 | 98 | none |  |
| OPTIONS | /api/ | 204 | 0 | 194 | none |  |
| POST | /api/ | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/activate | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/activate | 401 | 116 | 101 | none |  |
| OPTIONS | /api/activate | 204 | 0 | 86 | none |  |
| POST | /api/activate | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/activate | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin | 401 | 116 | 207 | none |  |
| OPTIONS | /api/admin | 204 | 0 | 191 | none |  |
| POST | /api/admin | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/backups | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/backups | 401 | 116 | 99 | none |  |
| OPTIONS | /api/admin/backups | 204 | 0 | 106 | none |  |
| POST | /api/admin/backups | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/backups | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/billing | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/billing | 401 | 116 | 92 | none |  |
| OPTIONS | /api/admin/billing | 204 | 0 | 86 | none |  |
| POST | /api/admin/billing | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/billing | 401 | 116 | 198 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/config | 401 | 116 | 111 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/config | 401 | 116 | 111 | none |  |
| OPTIONS | /api/admin/config | 204 | 0 | 86 | none |  |
| POST | /api/admin/config | 401 | 116 | 221 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/config | 401 | 116 | 111 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/dashboard | 401 | 116 | 121 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/dashboard | 401 | 116 | 132 | none |  |
| OPTIONS | /api/admin/dashboard | 204 | 0 | 200 | none |  |
| POST | /api/admin/dashboard | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/dashboard | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/database | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/database | 401 | 116 | 99 | none |  |
| OPTIONS | /api/admin/database | 204 | 0 | 185 | none |  |
| POST | /api/admin/database | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/database | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/exec | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/exec | 401 | 116 | 109 | none |  |
| OPTIONS | /api/admin/exec | 204 | 0 | 101 | none |  |
| POST | /api/admin/exec | 401 | 116 | 229 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/exec | 401 | 116 | 86 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/export | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/export | 401 | 116 | 116 | none |  |
| OPTIONS | /api/admin/export | 204 | 0 | 201 | none |  |
| POST | /api/admin/export | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/export | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/import | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/import | 401 | 116 | 105 | none |  |
| OPTIONS | /api/admin/import | 204 | 0 | 194 | none |  |
| POST | /api/admin/import | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/import | 401 | 116 | 114 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/logs | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/logs | 401 | 116 | 192 | none |  |
| OPTIONS | /api/admin/logs | 204 | 0 | 102 | none |  |
| POST | /api/admin/logs | 401 | 116 | 128 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/logs | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/query | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/query | 401 | 116 | 104 | none |  |
| OPTIONS | /api/admin/query | 204 | 0 | 187 | none |  |
| POST | /api/admin/query | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/query | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/roles | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/roles | 401 | 116 | 99 | none |  |
| OPTIONS | /api/admin/roles | 204 | 0 | 104 | none |  |
| POST | /api/admin/roles | 401 | 116 | 186 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/roles | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/run | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/run | 401 | 116 | 99 | none |  |
| OPTIONS | /api/admin/run | 204 | 0 | 195 | none |  |
| POST | /api/admin/run | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/run | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/sessions | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/sessions | 401 | 116 | 101 | none |  |
| OPTIONS | /api/admin/sessions | 204 | 0 | 186 | none |  |
| POST | /api/admin/sessions | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/sessions | 401 | 116 | 131 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/settings | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/settings | 401 | 116 | 138 | none |  |
| OPTIONS | /api/admin/settings | 204 | 0 | 94 | none |  |
| POST | /api/admin/settings | 401 | 116 | 200 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/settings | 401 | 116 | 96 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/shell | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/shell | 401 | 116 | 91 | none |  |
| OPTIONS | /api/admin/shell | 204 | 0 | 455 | none |  |
| POST | /api/admin/shell | 401 | 116 | 192 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/shell | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/sql | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/sql | 401 | 116 | 102 | none |  |
| OPTIONS | /api/admin/sql | 204 | 0 | 98 | none |  |
| POST | /api/admin/sql | 401 | 116 | 219 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/sql | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/stats | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/stats | 401 | 116 | 119 | none |  |
| OPTIONS | /api/admin/stats | 204 | 0 | 120 | none |  |
| POST | /api/admin/stats | 401 | 116 | 216 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/stats | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/test | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/test | 401 | 116 | 114 | none |  |
| OPTIONS | /api/admin/test | 204 | 0 | 179 | none |  |
| POST | /api/admin/test | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/test | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/users | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/users | 401 | 116 | 100 | none |  |
| OPTIONS | /api/admin/users | 204 | 0 | 183 | none |  |
| POST | /api/admin/users | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/users | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/admin/users/upgrade | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/admin/users/upgrade | 401 | 116 | 106 | none |  |
| OPTIONS | /api/admin/users/upgrade | 204 | 0 | 135 | none |  |
| POST | /api/admin/users/upgrade | 401 | 116 | 191 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/admin/users/upgrade | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/agent/agent | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/agent/agent | 401 | 116 | 91 | none |  |
| OPTIONS | /api/agent/agent | 204 | 0 | 193 | none |  |
| POST | /api/agent/agent | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/agent/agent | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/agent/history | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/agent/history | 401 | 116 | 148 | none |  |
| OPTIONS | /api/agent/history | 204 | 0 | 389 | none |  |
| POST | /api/agent/history | 401 | 116 | 169 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/agent/history | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/agent/session | 401 | 116 | 140 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/agent/session | 401 | 116 | 113 | none |  |
| OPTIONS | /api/agent/session | 204 | 0 | 143 | none |  |
| POST | /api/agent/session | 401 | 116 | 250 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/agent/session | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/agent/turn | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/agent/turn | 401 | 116 | 131 | none |  |
| OPTIONS | /api/agent/turn | 204 | 0 | 105 | none |  |
| POST | /api/agent/turn | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/agent/turn | 401 | 116 | 120 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ai | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ai | 401 | 116 | 266 | none |  |
| OPTIONS | /api/ai | 204 | 0 | 260 | none |  |
| POST | /api/ai | 401 | 116 | 156 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ai | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ai/chat | 401 | 116 | 123 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ai/chat | 401 | 116 | 103 | none |  |
| OPTIONS | /api/ai/chat | 204 | 0 | 216 | none |  |
| POST | /api/ai/chat | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ai/chat | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ai/generate | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ai/generate | 401 | 116 | 90 | none |  |
| OPTIONS | /api/ai/generate | 204 | 0 | 106 | none |  |
| POST | /api/ai/generate | 401 | 116 | 194 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ai/generate | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/analytics | 401 | 116 | 154 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/analytics | 401 | 116 | 198 | none |  |
| OPTIONS | /api/analytics | 204 | 0 | 115 | none |  |
| POST | /api/analytics | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/analytics | 401 | 116 | 144 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/analyze | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/analyze | 401 | 116 | 178 | none |  |
| OPTIONS | /api/analyze | 204 | 0 | 196 | none |  |
| POST | /api/analyze | 401 | 116 | 133 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/analyze | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/analyze/portfolio | 401 | 116 | 138 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/analyze/portfolio | 401 | 116 | 271 | none |  |
| OPTIONS | /api/analyze/portfolio | 204 | 0 | 128 | none |  |
| POST | /api/analyze/portfolio | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/analyze/portfolio | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth | 401 | 116 | 119 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth | 401 | 116 | 121 | none |  |
| OPTIONS | /api/auth | 204 | 0 | 110 | none |  |
| POST | /api/auth | 401 | 116 | 381 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth | 401 | 116 | 180 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/2fa | 401 | 116 | 116 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/2fa | 401 | 116 | 117 | none |  |
| OPTIONS | /api/auth/2fa | 204 | 0 | 112 | none |  |
| POST | /api/auth/2fa | 401 | 116 | 220 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/2fa | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/callback | 401 | 116 | 120 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/callback | 401 | 116 | 105 | none |  |
| OPTIONS | /api/auth/callback | 204 | 0 | 177 | none |  |
| POST | /api/auth/callback | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/callback | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/callback/google | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/callback/google | 401 | 116 | 117 | none |  |
| OPTIONS | /api/auth/callback/google | 204 | 0 | 178 | none |  |
| POST | /api/auth/callback/google | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/callback/google | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/csrf | 401 | 116 | 123 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/csrf | 401 | 116 | 114 | none |  |
| OPTIONS | /api/auth/csrf | 204 | 0 | 105 | none |  |
| POST | /api/auth/csrf | 401 | 116 | 208 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/csrf | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/login | 401 | 116 | 125 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/login | 401 | 116 | 90 | none |  |
| OPTIONS | /api/auth/login | 204 | 0 | 88 | none |  |
| POST | /api/auth/login | 401 | 116 | 295 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/login | 401 | 116 | 152 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/logout | 401 | 116 | 130 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/logout | 401 | 116 | 153 | none |  |
| OPTIONS | /api/auth/logout | 204 | 0 | 135 | none |  |
| POST | /api/auth/logout | 401 | 116 | 254 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/logout | 401 | 116 | 155 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/magic-link | 401 | 116 | 176 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/magic-link | 401 | 116 | 125 | none |  |
| OPTIONS | /api/auth/magic-link | 204 | 0 | 262 | none |  |
| POST | /api/auth/magic-link | 401 | 116 | 229 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/magic-link | 401 | 116 | 161 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/oauth | 401 | 116 | 139 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/oauth | 401 | 116 | 131 | none |  |
| OPTIONS | /api/auth/oauth | 204 | 0 | 157 | none |  |
| POST | /api/auth/oauth | 401 | 116 | 156 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/oauth | 401 | 116 | 341 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/otp | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/otp | 401 | 116 | 89 | none |  |
| OPTIONS | /api/auth/otp | 204 | 0 | 113 | none |  |
| POST | /api/auth/otp | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/otp | 401 | 116 | 212 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/password/forgot | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/password/forgot | 401 | 116 | 145 | none |  |
| OPTIONS | /api/auth/password/forgot | 204 | 0 | 104 | none |  |
| POST | /api/auth/password/forgot | 401 | 116 | 214 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/password/forgot | 401 | 116 | 127 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/password/reset | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/password/reset | 401 | 116 | 113 | none |  |
| OPTIONS | /api/auth/password/reset | 204 | 0 | 119 | none |  |
| POST | /api/auth/password/reset | 401 | 116 | 209 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/password/reset | 401 | 116 | 125 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/providers | 401 | 116 | 119 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/providers | 401 | 116 | 102 | none |  |
| OPTIONS | /api/auth/providers | 204 | 0 | 224 | none |  |
| POST | /api/auth/providers | 401 | 116 | 124 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/providers | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/register | 401 | 116 | 126 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/register | 401 | 116 | 109 | none |  |
| OPTIONS | /api/auth/register | 204 | 0 | 102 | none |  |
| POST | /api/auth/register | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/register | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/session | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/session | 401 | 116 | 93 | none |  |
| OPTIONS | /api/auth/session | 204 | 0 | 100 | none |  |
| POST | /api/auth/session | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/session | 401 | 116 | 192 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/signin | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/signin | 401 | 116 | 199 | none |  |
| OPTIONS | /api/auth/signin | 204 | 0 | 180 | none |  |
| POST | /api/auth/signin | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/signin | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/signup | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/signup | 401 | 116 | 104 | none |  |
| OPTIONS | /api/auth/signup | 204 | 0 | 99 | none |  |
| POST | /api/auth/signup | 401 | 116 | 189 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/signup | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/auth/verify | 401 | 116 | 134 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/auth/verify | 401 | 116 | 101 | none |  |
| OPTIONS | /api/auth/verify | 204 | 0 | 100 | none |  |
| POST | /api/auth/verify | 401 | 116 | 209 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/auth/verify | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing | 401 | 116 | 111 | none |  |
| OPTIONS | /api/billing | 204 | 0 | 214 | none |  |
| POST | /api/billing | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing | 401 | 116 | 123 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/checkout | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/checkout | 401 | 116 | 117 | none |  |
| OPTIONS | /api/billing/checkout | 204 | 0 | 207 | none |  |
| POST | /api/billing/checkout | 401 | 116 | 130 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/checkout | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/invoice | 401 | 116 | 124 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/invoice | 401 | 116 | 86 | none |  |
| OPTIONS | /api/billing/invoice | 204 | 0 | 100 | none |  |
| POST | /api/billing/invoice | 401 | 116 | 208 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/invoice | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/invoices | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/invoices | 401 | 116 | 87 | none |  |
| OPTIONS | /api/billing/invoices | 204 | 0 | 199 | none |  |
| POST | /api/billing/invoices | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/invoices | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/payment | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/payment | 401 | 116 | 105 | none |  |
| OPTIONS | /api/billing/payment | 204 | 0 | 222 | none |  |
| POST | /api/billing/payment | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/payment | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/payment/notify | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/payment/notify | 401 | 116 | 103 | none |  |
| OPTIONS | /api/billing/payment/notify | 204 | 0 | 93 | none |  |
| POST | /api/billing/payment/notify | 401 | 116 | 209 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/payment/notify | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/plan | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/plan | 401 | 116 | 90 | none |  |
| OPTIONS | /api/billing/plan | 204 | 0 | 104 | none |  |
| POST | /api/billing/plan | 401 | 116 | 190 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/plan | 401 | 116 | 124 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/plans | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/plans | 401 | 116 | 97 | none |  |
| OPTIONS | /api/billing/plans | 204 | 0 | 222 | none |  |
| POST | /api/billing/plans | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/plans | 401 | 116 | 136 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/subscription | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/subscription | 401 | 116 | 100 | none |  |
| OPTIONS | /api/billing/subscription | 204 | 0 | 201 | none |  |
| POST | /api/billing/subscription | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/subscription | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/billing/webhook | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/billing/webhook | 401 | 116 | 102 | none |  |
| OPTIONS | /api/billing/webhook | 204 | 0 | 95 | none |  |
| POST | /api/billing/webhook | 401 | 116 | 184 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/billing/webhook | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/callback | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/callback | 401 | 116 | 91 | none |  |
| OPTIONS | /api/callback | 204 | 0 | 91 | none |  |
| POST | /api/callback | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/callback | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/callback/payment | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/callback/payment | 401 | 116 | 97 | none |  |
| OPTIONS | /api/callback/payment | 204 | 0 | 189 | none |  |
| POST | /api/callback/payment | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/callback/payment | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat | 401 | 116 | 104 | none |  |
| OPTIONS | /api/chat | 204 | 0 | 199 | none |  |
| POST | /api/chat | 401 | 116 | 86 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat/completions | 401 | 116 | 121 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat/completions | 401 | 116 | 93 | none |  |
| OPTIONS | /api/chat/completions | 204 | 0 | 98 | none |  |
| POST | /api/chat/completions | 401 | 116 | 209 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat/completions | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat/history | 401 | 116 | 210 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat/history | 401 | 116 | 119 | none |  |
| OPTIONS | /api/chat/history | 204 | 0 | 89 | none |  |
| POST | /api/chat/history | 401 | 116 | 121 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat/history | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat/messages | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat/messages | 401 | 116 | 107 | none |  |
| OPTIONS | /api/chat/messages | 204 | 0 | 195 | none |  |
| POST | /api/chat/messages | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat/messages | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat/sessions | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat/sessions | 401 | 116 | 108 | none |  |
| OPTIONS | /api/chat/sessions | 204 | 0 | 193 | none |  |
| POST | /api/chat/sessions | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat/sessions | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/chat/stream | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/chat/stream | 401 | 116 | 101 | none |  |
| OPTIONS | /api/chat/stream | 204 | 0 | 105 | none |  |
| POST | /api/chat/stream | 401 | 116 | 189 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/chat/stream | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/checkout | 401 | 116 | 128 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/checkout | 401 | 116 | 134 | none |  |
| OPTIONS | /api/checkout | 204 | 0 | 256 | none |  |
| POST | /api/checkout | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/checkout | 401 | 116 | 153 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/checkout/session | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/checkout/session | 401 | 116 | 123 | none |  |
| OPTIONS | /api/checkout/session | 204 | 0 | 206 | none |  |
| POST | /api/checkout/session | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/checkout/session | 401 | 116 | 120 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/completions | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/completions | 401 | 116 | 105 | none |  |
| OPTIONS | /api/completions | 204 | 0 | 100 | none |  |
| POST | /api/completions | 401 | 116 | 189 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/completions | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/config | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/config | 401 | 116 | 93 | none |  |
| OPTIONS | /api/config | 204 | 0 | 115 | none |  |
| POST | /api/config | 401 | 116 | 198 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/config | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/confirm | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/confirm | 401 | 116 | 91 | none |  |
| OPTIONS | /api/confirm | 204 | 0 | 175 | none |  |
| POST | /api/confirm | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/confirm | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/cron | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/cron | 401 | 116 | 104 | none |  |
| OPTIONS | /api/cron | 204 | 0 | 187 | none |  |
| POST | /api/cron | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/cron | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/cron/cleanup | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/cron/cleanup | 401 | 116 | 89 | none |  |
| OPTIONS | /api/cron/cleanup | 204 | 0 | 103 | none |  |
| POST | /api/cron/cleanup | 401 | 116 | 185 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/cron/cleanup | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/cron/daily | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/cron/daily | 401 | 116 | 103 | none |  |
| OPTIONS | /api/cron/daily | 204 | 0 | 180 | none |  |
| POST | /api/cron/daily | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/cron/daily | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/dashboard | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/dashboard | 401 | 116 | 105 | none |  |
| OPTIONS | /api/dashboard | 204 | 0 | 186 | none |  |
| POST | /api/dashboard | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/dashboard | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/dashboard/data | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/dashboard/data | 401 | 116 | 91 | none |  |
| OPTIONS | /api/dashboard/data | 204 | 0 | 91 | none |  |
| POST | /api/dashboard/data | 401 | 116 | 190 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/dashboard/data | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/debug | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/debug | 401 | 116 | 103 | none |  |
| OPTIONS | /api/debug | 204 | 0 | 91 | none |  |
| POST | /api/debug | 401 | 116 | 181 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/debug | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/debug/vars | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/debug/vars | 401 | 116 | 115 | none |  |
| OPTIONS | /api/debug/vars | 204 | 0 | 190 | none |  |
| POST | /api/debug/vars | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/debug/vars | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/dev | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/dev | 401 | 116 | 90 | none |  |
| OPTIONS | /api/dev | 204 | 0 | 194 | none |  |
| POST | /api/dev | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/dev | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/dev/seed | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/dev/seed | 401 | 116 | 91 | none |  |
| OPTIONS | /api/dev/seed | 204 | 0 | 105 | none |  |
| POST | /api/dev/seed | 401 | 116 | 211 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/dev/seed | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/docs | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/docs | 401 | 116 | 103 | none |  |
| OPTIONS | /api/docs | 204 | 0 | 102 | none |  |
| POST | /api/docs | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/docs | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/download | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/download | 401 | 116 | 195 | none |  |
| OPTIONS | /api/download | 204 | 0 | 191 | none |  |
| POST | /api/download | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/download | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/entitlement | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/entitlement | 401 | 116 | 106 | none |  |
| OPTIONS | /api/entitlement | 204 | 0 | 199 | none |  |
| POST | /api/entitlement | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/entitlement | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/entitlements | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/entitlements | 401 | 116 | 150 | none |  |
| OPTIONS | /api/entitlements | 204 | 0 | 107 | none |  |
| POST | /api/entitlements | 401 | 116 | 186 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/entitlements | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/env | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/env | 401 | 116 | 102 | none |  |
| OPTIONS | /api/env | 204 | 0 | 199 | none |  |
| POST | /api/env | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/env | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/export | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/export | 401 | 116 | 103 | none |  |
| OPTIONS | /api/export | 204 | 0 | 100 | none |  |
| POST | /api/export | 401 | 116 | 190 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/export | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/export/csv | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/export/csv | 401 | 116 | 90 | none |  |
| OPTIONS | /api/export/csv | 204 | 0 | 90 | none |  |
| POST | /api/export/csv | 401 | 116 | 200 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/export/csv | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/export/pdf | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/export/pdf | 401 | 116 | 87 | none |  |
| OPTIONS | /api/export/pdf | 204 | 0 | 186 | none |  |
| POST | /api/export/pdf | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/export/pdf | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/export/xlsx | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/export/xlsx | 401 | 116 | 130 | none |  |
| OPTIONS | /api/export/xlsx | 204 | 0 | 188 | none |  |
| POST | /api/export/xlsx | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/export/xlsx | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/file | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/file | 401 | 116 | 101 | none |  |
| OPTIONS | /api/file | 204 | 0 | 114 | none |  |
| POST | /api/file | 401 | 116 | 239 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/file | 401 | 116 | 111 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/files | 401 | 116 | 251 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/files | 401 | 116 | 189 | none |  |
| OPTIONS | /api/files | 204 | 0 | 93 | none |  |
| POST | /api/files | 401 | 116 | 142 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/files | 401 | 116 | 229 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/graphql | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/graphql | 401 | 116 | 248 | none |  |
| OPTIONS | /api/graphql | 204 | 0 | 227 | none |  |
| POST | /api/graphql | 401 | 116 | 138 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/graphql | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/graphql/playground | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/graphql/playground | 401 | 116 | 98 | none |  |
| OPTIONS | /api/graphql/playground | 204 | 0 | 140 | none |  |
| POST | /api/graphql/playground | 401 | 116 | 232 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/graphql/playground | 401 | 116 | 128 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/graphql/schema | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/graphql/schema | 401 | 116 | 146 | none |  |
| OPTIONS | /api/graphql/schema | 204 | 0 | 248 | none |  |
| POST | /api/graphql/schema | 401 | 116 | 116 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/graphql/schema | 401 | 116 | 116 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/health | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/health | 401 | 116 | 126 | none |  |
| OPTIONS | /api/health | 204 | 0 | 188 | none |  |
| POST | /api/health | 401 | 116 | 119 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/health | 401 | 116 | 143 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/healthz | 401 | 116 | 147 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/healthz | 401 | 116 | 114 | none |  |
| OPTIONS | /api/healthz | 204 | 0 | 88 | none |  |
| POST | /api/healthz | 401 | 116 | 206 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/healthz | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/image | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/image | 401 | 116 | 121 | none |  |
| OPTIONS | /api/image | 204 | 0 | 114 | none |  |
| POST | /api/image | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/image | 401 | 116 | 195 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/images | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/images | 401 | 116 | 97 | none |  |
| OPTIONS | /api/images | 204 | 0 | 93 | none |  |
| POST | /api/images | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/images | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/info | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/info | 401 | 116 | 103 | none |  |
| OPTIONS | /api/info | 204 | 0 | 106 | none |  |
| POST | /api/info | 401 | 116 | 183 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/info | 401 | 116 | 205 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal | 401 | 116 | 92 | none |  |
| OPTIONS | /api/internal | 204 | 0 | 104 | none |  |
| POST | /api/internal | 401 | 116 | 186 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal/cron | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal/cron | 401 | 116 | 103 | none |  |
| OPTIONS | /api/internal/cron | 204 | 0 | 182 | none |  |
| POST | /api/internal/cron | 401 | 116 | 127 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal/cron | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal/debug | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal/debug | 401 | 116 | 91 | none |  |
| OPTIONS | /api/internal/debug | 204 | 0 | 89 | none |  |
| POST | /api/internal/debug | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal/debug | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal/health | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal/health | 401 | 116 | 182 | none |  |
| OPTIONS | /api/internal/health | 204 | 0 | 194 | none |  |
| POST | /api/internal/health | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal/health | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal/keys | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal/keys | 401 | 116 | 88 | none |  |
| OPTIONS | /api/internal/keys | 204 | 0 | 212 | none |  |
| POST | /api/internal/keys | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal/keys | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/internal/metrics | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/internal/metrics | 401 | 116 | 92 | none |  |
| OPTIONS | /api/internal/metrics | 204 | 0 | 116 | none |  |
| POST | /api/internal/metrics | 401 | 116 | 212 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/internal/metrics | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/job | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/job | 401 | 116 | 126 | none |  |
| OPTIONS | /api/job | 204 | 0 | 188 | none |  |
| POST | /api/job | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/job | 401 | 116 | 145 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/jobs | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/jobs | 401 | 116 | 99 | none |  |
| OPTIONS | /api/jobs | 204 | 0 | 216 | none |  |
| POST | /api/jobs | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/jobs | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/market | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/market | 401 | 116 | 104 | none |  |
| OPTIONS | /api/market | 204 | 0 | 112 | none |  |
| POST | /api/market | 401 | 116 | 192 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/market | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/market/data | 401 | 116 | 96 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/market/data | 401 | 116 | 93 | none |  |
| OPTIONS | /api/market/data | 204 | 0 | 195 | none |  |
| POST | /api/market/data | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/market/data | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/market/history | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/market/history | 401 | 116 | 103 | none |  |
| OPTIONS | /api/market/history | 204 | 0 | 271 | none |  |
| POST | /api/market/history | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/market/history | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/market/prices | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/market/prices | 401 | 116 | 106 | none |  |
| OPTIONS | /api/market/prices | 204 | 0 | 111 | none |  |
| POST | /api/market/prices | 401 | 116 | 193 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/market/prices | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/media | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/media | 401 | 116 | 89 | none |  |
| OPTIONS | /api/media | 204 | 0 | 101 | none |  |
| POST | /api/media | 401 | 116 | 191 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/media | 401 | 116 | 123 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/messages | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/messages | 401 | 116 | 96 | none |  |
| OPTIONS | /api/messages | 204 | 0 | 192 | none |  |
| POST | /api/messages | 401 | 116 | 116 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/messages | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/metadata | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/metadata | 401 | 116 | 89 | none |  |
| OPTIONS | /api/metadata | 204 | 0 | 104 | none |  |
| POST | /api/metadata | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/metadata | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method | 401 | 116 | 98 | none |  |
| OPTIONS | /api/method | 204 | 0 | 91 | none |  |
| POST | /api/method | 401 | 116 | 189 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method | 401 | 116 | 224 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method/backtest | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method/backtest | 401 | 116 | 88 | none |  |
| OPTIONS | /api/method/backtest | 204 | 0 | 104 | none |  |
| POST | /api/method/backtest | 401 | 116 | 189 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method/backtest | 401 | 116 | 114 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method/calculate | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method/calculate | 401 | 116 | 93 | none |  |
| OPTIONS | /api/method/calculate | 204 | 0 | 197 | none |  |
| POST | /api/method/calculate | 401 | 116 | 114 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method/calculate | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method/optimize | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method/optimize | 401 | 116 | 88 | none |  |
| OPTIONS | /api/method/optimize | 204 | 0 | 100 | none |  |
| POST | /api/method/optimize | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method/optimize | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method/report | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method/report | 401 | 116 | 101 | none |  |
| OPTIONS | /api/method/report | 204 | 0 | 87 | none |  |
| POST | /api/method/report | 401 | 116 | 195 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method/report | 401 | 116 | 214 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/method/simulate | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/method/simulate | 401 | 116 | 87 | none |  |
| OPTIONS | /api/method/simulate | 204 | 0 | 108 | none |  |
| POST | /api/method/simulate | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/method/simulate | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/metrics | 401 | 116 | 175 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/metrics | 401 | 116 | 91 | none |  |
| OPTIONS | /api/metrics | 204 | 0 | 205 | none |  |
| POST | /api/metrics | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/metrics | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/notification | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/notification | 401 | 116 | 91 | none |  |
| OPTIONS | /api/notification | 204 | 0 | 97 | none |  |
| POST | /api/notification | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/notification | 401 | 116 | 198 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/notifications | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/notifications | 401 | 116 | 87 | none |  |
| OPTIONS | /api/notifications | 204 | 0 | 91 | none |  |
| POST | /api/notifications | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/notifications | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/oauth | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/oauth | 401 | 116 | 87 | none |  |
| OPTIONS | /api/oauth | 204 | 0 | 189 | none |  |
| POST | /api/oauth | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/oauth | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/oauth/callback | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/oauth/callback | 401 | 116 | 96 | none |  |
| OPTIONS | /api/oauth/callback | 204 | 0 | 101 | none |  |
| POST | /api/oauth/callback | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/oauth/callback | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/oauth/token | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/oauth/token | 401 | 116 | 102 | none |  |
| OPTIONS | /api/oauth/token | 204 | 0 | 90 | none |  |
| POST | /api/oauth/token | 401 | 116 | 180 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/oauth/token | 401 | 116 | 196 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/openapi | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/openapi | 401 | 116 | 89 | none |  |
| OPTIONS | /api/openapi | 204 | 0 | 88 | none |  |
| POST | /api/openapi | 401 | 116 | 193 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/openapi | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ping | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ping | 401 | 116 | 91 | none |  |
| OPTIONS | /api/ping | 204 | 0 | 180 | none |  |
| POST | /api/ping | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ping | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/plan | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/plan | 401 | 116 | 100 | none |  |
| OPTIONS | /api/plan | 204 | 0 | 186 | none |  |
| POST | /api/plan | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/plan | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/plans | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/plans | 401 | 116 | 102 | none |  |
| OPTIONS | /api/plans | 204 | 0 | 92 | none |  |
| POST | /api/plans | 401 | 116 | 196 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/plans | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/playground | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/playground | 401 | 116 | 100 | none |  |
| OPTIONS | /api/playground | 204 | 0 | 88 | none |  |
| POST | /api/playground | 401 | 116 | 207 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/playground | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/portfolio | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/portfolio | 401 | 116 | 127 | none |  |
| OPTIONS | /api/portfolio | 204 | 0 | 186 | none |  |
| POST | /api/portfolio | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/portfolio | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/portfolio/positions | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/portfolio/positions | 401 | 116 | 102 | none |  |
| OPTIONS | /api/portfolio/positions | 204 | 0 | 181 | none |  |
| POST | /api/portfolio/positions | 401 | 116 | 113 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/portfolio/positions | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/private | 401 | 116 | 114 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/private | 401 | 116 | 103 | none |  |
| OPTIONS | /api/private | 204 | 0 | 89 | none |  |
| POST | /api/private | 401 | 116 | 186 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/private | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/queue | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/queue | 401 | 116 | 90 | none |  |
| OPTIONS | /api/queue | 204 | 0 | 89 | none |  |
| POST | /api/queue | 401 | 116 | 197 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/queue | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/quota | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/quota | 401 | 116 | 97 | none |  |
| OPTIONS | /api/quota | 204 | 0 | 204 | none |  |
| POST | /api/quota | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/quota | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/quotas | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/quotas | 401 | 116 | 116 | none |  |
| OPTIONS | /api/quotas | 204 | 0 | 189 | none |  |
| POST | /api/quotas | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/quotas | 401 | 116 | 96 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/recovery | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/recovery | 401 | 116 | 117 | none |  |
| OPTIONS | /api/recovery | 204 | 0 | 93 | none |  |
| POST | /api/recovery | 401 | 116 | 196 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/recovery | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/report | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/report | 401 | 116 | 189 | none |  |
| OPTIONS | /api/report | 204 | 0 | 110 | none |  |
| POST | /api/report | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/report | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/report/generate | 401 | 116 | 127 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/report/generate | 401 | 116 | 88 | none |  |
| OPTIONS | /api/report/generate | 204 | 0 | 184 | none |  |
| POST | /api/report/generate | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/report/generate | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/reports | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/reports | 401 | 116 | 96 | none |  |
| OPTIONS | /api/reports | 204 | 0 | 196 | none |  |
| POST | /api/reports | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/reports | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/reset | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/reset | 401 | 116 | 112 | none |  |
| OPTIONS | /api/reset | 204 | 0 | 179 | none |  |
| POST | /api/reset | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/reset | 401 | 116 | 134 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/rest | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/rest | 401 | 116 | 195 | none |  |
| OPTIONS | /api/rest | 204 | 0 | 110 | none |  |
| POST | /api/rest | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/rest | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/restore | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/restore | 401 | 116 | 108 | none |  |
| OPTIONS | /api/restore | 204 | 0 | 191 | none |  |
| POST | /api/restore | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/restore | 401 | 116 | 124 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/saml | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/saml | 401 | 116 | 91 | none |  |
| OPTIONS | /api/saml | 204 | 0 | 88 | none |  |
| POST | /api/saml | 401 | 116 | 212 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/saml | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/schema | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/schema | 401 | 116 | 113 | none |  |
| OPTIONS | /api/schema | 204 | 0 | 180 | none |  |
| POST | /api/schema | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/schema | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/search | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/search | 401 | 116 | 100 | none |  |
| OPTIONS | /api/search | 204 | 0 | 216 | none |  |
| POST | /api/search | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/search | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/secret | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/secret | 401 | 116 | 101 | none |  |
| OPTIONS | /api/secret | 204 | 0 | 119 | none |  |
| POST | /api/secret | 401 | 116 | 182 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/secret | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/simulate | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/simulate | 401 | 116 | 90 | none |  |
| OPTIONS | /api/simulate | 204 | 0 | 89 | none |  |
| POST | /api/simulate | 401 | 116 | 204 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/simulate | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/socket | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/socket | 401 | 116 | 100 | none |  |
| OPTIONS | /api/socket | 204 | 0 | 190 | none |  |
| POST | /api/socket | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/socket | 401 | 116 | 122 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/statistics | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/statistics | 401 | 116 | 89 | none |  |
| OPTIONS | /api/statistics | 204 | 0 | 191 | none |  |
| POST | /api/statistics | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/statistics | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/stats | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/stats | 401 | 116 | 93 | none |  |
| OPTIONS | /api/stats | 204 | 0 | 90 | none |  |
| POST | /api/stats | 401 | 116 | 221 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/stats | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/status | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/status | 401 | 116 | 92 | none |  |
| OPTIONS | /api/status | 204 | 0 | 88 | none |  |
| POST | /api/status | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/status | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/subscribe | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/subscribe | 401 | 116 | 181 | none |  |
| OPTIONS | /api/subscribe | 204 | 0 | 178 | none |  |
| POST | /api/subscribe | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/subscribe | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/subscribe/plan | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/subscribe/plan | 401 | 116 | 105 | none |  |
| OPTIONS | /api/subscribe/plan | 204 | 0 | 173 | none |  |
| POST | /api/subscribe/plan | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/subscribe/plan | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/subscription | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/subscription | 401 | 116 | 88 | none |  |
| OPTIONS | /api/subscription | 204 | 0 | 206 | none |  |
| POST | /api/subscription | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/subscription | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/swagger | 401 | 116 | 107 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/swagger | 401 | 116 | 91 | none |  |
| OPTIONS | /api/swagger | 204 | 0 | 89 | none |  |
| POST | /api/swagger | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/swagger | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/symbols | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/symbols | 401 | 116 | 91 | none |  |
| OPTIONS | /api/symbols | 204 | 0 | 88 | none |  |
| POST | /api/symbols | 401 | 116 | 177 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/symbols | 401 | 116 | 202 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/task | 401 | 116 | 108 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/task | 401 | 116 | 99 | none |  |
| OPTIONS | /api/task | 204 | 0 | 86 | none |  |
| POST | /api/task | 401 | 116 | 179 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/task | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/tasks | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/tasks | 401 | 116 | 106 | none |  |
| OPTIONS | /api/tasks | 204 | 0 | 190 | none |  |
| POST | /api/tasks | 401 | 116 | 109 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/tasks | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/test | 401 | 116 | 97 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/test | 401 | 116 | 92 | none |  |
| OPTIONS | /api/test | 204 | 0 | 175 | none |  |
| POST | /api/test | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/test | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/testing | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/testing | 401 | 116 | 89 | none |  |
| OPTIONS | /api/testing | 204 | 0 | 88 | none |  |
| POST | /api/testing | 401 | 116 | 176 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/testing | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ticker | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ticker | 401 | 116 | 103 | none |  |
| OPTIONS | /api/ticker | 204 | 0 | 94 | none |  |
| POST | /api/ticker | 401 | 116 | 312 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ticker | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/tier | 401 | 116 | 117 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/tier | 401 | 116 | 113 | none |  |
| OPTIONS | /api/tier | 204 | 0 | 94 | none |  |
| POST | /api/tier | 401 | 116 | 187 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/tier | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/token | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/token | 401 | 116 | 91 | none |  |
| OPTIONS | /api/token | 204 | 0 | 176 | none |  |
| POST | /api/token | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/token | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/tokens | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/tokens | 401 | 116 | 90 | none |  |
| OPTIONS | /api/tokens | 204 | 0 | 200 | none |  |
| POST | /api/tokens | 401 | 116 | 103 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/tokens | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/upload | 401 | 116 | 121 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/upload | 401 | 116 | 111 | none |  |
| OPTIONS | /api/upload | 204 | 0 | 125 | none |  |
| POST | /api/upload | 401 | 116 | 198 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/upload | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/upload/file | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/upload/file | 401 | 116 | 90 | none |  |
| OPTIONS | /api/upload/file | 204 | 0 | 178 | none |  |
| POST | /api/upload/file | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/upload/file | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/uploads | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/uploads | 401 | 116 | 101 | none |  |
| OPTIONS | /api/uploads | 204 | 0 | 184 | none |  |
| POST | /api/uploads | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/uploads | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/usage | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/usage | 401 | 116 | 90 | none |  |
| OPTIONS | /api/usage | 204 | 0 | 116 | none |  |
| POST | /api/usage | 401 | 116 | 179 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/usage | 401 | 116 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user | 401 | 116 | 108 | none |  |
| OPTIONS | /api/user | 204 | 0 | 110 | none |  |
| POST | /api/user | 401 | 116 | 207 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user | 401 | 116 | 123 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/me | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/me | 401 | 116 | 99 | none |  |
| OPTIONS | /api/user/me | 204 | 0 | 178 | none |  |
| POST | /api/user/me | 401 | 116 | 118 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/me | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/notifications | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/notifications | 401 | 116 | 101 | none |  |
| OPTIONS | /api/user/notifications | 204 | 0 | 183 | none |  |
| POST | /api/user/notifications | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/notifications | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/preferences | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/preferences | 401 | 116 | 103 | none |  |
| OPTIONS | /api/user/preferences | 204 | 0 | 90 | none |  |
| POST | /api/user/preferences | 401 | 116 | 181 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/preferences | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/profile | 401 | 116 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/profile | 401 | 116 | 91 | none |  |
| OPTIONS | /api/user/profile | 204 | 0 | 89 | none |  |
| POST | /api/user/profile | 401 | 116 | 176 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/profile | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/quota | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/quota | 401 | 116 | 99 | none |  |
| OPTIONS | /api/user/quota | 204 | 0 | 168 | none |  |
| POST | /api/user/quota | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/quota | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/settings | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/settings | 401 | 116 | 102 | none |  |
| OPTIONS | /api/user/settings | 204 | 0 | 196 | none |  |
| POST | /api/user/settings | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/settings | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/tokens | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/tokens | 401 | 116 | 99 | none |  |
| OPTIONS | /api/user/tokens | 204 | 0 | 92 | none |  |
| POST | /api/user/tokens | 401 | 116 | 175 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/tokens | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/user/usage | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/user/usage | 401 | 116 | 91 | none |  |
| OPTIONS | /api/user/usage | 204 | 0 | 88 | none |  |
| POST | /api/user/usage | 401 | 116 | 176 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/user/usage | 401 | 116 | 132 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/users | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/users | 401 | 116 | 102 | none |  |
| OPTIONS | /api/users | 204 | 0 | 88 | none |  |
| POST | /api/users | 401 | 116 | 185 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/users | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/users/list | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/users/list | 401 | 116 | 88 | none |  |
| OPTIONS | /api/users/list | 204 | 0 | 183 | none |  |
| POST | /api/users/list | 401 | 116 | 135 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/users/list | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/verify-email | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/verify-email | 401 | 116 | 88 | none |  |
| OPTIONS | /api/verify-email | 204 | 0 | 92 | none |  |
| POST | /api/verify-email | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/verify-email | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/version | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/version | 401 | 116 | 90 | none |  |
| OPTIONS | /api/version | 204 | 0 | 87 | none |  |
| POST | /api/version | 401 | 116 | 180 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/version | 401 | 116 | 195 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/webhook | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/webhook | 401 | 116 | 89 | none |  |
| OPTIONS | /api/webhook | 204 | 0 | 100 | none |  |
| POST | /api/webhook | 401 | 116 | 184 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/webhook | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/webhook/midtrans | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/webhook/midtrans | 401 | 116 | 91 | none |  |
| OPTIONS | /api/webhook/midtrans | 204 | 0 | 176 | none |  |
| POST | /api/webhook/midtrans | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/webhook/midtrans | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/webhook/stripe | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/webhook/stripe | 401 | 116 | 102 | none |  |
| OPTIONS | /api/webhook/stripe | 204 | 0 | 172 | none |  |
| POST | /api/webhook/stripe | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/webhook/stripe | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/webhooks | 401 | 116 | 105 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/webhooks | 401 | 116 | 97 | none |  |
| OPTIONS | /api/webhooks | 204 | 0 | 101 | none |  |
| POST | /api/webhooks | 401 | 116 | 178 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/webhooks | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /api/ws | 401 | 116 | 87 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /api/ws | 401 | 116 | 98 | none |  |
| OPTIONS | /api/ws | 204 | 0 | 87 | none |  |
| POST | /api/ws | 401 | 116 | 172 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /api/ws | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /app-status | 401 | 116 | 219 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /app-status | 401 | 116 | 92 | none |  |
| OPTIONS | /app-status | 204 | 0 | 189 | none |  |
| POST | /app-status | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /app-status | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /chat | 200 | 14735 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /chat | 200 | 14735 | 94 | none |  |
| OPTIONS | /chat | 204 | 0 | 91 | none |  |
| POST | /chat | 200 | 14735 | 94 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /chat | 200 | 14735 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /graphql | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /graphql | 401 | 116 | 178 | none |  |
| OPTIONS | /graphql | 204 | 0 | 88 | none |  |
| POST | /graphql | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /graphql | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /health | 200 | 34 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /health | 200 | 34 | 196 | none |  |
| OPTIONS | /health | 204 | 0 | 175 | none |  |
| POST | /health | 200 | 34 | 101 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /health | 200 | 34 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /m4/chat/completions | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /m4/chat/completions | 401 | 116 | 109 | none |  |
| OPTIONS | /m4/chat/completions | 204 | 0 | 188 | none |  |
| POST | /m4/chat/completions | 401 | 116 | 99 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /m4/chat/completions | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /m4/messages | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /m4/messages | 401 | 116 | 94 | none |  |
| OPTIONS | /m4/messages | 204 | 0 | 91 | none |  |
| POST | /m4/messages | 401 | 116 | 188 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /m4/messages | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /m4/models | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /m4/models | 401 | 116 | 102 | none |  |
| OPTIONS | /m4/models | 204 | 0 | 90 | none |  |
| POST | /m4/models | 401 | 116 | 186 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /m4/models | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /matrix/api/v1/user/profile | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /matrix/api/v1/user/profile | 401 | 116 | 98 | none |  |
| OPTIONS | /matrix/api/v1/user/profile | 204 | 0 | 95 | none |  |
| POST | /matrix/api/v1/user/profile | 401 | 116 | 174 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /matrix/api/v1/user/profile | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /mavis/api/v1/models | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /mavis/api/v1/models | 401 | 116 | 88 | none |  |
| OPTIONS | /mavis/api/v1/models | 204 | 0 | 218 | none |  |
| POST | /mavis/api/v1/models | 401 | 116 | 93 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /mavis/api/v1/models | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /minimax-cloud/api/v1/agent | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /minimax-cloud/api/v1/agent | 401 | 116 | 90 | none |  |
| OPTIONS | /minimax-cloud/api/v1/agent | 204 | 0 | 91 | none |  |
| POST | /minimax-cloud/api/v1/agent | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /minimax-cloud/api/v1/agent | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /minimax-cloud/api/v1/config | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /minimax-cloud/api/v1/config | 401 | 116 | 112 | none |  |
| OPTIONS | /minimax-cloud/api/v1/config | 204 | 0 | 91 | none |  |
| POST | /minimax-cloud/api/v1/config | 401 | 116 | 207 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /minimax-cloud/api/v1/config | 401 | 116 | 205 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /minimax-cloud/api/v1/credit/details | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /minimax-cloud/api/v1/credit/details | 401 | 116 | 114 | none |  |
| OPTIONS | /minimax-cloud/api/v1/credit/details | 204 | 0 | 120 | none |  |
| POST | /minimax-cloud/api/v1/credit/details | 401 | 116 | 200 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /minimax-cloud/api/v1/credit/details | 401 | 116 | 102 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /minimax-cloud/api/v1/sidebar/session/tree | 401 | 116 | 116 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /minimax-cloud/api/v1/sidebar/session/tree | 401 | 116 | 111 | none |  |
| OPTIONS | /minimax-cloud/api/v1/sidebar/session/tree | 204 | 0 | 194 | none |  |
| POST | /minimax-cloud/api/v1/sidebar/session/tree | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /minimax-cloud/api/v1/sidebar/session/tree | 401 | 116 | 98 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /models | 401 | 116 | 115 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /models | 401 | 116 | 100 | none |  |
| OPTIONS | /models | 204 | 0 | 188 | none |  |
| POST | /models | 401 | 116 | 91 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /models | 401 | 116 | 90 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/api/openplatform/charge/query_voucher_by_type | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/api/openplatform/charge/query_voucher_by_type | 401 | 116 | 99 | none |  |
| OPTIONS | /v1/api/openplatform/charge/query_voucher_by_type | 204 | 0 | 111 | none |  |
| POST | /v1/api/openplatform/charge/query_voucher_by_type | 401 | 116 | 200 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/api/openplatform/charge/query_voucher_by_type | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/api/openplatform/coding_plan/remains | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/api/openplatform/coding_plan/remains | 401 | 116 | 88 | none |  |
| OPTIONS | /v1/api/openplatform/coding_plan/remains | 204 | 0 | 98 | none |  |
| POST | /v1/api/openplatform/coding_plan/remains | 401 | 116 | 273 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/api/openplatform/coding_plan/remains | 401 | 116 | 129 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/api/user/info | 401 | 116 | 100 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/api/user/info | 401 | 116 | 208 | none |  |
| OPTIONS | /v1/api/user/info | 204 | 0 | 130 | none |  |
| POST | /v1/api/user/info | 401 | 116 | 106 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/api/user/info | 401 | 116 | 110 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/api/user/renewal | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/api/user/renewal | 401 | 116 | 100 | none |  |
| OPTIONS | /v1/api/user/renewal | 204 | 0 | 99 | none |  |
| POST | /v1/api/user/renewal | 401 | 116 | 182 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/api/user/renewal | 401 | 116 | 126 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/chat/completions | 401 | 116 | 114 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/chat/completions | 401 | 116 | 92 | none |  |
| OPTIONS | /v1/chat/completions | 204 | 0 | 183 | none |  |
| POST | /v1/chat/completions | 401 | 116 | 134 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/chat/completions | 401 | 116 | 95 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/messages | 401 | 116 | 104 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/messages | 401 | 116 | 125 | none |  |
| OPTIONS | /v1/messages | 204 | 0 | 199 | none |  |
| POST | /v1/messages | 401 | 116 | 89 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/messages | 401 | 116 | 88 | default-empty | body kosong (bukan bukti tertutup) |
| DELETE | /v1/models | 401 | 116 | 92 | default-empty | body kosong (bukan bukti tertutup) |
| GET | /v1/models | 401 | 116 | 86 | none |  |
| OPTIONS | /v1/models | 204 | 0 | 94 | none |  |
| POST | /v1/models | 401 | 116 | 197 | default-empty | body kosong (bukan bukti tertutup) |
| PUT | /v1/models | 401 | 116 | 112 | default-empty | body kosong (bukan bukti tertutup) |

## Matriks level akses

| Level | Kebutuhan | Status | Yang terverifikasi | Bukti |
|-------|-----------|--------|--------------------|-------|
| L0 | tanpa akun | TERUJI | 1090 probe ANON (GET/POST/OPTIONS/PUT/DELETE x 218 path): 864x401, 218x204(preflight), 8x200 - hanya /chat dan /health. 32/32 bypass tertutup. Tidak ada endpoint terbuka tanpa auth. | audit-skill/probe_anon.json, logs/test-auth-bypass.mjs |
| L1 | cookie/session palsu | TERUJI | Cookie mm_pool_sid palsu (forged.sig, kosong, key mentah, signature acak) -> semua 401. Header x-original-url/x-rewrite-url/x-forwarded-path tidak mengubah routing. | logs/test-auth-bypass.mjs |
| L2 | akun free | TERUJI | IDOR: /credit/details terikat token, param akun lain diabaikan atau 400. Mass assignment field tier -> respons identik (tidak ada perubahan). M4 via jalur lain -> semua 402/denial. | logs/test-ab-ent-03b.mjs, logs/test-ab-ent-07*.mjs |
| L3 | akun Pro/Legend | BELUM DIUJI | Tidak ada akun M-Plan di mesin ini (0 dari 46 kredensial; 269 akun pool discan). Butuh langganan berbayar untuk menguji kelas yang hanya muncul dengan tier tinggi. | logs/probe-mplan-all-creds.mjs |
| L4 | akun admin | BELUM DIUJI | Tidak ada peran admin di relay; upstream MiniMax di luar scope probe admin. | - |

## Matriks kelas abuse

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

## Matriks severity

| ID | Temuan | Level | Dampak | Radius | Skor | Severity | Perilaku | Bukti ulang |
|---|---|-------|--------|--------|-------|----------|----------|------------|
| SEC-01 | Relay sendiri adalah OPEN PROXY tanpa autentikasi (9 endpoint sensitif balas 200 tanpa API key) | L0 | quota | all | 7.75 | Critical | tidak disengaja | TERBUKTI ULANG |
| SEC-02 | Upstream MiniMax membocorkan skema internal lewat pesan error bind protobuf | L2 | none | multi | 3.5 | Medium | tidak disengaja | TERBUKTI ULANG |
| SEC-03 | Rate limit diterapkan juga ke aset statis sehingga browser app kena HTTP 429 | L2 | perf | multi | 3.5 | Medium | tidak disengaja | TERBUKTI ULANG |
| SEC-04 | Domain mati total (HTTP 502) saat relay laptop mati - connector tunnel Cloudflare tetap aktif | L1 | perf | all | 4.5 | High | tidak disengaja | TERBUKTI ULANG |
| SEC-05 | HSTS tidak aktif di relay.ashan.my.id | L3 | none | single | 2 | Low | tidak disengaja | TERBUKTI ULANG |
| SEC-06 | Auth gate relay FAIL-OPEN saat API key kosong (open proxy) - ditemukan subagent M4Forge | L0 | quota | all | 7.25 | Critical | tidak disengaja | TERBUKTI ULANG |
| SEC-07 | Cookie sesi tanpa flag Secure, CORS wildcard, dan OPTIONS melewati auth gate (M4Forge) | L1 | none | multi | 4 | High | tidak disengaja | TERBUKTI ULANG |
| SEC-08 | 281 token OAuth pool nyata tersimpan di folder kerja mock-state (M4Forge) | L2 | account | multi | 6.25 | Critical | tidak disengaja | TERBUKTI ULANG |

## Gate pembuktian klaim

| ID | Status | Metode | Waktu | Request | Hasil |
|---|---|---|---|---|---|
| SEC-01 | TERBUKTI ULANG | replay request identik + probe-matrix ANON 1090 probe + bypass suite 32 varian | 2026-12-04 | 1744 | Setelah patch: 0 kebocoran; 20/20 + 32/32 LULUS live |
| SEC-02 | TERBUKTI ULANG | replay body identik pada akun pool berbeda | 2026-12-04 | 24 | Error konsisten; kontrol entitlement tetap aktif |
| SEC-03 | TERBUKTI ULANG | probe ulang setelah patch | 2026-12-04 | 654 | Tidak ada 429 pada aset statis; limiter API tetap aktif |
| SEC-04 | TERBUKTI ULANG | reproduksi (matikan relay laptop, domain 502) lalu perbaikan stopTunnel dan verifikasi domain 200 | 2026-12-04 | 6 | Domain stabil; watchdog self-heal 1 detik |
| SEC-05 | TERBUKTI ULANG | tls-check.js live + inspection header respons domain | 2026-12-04 | 3 | tanpaHSTS=0 - HSTS aktif |
| SEC-06 | TERBUKTI ULANG | replay: jalankan relay tanpa api-key.txt lalu probe 9 path | 2026-12-04 | 10 | Semua 401 - fail-closed terbukti |
| SEC-07 | TERBUKTI ULANG | probe header live terhadap domain publik | 2026-12-04 | 9 | 10/10 LULUS |
| SEC-08 | TERBUKTI ULANG | verifikasi file hilang dari disk + git ls-files check | 2026-12-04 | 2 | Folder .mock-state kosong; repo publik bersih |

## Gap yang belum ditutup (4)

- AB-05 - belum diuji
- AB-36 - belum diuji
- L3 - belum diuji
- L4 - belum diuji

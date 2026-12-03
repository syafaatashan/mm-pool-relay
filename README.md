# Pool Relay (Northflank)

Deploy 24/7 untuk app asli `https://agent.minimax.io/` memakai credit pool.

- **URL publik (tetap)**: https://relay.ashan.my.id
- **Tunnel**: named tunnel Cloudflare `mm-relay-pool` (fc8b5406-f494-4ec9-baf8-416d3009c940)
- **Relay**: `app/pool-relay.mjs` di port 20260, token pool di-inject ke tiap request
- **Rahasia**: state pool + kredensial tunnel dipasang lewat Northflank **secret file**
  (di-unpack `entrypoint.sh` ke /app/state). Tidak ada kredensial di dalam repo ini.

Isi repo: kode relay + modul pool (self-contained, tanpa dependensi ke folder lain).

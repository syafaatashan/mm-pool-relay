#!/bin/bash
# entrypoint.sh - relay + named tunnel Cloudflare, diawasi (supervisor sederhana).
#
# PERUBAHAN 2026-12-10 (tugas verifikasi):
#   1) File state tidak lagi ditimpa mentah-mentah saat container start.
#      File yang disegarkan RUNTIME relay (pool-tokens.json, credit-ranking.json)
#      dijaga -> token segar & ranking tidak hilang tiap restart.
#      (State seeding dipindah ke app/state-seed.mjs.)
#   2) PID yang diawasi sekarang PID ASLI node/cloudflared (bukan PID tee),
#      jadi watchdog benar-benar tahu relay/tunnel hidup atau mati.
#   3) Watchdog tambah probe kesehatan: relay lokal + endpoint publik.
#      3x gagal berturut -> proses dibunuh dan dijalankan ulang.
set -u
STATE=/app/state
mkdir -p "$STATE" /etc/mm

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

# 1) seed file state dari runtimeFiles (base64 -> gzip -> file)
log "seed state dari /etc/mm"
node /app/state-seed.mjs /etc/mm "$STATE" || log "WARN seed state gagal (lanjut)"

# Token admin endpoint kendali: batasi izin di volume. Isi tidak pernah dicetak.
if [ -f "$STATE/admin-token" ]; then
  chmod 600 "$STATE/admin-token" 2>/dev/null || true
  log "token admin terpasang di state (nama file saja, isi tidak dicetak)"
fi

# 2) kredensial tunnel untuk named tunnel
if [ -f "$STATE/tunnel-credentials.json" ]; then
  cp -f "$STATE/tunnel-credentials.json" /app/tunnel-credentials.json
  log "tunnel credentials dimuat"
elif [ -f /etc/mm/tunnel-credentials.json.gz ]; then
  gunzip -c /etc/mm/tunnel-credentials.json.gz > /app/tunnel-credentials.json
  log "tunnel credentials dimuat (dari runtime file)"
fi

# 3) ingress config untuk named tunnel
cat > /app/cloudflared-config.yml <<EOF
tunnel: ${TUNNEL_ID}
credentials-file: /app/tunnel-credentials.json
ingress:
  - hostname: ${PUBLIC_HOST}
    service: http://127.0.0.1:${POOL_RELAY_PORT}
  - service: http_status:404
EOF

# 4) jalankan relay + tunnel (PID asli, output ke stdout DAN file log)
start_relay() {
  node /app/pool-relay.mjs > >(tee -a "$STATE/relay.log") 2>&1 &
  RELAY_PID=$!
}
start_tunnel() {
  ${CLOUDFLARED_BIN} tunnel --no-autoupdate --config /app/cloudflared-config.yml run > >(tee -a "$STATE/tunnel.log") 2>&1 &
  TUNNEL_PID=$!
}

start_relay
start_tunnel
log "relay pid=$RELAY_PID tunnel pid=$TUNNEL_PID url=https://${PUBLIC_HOST}"

# 5) watchdog
relay_fail=0
tunnel_fail=0
tick=0
while true; do
  tick=$((tick + 1))
  if ! kill -0 "$RELAY_PID" 2>/dev/null; then
    log "relay mati -> restart"
    start_relay
    relay_fail=0
  else
    if curl -fsS --max-time 12 "http://127.0.0.1:${POOL_RELAY_PORT}/health" >/dev/null 2>&1; then
      relay_fail=0
    else
      relay_fail=$((relay_fail + 1))
      if [ "$relay_fail" -ge 3 ]; then
        log "relay tidak sehat 3x berturut -> restart"
        kill "$RELAY_PID" 2>/dev/null
        sleep 2
        start_relay
        relay_fail=0
      fi
    fi
  fi

  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    log "tunnel mati -> restart"
    start_tunnel
    tunnel_fail=0
  elif [ $((tick % 4)) -eq 0 ]; then
    # cek endpoint publik tiap 4 tick (60 detik) -> deteksi tunnel nyangkut
    if curl -fsS --max-time 20 "https://${PUBLIC_HOST}/health" >/dev/null 2>&1; then
      tunnel_fail=0
    else
      tunnel_fail=$((tunnel_fail + 1))
      if [ "$tunnel_fail" -ge 3 ]; then
        log "endpoint publik tidak sehat 3x berturut -> restart tunnel"
        kill "$TUNNEL_PID" 2>/dev/null
        sleep 2
        start_tunnel
        tunnel_fail=0
      fi
    fi
  fi
  sleep 15
done

#!/bin/bash
# entrypoint.sh - relay + named tunnel Cloudflare, diawasi (supervisor sederhana).
set -u
STATE=/app/state
mkdir -p "$STATE" /etc/mm

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*"; }

# 1) secret files (base64 di API -> gzip -> file) -> unpack ke state dir
for f in /etc/mm/*.gz; do
  [ -e "$f" ] || continue
  base=$(basename "$f" .gz)
  gunzip -c "$f" > "$STATE/$base" 2>/dev/null && log "state: $base dimuat ($(wc -c < "$STATE/$base") byte)" || log "state: $base GAGAL unpack"
done

# 2) kredensial tunnel
if [ -f /etc/mm/tunnel-credentials.json.gz ]; then
  gunzip -c /etc/mm/tunnel-credentials.json.gz > /app/tunnel-credentials.json
  log "tunnel credentials dimuat"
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

# 4) jalankan relay + tunnel, lalu awasi
node /app/pool-relay.mjs 2>&1 | tee -a /app/state/relay.log &
RELAY_PID=$!
${CLOUDFLARED_BIN} tunnel --no-autoupdate --config /app/cloudflared-config.yml run 2>&1 | tee -a /app/state/tunnel.log &
TUNNEL_PID=$!
log "relay pid=$RELAY_PID tunnel pid=$TUNNEL_PID url=https://${PUBLIC_HOST}"

while true; do
  if ! kill -0 "$RELAY_PID" 2>/dev/null; then
    log "relay mati -> restart"
    node /app/pool-relay.mjs 2>&1 | tee -a /app/state/relay.log &
    RELAY_PID=$!
  fi
  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    log "tunnel mati -> restart"
    ${CLOUDFLARED_BIN} tunnel --no-autoupdate --config /app/cloudflared-config.yml run 2>&1 | tee -a /app/state/tunnel.log &
    TUNNEL_PID=$!
  fi
  sleep 15
done

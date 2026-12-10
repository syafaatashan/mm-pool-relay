# Pool Relay - agent.minimax.io via credit pool (deployment Northflank).
FROM node:22-alpine

RUN apk add --no-cache ca-certificates bash gzip curl \
 && curl -fsSL -o /usr/local/bin/cloudflared \
    "https://github.com/cloudflare/cloudflared/releases/download/2026.11.2/cloudflared-linux-amd64" \
 && chmod +x /usr/local/bin/cloudflared \
 && cloudflared --version

WORKDIR /app
COPY app /app
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh && mkdir -p /app/state /etc/mm

ENV NODE_ENV=production \
    POOL_RELAY_LIB=/app \
    MM_ROTATE_DIR=/app/state \
    MM_ROTATE_ACCOUNTS=/app/state/accounts.env \
    POOL_RELAY_PORT=20260 \
    POOL_RELAY_HOST=0.0.0.0 \
    POOL_RELAY_ROTATE=1 \
    POOL_RELAY_PUBLIC_URL=https://relay.ashan.my.id \
    POOL_RELAY_OPEN=1 \
    POOL_RELAY_POOL_TURN=always \
    POOL_RELAY_OWNER_EMAIL=kiflyr@gmail.com \
    TUNNEL_ID=fc8b5406-f494-4ec9-baf8-416d3009c940 \
    PUBLIC_HOST=relay.ashan.my.id \
    CLOUDFLARED_BIN=/usr/local/bin/cloudflared

EXPOSE 20260
CMD ["/app/entrypoint.sh"]

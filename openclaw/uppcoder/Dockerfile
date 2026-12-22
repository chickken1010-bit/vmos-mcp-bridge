# Use the official OpenClaw image; do not build OpenClaw from source on a small free instance.
FROM ghcr.io/openclaw/openclaw:latest

ENV NODE_ENV=production \
    PORT=18789 \
    OPENCLAW_GATEWAY_PORT=18789 \
    OPENCLAW_GATEWAY_BIND=lan \
    OPENCLAW_STATE_DIR=/home/node/.openclaw \
    OPENCLAW_CONFIG_PATH=/home/node/.openclaw/openclaw.json \
    OPENCLAW_WORKSPACE_DIR=/home/node/.openclaw/workspace

EXPOSE 18789

# Install the official key-free DuckDuckGo search plugin into persistent OpenClaw extensions.
USER root
RUN mkdir -p /home/node/.openclaw/extensions/duckduckgo && chown -R node:node /home/node/.openclaw
USER node
RUN npm install --prefix /home/node/.openclaw/extensions/duckduckgo --no-audit --no-fund @openclaw/duckduckgo-plugin@2026.12.17 \\
    && npm install --prefix /home/node/.openclaw/extensions/parallel --no-audit --no-fund @openclaw/parallel-plugin@2026.12.18

# Keep the official image's node user and entrypoint; start only one Gateway.
CMD ["node", "openclaw.mjs", "gateway", "--bind", "lan", "--port", "18789"]

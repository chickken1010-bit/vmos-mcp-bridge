# OpenClaw on Uppcoder Spark (free-tier candidate)

This deployment target is separate from the legacy VMOS bridge and does not modify Railway production.

## Why this target

Uppcoder currently advertises its Spark free plan as one app + one database, 2 GB RAM, 2 GB disk, one CPU core and 10 GB monthly transfer, with no card and no time limit. Verify the plan shown in your own account before creating the app because provider offers can change.

- Official plan: https://portal.uppcoder.com/pricing
- Provider guide: https://portal.uppcoder.com/guides/free-app-hosting-no-credit-card
- OpenClaw Docker guide: https://docs.openclaw.ai/install/docker

## Deploy

1. Create/verify an Uppcoder account and select the free Spark plan. Do not add paid extras.
2. Create an app from the GitHub repository `chickken1010-bit/vmos-mcp-bridge`, branch `openclaw-free-foundation`.
3. Set the app's build context / Dockerfile path to `openclaw/uppcoder` if the UI supports a subdirectory Dockerfile. If it does not, use a separate repo or configure the build context explicitly; do not replace the bridge's root Dockerfile.
4. Expose HTTP port `18789`.
5. Attach persistent storage to `/home/node/.openclaw` and ensure UID 1000 (the official image's `node` user) can write to it.
6. Add secret environment variable `OPENCLAW_GATEWAY_TOKEN` using a long random token generated in the provider's secret manager. Never commit it or paste it into GitHub files.
7. Create `/home/node/.openclaw/openclaw.json` from `openclaw.example.json`. Keep the token in the environment, not in the JSON file.
8. Start the app and verify the provider reports healthy, then verify the public HTTPS endpoint serves the OpenClaw Control UI. Do not expose the service without token authentication.

## Resource policy

- One Gateway process and one replica only.
- One agent task at a time; one child agent maximum.
- Swarm, cron and optional plugins disabled in the example config.
- Do not install a local LLM. Use a separately approved model provider; API inference may cost money even when hosting is free.
- Keep media generation disabled unless explicitly requested.
- Keep publishing in draft-only mode until the user approves a specific publish action.
- Set provider spending / usage alerts if available. Do not add paid compute, disk, database or bandwidth extras.

## Important limitations

- This repository contains deployment files and instructions only. It does not create an Uppcoder account, accept terms, provision the app, or deploy it.
- The provider's GitHub import / Dockerfile subdirectory support and persistent-volume UI must be confirmed in the signed-in dashboard. If unsupported, stop rather than changing the existing bridge's root Dockerfile.
- The 2 GB Spark allowance is the provider's advertised plan size, not a guarantee of OpenClaw performance.
- No provider/model credentials are included. OpenClaw may start without a configured model provider but cannot perform useful AI agent work until a supported model is configured.
- Treat the config volume as sensitive: OpenClaw stores credentials and sign-in state there. Use a dedicated instance and a unique gateway token.

## Completion checklist

- [ ] Spark plan confirmed in account; no paid extras.
- [ ] App created from this branch and the nested Dockerfile.
- [ ] Persistent writable state volume mounted.
- [ ] Gateway token stored as a secret.
- [ ] Health check passes and Gateway stays online.
- [ ] Control UI login works with token.
- [ ] A harmless test task completes within memory and CPU limits.
- [ ] Model provider is configured with explicit cost controls.

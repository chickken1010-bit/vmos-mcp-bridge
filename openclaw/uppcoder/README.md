# OpenClaw on Uppcoder Spark (free-tier candidate)

This deployment target is separate from the legacy VMOS bridge and does not modify Railway production.

## Why this target

Uppcoder currently advertises its Spark free plan as one app + one database, 2 GB RAM, 2 GB disk, one CPU core and 10 GB monthly transfer, with no card and no time limit. Verify the plan shown in your own account before creating the app because provider offers can change.

- Official plan: https://portal.uppcoder.com/pricing
- Provider guide: https://portal.uppcoder.com/guides/free-app-hosting-no-credit-card
- Uppcoder developer/runtime model: https://portal.uppcoder.com/developers
- OpenClaw install requirements: https://docs.openclaw.ai/install

## Deploy

1. Create/verify an Uppcoder account and select the free Spark plan. Do not add paid extras.
2. Create a separate app/stack. Do not attach it to or replace the legacy VMOS Railway service.
3. Preferred candidate: import this repository's `openclaw-free-foundation` branch and set the build context / Dockerfile path to `openclaw/uppcoder` only if the signed-in dashboard explicitly supports a custom Dockerfile and subdirectory build context.
4. **Do not assume Dockerfile support.** Uppcoder's public developer guide documents repository import, framework/runtime stacks, and custom start processes, but does not explicitly document arbitrary Dockerfile builds. If the dashboard offers only a language runtime, stop and verify that it provides Node.js 24.16+ (prefer 24.24+ or 26.15.1+) and a persistent writable home directory before attempting a non-Docker install. Node 22 is not supported by current OpenClaw.
5. If the Dockerfile route is supported, expose HTTP port `18789`, and attach persistent writable storage to `/home/node/.openclaw` for UID 1000 (the official image's `node` user).
6. Add secret environment variable `OPENCLAW_GATEWAY_TOKEN` using a long random token generated in the provider's secret manager. Never commit it or paste it into GitHub files.
7. Create `/home/node/.openclaw/openclaw.json` from `openclaw.example.json`. Keep the token in the environment, not in the JSON file.
8. Start the app and verify the provider reports healthy, then verify the HTTPS endpoint serves the OpenClaw Control UI. Do not expose the service without token authentication.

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
- Custom Dockerfile import, nested Dockerfile selection, port exposure and persistent-volume behavior must be confirmed in the signed-in dashboard. If any are unsupported, stop rather than changing the existing bridge's root Dockerfile.
- Spark is limited to one app and one database. Do not assume a second service can be added for free; any task API should be co-located in the same app or deferred until a supported design is verified.
- The 2 GB Spark allowance is the provider's advertised plan size, not a guarantee of OpenClaw performance.
- No provider/model credentials are included. OpenClaw may start without a configured model provider but cannot perform useful AI agent work until a supported model is configured.
- Treat the config volume as sensitive: OpenClaw stores credentials and sign-in state there. Use a dedicated instance and a unique gateway token.

## Completion checklist

- [ ] Spark plan confirmed in account; no paid extras.
- [ ] A supported app/runtime path confirmed; Dockerfile support is not assumed.
- [ ] App created from this branch.
- [ ] Persistent writable state mounted.
- [ ] Gateway token stored as a secret.
- [ ] Health check passes and Gateway stays online.
- [ ] Control UI login works with token.
- [ ] A harmless test task completes within memory and CPU limits.
- [ ] Model provider is configured with explicit cost controls.

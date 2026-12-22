# OpenClaw Lite + Content Factory (Railway Free experiment)

This folder contains the zero-cost Content Factory foundation and the current low-memory OpenClaw configuration. The production branch `main` remains untouched.

## Current architecture

- ChatGPT: planning and human review.
- OpenClaw Lite: separate Railway service, intended to execute one task at a time.
- Content Factory skill and job contract: in this repository.
- VMOS is **not part of the Content Factory architecture**. The old `vmos-bridge` service is left untouched and is not connected to OpenClaw Lite.

## Railway deployment

- Project: `Cloud Browser Bridge`
- New service: `openclaw-lite`
- Image: `ghcr.io/openclaw/openclaw:latest`
- Public domain: `https://openclaw-lite-production.up.railway.app`
- Gateway port: `18789`
- Resource limit: `0.5 GB RAM`, `1 vCPU`
- Node heap cap: `256 MB`
- Restart policy: `ON_FAILURE`, max 3 retries
- Health check: `/healthz`
- State directory currently points to `/tmp/openclaw-state` because the newly attached Railway volume is not writable by the container's non-root user. **State in /tmp is ephemeral and can be lost on redeploy/restart.** The volume is attached at `/home/node/.openclaw` but is not being used for the current config/state path.

The active low-memory config is also stored in `railway/openclaw-lite.json`. It sets main and sub-agent concurrency to 1, disables Swarm and cron, and disables plugins to reduce optional startup work.

### Deployment status (2026-12-22)

- [x] Separate `openclaw-lite` Railway service created.
- [x] 500,000,000-byte memory limit and 1 vCPU applied.
- [x] Gateway domain and port configured.
- [x] Token authentication secret stored as a Railway variable (never commit it).
- [x] One-at-a-time concurrency, Swarm off, cron off, plugins off configured.
- [ ] Successful Railway health check and stable online state **not yet verified**.
- [ ] Memory margin is tight: startup logs reached about 509 MB RSS on the 500 MB service limit before the lean config was applied. Later lean-config startup logs showed lower early-stage usage, but stable post-start memory and health still need verification.
- [ ] Persistent writable state volume not yet fixed.
- [ ] Model provider credentials not configured. Plugins are currently disabled, so this is only a minimal Gateway boot experiment, not a functioning AI Content Factory yet.
- [ ] MCP or ChatGPT → OpenClaw task handoff is not connected.

Do not claim the Gateway is online until Railway reports a successful deployment and `/healthz` returns HTTP 200.

## Cost and safety rules

- Keep Railway on the Free plan. Do not upgrade or create paid resources.
- Do not call paid model/image/video APIs without explicit approval.
- Keep content in draft mode. Human approval is required before publishing, purchases, deleting files, or sending messages.
- Do not generate video unless the user explicitly requests video generation.
- Treat free-tier availability, third-party quotas, and API pricing as separate from Railway hosting.

## Content Factory foundation

- `skills/content-factory/SKILL.md`: staged research → script → storyboard → assets → edit → QA → draft package.
- `CHATGPT-HANDOFF.md`: authenticated job handoff design; design only, not a live integration.
- `content-job.schema.json`: job contract with budget fixed at $0 and draft-only publishing.
- `validate-job.mjs`: zero-dependency Node.js job validator.
- `examples/sample-job.json`: sample Vietnamese Minecraft Shorts job.

## Validation

The sample job was validated locally with Node.js and passed the schema/contract checks. The GitHub Actions workflow file exists; do not report it as passed until an actual successful workflow run is visible.

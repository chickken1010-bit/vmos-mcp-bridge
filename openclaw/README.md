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
- Gateway port and Railway `PORT`: `18789`
- Resource limit: `0.5 GB RAM`, `1 vCPU`
- Node heap cap: `256 MB`
- Restart policy: `ON_FAILURE`, max 3 retries
- Health check: `/healthz`
- State directory currently points to `/tmp/openclaw-state` because the newly attached Railway volume is not writable by the container's non-root user. **State in /tmp is ephemeral and can be lost on redeploy/restart.** The volume is attached at `/home/node/.openclaw` but is not being used for the current config/state path.

The active low-memory config is also stored in `railway/openclaw-lite.json`. It sets main and sub-agent concurrency to 1, disables Swarm and cron, and disables plugins to reduce optional startup work.

### Deployment status (2026-12-22)

- [x] Separate `openclaw-lite` Railway service created.
- [x] 500,000,000-byte memory limit and 1 vCPU applied.
- [x] Gateway domain, `PORT`, and health-check path configured.
- [x] Gateway token stored as a Railway secret variable (never commit it).
- [x] One-at-a-time concurrency, Swarm off, cron off, plugins off configured.
- [ ] Successful Railway health check and stable online state **not yet verified**. Latest deployment is still `DEPLOYING`; previous attempts failed health checks.
- [ ] Memory is over the safe budget: startup logs reached about 509 MB RSS. OpenClaw's own diagnostics estimate lean worker floors around 584–600 MiB, above the available 405 MiB worker budget in this 500 MB container.
- [ ] Persistent writable state volume not yet fixed.
- [ ] Model provider credentials not configured. Plugins are currently disabled, so this is only a minimal Gateway boot experiment, not a functioning AI Content Factory yet.
- [ ] MCP or ChatGPT → OpenClaw task handoff is not connected.

**Compatibility warning:** OpenClaw's official hosting FAQ lists 1 GB RAM as the absolute minimum VPS target and recommends 2 GB or more. 512 MB is below its supported minimum; slowing tasks cannot remove the Gateway's baseline memory requirement. See https://docs.openclaw.ai/help/faq-first-run/providers-and-hosting.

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

- The sample job passed local Node.js validation.
- GitHub Actions run [#4](https://github.com/chickken1010-bit/vmos-mcp-bridge/actions/runs/51132664418) completed successfully: sample job validation and schema JSON validation both passed.

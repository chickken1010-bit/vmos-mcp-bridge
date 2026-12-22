# OpenClaw + Content Factory (free-hosting track)

This folder contains the zero-cost Content Factory foundation and deployment targets. The production branch `main` remains untouched.

## Current architecture

- ChatGPT: planning, task definition and human review.
- OpenClaw: independent execution Gateway; VMOS is not required.
- Content Factory skill and job contract: in this repository.
- The old VMOS Railway service is left untouched and is not connected to this architecture.
- Hosting target: Uppcoder Spark (advertised 2 GB RAM / 1 CPU / 2 GB disk), subject to account-side verification.

## Hosting decision

Railway Free's 512 MB container repeatedly failed OpenClaw health checks and exceeded its safe memory budget. The service remains a failed experiment; do not treat it as a working Gateway and do not spend money trying to force it.

Uppcoder's public Spark plan page currently advertises one app + one database, 2 GB RAM, 2 GB disk, one CPU core and 10 GB monthly transfer, no card and no time limit:
- https://portal.uppcoder.com/pricing
- https://portal.uppcoder.com/guides/free-app-hosting-no-credit-card

Deployment files are in `uppcoder/`. They use the official OpenClaw GHCR image and the documented Gateway command. The provider account, app, persistent volume and secrets still need to be configured in Uppcoder's signed-in dashboard. No provider API currently lets this repository provision those resources automatically.

## Uppcoder deployment status

- [x] Official-image Dockerfile added at `uppcoder/Dockerfile`.
- [x] Conservative single-worker config example added at `uppcoder/openclaw.example.json`.
- [x] Step-by-step deployment and zero-cost guardrails documented at `uppcoder/README.md`.
- [ ] Uppcoder Spark plan confirmed inside the user's account.
- [ ] App imported from this branch with the nested Dockerfile.
- [ ] Persistent writable state mounted at `/home/node/.openclaw`.
- [ ] Gateway token stored as a provider secret.
- [ ] Gateway health and Control UI login verified.
- [ ] Harmless test task completed within resource limits.
- [ ] Model provider configured with explicit cost controls.

The official OpenClaw Docker guide documents the official image and Gateway command: https://docs.openclaw.ai/install/docker. The config volume contains sensitive sign-in and credential state; keep it private and use a unique token.

## Railway experiment (historical)

A separate `openclaw-lite` service was created in the existing Railway project with 500 MB RAM and 1 vCPU. Startup reached about 509 MB RSS and failed health checks. It is not the chosen host. Do not upgrade it or add paid resources. The original VMOS service is not modified.

## Cost and safety rules

- Keep all hosting on a verified free plan; do not add paid extras or enter billing upgrades.
- No paid model, image or video API calls without explicit approval.
- Hosting being free does not make model inference free. Do not configure a metered provider without cost controls and explicit approval.
- Keep content in draft mode. Human approval is required before publishing, purchases, deleting files or sending messages.
- Do not generate video unless the user explicitly requests video generation.

## Content Factory foundation

- `skills/content-factory/SKILL.md`: staged research → script → storyboard → assets → edit → QA → draft package.
- `CHATGPT-HANDOFF.md`: authenticated job handoff design; design only, not a live integration.
- `content-job.schema.json`: job contract with budget fixed at $0 and draft-only publishing.
- `validate-job.mjs`: zero-dependency Node.js job validator.
- `examples/sample-job.json`: sample Vietnamese Minecraft Shorts job.

## Validation

- The sample job passed local Node.js validation.
- GitHub Actions run [#4](https://github.com/chickken1010-bit/vmos-mcp-bridge/actions/runs/51132664418) completed successfully for the original foundation checks.

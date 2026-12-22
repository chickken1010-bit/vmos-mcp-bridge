# OpenClaw + Content Factory (free-hosting track)

This folder contains the zero-cost Content Factory foundation and deployment targets. The production branch `main` remains untouched.

Execution log: [openclaw/WORKLOG.md](./WORKLOG.md).\n\n## Current architecture

- ChatGPT: planning, task definition and human review.
- OpenClaw: independent execution Gateway; VMOS is not required.
- Content Factory skill and job contract: in this repository.
- The old VMOS Railway service is left untouched and is not connected to this architecture.
- Preferred host: Uppcoder Spark using the documented native Node runtime, subject to account-side provisioning and persistence verification.

## Hosting decision

Railway Free's 512 MB container repeatedly failed OpenClaw health checks and exceeded its safe memory budget. The service remains a failed experiment; do not treat it as a working Gateway and do not spend money trying to force it.

Uppcoder's public Spark plan advertises one app + one database, 2 GB RAM, 2 GB disk, one CPU core and 10 GB monthly transfer, with no card and no time limit:
- https://portal.uppcoder.com/pricing
- https://portal.uppcoder.com/guides/free-app-hosting-no-credit-card

Uppcoder documents a native Linux container, bare Node stack, npm package installation, Git repository import and custom process/port. The preferred deployment now lives in `uppcoder-node/` and pins Node 26.15.1. It avoids depending on undocumented custom Dockerfile support:
- https://portal.uppcoder.com/developers
- https://docs.openclaw.ai/install/node

The provider account, app, runtime secrets and persistent state still need to be configured in the signed-in dashboard. No provider API currently lets this repository provision those resources automatically.

## Uppcoder deployment status

- [x] Native Node runtime scaffold added at `uppcoder-node/`.\n- [x] Root `startup-app.sh` hook added for Uppcoder Express stacks; it safely fast-forwards a clean checkout from this branch at startup, then launches the nested runtime without a manual root-directory override. Railway VMOS continues using its unchanged root `server.js` entry.
- [x] Node 26.15.1 pinned; package engines enforce supported runtime.
- [x] Gateway bootstrap checks a strong token, requires a bare HTTPS origin, pins the Control UI origin allowlist, and never writes the token to config or command arguments.
- [x] Single-agent limits, Google provider plugin allowlisted only, swarm disabled, cron disabled.
- [x] Default model set to Google Gemini 3.8 Flash (standard API Free Tier, subject to account eligibility and quota).\n- [x] Runtime can switch to an OpenAI-compatible provider without code edits; Groq GPT-OSS 120B and OpenRouter free-model routing are documented alternatives.\n- [x] Automatic Gemini primary → Groq free-tier failover when both keys exist; Groq becomes primary automatically when it is the only available provider key.\n- [x] Provider credentials are referenced by environment-variable name and never embedded in generated config or source code.
- [x] Free-tier privacy, no-billing, and no-Google-Search-grounding constraints documented.
- [x] Deployment guide updated for Uppcoder's documented Node stack.
- [x] Runtime integration/security tests added to GitHub Actions, including installation of the pinned OpenClaw package and a real Gateway `/healthz` boot check (token, origin, port, file permissions, generated config, and CLI arguments).
- [ ] Spark plan confirmed inside the user's account.
- [ ] Native Node app provisioned from this branch.
- [ ] `GEMINI_API_KEY` configured as a host secret for an eligible Free Tier project; no billing linked.
- [ ] Exact HTTPS Control UI origin configured.
- [ ] State persistence across restart verified.
- [ ] Gateway health and Control UI login verified.
- [ ] Harmless test task completed within resource limits.
- [ ] Model provider configured with explicit cost controls.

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
- `test-validator.mjs`: positive and negative validation tests.
- `uppcoder-node/server.mjs`: low-resource Gateway bootstrap.\n- `uppcoder-node/free-media.mjs` and `free-media-cli.mjs`: tested no-credit Hugging Face ZeroGPU image and LTX video adapters; downloads temporary outputs into the persistent OpenClaw state directory.\n- `FREE-SOURCES-RESEARCH.md`: verified no-card infrastructure, free inference/media sources, limitations and blacklist.\n- `skills/givemotion/`: MIT-licensed Givemotion skill and selected references for zero-credit motion-graphics videos; the CI render job verifies a 5-second 720×1280 H.264 output.
- `examples/sample-job.json`: sample Vietnamese Minecraft Shorts job.

## Validation

- Sample job and validator boundary cases are covered by automated tests.
- GitHub Actions is configured to run on Node 26.15.1, including the Uppcoder runtime safeguard tests.
- A passing CI run for the latest changes must be confirmed in Actions before calling this branch fully green.

# OpenClaw on Uppcoder Spark (free-tier deployment)

This target is separate from the legacy VMOS bridge and does not modify Railway production. The preferred path is a native Node stack; a Dockerfile is only a fallback if the dashboard explicitly supports it.

## Why Uppcoder

Uppcoder's official Spark plan currently advertises one app + one database, 2 GB RAM, 2 GB disk, one CPU core and 10 GB monthly transfer, with no card and no time limit. The platform documents ordinary Linux containers, bare Node stacks, Git repository import, npm installs, custom processes and custom ports.

- Spark plan: https://portal.uppcoder.com/pricing
- Free plan guide: https://portal.uppcoder.com/guides/free-app-hosting-no-credit-card
- Developer/runtime guide: https://portal.uppcoder.com/developers
- OpenClaw Node requirement: https://docs.openclaw.ai/install/node
- OpenClaw environment variables: https://docs.openclaw.ai/help/environment
- OpenClaw health checks: https://docs.openclaw.ai/gateway/health

## Preferred deployment: native Node stack

The repository includes a ready-to-run app under `openclaw/uppcoder-node/`. It uses Node 26.15.1, installs the pinned OpenClaw 2026.12.17 npm package, starts one Gateway process with a 1 GB V8 heap ceiling by default, persists state under the app user's home directory, and refuses to start without a strong gateway token and an exact HTTPS browser-origin allowlist.

1. In Uppcoder, confirm the Spark plan is active. Do not buy extras or add paid compute.
2. Create **Stacks → Create → Blank stack** and choose the bare **Node.js** runtime. Do not add PostgreSQL or another database; OpenClaw does not need one for this single-Gateway setup.
3. Connect the app to repository `chickken1010-bit/vmos-mcp-bridge`, branch `openclaw-free-foundation`, with the app/root directory set to `openclaw/uppcoder-node` if the stack UI offers a root-directory setting. If it does not, use the terminal to enter that folder and configure the app's own start process as `npm start`; do not alter the repository root or legacy VMOS app.
4. Ensure the runtime is Node `26.15.1` or newer. The `.nvmrc` and `engines` fields pin the intended runtime.
5. Configure the build/install step as `npm install` and the process/start command as `npm start`. The app listens on the platform-provided `PORT`.
6. Add `OPENCLAW_GATEWAY_TOKEN` as a provider secret with a cryptographically random value of at least 32 characters. Never commit it, place it in a file, or paste it into GitHub.
7. Set `OPENCLAW_CONTROL_UI_ORIGIN` to the exact HTTPS origin assigned to the app (for example, `https://your-app.example`, with no path, query, or trailing slash). The runtime refuses to start if this value is missing, non-HTTPS, or not a bare origin. Set it before the first start so the generated config contains both `gateway.publicOrigin` and an exact `gateway.controlUi.allowedOrigins` entry.
8. Keep the app private while configuring it. After confirming token authentication and the exact origin, make the app reachable only as needed to access the Control UI. Do not disable Gateway authentication.
9. Deploy and inspect logs. Confirm `GET /healthz` returns HTTP 200, then open the HTTPS app URL and authenticate using the Gateway token. A healthy HTTP listener alone does not prove the model provider works.
10. Configure a model provider only after confirming a genuinely free, permitted option or obtaining explicit approval for any metered API. Hosting is free; model inference is not automatically free.

## Runtime behavior

- One Gateway process, one app, one agent task at a time; child Node heap defaults to 1 GB unless the host explicitly supplies `NODE_OPTIONS`.
- Gateway token is read from `OPENCLAW_GATEWAY_TOKEN`; it is never written into the generated config or passed as a process argument.
- First boot creates `~/.openclaw/openclaw.json` with token auth, one-agent limits, plugins disabled, swarm disabled and cron disabled.
- OpenClaw state is stored under `OPENCLAW_STATE_DIR` or `~/.openclaw`. Confirm Uppcoder retains the app user's home files across restarts before relying on it for long-term credentials/sessions.
- Startup requires `OPENCLAW_CONTROL_UI_ORIGIN`; the generated config pins both `gateway.publicOrigin` and `gateway.controlUi.allowedOrigins` to that exact HTTPS origin.
- `/healthz` is liveness only; use startup logs and authenticated Gateway checks for actual readiness.
- No local LLM, paid API, image generation, video generation or public publishing is enabled by this deployment scaffold.

## Free model option (text only)

The runtime selects `google/gemini-3.8-flash` and allows only the bundled `google` provider plugin. This model has a standard Gemini API Free Tier with free input/output tokens when the Google project is eligible. The free tier is quota-limited, is not available to every project, and Google may use submitted prompts/responses to improve its products. Do not send passwords, private documents, or sensitive personal data through this tier. Check the project's actual limits in Google AI Studio before relying on it.

- Create/check a key at https://aistudio.google.com/apikey and store it only as the Uppcoder secret `GEMINI_API_KEY`.
- Confirm the project remains on the Free tier and do not link billing or enable paid usage.
- The free tier does **not** include Google Search grounding for Gemini 3.8 Flash. Use ordinary web research outside Gemini; never enable a grounding tool that can incur charges.
- The runtime's `plugins.allow: ["google"]` is a narrow allowlist so the model provider can load without opening every optional plugin.
- OpenClaw provider guide: https://docs.openclaw.ai/providers/google
- Official model pricing and free-tier terms: https://ai.google.dev/gemini-api/docs/pricing

No API key is present in this repository. Until a valid free-tier key is configured in the host, Gateway startup may succeed but model requests cannot authenticate. Do not add billing as a workaround.

## Docker fallback

`uppcoder/Dockerfile` remains available only if Uppcoder explicitly exposes custom Dockerfile deployment in the account dashboard. It uses the official prebuilt image; do not attempt a source build on the 2 GB Spark plan. The native Node stack above is preferred because Uppcoder documents bare Node runtimes and custom app processes directly.

## Important limits and safety

- Spark is one app + one database. Do not assume a second free app/service can be added.
- This repository can prepare code and deployment instructions, but it cannot accept Uppcoder account terms, verify email, create the account, provision a stack, or configure provider secrets without an authenticated account session.
- The platform advertises nightly backups for app files and database; verify the actual runtime persistence behavior before trusting it with irreplaceable credentials.
- Never share the Gateway token. Treat the OpenClaw state directory as sensitive.
- No paid compute, storage, database or bandwidth extras.
- No paid model API calls without explicit approval.
- Draft-only content workflow; explicit approval required before public publishing.
- Never generate video unless the user explicitly asks for video generation.

## Completion checklist

- [ ] Spark plan confirmed in account; no paid extras.
- [ ] Native Node stack created from this repository and branch.
- [ ] Node 26.15.1+ runtime verified.
- [ ] `npm install` and `npm start` configured.
- [ ] Gateway token stored as provider secret.
- [ ] Exact HTTPS origin configured before first start.
- [ ] State persistence across restart verified.
- [ ] `/healthz` returns 200 and Gateway remains online.
- [ ] Control UI login succeeds.
- [ ] Harmless test task completes within CPU/RAM limits.
- [ ] Model provider configured with explicit cost controls.

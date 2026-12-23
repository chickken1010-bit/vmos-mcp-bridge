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

The repository root now includes a tracked `index.js` bootstrap because Uppcoder's Express runtime prioritizes `index.js` before `server.js` or `npm start`. The bootstrap invokes `startup-app.sh`, which safely fast-forwards the connected checkout from `openclaw-free-foundation` only when tracked files are clean (it skips sync rather than overwrite local edits), changes into `openclaw/uppcoder-node`, installs that package, maps Uppcoder's `APP_PORT` to `PORT`, and ensures Node 26.15.1 is used (using the npm-distributed Node binary only when the host runtime is older). The bootstrap displays a safe setup page if the required Gateway token or HTTPS origin is missing. This lets the existing Express stack run the nested OpenClaw runtime without changing the VMOS `server.js` entry point used by Railway's main branch.


The repository includes a ready-to-run app under `openclaw/uppcoder-node/`. It uses Node 26.15.1, installs the pinned OpenClaw 2026.12.17 npm package, starts one Gateway process with a 1 GB V8 heap ceiling by default, persists state under the app user's home directory, and refuses to start without a strong gateway token and an exact HTTPS browser-origin allowlist.

1. In Uppcoder, confirm the Spark plan is active. Do not buy extras or add paid compute.
2. Create **Stacks → Create → Blank stack** and choose the bare **Node.js** runtime. Do not add PostgreSQL or another database; OpenClaw does not need one for this single-Gateway setup.
3. Connect the app to repository `chickken1010-bit/vmos-mcp-bridge`, branch `openclaw-free-foundation`, and leave the app root at the repository root. The root `startup-app.sh` hook enters `openclaw/uppcoder-node` itself; do not set the root directory to the nested folder, or the hook will no longer be at the expected location.
4. Ensure the runtime is Node `26.15.1` or newer. The `.nvmrc` and `engines` fields pin the intended runtime.
5. Configure the build/install step as `npm install` and the process/start command as `npm start`. The app listens on the platform-provided `PORT`.
6. Add `OPENCLAW_GATEWAY_TOKEN` as a provider secret with a cryptographically random value of at least 32 characters. Never commit it, place it in a file, or paste it into GitHub.
7. Set `OPENCLAW_CONTROL_UI_ORIGIN` to the exact HTTPS origin assigned to the app (for example, `https://your-app.example`, with no path, query, or trailing slash). The runtime refuses to start if this value is missing, non-HTTPS, or not a bare origin. Set it before the first start so the generated config contains both `gateway.publicOrigin` and an exact `gateway.controlUi.allowedOrigins` entry.
8. Keep the app private while configuring it. After confirming token authentication and the exact origin, make the app reachable only as needed to access the Control UI. Do not disable Gateway authentication.
9. Deploy and inspect logs. Confirm `GET /healthz` returns HTTP 200, then open the HTTPS app URL and authenticate using the Gateway token. A healthy HTTP listener alone does not prove the model provider works.
10. The scaffold already selects `google/gemini-3.8-flash`; this only identifies the model and does not make API calls by itself. Add `GEMINI_API_KEY` only after confirming the project is eligible for Google's Free Tier in AI Studio. Do not link billing or enable paid usage. If the project is not eligible, leave model requests disabled rather than silently switching to a paid provider.

## Runtime behavior

- One Gateway process, one app, one agent task at a time; child Node heap defaults to 1 GB unless the host explicitly supplies `NODE_OPTIONS`.
- Gateway token is read from `OPENCLAW_GATEWAY_TOKEN`; it is never written into the generated config or passed as a process argument.
- First boot creates `~/.openclaw/openclaw.json` with token auth, one-agent limits, only the bundled Google provider plugin enabled, swarm disabled and cron disabled.
- OpenClaw state is stored under `OPENCLAW_STATE_DIR` or `~/.openclaw`. Confirm Uppcoder retains the app user's home files across restarts before relying on it for long-term credentials/sessions.
- Startup requires `OPENCLAW_CONTROL_UI_ORIGIN`; the generated config pins both `gateway.publicOrigin` and `gateway.controlUi.allowedOrigins` to that exact HTTPS origin.
- `/healthz` is liveness only; use startup logs and authenticated Gateway checks for actual readiness.
- No local LLM or paid API is configured. The bundled Google provider supports additional media capabilities, but this scaffold does not create or publish content automatically. Video generation remains off-limits unless the user explicitly requests it; public publishing always requires human approval.

## Free model option (text only)

The runtime selects `google/gemini-3.8-flash` and explicitly enables only the bundled `google` provider plugin. OpenClaw's current provider documentation lists this model ID. Gemini API Free Tier access is project/account eligibility dependent and quota-limited; do not assume a newly created key will be eligible or available. Google states that unpaid-tier prompts and responses may be used to improve its products. Do not send passwords, private documents, or sensitive personal data through this tier. Check the project's actual model availability and limits in Google AI Studio before relying on it.

- Create/check a key at https://aistudio.google.com/apikey and store it only as the Uppcoder secret `GEMINI_API_KEY`.
- Confirm the project remains on the Free tier and do not link billing or enable paid usage.
- Do not enable Gemini Search grounding or other metered add-ons in this free-only deployment. Use ordinary web research outside Gemini unless current Google pricing and the project's eligibility have been verified.
- The runtime's `plugins.allow: ["google"]` plus `plugins.entries.google.enabled: true` explicitly enables the provider while blocking unrelated optional plugins.
- OpenClaw provider guide: https://docs.openclaw.ai/providers/google
- Official model pricing and free-tier terms: https://ai.google.dev/gemini-api/docs/pricing

No API key is present in this repository. Until a valid free-tier key is configured in the host, Gateway startup may succeed but model requests cannot authenticate. Do not add billing as a workaround.

### Automatic model selection and failover

- If both `GEMINI_API_KEY` and `GROQ_API_KEY` exist, Gemini is primary and Groq GPT-OSS 120B is configured as the automatic fallback.
- If only `GROQ_API_KEY` exists, the runtime automatically selects Groq as primary; it does not wait for a missing Gemini key.
- If only `GEMINI_API_KEY` exists, Gemini remains primary with no Groq fallback.
- If neither key exists, the Gateway can still pass its health check, but model requests cannot authenticate. Add one eligible free-tier key before treating agent tasks as ready.
- OpenClaw retries temporary failures, then follows its configured model fallback chain. It does not silently switch to a paid model.

### Verified alternative: Groq Free API (when Gemini is unavailable)

The Node runtime now supports an OpenAI-compatible provider selected entirely through environment variables. Groq is the preferred fallback because its official documentation confirms the OpenAI-compatible endpoint, a Free plan, and tool use on `openai/gpt-oss-120b`.

Set these Uppcoder secrets/variables together (never commit the key):

- `OPENCLAW_MODEL_PROVIDER=groq`
- `OPENCLAW_MODEL_ID=openai/gpt-oss-120b`
- `GROQ_API_KEY` = key created in the user's Groq Console
- The runtime defaults `OPENCLAW_MODEL_BASE_URL` to `https://api.groq.com/openai/v1`; no override is needed.
- Optional: `OPENCLAW_MODEL_API_KEY_ENV=GROQ_API_KEY` (this is the environment-variable *name*, not the secret).
- The runtime reapplies the selected provider on every restart while preserving unrelated Gateway settings, so switching from Gemini later does not require deleting the persistent state directory.

Groq currently documents Free-plan base limits for this model of 10 requests/minute, 100 requests/day, 8,000 tokens/minute and 200,000 tokens/day. Limits are organization-specific and can change; confirm the live account Limits page before workload planning. Groq's model page lists tool use and a 131,072-token context window. Free plan only: do not upgrade to Developer, add payment details, or enable metered usage.

If using OpenRouter instead, set `OPENCLAW_MODEL_PROVIDER=openrouter`, `OPENCLAW_MODEL_ID=openrouter/free`, and the `OPENROUTER_API_KEY` secret. OpenRouter documents 50 free-model requests/day and 20/minute without purchased credits. It is a secondary fallback, not the default.

References:
- OpenClaw custom provider configuration: https://docs.openclaw.ai/gateway/config-tools/custom-providers
- Groq OpenAI compatibility: https://console.groq.com/docs/openai
- Groq tool-use model support: https://console.groq.com/docs/tool-use/overview
- Groq Free-plan rate limits: https://console.groq.com/docs/rate-limits
- OpenRouter free models and limits: https://openrouter.ai/collections/free-models

The assistant cannot mint a provider key from a public repository. A key must be created under an authenticated provider account, then stored as a host secret. No key has been generated, copied, or committed by this change.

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
- [ ] Root startup hook detected and nested OpenClaw runtime started.
- [ ] Gateway token stored as provider secret.
- [ ] Exact HTTPS origin configured before first start.
- [ ] State persistence across restart verified.
- [ ] `/healthz` returns 200 and Gateway remains online.
- [ ] Control UI login succeeds.
- [ ] Harmless test task completes within CPU/RAM limits.
- [ ] Model provider configured with explicit cost controls.

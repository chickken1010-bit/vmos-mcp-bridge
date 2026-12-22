# OpenClaw Content Factory Work Log

Updated: 2026-12-23

## Active target

- Repository: `chickken1010-bit/vmos-mcp-bridge`
- Working branch: `openclaw-free-foundation`
- Production `main`: untouched.
- Legacy VMOS Railway service: untouched; no deploy, restart, configuration, or data changes made to it.
- Intended host: existing Uppcoder Spark app `openclaw-gateway`; repository connection was confirmed by the user in the conversation.

## Work completed

1. Added a root `startup-app.sh` hook for Uppcoder Express stacks. It enters `openclaw/uppcoder-node`, maps `APP_PORT` to `PORT`, and uses Node 26.15.1. If the host Node is older, it bootstraps the pinned Node binary through npm before installing or starting OpenClaw.
2. Added safe GitHub branch synchronization at startup. It fetches only `openclaw-free-foundation` and fast-forwards only when tracked files are clean. Local tracked edits are preserved; failed sync falls back to the existing checkout.
3. Made model selection configurable through host environment variables. Gemini is selected when its key exists; Groq is selected automatically when it is the only configured key.
4. Added automatic Gemini-primary → Groq GPT-OSS 120B fallback when both keys exist. The runtime refreshes only model/provider settings on restart and preserves unrelated Gateway configuration.
5. Added OpenAI-compatible custom provider configuration with environment-variable secret references. API key values are never written to source code or generated config.
6. Documented Groq Free API and OpenRouter free-model alternatives, current published limits, deployment behavior, and the need to keep billing disabled.
7. Added CI tests for provider selection, failover, secret non-disclosure, provider switching, real Gateway startup, and OpenClaw configuration validation.

## Verified checks

- OpenClaw 2026.12.17 package installs and its Gateway starts in GitHub Actions.
- Gateway `/healthz` returns successfully in CI.
- Groq-compatible provider config passes OpenClaw schema validation in CI.
- Gemini → Groq fallback config passes schema validation in CI.
- Tests confirm real key strings are not persisted in generated config.
- Tests confirm changing provider environment variables updates the model config while preserving unrelated Gateway settings.
- Uppcoder startup hook and Node 26 bootstrap path passed a prior CI run.
- Latest confirmed full CI run for model failover and runtime safeguards: `51155182616` (success).
- Latest branch commit at this log update: `69d775b92f76e7c5e75a8c1631078376d7deff8c`. CI for this exact commit was queued at log time.

## Not yet verified / blockers

- No authenticated Uppcoder account-control API or connected browser session is available to inspect or deploy the existing app directly. Official Uppcoder docs describe dashboard, terminal, and SSH workflows, but no public deployment/configuration API was found.
- The app's actual live deploy, private URL, environment secrets, persistent state across restart, Control UI login, and memory usage remain unverified.
- CI uses fake placeholder credentials only. No real Gemini or Groq API request has been made, and no provider key has been generated. A real key must exist as an Uppcoder secret before model tasks can be considered operational.
- The startup hook will update a connected Git checkout on restart only if Uppcoder exposes its clone as a Git worktree and tracked files are clean. Otherwise it logs a warning and runs the current checkout without deleting local changes.

## Guardrails maintained

- No paid hosting, API plan, or metered service enabled.
- No public publishing or outbound content delivery.
- No video generation.
- No changes to the legacy VMOS Railway service or `main`.

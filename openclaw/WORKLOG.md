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


## Additional work completed: free provider and infrastructure sweep

1. Researched official provider documentation and GitHub projects for no-card/no-credit APIs, free GPU, free VPS and lightweight OpenClaw replacements.
2. Added Vaaya Free LLM and OpenRouter free-model support to the Uppcoder runtime. Provider selection now detects configured keys and constructs a fallback chain across Gemini, Groq, Vaaya and OpenRouter. Keys remain environment-variable references only.
3. Added an automated test for Vaaya primary + OpenRouter fallback and secret non-disclosure.
4. Added `openclaw/FREE-SOURCES-RESEARCH.md` with source links, free quotas, limitations, blacklist decisions, candidate runtimes and a migration recommendation.
5. Confirmed Creative Claw account balance is 25 credits. No credits were spent. Its free first video quota is already consumed; another video was estimated at 50 credits, so media generation was skipped. Existing Video Box workspace is at its 2-project limit; export costs credits. No existing media projects were modified.
6. Found a viable free image/video route through Hugging Face ZeroGPU public Spaces: 5 GPU minutes/day for free accounts, 2 minutes unauthenticated, with Gradio API endpoints. A Hugging Face token is not available in host secrets; some Spaces require one. No key was fabricated or requested, and no paid quota was used.
7. Evaluated agent alternatives. RsClaw is the strongest candidate if OpenClaw fails live deployment; it has a migration path but has not yet been built or tested here. OpenClaw remains current because its Gateway and health checks pass CI.
8. Confirmed Uppcoder's documented workflow is repository connect/pull, stack terminal, and SSH; no public deployment/configuration API was identified in the official developer docs. Existing browser session remains unavailable to this assistant.

## Free-only blacklist / exclusions

- Do not call Creative Claw paid image/video/audio generation; do not consume the remaining 25 credits.
- Do not use Hugging Face Inference Providers for Free accounts (no included credits).
- Do not use Cerebras trial (requires payment method and expires).
- Do not auto-wire Cloudflare Workers AI until the account's billing mode is known; some model routes can be metered.
- Do not use Render Free for an always-on persistent runtime (15-minute idle sleep and ephemeral disk).
- Do not use Simafri's 512 MB VPS for the agent runtime.
- Do not rely on Oracle Cloud if card verification is required.
- Do not upgrade any plan or purchase credits.

## New CI

- Provider-chain commit: `cd923d4a01ac7e60579f39c93eb549338d40ba65`.
- GitHub Actions run: `51157391761`, started 2026-12-22 20:07 UTC. Gateway health step was still running at last poll; final result not yet confirmed.
- Research document commit: `22cc3b56ee1734dafb39901f4a4c84c6c9c1876e`.
- The exact latest branch state must be re-tested after the documentation commit.


## Follow-up verification and additional candidates (2026-12-23)

- Official Vaaya documentation was scraped live. It confirms `https://vaaya.ai/api/llm/v1`, alias `vaaya/free`, 200,000 tokens/day, 30 RPM, no card, and a GitHub account-age eligibility condition (90 days). The runtime uses the explicit DeepSeek V4.1 Flash free model by default.
- Official Groq documentation was checked live and corrected in the research file: GPT-OSS 120B Free = 10 RPM, 100 RPD, 8K TPM, 200K TPD.
- OpenRouter free catalog was checked live. The runtime was updated to use the dynamic `openrouter/free` router instead of a pinned GPT-OSS model. This makes model availability less brittle.
- Hugging Face official docs confirm public Gradio Spaces are API endpoints and publish an OpenAPI schema per Space.
- Tested anonymous AI Horde live API. A 768x768 request was rejected because it required 12.28 kudos; no kudos were bought. A 512x512 request was accepted anonymously and queued with zero spend. At the last check it remained queued at position 1088 with ~19.5 minutes estimated wait and 3 eligible workers. This is the first actual no-credit image API test; queue performance is unsuitable for synchronous production.
- Created a separate `givemotion-eval` branch (does not touch main or the OpenClaw working branch) with a deterministic vertical video composition and GitHub Actions workflow to install Givemotion 0.1.9, check it, render a 5-second MP4, and verify the file with ffprobe. The workflow file is active but the GitHub App push did not create a run yet; execution remains unverified.
- Givemotion is MIT-licensed, Node >=20, no runtime npm dependencies in its package manifest (only TypeScript dev dependencies). It is a deterministic HTML/CSS/JS-to-video engine, not a diffusion text-to-video generator. This is a promising zero-credit motion-graphics engine for explainers and shorts.
- No Creative Claw credits were spent and no public content was published.


## Free Qwen image generation and adapter (2026-12-23)

- Successfully called the public Hugging Face Space `akhaliq/qwen-image-21-turbo-studio` without an API key or Hugging Face token.
- Generated one 2048x2048 image in 23.8 seconds. The returned image is a public temporary Gradio file URL; it must be copied into persistent storage if used in the factory.
- Added a reusable no-credit Gradio Space adapter: `openclaw/uppcoder-node/free-media.mjs`.
- Added tests for request formatting, URL allowlisting, SSE parsing, and provider errors: `free-media.test.mjs`.
- Updated the main CI to run all `*.test.mjs` files under the Uppcoder Node runtime.
- The image-generation route is now an actual tested provider, unlike the earlier AI Horde candidate, which accepted a request but had a long queue (position >1,000).
- No AI Horde kudos, Creative Claw credits, Hugging Face paid credits, or external payments were used.
- Exact successful image result: https://akhaliq-qwen-image-21-turbo-studio.hf.space/gradio_api/file=/tmp/gradio/qwen_09580a3447083823.png


## Free LTX video generation and adapter (2026-12-23)

- Successfully generated a short MP4 through the public Hugging Face Space `deeprat/LTX-Video-ZeroGPU-Optimized`, anonymously and without a token.
- Request: text-to-video, 256x256, 2-second target, 9 input frames, 13B Distilled LTX Video 0.9.8.
- Output verified from MP4 headers: 256x256, 1.9 seconds, 57 frames, 5,505 bytes, HTTP content-type `video/mp4`.
- Exact temporary video URL: https://deeprat-ltx-video-zerogpu-optimized.hf.space/gradio_api/file=/tmp/gradio/4f7d991cd5707094a66cdf104b4dde7e657a1aabffa97848f44c99624541070d/output_97800.mp4
- Added `generateFreeSpaceVideo()` to `openclaw/uppcoder-node/free-media.mjs` and tests to `free-media.test.mjs`.
- Test coverage includes Gradio request ordering, default size/duration, invalid input rejection, SSE output parsing, and GPU quota errors.
- Two other candidate Spaces (LTX 2.3 Turbo and Wan 2.2) returned HTTP 503 / paused; excluded from active provider list until they resume.
- No credits, kudos, API keys, payment, or public publishing used.


## Vietnamese TTS source sweep (2026-12-23)

- Checked VieNeu-TTS v3 Turbo public ZeroGPU API schema and built-in voice list. Two anonymous inference requests were accepted by the queue but returned `event: error / data: null`; no audio generated. Marked as blocked/blacklisted pending maintainer fix.
- Evaluated Kokoro-Vietnamese-Lite: Apache-2.0, 9.2 MB int8 ONNX, 2 Vietnamese voices, browser ONNX Runtime Web, no cloud inference credits. Requires the associated TypeScript phonemizer frontend and SEA-G2P dictionary. Best low-cost browser TTS candidate, not yet integrated.
- Evaluated ZeroTTS: MIT, Vietnamese-first, 202M parameters, CPU streaming at roughly 0.5× real-time with ~70ms first audio, but model repo is 1.05GB; do not cohost with OpenClaw on 2GB without measuring memory.
- Kokoro TTS Zero Space is English-focused, not selected for Vietnamese.
- No audio credits or payments used.


## Additional free hosting sweep (2026-12-23)

- Corrected VPSFree.io: actual free plan is 192 MB LXC for 10 days with sponsor renewal, not the 2 GB KVM demo node. Blacklisted for OpenClaw.
- Wispbyte verified: 512 MB RAM / 1 GB disk, no card, always-on with login every 14 days. Candidate only for a small bot/sidecar.
- Deplexo verified: 128 MB RAM / 250 MB disk, no card and no sleep, but too small for this agent.
- KmerHosting verified: 256 MB / 1 vCPU / 3 GB traffic, but requires three social posts and monthly renewals. Blacklisted.
- GratisVPS remains the only verified no-card 2 GB KVM free VPS from this sweep; 1-year limit and automatic data deletion at expiry.
- No VPS accounts were created and no paid resources were activated.


## Free media integration completed (2026-12-23)

- Added a CLI wrapper `openclaw/uppcoder-node/free-media-cli.mjs` for the verified public Qwen image and LTX video ZeroGPU providers.
- Added `saveFreeAsset()` to download the temporary Space result into the persistent OpenClaw state directory (or `OPENCLAW_MEDIA_DIR`), using a same-origin HTTPS allowlist, MIME validation, size cap, private file permissions, and random filenames.
- Added tests for secure storage, MIME rejection, cross-origin rejection, provider error handling, input bounds and Gradio SSE output.
- Updated `openclaw/skills/content-factory/SKILL.md` with the zero-credit image/video workflow, retry limits, and explicit TTS limitations.
- Updated `openclaw/README.md` with the new CLI, adapter and research document.
- Main CI now tests all `*.test.mjs` files in the runtime directory. The most recent successful CI run after LTX adapter fixes was `51159875332`; the newest documentation/CLI commits have new runs still in progress at last poll.
- Note: the Qwen image and LTX video outputs are temporary public Space files. The CLI copies them into local persistent state before returning success; do not rely on the remote URL after the copy.


## Agent invocation wiring

- The OpenClaw Gateway now exports `OPENCLAW_FREE_MEDIA_CLI` as an absolute path to the CLI located beside `server.mjs`, so the agent can invoke it regardless of its workspace working directory.
- The runtime test asserts the variable points to the actual existing file.
- Updated Content Factory skill commands to use `node "$OPENCLAW_FREE_MEDIA_CLI" image|video "<prompt>"`.


## Content Factory skill loading

- Verified OpenClaw's official skill search paths: repository project skills are not automatically discovered from a parent repository unless registered as an extra directory.
- The Gateway bootstrap now adds the repository's `openclaw/skills` directory to `skills.load.extraDirs` while preserving existing configured extra directories.
- Added a runtime test that verifies the exact absolute skills path is present in the generated config.
- This closes the gap between the skill stored in GitHub and the skill the running agent can actually discover.


## GratisVPS risk reclassification (2026-12-23)

- The advertised 2 GB / no-card plan looked promising, but a reputation check found Trustpilot 1.8/5 from 18 reviews, 94% one-star, with multiple recent reports of signup blocks or no server delivered.
- The provider's own terms also state no uptime guarantee/support commitment and automatic deletion at expiry.
- Reclassified GratisVPS from temporary candidate to **blacklist / do not register**. No account, email, or project data was submitted.
- Wispbyte remains a legitimate small-service candidate based on its current operator details and 4.5/5 Trustpilot profile, but its 512 MB limit is not enough for the OpenClaw Gateway.


## GitHub free compute and Givemotion evaluation (2026-12-23)

- Added GitHub Codespaces Free to the compute shortlist: 120 core-hours/month + 15 GB-month storage for personal Free accounts; no payment method required to start; usage hard-stops at quota if no payment method is attached. Good interactive dev environment, not a persistent server.
- Confirmed standard GitHub Actions runners are free and unlimited for public repositories. ubuntu-latest currently provides 4 vCPU, 16 GB RAM and 14 GB SSD. Good for ephemeral builds/tests/render jobs, not a persistent VPS.
- Added a deterministic 5-second vertical Givemotion test composition to the active working branch and a CI job to install Givemotion, check the composition, render an MP4 and verify its metadata. It uses only the public GitHub runner and no media credits.
- The separate `givemotion-eval` branch remains an isolated prototype; the active working branch now contains the same evaluation assets and workflow.
- Public repository caution: never write private content, credentials or tokens into Actions logs/artifacts.


## No-billing Google Search safeguard (2026-12-23)

- OpenClaw's Google plugin includes Google Search grounding. Official OpenClaw docs and Google's developer guidance confirm Gemini 3+ grounding through the Gemini API is not free on the Free API tier and can incur per-query charges.
- Google also confirms Gemini API Free Tier eligibility is account/project-dependent; not all projects qualify. Gemini 3.8 Flash free-tier users report low request limits and transient 503/timeouts.
- Added the official `@openclaw/duckduckgo-plugin@2026.12.17` dependency (zero dependencies) and configured `tools.web.search.provider = "duckduckgo"`.
- Added plugin path, allowlist and enabled entry to runtime config; the Docker example installs the same pinned plugin. CI validates the exact DuckDuckGo route.
- DuckDuckGo is free and keyless but experimental HTML scraping; if blocked, do not silently fall back to Gemini grounding.


## Better anonymous search provider (2026-12-23)

- Found Parallel MCP 2.0, which is a stronger no-key search route than DuckDuckGo HTML scraping: anonymous `https://mcp.parallel.ai/mcp`, no account/API key/login, free web_search/web_fetch/web_decisions with shared rate limits; over-limit requests are throttled and never billed.
- Added official `@openclaw/parallel-plugin@2026.12.18` and configured `tools.web.search.provider = "parallel-free"`.
- Kept official `@openclaw/duckduckgo-plugin@2026.12.17` installed as a manual free fallback if Parallel rate-limits.
- Updated runtime allowlist, plugin load paths, Docker image and example config; updated tests and CI to verify both providers are discoverable.
- No Parallel API key, OAuth login or paid account was configured. Queries/URLs are sent to Parallel's hosted service, so private content and secrets must not be included.


## Media queue / quality follow-up (2026-12-23)

- AI Horde anonymous image job remained queued for many minutes (position 1,088, later 86), then expired from the service; status returned `RequestNotFound`. The larger request needed 12.28 kudos. No kudos purchased. Marked as production blacklist.
- One attempt to increase LTX video resolution to 512×512 with texture enhancement failed and returned no usable MP4. The only confirmed free LTX output remains the 256×256, 1.9-second test clip. The adapter's default stays at this conservative size; no automatic paid fallback.


## Pollinations Classic keyless image fallback (2026-12-23)

- Verified a live anonymous GET to `image.pollinations.ai`: HTTP 200, image/jpeg, no account or API key.
- Official docs limit Classic image to one image per 45 seconds per IP and 768×768 maximum; it uses the Sana model.
- Added `generatePollinationsClassicImage()` to the free-media adapter. CLI now tries Qwen ZeroGPU first and falls back once to Pollinations Classic if Qwen fails.
- `saveFreeAsset()` now allowlists the exact Pollinations image origin in addition to public Hugging Face Space origins, and tests cover both.
- Important: the new Pollinations API for text/audio/video requires an API key and positive Quest/paid balance. The legacy keyless text endpoint is retired. Only the Classic image endpoint is accepted as no-credit.


## Additional LLM billing sweep (2026-12-23)

- SambaNova official rate-limit docs claim a no-card Free Tier (20 RPM / 20 RPD / 200k TPD per model), but the official plans page says a payment method and credit purchase are required before first inference. Marked unverified and not integrated until the conflict is resolved. No account or card added.
- Together AI official support confirms no free trial and a minimum $5 credit purchase before API access. Blacklisted.
- NVIDIA NIM hosted preview APIs offer trial credits (up to 5,000 on new accounts), but this is a credit-based evaluation offer rather than a permanent no-credit plan. Blacklisted under the project rule.


## Local CPU-only LLM feasibility test (2026-12-23)

- Found Qwen3-0.6B GGUF Q4_K_M (0.484 GB), Apache-2.0 source model, multilingual 100+ languages, 32K native context.
- Added a CI job to run official llama.cpp server under a 1.2 GB memory / 1 CPU limit, with 2K context. This leaves roughly 800 MB of the Uppcoder 2 GB RAM budget for the OpenClaw Gateway.
- The job sends a real OpenAI-compatible chat completion and verifies the output. It does not add a model or process to the live Uppcoder app.
- If the test passes, this becomes an optional local no-key fallback for short/simple tasks; if it is too slow or memory-heavy, it stays out of production.


## CI fixes: OpenClaw plugin compatibility and Qwen model URL

- First CI run found the official Parallel plugin 2026.12.18 requires OpenClaw >=2026.12.18, while the runtime was pinned to 2026.12.17. Updated core to 2026.12.18 to match the plugin peer requirement; DuckDuckGo 2026.12.17 remains compatible.
- First local-model download failed with 404 because the test URL pointed at a nonexistent third-party repository. Replaced it with the official `ggml-org/Qwen3-0.6B-GGUF` repository, exact Q4_0 filename and pinned immutable revision.
- Verified file size 428,970,080 bytes and SHA-256 from Hugging Face metadata. CI now checks the file exceeds 400 MB before launching llama.cpp.
- No production model process was installed or started in Uppcoder.


## Givemotion render passed (2026-12-23)

- GitHub Actions job `givemotion-render` passed all steps on the free public runner:
  - Installed Givemotion 0.1.9.
  - Installed the browser renderer.
  - Validated the original HTML/CSS composition.
  - Rendered a five-second vertical MP4.
  - Verified the MP4 container/codec/dimensions with ffprobe.
- This is a genuinely free deterministic motion-graphics route, not a text-to-video AI model. It can create explainers, title cards, captions, transitions and animated infographics without generation credits.
- The workflow does not upload or publish the generated MP4; the ephemeral runner discards it after verification.


## Keyless Vietnamese Edge TTS candidate (2026-12-23)

- Found `edge-tts` 7.3.1, an open-source client for Microsoft Edge Read Aloud WebSocket. It supports Vietnamese voices `vi-VN-HoaiMyNeural` and `vi-VN-NamMinhNeural`, with no API key or Azure account.
- This is an unofficial client, not a supported public Microsoft API. No guaranteed quota/SLA; provider may throttle/change. Commercial-use rights must be checked before monetized publishing.
- Added a CI test to list voices, synthesize one short Vietnamese MP3 and verify its metadata on a free public runner. Audio remains ephemeral and is not uploaded.


## Parallel endpoint clarification

- Confirmed from current OpenClaw docs that the `parallel-free` provider is selected with `tools.web.search.provider` and uses its hosted Search MCP internally.
- Generic MCP clients use `https://mcp.parallel.ai/mcp`; no direct URL is needed in the Gateway config.
- The paid `parallel` provider is separate and requires `PARALLEL_API_KEY`; none is configured. The runtime only selects `parallel-free`.


## Cohere trial key evaluation (2026-12-23)

- Official Cohere docs confirm a free trial key is automatically issued on signup, limited to 1,000 API calls/month and 20 Chat requests/minute per model.
- Trial keys are explicitly prohibited for production/commercial use. Added as evaluation-only, not integrated into the Content Factory provider chain.
- Card requirement is not stated clearly in official docs; no account was created.


## Givemotion skill added to the agent workspace

- Copied the MIT-licensed Givemotion 0.1.9 skill and selected references (direction, review, vertical captions, kinetic type, shapes/motion graphics, media/audio, output) into `openclaw/skills/givemotion/`, preserving the upstream MIT license.
- Because the Gateway already registers `openclaw/skills` via `skills.load.extraDirs`, the agent can now discover the Givemotion skill.
- Updated the Content Factory skill to use Givemotion for deterministic motion graphics with one render worker, a persistent browser cache, and no auto-publishing. It uses `npx` on demand rather than adding a large renderer/browser to the Node dependency set.
- If Chrome or FFmpeg cannot be installed safely on the host, use the free LTX short-video fallback; do not loop or spend paid credits.


## 2026-12-23 — Uppcoder SSH access and first branch deployment

- Added the repository Actions secret `UPPCODER_SSH_PRIVATE_KEY` and verified it from GitHub Actions; SSH public-key authentication to the existing Uppcoder `openclaw-gateway` stack succeeds.
- Confirmed the app checkout is `/home/uppcoder/app`, on `openclaw-free-foundation`, with origin `https://github.com/chickken1010-bit/vmos-mcp-bridge.git`.
- Backed up the original Uppcoder-generated Express scaffold under `/home/uppcoder/.uppcoder-pre-openclaw-20261223T054313`; later deployment runs also created rollback snapshots. Preserved generated `node_modules/` and `package-lock.json` as untracked files.
- Deployed the tracked Uppcoder `index.js` bootstrap and synchronized the app checkout to commit `f0f85a1af4e1de08c81b957237cdab2ab55a5a52`. The bootstrap runs under Node `v26.15.1` on port `8000` and displays a setup page rather than crashing when required settings are absent.
- Verified the app process created `~/.openclaw-bootstrap-status.json`. Current blockers: `OPENCLAW_GATEWAY_TOKEN` and `OPENCLAW_CONTROL_UI_ORIGIN` are missing; no model provider key is configured. The Gateway is therefore prepared but not yet started. The app remains private.
- Added a guarded SSH deployment workflow. Future deployments refuse to overwrite tracked local edits; the VMOS `main` branch and legacy Railway service remain untouched.
- Security note: the first diagnostic probe accidentally printed the VS Code server's process command line, including its session token, into a public Actions log. Later probes were changed to avoid process arguments. The Uppcoder VS Code/editor component should be restarted to rotate that session token.

- Follow-up verification: the candidate HTTPS host `https://kwuictt7-express-openclaw-gateway.apps-2.websson.cloud` returns HTTP 302 to the private-app login, so it is now the bootstrap's validated Control UI origin fallback. The latest deployment reports only `OPENCLAW_GATEWAY_TOKEN` missing; no model provider key is configured yet.


## 2026-12-23 continuation: secure vault, Apify tool package, Gateway memory investigation

- AI Control Center now has a persistent encrypted secret vault. Secrets are encrypted with AES-256-GCM using `VAULT_MASTER_KEY` held in Railway service variables; encrypted records are stored on the mounted `/data` volume with restrictive file permissions. The browser receives secret names/status only, never secret values.
- Supported vault names: `APIFY_TOKEN`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GATEWAY_TOKEN`, plus custom `CUSTOM_*` names for other API keys/passwords. Login is required for secret listing, saving and deletion.
- Gateway URL and Gateway token are now persisted (URL in a private config file, token in the encrypted vault), rather than only in process memory.
- Added automated dashboard test covering unauthenticated denial, setup/login, encrypted storage, custom secret storage, and persistence across process restart. GitHub Actions run completed successfully.
- Added `openclaw/plugins/apify`: account verification, Apify Store actor search, dataset item reads, and actor execution gated behind `APIFY_ALLOW_PAID_RUNS=true`. Actor execution stays disabled by default to avoid accidental credit usage. GitHub Actions plugin build and validation completed successfully.
- Apify plugin is not yet loaded by the live Gateway. No `APIFY_TOKEN` is configured on the OpenClaw Railway service, and the dashboard vault has not yet been connected to a Gateway secret-sync mechanism. Do not claim Apify authentication or live Agent tool availability until those are verified.
- OpenClaw Railway service remains on a 500,000,000-byte memory limit. Logs show RSS reaching about 488 MiB and repeated restarts despite `NODE_OPTIONS=--max-old-space-size=192 --max-semi-space-size=1` and `MALLOC_ARENA_MAX=1`. Deployment can report SUCCESS while the public `/healthz` endpoint still fails. Do not increase memory without explicit confirmation because it may incur charges. Next step is a lighter runtime/configuration or a verified free compute tier, not another blind restart.

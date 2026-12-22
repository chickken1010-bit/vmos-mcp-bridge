# Free infrastructure and AI provider research

Checked: 2026-12-23. This is a practical shortlist for the Content Factory, not a promise of uptime. Free limits change; verify the live account quota before production use.

## Rules

- Never enable billing, auto-recharge, prepaid credits, or a paid plan.
- Prefer providers that hard-stop at a free quota rather than providers that silently bill after a trial.
- Keep API keys in host secrets only. Never commit keys, print them, or place them in generated config.
- If a service requires a card, paid credits, subscription, or a trial that expires, do not wire it into automatic fallback.
- A free quota is not unlimited capacity. Implement timeouts, bounded retries, rate-limit handling, and a clear exhausted-quota status.

## LLM API candidates

| Provider | Free allowance / conditions | Integration | Decision |
|---|---|---|---|
| Groq Free | GPT-OSS 120B Free limits: 10 RPM, 100 RPD, 8,000 TPM, 200,000 TPD. No paid tier required; exact account limits can vary. | OpenAI-compatible: `https://api.groq.com/openai/v1` | **Keep as fallback.** |
| Vaaya Free LLM | 200,000 tokens/day, 30 RPM, no card; one key per GitHub account aged 90+ days. Free models include DeepSeek V4.1 Flash, GPT-OSS 120B, Gemma 4 26B and GPT-OSS 20B. Its policy says the first 200 characters of the first message may be logged; do not send secrets/private content. | OpenAI-compatible: `https://vaaya.ai/api/llm/v1`; model alias `vaaya/free` or explicit `deepseek/deepseek-v4.1-flash:free` | **Added to runtime provider chain.** Account-age eligibility remains unverified. |
| OpenRouter free models | Free `:free` models do not require purchased credits; 20 RPM and 50 requests/day before any credit purchase. Never purchase credits. | OpenAI-compatible: `https://openrouter.ai/api/v1`; dynamic router `openrouter/free` | **Added to runtime provider chain.** Low daily request cap. |
| Google AI Studio / Gemini | Free tier exists for some projects, but Google confirms eligibility is account/project-dependent. Gemini 3.8 Flash has low free request caps in some projects (e.g. 5 RPM / 20 RPD) and can return transient 503/timeouts. Gemini 3+ Search grounding is not free on the Free API tier. | Native Google provider. | **Conditional fallback only.** Ordinary generation only; never use Google Search grounding. Fall back on 403/429/503. |
| Cloudflare Workers AI | Workers Free includes 10,000 Neurons/day. Paid plans can meter usage above allowance and some models require paid billing. | OpenAI-compatible endpoint; requires Account ID and API token. | **Do not auto-wire** until the account billing mode is known. |
| SambaNova Cloud | Official rate-limit docs define a no-card Free Tier at 20 RPM, 20 RPD and 200,000 TPD per model. But the current official plans page says a payment method and credit purchase are required to run first requests. | OpenAI-compatible: `https://api.sambanova.ai/v1`. | **Unverified / do not wire yet.** Official signup and billing pages conflict; no account was created and no card will be added. |
| Cohere Trial API | Automatically issued trial key on signup; free, limited to 1,000 API calls/month, Chat endpoint 20 RPM/model. Trial keys are explicitly prohibited for production/commercial use. Card requirement is not stated in the docs. | Cohere Chat API. | **Evaluation only.** No purchase/credits; do not use for monetized content or production. |
| Together AI | No free trial; minimum $5 credit purchase required before API keys/inference. | OpenAI-compatible. | **Blacklist.** Requires paid credits. |
| NVIDIA NIM hosted APIs | New accounts may receive 5,000 trial credits; preview access is time-limited and evaluation-only. | NVIDIA API Catalog. | **Blacklist for this project.** Credit-based trial is not a permanent no-credit tier. |
| Parallel Search Free (OpenClaw web search) | Official `@openclaw/parallel-plugin@2026.12.18`; anonymous MCP endpoint, no account, API key or billing. Shared free tier is rate-limited; the provider requires no API key or billing account. It returns ranked, LLM-optimized excerpts. | OpenClaw provider `parallel-free` (its plugin uses the hosted Search MCP; generic MCP clients use `https://mcp.parallel.ai/mcp`) | **Primary explicit web search provider.** |
| DuckDuckGo (OpenClaw web search) | Official `@openclaw/duckduckgo-plugin@2026.12.17`, no API key/account/billing. Scrapes DuckDuckGo HTML rather than an official API; bot challenges and markup changes can break it. | OpenClaw provider `duckduckgo` | **Installed as manual fallback** if Parallel free is rate-limited. |
| Cerebras | $5 trial requires a verified payment method, expires after 30 days; no permanent free tier. | API available. | **Blacklist.** |
| Hugging Face Inference Providers | Free users receive no monthly inference credits; API calls require purchased credits or a paid subscription. | OpenAI-compatible provider routing. | **Blacklist inference API.** Use public ZeroGPU Spaces instead. |

### Runtime changes made

The Uppcoder runtime now discovers configured free providers in this order:

1. Gemini (when its key exists)
2. Groq
3. Vaaya
4. OpenRouter

It builds an OpenClaw fallback list from every configured provider and stores only environment-variable references in config. It does not create keys or turn on billing. The runtime tests include Vaaya + OpenRouter failover and verify that fake key strings never enter config.

Environment secrets supported:
- `GEMINI_API_KEY` or `GOOGLE_API_KEY`
- `GROQ_API_KEY`
- `VAAYA_API_KEY`
- `OPENROUTER_API_KEY`

Free provider model defaults are set in `openclaw/uppcoder-node/server.mjs`. Do not override model IDs with paid models.

## Free image and video generation

### Best current lead: Hugging Face ZeroGPU Spaces\n\n**Live test passed:** the public Space `akhaliq/qwen-image-21-turbo-studio` accepted an anonymous Gradio request and returned a 2048×2048 image in 23.8 seconds, with no API key, no paid credits, and no HF token. API: `https://akhaliq-qwen-image-21-turbo-studio.hf.space/gradio_api/call/square_1_1`; POST `{\"data\":[prompt]}`, then GET `/gradio_api/call/square_1_1/{event_id}` and parse the SSE `event: complete` payload. The output file URL is temporary. Live test output was `https://akhaliq-qwen-image-21-turbo-studio.hf.space/gradio_api/file=/tmp/gradio/qwen_09580a3447083823.png`.\n\nA reusable Node adapter has been added at `openclaw/uppcoder-node/free-media.mjs`, with tests in `free-media.test.mjs`. It enforces HTTPS and `.hf.space` hosts, has a bounded 180-second default timeout, and returns the temporary image URL. The main CI now runs these tests.

Official ZeroGPU docs state:
- Existing public ZeroGPU Spaces can be used free by all users.
- Unauthenticated shared-pool quota: 2 GPU minutes.
- Free-account quota: 5 GPU minutes per rolling 24 hours.
- Quota resets 24 hours after first GPU usage. PRO/Team/Enterprise can exceed quota using prepaid credits, but this project must not use those paid extensions.
- A free personal account in good standing (verified email and account older than 30 days) can host up to 2 ZeroGPU Spaces.
- Gradio Spaces expose queue-based API endpoints, so an agent can call them programmatically.
- Do not use PRO over-quota credits; the project must stop at the free quota.

Potential public Spaces to evaluate:
- FLUX.1 Schnell image generation: https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell
- Qwen Image 2.1: https://huggingface.co/spaces/Qwen/Qwen-Image-2.1
- Qwen Image 2.1 Turbo: https://huggingface.co/spaces/akhaliq/qwen-image-21-turbo-studio
- LTX Video 0.9.8 ZeroGPU: https://huggingface.co/spaces/DeepRat/LTX-Video-ZeroGPU-Optimized
- LTX 2.3 Turbo video + audio: https://huggingface.co/spaces/QuantizedHuman/LTX-2.3-turbo
- Wan 2.2 video: https://huggingface.co/spaces/wingsjiang/wan22-video-generation

Important limitations:
- A specific FLUX.1 Schnell Space's agent instructions require an HF token and warn that anonymous ZeroGPU calls may be quota-blocked. A free HF token is not currently available in the host secrets, so this route is researched but not connected.
- Public Spaces can pause, change API schemas, hit queues, or disappear. Pin the Space ID/revision, discover `/gradio_api/info` and `/config`, and use the queue API with bounded polling.
- Do not assume a public demo is a stable production API. Use only within the free quota; never buy over-quota GPU time.

**Live video test passed:** the public Space `deeprat/LTX-Video-ZeroGPU-Optimized` accepted an anonymous 2-second, 256×256 text-to-video request through `/gradio_api/call/text_to_video` and returned a playable MP4 file URL. The output container was verified as `video/mp4`, 5,505 bytes, 256×256, 1.9 seconds, 57 frames. No token or paid credits were used. The public Space uses LTX Video 0.9.8 13B Distilled. The exact output URL is `https://deeprat-ltx-video-zerogpu-optimized.hf.space/gradio_api/file=/tmp/gradio/4f7d991cd5707094a66cdf104b4dde7e657a1aabffa97848f44c99624541070d/output_97800.mp4`.\n\nA reusable `generateFreeSpaceVideo()` adapter and tests were added to `free-media.mjs` / `free-media.test.mjs`. It uses a 256px default, 2-second default, strict input bounds, HTTPS-only Space host validation, and a bounded timeout. The main CI tests the adapter.\n\n### Pollinations Classic image fallback

- The legacy image-only endpoint `https://image.pollinations.ai/prompt/{prompt}` remains live and free without account, key or payment. The official current Quick Start says one image per 45 seconds per IP, max area 768×768, served by the Sana model.
- Live request from this session returned HTTP 200 with `image/jpeg` and no authentication. This is now the image CLI's second provider if the Qwen ZeroGPU Space fails.
- Do not confuse it with the retired `text.pollinations.ai` endpoint or the new `gen.pollinations.ai` API. New API generation requires an API key and a positive Quest or paid balance; it is not part of the free-only pipeline.
- Adapter: `generatePollinationsClassicImage()` in `openclaw/uppcoder-node/free-media.mjs`; `saveFreeAsset()` permits only the exact `https://image.pollinations.ai` origin for this fallback.

### Local open-source pipeline

- ComfyUI: https://github.com/comfy-org/ComfyUI
- LTX-Video official code: https://github.com/Lightricks/LTX-Video
- OpenVideo Studio (local ComfyUI distribution): https://github.com/melayyoub/openvideo-studio
- Wan 2.2 free local workflow: https://github.com/RebelTortuga/comfyui-free-local-wan-video-quality

These are free software/model workflows, not free cloud compute. They need local GPU/VRAM, disk, and electricity. Keep them as a fallback for a future machine with suitable hardware; do not attempt to run a large video model on the 2 GB Uppcoder container.

### Free motion graphics (not generative video)

- Givemotion: https://github.com/givemotion/givemotion
- MIT-licensed, no account, no per-video fee, no npm dependencies; creates motion graphics, explainers, animated charts, UI demos and MP4s.
- It is not a text-to-video diffusion model. It is a strong no-credit editing/graphics engine to evaluate for the Content Factory.

### Free TTS / narration candidates\n\n| Source | Verified facts | Decision |\n|---|---|---|\n| Kokoro-Vietnamese-Lite | Apache-2.0, 9.2 MB int8 ONNX, two built-in Vietnamese voices, browser ONNX Runtime Web, reported 0.075× real-time factor on one CPU thread. Needs a no-dependency TypeScript frontend and SEA-G2P dictionary. | **Best low-cost Vietnamese TTS candidate** for browser-side generation; no API credits, tiny model, but not yet integrated/tested in this app. |\n| ZeroTTS | MIT, 202M params, 1.05 GB model repo, CPU streaming at about 0.5× realtime and ~70 ms first audio, Vietnamese-first. | Good standalone CPU service on a separate machine; too heavy to cohost with the Gateway in 2 GB without measuring memory. |\n| VieNeu-TTS v3 Turbo public ZeroGPU Space | Live Gradio API accepted the anonymous request, but the synthesis job returned `event: error / data: null` twice (once at minimum and once with default-style settings). | **Exclude until the maintainer fixes the inference path.** Do not retry blindly. |\n| Kokoro TTS Zero | Public ZeroGPU Space exists, but its current demo is English-focused; the base Kokoro model has 8 language families, not Vietnamese. | Use for English only, not Vietnamese narration. |\n\nLocal model references:\n- Kokoro-Vietnamese-Lite: https://huggingface.co/loanhviet/Kokoro-Vietnamese-Lite\n- ZeroTTS: https://huggingface.co/zeroweight-ai/ZeroTTS\n- VieNeu-TTS v3 Turbo: https://huggingface.co/spaces/Tuananh20015/VieNeu-TTS-v3-Turbo\n- Kokoro TTS Zero: https://huggingface.co/spaces/remsky/Kokoro-TTS-Zero\n\n### Credit-based media services

Creative Claw's account currently has 25 credits, but this project is not to spend them. The workspace's free first FLUX video has already been used; another 5-second FLUX 3.1 Fast render was quoted at 50 credits. Image, voice and music tools also charge credits. No generation was submitted. Video Box preview/editing time is free but the workspace has reached its 2-project limit; exports cost credits. Do not use paid media tools under this project's free-only rule.

## Free hosting and compute

| Service | Published free allowance | Fit |
|---|---|---|
| Uppcoder Spark (existing app) | 2 GB RAM, 2 GB disk, 1 CPU, 10 GB transfer/month, one app + database, no card, no expiry; nightly backups. | **Keep as primary host.** Existing app already provisioned. |
| GratisVPS | Advertises 2 vCPU, 2 GB RAM, 40 GB NVMe, $0 for 1 year, no card; terms say no uptime guarantee and data deletion at expiry. Trustpilot profile is 1.8/5 from 18 reviews, with 94% one-star and repeated reports of signup blocks/no VPS delivered. | **Blacklist / high risk.** Do not submit user data or credentials; negative fulfillment reputation outweighs the specs. |
| Simafri Free VPS | Official page: 0.5 vCPU, 512 MB RAM + 1 GB swap, 5 GB NVMe, no card/no expiry while website carries attribution, requires a domain and one free VPS per domain; waiting list. | Too small for agent runtime; possible static site or tiny webhook only. |
| Render Free | 750 instance hours/month; service sleeps after 15 minutes idle; local filesystem is ephemeral; free Postgres expires after 30 days. | **Blacklist for always-on agent/stateful runtime.** Good for disposable demos only. |
| Deno Deploy Free | 1M requests/month, 20 GiB egress, 10 active CPU hours/month; scales to zero and has memory-time limits. | Suitable for stateless webhook/API edge, not a persistent agent process. |\n| GitHub Codespaces Free | Personal Free accounts include 120 core-hours/month and 15 GB-month storage; no payment method required to start. A 2-core machine consumes 2 core-hours per clock hour. Idle timeout defaults to 30 minutes; after quota exhaustion and without a payment method, usage is blocked. | **Good interactive dev/build sandbox**, not a 24/7 server. Keep private content out of public repo and delete unused Codespaces to preserve quota. |\n| GitHub Actions public runners | Standard public-repo runners are free and unlimited; ubuntu-latest is 4 vCPU, 16 GB RAM, 14 GB SSD. | **Best no-cost batch compute** for builds, tests, Givemotion render and short jobs; ephemeral, not a persistent VPS. Because the repository is public, never place private content or secrets in public artifacts/logs. |\n| VPSFree.io | Live inventory shows the actual free renewable offer is 192 MB LXC, 3 GB disk, 100 GB bandwidth, $0/10 days, sponsor step required. The 2 GB KVM spec shown in the hero is a demo node, not the free plan. | **Blacklist for agent runtime.** 192 MB is far too small; sponsor renewals are not worth it. |\n| Wispbyte | Free 512 MB RAM / 1 GB disk, no card, 24/7 uptime; requires one login every 14 days; full CPU core for first 90 seconds; multi-language runtimes. | **Small-service candidate only**, not enough for OpenClaw. |\n| Deplexo | Free 128 MB RAM / 250 MB disk, 100 build minutes/month, always-on, no card. | **Blacklist for this runtime**; only useful for tiny static/API edge tasks. |\n| Getspace free VPS page | A landing page lists up to 32 GB RAM / 8 vCPU at 0€; its main VPS page lists the same plans as paid monthly (e.g. 8 GB = €32/month after discount, 32 GB = €128/month). The free claim is inconsistent with its actual pricing pages and the terms do not establish a no-cost VPS entitlement. | **Blacklist.** Treat as promotional/contradictory, do not register or enter details. |\n| KmerHosting | 256 MB RAM, 1 vCPU, 3 GB disk, 3 GB traffic; requires three social posts/screenshots and monthly renewal. | **Blacklist**; undersized and requires promotional posting. |
| Cloudflare Workers Free | 100,000 requests/day, 128 MB memory, 10 ms CPU/invocation. | Suitable for a small webhook/task ingress, not OpenClaw or a long-running worker. |
| Oracle Cloud Always Free | Compute can be free for life, but most signups require phone and credit-card verification; capacity may be unavailable. | Do not rely on it under the no-card constraint. |

## Agent runtime alternatives to OpenClaw

GitHub metadata and source manifests were checked, not just project marketing claims.

| Project | Evidence | Strength | Risk / status |
|---|---|---|---|
| RsClaw | https://github.com/rsclaw-ai/rsclaw · Apache-2.0/MIT · 209 stars, 29 forks · last push 2026-11-28 · Rust 1.91+ · many crates · README claims ~28 MB idle RAM and one-click OpenClaw migration. | Closest functional replacement: persistent memory, 15 providers, multiple channels, MCP, A2A, migration path. | **Best alternative to test next**, but complex workspace and 110 open issues; no build/deploy test yet. |
| LightClaw | https://github.com/enzofrasca/lightclaw · 229 stars, 33 forks · Rust · single binary; README says ~15 MB total. | Very small and supports tools, memory, Telegram/Discord and OpenClaw-style skills. | Last push 2026-02-18; GitHub API did not report a license despite README MIT badge. Do not deploy until license and activity are clarified. |
| RustedClaw | https://github.com/Nitin-100/rustedclaw · MIT · 14 stars, 3 forks · last push 2026-03-01. | Tiny binary and built-in local inference; could avoid API cost if the hardware can run a small model. | Low adoption and stale; benchmark claims not yet independently reproduced. |
| Ryvos | https://github.com/Ryvos/ryvos · MIT · 9 stars, 1 fork · last push 2026-07-25. | Single Rust binary, native MCP, DAG workflows, security features, multiple providers. | Very small community and older last push; not preferred over RsClaw. |

**Decision:** Keep OpenClaw for now because its actual Gateway and health checks pass in CI. If live Uppcoder deployment fails, test RsClaw as the first replacement in a separate branch and preserve the OpenClaw branch until the replacement passes end-to-end tests. Do not replace a working runtime solely because a smaller README number looks attractive.

## Sources

- Groq rate limits: https://console.groq.com/docs/rate-limits
- OpenRouter free models and limits: https://openrouter.ai/collections/free-models
- Vaaya free LLM API and conditions: https://vaaya.ai/free-llm-api
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Hugging Face ZeroGPU quota: https://huggingface.co/docs/hub/spaces-zerogpu
- Hugging Face Spaces API: https://huggingface.co/docs/hub/spaces-api-endpoints
- Hugging Face Inference Providers pricing: https://huggingface.co/docs/inference-providers/pricing
- Render free services: https://render.com/docs/free
- Deno Deploy pricing: https://deno.com/deploy/pricing
- Oracle Always Free: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Uppcoder Spark: https://portal.uppcoder.com/pricing
- LTX-Video: https://github.com/Lightricks/LTX-Video


## Anonymous AI Horde live test (2026-12-23)

- API reachable: `GET https://aihorde.net/api/v2/status/models?type=image` returned HTTP 200 and live volunteer-worker inventory. Examples online at query time: Deliberate (3 workers), AlbedoBase XL (4), Juggernaut XL (4), ICBINP (2), Anima-Turbo (2), Z-Image-Turbo (3).
- Anonymous generation key `0000000000` accepted for a small 512x512, 20-step request using Deliberate. Job queued successfully: `40892bfa-74d6-46f3-9941-25fe36ce63f5`.
- A larger 768x768 request was rejected with HTTP 403 `KudosUpfront` and a required 12.28 kudos. No kudos were bought or spent.
- At the last check, the accepted 512x512 job was still queued: queue position 1088, ETA ~1173 seconds, 3 eligible workers, no fault. The free API works but queue time is unpredictable. It is a valid no-credit backup, not a dependable synchronous service.
- API docs/schema: https://aihorde.net/api/swagger.json
- Model status: https://aihorde.net/api/v2/status/models?type=image
- Anonymous API docs: https://aihorde.net/api/


### Verified endpoint corrections

- Vaaya's current page confirms the base endpoint `https://vaaya.ai/api/llm/v1`, model alias `vaaya/free`, and 200,000 tokens/day + 30 RPM. Explicit model IDs are also listed. Eligibility is 90-day GitHub account age for one key per account; no card. Source: https://vaaya.ai/free-llm-api
- Groq's current official rate-limit table confirms GPT-OSS 120B Free limits are 10 RPM, 100 RPD, 8K TPM, 200K TPD, not 1,000 RPD. Source: https://console.groq.com/docs/rate-limits
- OpenRouter's current model catalog lists free models with zero prompt/completion price and recommends the dynamic `openrouter/free` router. Static free model availability changes; `openrouter/free` is safer than pinning a single model id. Source: https://openrouter.ai/collections/free-models
- Hugging Face docs confirm public Spaces are API-callable from HTTP/JS/Python, and the OpenAPI schema is exposed at `/gradio_api/openapi.json`. Public Spaces may still require authentication or rate limits; inspect each Space's schema and queue.


## Additional VPS verification (2026-12-23)

- GratisVPS official homepage and terms now explicitly confirm no card/PayPal/phone, 2 vCPU, 2 GB RAM, 40 GB NVMe, 5 TB/month, $0 for one year, then automatic deletion of server and data. Good temporary evaluation VPS if the user chooses it; no deployment or account created.
- Simafri official page confirms 0.5 vCPU, 512 MB RAM + 1 GB swap, 5 GB NVMe, root/Docker, requires an owned domain and attribution, waiting list. Not suitable for OpenClaw.
- Getspace free landing page conflicts with its main VPS pricing page: the same 8 GB/4 vCPU tier is listed at €32/month and 32 GB/8 vCPU at €128/month, despite 0€ on the free landing page. Marked blacklist pending proof of a legitimate no-card entitlement.
- VPSFree.io advertises 2 vCPU/2 GB/40 GB without card, but its page could not be independently opened and operator/terms could not be validated. Marked unverified, do not use yet.


## Confirmed no-credit image generation integration

- Live no-auth test passed against the Qwen Image 2.1 Turbo public Space on Hugging Face ZeroGPU.
- The request returned a 2048×2048 image and reported 8 steps, CFG 1.0, KV cache on, 23.8 seconds.
- No Hugging Face API token was needed. No Creative Claw credits or AI Horde kudos were spent.
- Adapter added to the OpenClaw working branch:
  - `openclaw/uppcoder-node/free-media.mjs`
  - `openclaw/uppcoder-node/free-media.test.mjs`
- The helper is deliberately limited to public HTTPS `.hf.space` hosts, handles Gradio's SSE completion format, uses a bounded timeout, and reports provider quota/errors. Its returned file URL is temporary and must be copied to persistent storage promptly by the caller.
- The CI workflow now runs both server and free-media tests.


## Confirmed no-credit video generation integration

- Live anonymous text-to-video test passed on `deeprat/LTX-Video-ZeroGPU-Optimized`.
- Generated a 256×256, 1.9-second MP4 (57 frames) with LTX Video 0.9.8 13B Distilled; output size 5,505 bytes, HTTP video/mp4.
- No HF token, account token, paid GPU credits, Creative Claw credits, or external payment was used.
- The MP4 URL is temporary and must be copied into persistent storage when used in production.
- Reusable adapter: `generateFreeSpaceVideo()` in `openclaw/uppcoder-node/free-media.mjs`; automated tests cover parameter ordering, bounds, result parsing, and quota errors.
- Other public spaces checked in the same sweep: LTX 2.3 Turbo and Wan 2.2 were paused (HTTP 503), so they are excluded from the active list for now.


## TTS live verification (2026-12-23)

- VieNeu-TTS v3 Turbo Space was reachable and exposed the expected Gradio API. Two anonymous synthesis jobs were accepted by the queue but both completed with `event: error / data: null`; no audio was returned. Blacklisted pending maintainer fix; no repeat retries.
- Kokoro-Vietnamese-Lite is a stronger local candidate: Apache-2.0, 9.2 MB int8 ONNX, 2 voices, browser ONNX Runtime Web, reported RTF 0.075 on one CPU thread. It needs the matching no-dependency TypeScript frontend and SEA-G2P dictionary. Not yet integrated.
- ZeroTTS is MIT and Vietnamese-first with 202M parameters, CPU streaming around 0.5× real-time and low first-audio latency. The 1.05 GB model repo is too heavy to add alongside the 2 GB OpenClaw host without measuring memory.
- Kokoro TTS Zero public demo is English-focused, so not selected for Vietnamese voice-over.


## Additional hosting verification (2026-12-23)

- VPSFree.io's live inventory clarified the earlier misleading headline: the actual free renewable plan is 192 MB LXC for 10 days, with a sponsor step. The 2 GB KVM example is a demo node, not the free tier. Blacklisted for this project.
- Wispbyte: 512 MB RAM / 1 GB disk, no card, 24/7, but login required every 14 days. Suitable only for a small bot or sidecar, not OpenClaw.
- Deplexo: 128 MB RAM / 250 MB disk, always-on and no card. Too small for this agent.
- KmerHosting: 256 MB RAM / 3 GB disk / 3 GB monthly traffic; requires three promotional social posts and monthly renewal. Blacklisted.
- GratisVPS was initially a 2 GB no-card candidate, but the later reputation check found a 1.8/5 Trustpilot score (18 reviews, 94% one-star) and repeated reports of signup blocks/no server delivered. It is now blacklisted despite the advertised specs.


### Official ZeroGPU quota cross-check

Hugging Face's current docs confirm that existing public ZeroGPU Spaces are free to use; unauthenticated access has a 2-minute daily shared quota and free accounts have 5 GPU minutes/day. The free quota resets 24 hours after first GPU usage. Public Gradio Spaces can be called through the documented two-step REST/SSE queue API. No token was used in our image/video tests, so no paid account quota or prepaid credits were consumed.
Sources:
- https://huggingface.co/docs/hub/en/spaces-zerogpu
- https://huggingface.co/docs/hub/en/spaces-api-endpoints


### GratisVPS trust / fulfillment check

- Trustpilot currently shows 1.8/5 from 18 reviews, with 94% one-star; several recent reviews report email verification followed by blocks, no server provisioning, or redirection to paid offers. Reviews are user-generated and not proof of fraud, but the pattern is too risky for this project.
- Its own Terms state the free tier has no uptime guarantee or support commitment and that data is automatically deleted at expiry.
- Decision changed from candidate to **blacklist / do not register**. Do not submit user email, secrets, or project data there.
Sources: https://www.trustpilot.com/review/gratisvps.net ; https://gratisvps.net/terms.html


## GitHub compute alternatives (2026-12-23)

- GitHub Codespaces Free: personal Free accounts get 120 core-hours/month and 15 GB-month storage, no payment method required to start. A 2-core machine uses 2 core-hours per wall-clock hour; default idle stop is 30 minutes. If there is no valid payment method, usage is blocked at quota rather than billed. This is a good interactive development sandbox, not always-on hosting.
- GitHub Actions: standard runners on public repositories are free and unlimited. Current ubuntu-latest runner is 4 vCPU, 16 GB RAM and 14 GB SSD. This is a strong free batch-compute environment for builds, tests and media renders. It is ephemeral and not a persistent VPS.
- Added a Givemotion CI render job to test deterministic 5-second vertical MP4 output on a public standard runner, without media credits. The first real render passed: npm install, Chromium setup, composition check, MP4 render and ffprobe verification all succeeded. The MP4 is discarded by the ephemeral runner; no artifact is uploaded.
- Security: because the repository is public, never put private user content, tokens, or secrets in workflow logs or uploaded artifacts.
Sources:
- https://docs.github.com/en/billing/concepts/product-billing/github-codespaces
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- https://docs.github.com/en/actions/concepts/billing-and-usage


## Search grounding / no-billing safeguard

- OpenClaw's Google plugin also exposes Gemini Google Search grounding. Google's current developer guidance says Gemini 3+ grounding through the Gemini API is not available on the Free tier; API-key grounding can incur per-query charges. Merely having a free Gemini model key does not make grounding free.
- The runtime now pins `tools.web.search.provider = "parallel-free"`, installs the official `@openclaw/parallel-plugin@2026.12.18`, and keeps `@openclaw/duckduckgo-plugin@2026.12.17` installed as a manual fallback. It does not configure Gemini webSearch.
- Parallel's anonymous free MCP is rate-limited; after the limit it returns throttling and nothing is billed. Search queries and requested URLs are sent to Parallel, so do not include secrets or private user data.
- DuckDuckGo is the backup, but it scrapes HTML and can be blocked by bot challenges or markup changes. Do not silently switch to Gemini grounding or a paid search API.
- Google confirms Gemini API Free Tier eligibility is account/project dependent; not all projects qualify. Gemini 3.8 Flash can have very low free request limits and intermittent 503/timeout issues. It remains a conditional model fallback, not a guaranteed free primary.
Sources:
- https://docs.openclaw.ai/providers/google
- https://docs.openclaw.ai/tools/gemini-search
- https://docs.openclaw.ai/tools/duckduckgo-search
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/rate-limits


### Parallel Search Free live documentation check

- Official Parallel MCP docs state that the anonymous `https://mcp.parallel.ai/mcp` endpoint requires no account, API key, or login. The OpenClaw `parallel-free` provider uses Parallel's hosted Search MCP endpoint and must be selected explicitly. The free service is rate-limited; because no key or billing account is configured, this runtime cannot incur paid Parallel usage.
- OpenClaw's official `@openclaw/parallel-plugin@2026.12.18` exposes `parallel-free` as a keyless search provider.
- Runtime config now selects `parallel-free` explicitly and keeps DuckDuckGo installed as a manual fallback. No authenticated Parallel connection or API key is configured.
- Queries and requested URLs are processed by Parallel's hosted service; avoid sending private content or secrets.
Sources:
- https://docs.openclaw.ai/tools/parallel-search
- https://parallel.ai/mcp
- https://github.com/parallel-web/search-mcp


### AI Horde / higher-resolution LTX follow-up

- AI Horde's anonymous 512×512 request was accepted but queued for a long time (position 1,088, later 86); the job eventually disappeared and the status endpoint returned `RequestNotFound`. The larger 768×768 request required 12.28 kudos and was rejected; no kudos were purchased. **Blacklist for production use** due unpredictable queue and expired jobs.
- A second LTX request at 512×512 with texture enhancement failed without a usable MP4. Only the 256×256, 1.9-second sample is confirmed. Treat the free public LTX Space as best-effort low-resolution draft generation, not reliable high-resolution production.


## Pollinations no-key image fallback verification

- Verified the Classic image route with an actual anonymous GET. It returned HTTP 200, `image/jpeg`, with no account/key; official docs state one image per 45 seconds per IP and max 768×768.
- Added `generatePollinationsClassicImage()` and same-origin safe saving to the free media adapter. The CLI now tries Qwen ZeroGPU first, then Pollinations Classic once if Qwen fails. It never falls back to a paid API.
- Pollinations' current `gen.pollinations.ai` API is not considered free without a key and positive Quest/paid balance. The legacy text endpoint is retired; no keyless LLM/TTS integration is claimed.
Sources:
- https://github.com/pollinations/pollinations/blob/main/gen.pollinations.ai/src/docs/quick-start.md
- https://github.com/pollinations/pollinations/blob/main/enter.pollinations.ai/POLLEN_FAQ.md
- https://github.com/pollinations/pollinations/blob/main/gen.pollinations.ai/src/docs/models.md


### Additional LLM provider billing checks

- SambaNova official rate-limit documentation describes a no-payment-method Free Tier (20 RPM, 20 RPD, 200,000 TPD per model), but its current official Plans page says users must add a payment method and purchase credits before first inference. This contradiction makes it unsuitable to wire into an unattended free-only agent until the provider clarifies new-account access. No account was created and no card will be added.
- Together AI officially ended its free trial and requires at least $5 in prepaid credits before inference/API keys. Blacklisted.
- NVIDIA-hosted NIM preview APIs offer trial credits (up to 5,000 on new accounts) and are restricted to evaluation, not a permanent no-credit allowance. Blacklisted under the project's no-credit rule.
Sources:
- https://docs.sambanova.ai/docs/en/models/rate-limits
- https://cloud.sambanova.ai/plans
- https://support.together.ai/articles/1862638756-changes-to-free-tier-and-billing-july-2025
- https://developer.nvidia.com/nim


## Local no-API-key LLM candidate

- `Qwen/Qwen3-0.6B` supports 100+ languages/dialects and has a 32K native context. The official `ggml-org/Qwen3-0.6B-GGUF` Q4_0 GGUF is 428,970,080 bytes (about 0.429 GB), a reasonable size for a small CPU-only service. The source model is Apache-2.0.
- Proposed host: `llama.cpp` server with context capped at 2K and one CPU thread. This is a small model for routing, summarization, simple extraction and short drafts; not a replacement for a large reasoning model.
- Added a CI feasibility job that downloads the GGUF and runs llama.cpp under a 1.2 GB RAM / 1 CPU cgroup. The remaining ~800 MB of the 2 GB host is reserved for the Gateway. It must return a real completion before the option is approved.
- If the test passes, consider it an optional local fallback that requires no API key, no credits and no external inference calls. If it fails or is too slow, keep it as a rejected candidate and do not load it on Uppcoder.
Sources:
- https://huggingface.co/Qwen/Qwen3-0.6B
- https://huggingface.co/ggml-org/Qwen3-0.6B-GGUF
- https://github.com/ggml-org/llama.cpp/blob/master/docs/docker.md


### Local model download correction

- The first CI attempt used a third-party GGUF repository path that did not exist (HTTP 404). The correct public official repository is `ggml-org/Qwen3-0.6B-GGUF`, file `Qwen3-0.6B-Q4_0.gguf`, pinned to revision `afe8ad3577aa22500b3cd1c880f153b3b0e1cae8`, 428,970,080 bytes, SHA-256 `da2572f16c06133561ce56accaa822216f2391ef4d37fba427801cd6736417d4`.
- The OpenClaw core package is now pinned to 2026.12.18 because the official Parallel plugin 2026.12.18 declares peer requirement `openclaw >=2026.12.18`. This is a patch-level alignment, not a change to main.


### Givemotion render verification

- First real CI render succeeded on a public GitHub runner: installed Givemotion 0.1.9, installed its rendering browser, validated the HTML/CSS composition, rendered a five-second vertical MP4, and verified the MP4 with ffprobe.
- No paid generation credits, external media API, or private assets were used. This is deterministic motion graphics, not text-to-video diffusion.
- The workflow verifies the output and then discards it on the ephemeral runner. No video artifact is published or uploaded.


### Microsoft Edge TTS WebSocket (Vietnamese voice candidate)

- Open-source `edge-tts` 7.3.1 can call Microsoft Edge's online neural TTS service without an API key or Azure account. Vietnamese voices include `vi-VN-HoaiMyNeural` and `vi-VN-NamMinhNeural`.
- This is an unofficial client for the Edge Read Aloud WebSocket, not a supported public Azure Speech API. The endpoint can change or throttle; there is no guaranteed SLA or published quota. Do not claim unlimited usage.
- Added a one-sentence CI test to verify the voice and produce an MP3 on a public runner without API keys or credits. It does not upload the audio.
- **Draft/testing candidate only** until the Microsoft service terms and commercial-use rights are checked for the intended publishing use. Do not use for monetized/commercial output based only on the wrapper's "free" claim.
Sources:
- https://github.com/rany2/edge-tts
- https://github.com/trucuit/edge-tts-vietnamese


### Parallel endpoint clarification

- Generic MCP clients connect to `https://mcp.parallel.ai/mcp` (Streamable HTTP, no auth).
- OpenClaw's `parallel-free` plugin provider uses the hosted Search MCP endpoint internally; the application only configures `tools.web.search.provider = "parallel-free"`. No direct MCP URL is required in the Gateway config.
- The paid `parallel` provider is separate and requires `PARALLEL_API_KEY`; no such key is configured.


### Cohere trial API

- Cohere issues a free trial key on signup. Official docs limit trial keys to 1,000 API calls/month; Chat endpoints are limited to 20 requests/minute per model.
- Cohere explicitly prohibits trial-key use for production or commercial purposes. It is suitable only for internal evaluation/prototyping, not the public Content Factory pipeline.
- The official docs do not clearly state whether a payment card is required at signup; no account was created.
Sources:
- https://docs.cohere.com/docs/rate-limits
- https://cohere.com/pricing

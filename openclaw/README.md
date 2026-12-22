# OpenClaw + VMOS + Content Factory (Free-tier foundation)

This folder is a **documentation/configuration foundation only**. It does not change the running VMOS Bridge service and does not deploy OpenClaw.

## Existing infrastructure

- Railway project: Cloud Browser Bridge
- Existing live service: `vmos-bridge`
- Existing public endpoint: `https://vmos-bridge-production.up.railway.app`
- Existing MCP endpoint: `https://vmos-bridge-production.up.railway.app/mcp`
- Existing health endpoint: `https://vmos-bridge-production.up.railway.app/health`
- GitHub repository: `chickken1010-bit/vmos-mcp-bridge`

The bridge already exposes MCP tools for listing VMOS devices, screenshots, click, swipe and text input. Do not duplicate this service.

## Free-tier architecture

1. ChatGPT is the planning/review interface.
2. OpenClaw is the execution agent, hosted only when a host with enough memory is available.
3. Railway Free remains reserved for the existing lightweight VMOS bridge. Do not deploy an OpenClaw Gateway into the 512 MB bridge service.
4. OpenClaw connects to the existing bridge using remote Streamable HTTP MCP.
5. Content creation uses local/open-source tools where practical (FFmpeg, scripts, templates). External generation APIs are optional and must be treated as potentially paid.
6. Persistent project files belong in a Git repository or user-controlled storage. Do not assume Railway's ephemeral filesystem is durable.

## Connect OpenClaw to the existing VMOS bridge

In OpenClaw Control UI:

1. Open **Settings → MCP → Add server**.
2. Name: `vmos`
3. Transport: **Streamable HTTP**
4. URL: `https://vmos-bridge-production.up.railway.app/mcp`
5. Add HTTP header `Authorization: Bearer <BRIDGE_TOKEN>` using the UI's secret/config editor. Never commit the token or paste it into a public issue.
6. Save, then run `openclaw mcp doctor vmos --probe` on the OpenClaw host.
7. Confirm the tools `vmos_list_devices`, `vmos_screenshot`, `vmos_click`, `vmos_swipe`, and `vmos_input_text` are visible.

The token is the existing Railway service variable `BRIDGE_TOKEN`. It is intentionally not copied into this repository. If the MCP probe fails, inspect the bridge health endpoint and Railway logs; do not weaken authentication.

CLI registration (then add the Authorization header securely in the OpenClaw config editor):

```bash
openclaw mcp add vmos \
  --url https://vmos-bridge-production.up.railway.app/mcp \
  --transport streamable-http
openclaw mcp doctor vmos --probe
```

## Important limits

- Railway Free's 512 MB RAM per service is not a suitable target for a full OpenClaw Gateway. Keep the existing service untouched.
- A ChatGPT conversation does not automatically become an OpenClaw API client. A separate authenticated connector/bridge is required for ChatGPT → OpenClaw task handoff.
- API keys for model providers, image/video generators, voice, and social publishing can incur separate charges.
- Do not automate CapCut UI or social posting unless the platform permits the method and the account owner has authorized it.
- Require human approval before public publishing, purchases, paid API calls, deleting files, or sending messages.
- VMOS click/swipe payloads and device coordinates must be validated against the actual device/API response before unattended use.

## Current status

- [x] Existing VMOS bridge discovered and verified online.
- [x] Existing MCP endpoint and tool names inspected in source.
- [x] OpenClaw remote MCP connection recipe documented.
- [x] Separate feature branch created so the production branch is untouched.
- [x] Zero-dependency job validator and strict $0/draft-only job contract added.
- [x] Sample job validated locally with Node.js 22.
- [x] GitHub Actions check added for future branch pushes/PRs (no run was returned for the latest commit yet).
- [ ] OpenClaw Gateway host provisioned (blocked by the no-cost / 512 MB RAM constraint on current Railway Free).
- [ ] MCP authentication configured on an actual OpenClaw host and probe passed.
- [ ] Content factory execution tools connected and tested.
- [ ] ChatGPT ↔ OpenClaw task handoff implemented and authenticated.

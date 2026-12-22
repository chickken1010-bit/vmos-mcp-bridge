import http from "node:http";
import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const PORT = Number(process.env.PORT || 8080);
const AK = process.env.VMOS_AK;
const SK = process.env.VMOS_SK;
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN;
const BASE = "https://api.vmoscloud.com";

const routes = {
  devices: { method: "POST", path: "/vcpcloud/api/padApi/userPadList" },
  screenshot: { method: "POST", path: "/vcpcloud/api/padApi/screenshot" },
  screenshotInfo: { method: "POST", path: "/vcpcloud/api/padApi/screenshotInfo" },
  click: { method: "POST", path: "/vcpcloud/api/padApi/simulateClick" },
  swipe: { method: "POST", path: "/vcpcloud/api/padApi/simulateSwipe" },
  inputText: { method: "POST", path: "/vcpcloud/api/padApi/inputText" }
};

function sign(ts, path, body) {
  return crypto.createHash("sha256").update(SK + ts + path + body, "utf8").digest("hex");
}
function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1024 * 1024) throw new Error("Request body too large");
  }
  return raw;
}
async function callVmos(operation, payload = {}) {
  if (!AK || !SK) throw new Error("VMOS credentials are not configured");
  const route = routes[operation];
  if (!route) throw new Error("Unsupported VMOS operation");
  const body = JSON.stringify(payload ?? {});
  const ts = String(Math.floor(Date.now() / 1000));
  const response = await fetch(BASE + route.path, {
    method: route.method,
    headers: {
      "X-Access-Key": AK,
      "X-Timestamp": ts,
      "X-Sign": sign(ts, route.path, body),
      "Content-Type": "application/json",
      "Accept-Language": "en"
    },
    body
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!response.ok) throw new Error("VMOS HTTP " + response.status + ": " + text.slice(0, 1200));
  if (data?.code && Number(data.code) !== 200) throw new Error("VMOS error " + data.code + ": " + (data.msg || text.slice(0, 800)));
  return data;
}
function createMcpServer() {
  const mcp = new McpServer({ name: "vmos-cloud-phone", version: "1.0.0" });
  mcp.tool("vmos_list_devices", "List cloud phones available to the configured VMOS account.", {}, async () => {
    const data = await callVmos("devices", {});
    return { content: [{ type: "text", text: JSON.stringify(data) }] };
  });
  mcp.tool("vmos_screenshot", "Capture a cloud phone screenshot. Supply its VMOS padCode, for example APP... .", {
    padCode: z.string().min(1),
    rotation: z.number().optional(),
    definition: z.number().optional()
  }, async ({ padCode, rotation = 0, definition = 70 }) => {
    const data = await callVmos("screenshot", { padCodes: [padCode], rotation, broadcast: false, definition });
    const item = Array.isArray(data.data) ? data.data[0] : data.data;
    const url = item?.accessUrl || item?.screenshotLink;
    if (!url) return { content: [{ type: "text", text: JSON.stringify(data) }] };
    const imageResponse = await fetch(url);
    if (!imageResponse.ok) throw new Error("Screenshot download failed: HTTP " + imageResponse.status);
    const mime = imageResponse.headers.get("content-type") || "image/jpeg";
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    return { content: [
      { type: "image", data: bytes.toString("base64"), mimeType: mime },
      { type: "text", text: "Screenshot captured for " + padCode }
    ] };
  });
  mcp.tool("vmos_click", "Send a click/tap action to a cloud phone. Pass the JSON payload required by the VMOS simulateClick API.", {
    payload: z.record(z.any())
  }, async ({ payload }) => {
    const data = await callVmos("click", payload);
    return { content: [{ type: "text", text: JSON.stringify(data) }] };
  });
  mcp.tool("vmos_swipe", "Send a swipe action to a cloud phone. Pass the JSON payload required by the VMOS simulateSwipe API.", {
    payload: z.record(z.any())
  }, async ({ payload }) => {
    const data = await callVmos("swipe", payload);
    return { content: [{ type: "text", text: JSON.stringify(data) }] };
  });
  mcp.tool("vmos_input_text", "Type text into the focused field on a cloud phone. Pass the JSON payload required by the VMOS inputText API.", {
    payload: z.record(z.any())
  }, async ({ payload }) => {
    const data = await callVmos("inputText", payload);
    return { content: [{ type: "text", text: JSON.stringify(data) }] };
  });
  return mcp;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/health") {
      return send(res, 200, { ok: true, service: "vmos-mcp-bridge", mcp: "/mcp" });
    }
    if (url.pathname === "/mcp" && req.method === "POST") {
      if (!BRIDGE_TOKEN || !AK || !SK) return send(res, 503, { error: "Server secrets are not configured" });
      const supplied = (req.headers.authorization || "").replace(/^Bearer /, "");
      const a = Buffer.from(supplied), b = Buffer.from(BRIDGE_TOKEN);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return send(res, 401, { error: "Unauthorized" });
      const raw = await readBody(req);
      let body;
      try { body = JSON.parse(raw); } catch { return send(res, 400, { error: "MCP body must be valid JSON" }); }
      const mcp = createMcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
      return;
    }
    if (!BRIDGE_TOKEN || !AK || !SK) return send(res, 503, { error: "Server secrets are not configured" });
    const supplied = (req.headers.authorization || "").replace(/^Bearer /, "");
    const a = Buffer.from(supplied), b = Buffer.from(BRIDGE_TOKEN);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return send(res, 401, { error: "Unauthorized" });
    const key = url.pathname.replace(/^\//, "");
    if (!routes[key] || req.method !== "POST") return send(res, 404, { error: "Unknown operation" });
    const raw = await readBody(req);
    let payload = {};
    if (raw) { try { payload = JSON.parse(raw); } catch { return send(res, 400, { error: "Body must be valid JSON" }); } }
    const data = await callVmos(key, payload);
    return send(res, 200, data);
  } catch (err) {
    if (!res.headersSent) send(res, 500, { error: "Bridge request failed", detail: err.message });
    else res.end();
  }
});
server.listen(PORT, "0.0.0.0", () => console.log("VMOS MCP bridge listening on " + PORT));

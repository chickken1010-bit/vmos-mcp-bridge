import http from "node:http";
import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const PORT = Number(process.env.PORT || 8080);
const AK = process.env.VMOS_AK;
const SK = process.env.VMOS_SK;
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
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

async function askGemini(task, imageBytes, mimeType, history = []) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
  const prompt = [
    "You are controlling an Android cloud phone. Inspect the screenshot and decide exactly one next action.",
    "Return ONLY valid JSON: {done:boolean, message:string, action:null|{type:'tap',x:number,y:number}|{type:'swipe',startX:number,startY:number,endX:number,endY:number,durationMs?:number}|{type:'text',text:string}}.",
    "Coordinates are pixels in the supplied screenshot. If the goal is complete, set done=true and action=null.",
    "Do not perform purchases, payments, account deletion, sending messages, or other irreversible/external actions without explicit user confirmation. If such action is needed, set done=true and explain.",
    "User goal: " + task,
    "Recent actions: " + JSON.stringify(history.slice(-6))
  ].join("\\n");
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(GEMINI_API_KEY), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: imageBytes.toString("base64") } }
    ] }], generationConfig: { responseMimeType: "application/json", temperature: 0.2 } })
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Gemini API HTTP " + response.status + ": " + raw.slice(0, 700));
  const result = JSON.parse(raw);
  const textPart = result.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
  return JSON.parse(textPart.replace(/^\`\`\`json\\s*/i, "").replace(/\`\`\`$/, "").trim());
}
async function captureImage(padCode) {
  const data = await callVmos("screenshot", { padCodes: [padCode], rotation: 0, broadcast: false, definition: 70 });
  const item = Array.isArray(data.data) ? data.data[0] : data.data;
  const imageUrl = item?.accessUrl || item?.screenshotLink;
  if (!imageUrl) throw new Error("VMOS screenshot response did not include an image URL");
  const r = await fetch(imageUrl);
  if (!r.ok) throw new Error("Screenshot download failed: HTTP " + r.status);
  return { bytes: Buffer.from(await r.arrayBuffer()), mime: r.headers.get("content-type") || "image/jpeg" };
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
    if (req.method === "GET" && url.pathname === "/control") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(`<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VMOS Remote</title>
<style>body{font:16px system-ui;background:#10151d;color:#eef2f7;margin:0;padding:18px}main{max-width:620px;margin:auto}input,textarea,button{font:inherit;border-radius:10px;padding:12px;border:1px solid #39485a;background:#1b2634;color:white;width:100%;box-sizing:border-box;margin:6px 0}button{background:#2563eb;border:0;font-weight:600}img{width:100%;max-height:70vh;object-fit:contain;background:#080b10;border-radius:12px;margin-top:10px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.hint{color:#aab7c7;font-size:13px}pre{white-space:pre-wrap;word-break:break-word;background:#080b10;padding:10px;border-radius:10px}</style>
<main><h2>VMOS Remote</h2><p class="hint">Token chỉ lưu trong bộ nhớ trang hiện tại, không lưu vào thiết bị.</p>
<label>Bridge token</label><input id="token" type="password" placeholder="Dán BRIDGE_TOKEN từ Railway">
<label>Device code</label><input id="device" value="APP67O84I4GOFBOX">
<div class="grid"><button onclick="devices()">Danh sách máy</button><button onclick="shot()">Chụp màn hình</button></div>
<img id="screen" alt="Ảnh màn hình VMOS sẽ hiện ở đây">
<h3>Gemini điều khiển</h3><p class="hint">Nhập mục tiêu cần làm. Nút Phân tích chỉ đọc màn hình, không chạm vào máy. Nút Chạy sẽ cho Gemini thao tác tối đa số bước đã chọn. Không giao dịch, thanh toán, gửi tin nhắn hoặc xóa dữ liệu.</p>
<textarea id="task" rows="3" placeholder="Ví dụ: Mở phần cài đặt và cho tôi biết phiên bản Android."></textarea>
<label>Số bước tối đa</label><select id="maxSteps" style="width:100%;padding:12px;background:#1b2634;color:white;border-radius:10px"><option value="1">1 bước</option><option value="3">3 bước</option><option value="5" selected>5 bước</option><option value="8">8 bước</option></select>
<div class="grid"><button onclick="runAgent(true)">Phân tích màn hình</button><button onclick="runAgent(false)">Chạy Gemini</button></div>
<h3>Lệnh VMOS</h3><p class="hint">Nhập JSON đúng theo tài liệu VMOS API. Chưa tự điền tham số chạm/vuốt vì cần đúng schema của tài khoản/API.</p>
<select id="op" onchange="template()" style="width:100%;padding:12px;background:#1b2634;color:white;border-radius:10px"><option value="click">simulateClick</option><option value="swipe">simulateSwipe</option><option value="inputText">inputText</option></select>
<textarea id="payload" rows="5">{"padCodes":["APP67O84I4GOFBOX"],"x":360,"y":640,"width":720,"height":1280}</textarea>
<button onclick="sendCmd()">Gửi lệnh</button><pre id="out">Sẵn sàng.</pre></main>
<script>
const $=id=>document.getElementById(id);
async function api(path,body={}){const t=$('token').value.trim();if(!t)throw Error('Nhập Bridge token trước');const r=await fetch('/'+path,{method:'POST',headers:{'Authorization':'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j));return j}
async function devices(){try{$('out').textContent=JSON.stringify(await api('devices',{}),null,2)}catch(e){$('out').textContent=e.message}}
async function shot(){$('out').textContent='Đang yêu cầu chụp màn hình...';try{const j=await api('screenshot',{padCodes:[$('device').value.trim()],rotation:0,broadcast:false,definition:70});$('out').textContent=JSON.stringify(j,null,2);const x=Array.isArray(j.data)?j.data[0]:j.data;const u=x?.accessUrl||x?.screenshotLink;if(u)$('screen').src=u+'#'+Date.now();else $('out').textContent+='\\nKhông thấy accessUrl trong phản hồi.'}catch(e){$('out').textContent=e.message}}
async function runAgent(dryRun){const task=$('task').value.trim();if(!task){$('out').textContent='Nhập nhiệm vụ cho Gemini trước.';return} $('out').textContent=dryRun?'Gemini đang phân tích màn hình (không thao tác)...':'Gemini đang điều khiển VMOS...';try{const j=await api('agent/run',{task,padCode:$('device').value.trim(),maxSteps:Number($('maxSteps').value),dryRun});if(j.screenshotBase64&&j.screenshotMime)$('screen').src='data:'+j.screenshotMime+';base64,'+j.screenshotBase64;$('out').textContent=JSON.stringify({ok:j.ok,done:j.done,message:j.message,analysis:j.analysis,steps:j.steps},null,2)}catch(e){$('out').textContent='Gemini lỗi: '+e.message}}
function template(){const p=$("device").value.trim();const op=$("op").value;const examples={click:{padCodes:[p],x:360,y:640,width:720,height:1280},swipe:{padCodes:[p],direction:"BOTTOM_TO_TOP",startX:360,startY:1000,endX:360,endY:300,width:720,height:1280},inputText:{padCodes:[p],text:"hello"}};$("payload").value=JSON.stringify(examples[op],null,2)}
async function sendCmd(){try{const body=JSON.parse($('payload').value);$('out').textContent=JSON.stringify(await api($('op').value,body),null,2)}catch(e){$('out').textContent=e.message}}
</script></html>`);
    }

    if (req.method === "POST" && url.pathname === "/agent/run") {
      if (!BRIDGE_TOKEN || !AK || !SK || !GEMINI_API_KEY) return send(res, 503, { error: "Bridge or Gemini secrets are not configured" });
      const supplied = (req.headers.authorization || "").replace(/^Bearer /, "");
      const a = Buffer.from(supplied), b = Buffer.from(BRIDGE_TOKEN);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return send(res, 401, { error: "Unauthorized" });
      const raw = await readBody(req);
      let input;
      try { input = JSON.parse(raw); } catch { return send(res, 400, { error: "Body must be valid JSON" }); }
      const task = String(input.task || "").trim();
      const padCode = String(input.padCode || "").trim();
      const maxSteps = Math.min(8, Math.max(1, Number(input.maxSteps || 5)));
      if (!task || !padCode) return send(res, 400, { error: "task and padCode are required" });
      const history = [];
      for (let step = 0; step < maxSteps; step++) {
        const shot = await captureImage(padCode);
        const decision = await askGemini(task, shot.bytes, shot.mime, history);
        if (input.dryRun) return send(res, 200, { ok: true, done: true, analysis: decision.message, message: "Chỉ phân tích; không gửi thao tác tới VMOS.", steps: [], screenshotMime: shot.mime, screenshotBase64: shot.bytes.toString("base64") });
        history.push({ step: step + 1, message: decision.message, action: decision.action || null });
        if (decision.done || !decision.action) return send(res, 200, { ok: true, done: true, steps: history, message: decision.message, screenshotMime: shot.mime, screenshotBase64: shot.bytes.toString("base64") });
        const act = decision.action;
        if (act.type === "tap") {
          await callVmos("click", { padCodes: [padCode], x: Number(act.x), y: Number(act.y), width: 720, height: 1280 });
        } else if (act.type === "swipe") {
          const dx = Number(act.endX) - Number(act.startX); const dy = Number(act.endY) - Number(act.startY); const direction = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "LEFT_TO_RIGHT" : "RIGHT_TO_LEFT") : (dy >= 0 ? "TOP_TO_BOTTOM" : "BOTTOM_TO_TOP");
          await callVmos("swipe", { padCodes: [padCode], direction, startX: Number(act.startX), startY: Number(act.startY), endX: Number(act.endX), endY: Number(act.endY), width: 720, height: 1280 });
        } else if (act.type === "text") {
          await callVmos("inputText", { padCodes: [padCode], text: String(act.text || "") });
        } else {
          throw new Error("Gemini returned unsupported action type");
        }
      }
      const finalShot = await captureImage(padCode);
      return send(res, 200, { ok: true, done: false, steps: history, message: "Reached maxSteps; run again if needed.", screenshotMime: finalShot.mime, screenshotBase64: finalShot.bytes.toString("base64") });
    }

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

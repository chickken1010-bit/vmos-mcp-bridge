import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 3000);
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
  return crypto.createHash("sha256")
    .update(SK + ts + path + body, "utf8")
    .digest("hex");
}

function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64 * 1024) throw new Error("Request body too large");
  }
  return raw;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") {
      return send(res, 200, { ok: true, service: "vmos-mcp-bridge" });
    }
    if (!BRIDGE_TOKEN || !AK || !SK) {
      return send(res, 503, { error: "Server secrets are not configured" });
    }
    const auth = req.headers.authorization || "";
    const supplied = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const a = Buffer.from(supplied);
    const b = Buffer.from(BRIDGE_TOKEN);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return send(res, 401, { error: "Unauthorized" });
    }

    const url = new URL(req.url, "http://localhost");
    const key = url.pathname.replace(/^\//, "");
    const route = routes[key];
    if (!route || req.method !== "POST") {
      return send(res, 404, { error: "Unknown operation" });
    }

    const raw = await readBody(req);
    let bodyObj = {};
    if (raw) {
      try { bodyObj = JSON.parse(raw); }
      catch { return send(res, 400, { error: "Body must be valid JSON" }); }
    }
    const body = JSON.stringify(bodyObj);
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
    res.writeHead(response.status, {
      "content-type": response.headers.get("content-type") || "application/json; charset=utf-8"
    });
    res.end(text);
  } catch (err) {
    send(res, 500, { error: "Bridge request failed", detail: err.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("VMOS bridge listening on " + PORT);
});

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { URL } from "node:url";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || "/data";
const ACCOUNT_FILE = path.join(DATA_DIR, "account.json");
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const sessions = new Map();
fs.mkdirSync(DATA_DIR, { recursive: true });

const html = fs.readFileSync(new URL("./public/index.html", import.meta.url));
const mime = { ".html": "text/html; charset=utf-8" };

function send(res, status, data, headers = {}) {
  const isHtml = typeof data === "string" || Buffer.isBuffer(data);
  const body = isHtml ? data : JSON.stringify(data);
  res.writeHead(status, { "content-type": isHtml ? "text/html; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'", ...headers });
  res.end(body);
}
function cookie(res, value) {
  res.setHeader("set-cookie", `sid=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);
}
function session(req) {
  const raw = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith("sid="))?.slice(4);
  return raw ? sessions.get(raw) : null;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => { raw += chunk; if (raw.length > 16000) { reject(new Error("too_large")); req.destroy(); } });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch { reject(new Error("bad_json")); } });
    req.on("error", reject);
  });
}
const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString("hex");
function verify(password, record) {
  const actual = Buffer.from(hash(password, record.salt), "hex");
  const expected = Buffer.from(record.hash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
const rate = new Map();
function allowed(ip) {
  const now = Date.now(), row = rate.get(ip) || { n: 0, at: now };
  if (now - row.at > 60000) { row.n = 0; row.at = now; }
  row.n++; rate.set(ip, row); return row.n <= 12;
}
let gateway = null;
async function route(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "GET" && url.pathname === "/") return send(res, 200, html);
  if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, { setupRequired: !fs.existsSync(ACCOUNT_FILE), loggedIn: Boolean(session(req)) });
  if (req.method === "POST" && ["/api/setup", "/api/login"].includes(url.pathname)) {
    if (!allowed(req.socket.remoteAddress || "unknown")) return send(res, 429, { error: "Thử lại sau một phút." });
    const body = await readBody(req);
    if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 200) return send(res, 400, { error: "Mật khẩu cần ít nhất 12 ký tự." });
    if (url.pathname === "/api/setup") {
      const salt = crypto.randomBytes(16).toString("hex");
      const record = JSON.stringify({ salt, hash: hash(body.password, salt), createdAt: new Date().toISOString() });
      try { fs.writeFileSync(ACCOUNT_FILE, record, { flag: "wx", mode: 0o600 }); }
      catch { return send(res, 409, { error: "Tài khoản đã được tạo. Hãy đăng nhập." }); }
    } else {
      if (!fs.existsSync(ACCOUNT_FILE)) return send(res, 409, { error: "Chưa tạo tài khoản quản trị." });
      const record = JSON.parse(fs.readFileSync(ACCOUNT_FILE, "utf8"));
      if (!verify(body.password, record)) return send(res, 401, { error: "Mật khẩu không đúng." });
    }
    const sid = crypto.randomBytes(32).toString("hex");
    sessions.set(sid, { createdAt: Date.now() });
    cookie(res, sid);
    return send(res, 200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/logout") {
    const sid = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith("sid="))?.slice(4);
    if (sid) sessions.delete(sid);
    return send(res, 200, { ok: true }, { "set-cookie": "sid=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });
  }
  if (!session(req)) return send(res, 401, { error: "Cần đăng nhập." });
  if (req.method === "POST" && url.pathname === "/api/connect") {
    const body = await readBody(req);
    let parsed;
    try { parsed = new URL(body.url); } catch { return send(res, 400, { error: "Địa chỉ gateway không hợp lệ." }); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) return send(res, 400, { error: "Gateway phải dùng HTTPS." });
    if (typeof body.token !== "string" || body.token.length < 32 || body.token.length > 512) return send(res, 400, { error: "Gateway token không hợp lệ." });
    gateway = { url: parsed.origin, token: body.token };
    return send(res, 200, { ok: true, message: "Đã lưu kết nối trong bộ nhớ phiên máy chủ." });
  }
  if (req.method === "GET" && url.pathname === "/api/health") {
    if (!gateway) return send(res, 200, { connected: false, message: "Chưa cấu hình OpenClaw Gateway." });
    try {
      const response = await fetch(gateway.url + "/healthz", { headers: { authorization: "Bearer " + gateway.token }, signal: AbortSignal.timeout(8000) });
      return send(res, 200, { connected: response.ok, status: response.status, message: response.ok ? "Gateway phản hồi." : "Gateway từ chối hoặc chưa sẵn sàng." });
    } catch { return send(res, 200, { connected: false, message: "Không thể kết nối Gateway." }); }
  }
  return send(res, 404, { error: "Không tìm thấy." });
}
http.createServer((req, res) => route(req, res).catch(() => send(res, 500, { error: "Lỗi máy chủ." }))).listen(PORT, "0.0.0.0", () => console.log("AI Control Center listening on " + PORT));

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { URL } from "node:url";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || "/data";
const ACCOUNT_FILE = path.join(DATA_DIR, "account.json");
const VAULT_FILE = path.join(DATA_DIR, "secrets.enc");
const GATEWAY_FILE = path.join(DATA_DIR, "gateway.json");
const sessions = new Map();
const rate = new Map();
const ALLOWED = new Set(["APIFY_TOKEN", "GEMINI_API_KEY", "GROQ_API_KEY", "GATEWAY_TOKEN"]);
const isAllowedSecret = name => ALLOWED.has(name) || (typeof name === "string" && /^CUSTOM_[A-Z0-9_]{1,48}$/.test(name));
fs.mkdirSync(DATA_DIR, { recursive: true });
const html = fs.readFileSync(new URL("./public/index.html", import.meta.url));

function vaultKey() {
  const raw = process.env.VAULT_MASTER_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("vault_not_configured");
  return key;
}
function readVault() {
  if (!fs.existsSync(VAULT_FILE)) return {};
  const envelope = JSON.parse(fs.readFileSync(VAULT_FILE, "utf8"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", vaultKey(), Buffer.from(envelope.iv, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}
function writeVault(values) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", vaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(values), "utf8"), cipher.final()]);
  const envelope = JSON.stringify({ version: 1, algorithm: "aes-256-gcm", iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") });
  const temp = VAULT_FILE + ".tmp";
  fs.writeFileSync(temp, envelope, { mode: 0o600 });
  fs.renameSync(temp, VAULT_FILE);
  try { fs.chmodSync(VAULT_FILE, 0o600); } catch {}
}
function send(res, status, data, headers = {}) {
  const isHtml = typeof data === "string" || Buffer.isBuffer(data);
  res.writeHead(status, { "content-type": isHtml ? "text/html; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'", ...headers });
  res.end(isHtml ? data : JSON.stringify(data));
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
    req.on("data", chunk => { raw += chunk; if (raw.length > 20000) { reject(new Error("too_large")); req.destroy(); } });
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
function allowed(ip) {
  const now = Date.now(), row = rate.get(ip) || { n: 0, at: now };
  if (now - row.at > 60000) { row.n = 0; row.at = now; }
  row.n++; rate.set(ip, row); return row.n <= 12;
}
function secretNames() {
  const vault = readVault();
  return Object.keys(vault).filter(name => isAllowedSecret(name) && typeof vault[name] === "string").map(name => ({ name, configured: true }));
}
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
  if (req.method === "GET" && url.pathname === "/api/secrets") {
    try { return send(res, 200, { secrets: secretNames() }); }
    catch { return send(res, 503, { error: "Kho bí mật chưa được cấu hình. Không nhập token lúc này." }); }
  }
  if (req.method === "POST" && url.pathname === "/api/secrets") {
    const body = await readBody(req);
    if (!isAllowedSecret(body.name) || typeof body.value !== "string" || body.value.length < 8 || body.value.length > 8192) return send(res, 400, { error: "Loại thông tin hoặc giá trị không hợp lệ." });
    try {
      const vault = readVault();
      vault[body.name] = body.value;
      writeVault(vault);
      return send(res, 200, { ok: true, name: body.name, message: "Đã lưu mã hóa. Giá trị bí mật không được trả lại trình duyệt." });
    } catch { return send(res, 503, { error: "Kho bí mật chưa sẵn sàng; không lưu được dữ liệu." }); }
  }
  if (req.method === "DELETE" && url.pathname.startsWith("/api/secrets/")) {
    const name = decodeURIComponent(url.pathname.slice("/api/secrets/".length));
    if (!isAllowedSecret(name)) return send(res, 400, { error: "Không hỗ trợ loại bí mật này." });
    try {
      const vault = readVault();
      delete vault[name];
      writeVault(vault);
      return send(res, 200, { ok: true });
    } catch { return send(res, 503, { error: "Không thể cập nhật kho bí mật." }); }
  }
  if (req.method === "POST" && url.pathname === "/api/connect") {
    const body = await readBody(req);
    let parsed;
    try { parsed = new URL(body.url); } catch { return send(res, 400, { error: "Địa chỉ gateway không hợp lệ." }); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) return send(res, 400, { error: "Gateway phải dùng HTTPS." });
    if (typeof body.token !== "string" || body.token.length < 32 || body.token.length > 512) return send(res, 400, { error: "Gateway token không hợp lệ." });
    try {
      const vault = readVault();
      vault.GATEWAY_TOKEN = body.token;
      writeVault(vault);
      fs.writeFileSync(GATEWAY_FILE, JSON.stringify({ url: parsed.origin }), { mode: 0o600 });
      return send(res, 200, { ok: true, message: "Đã lưu kết nối mã hóa trong kho bí mật." });
    } catch { return send(res, 503, { error: "Kho bí mật chưa sẵn sàng." }); }
  }
  if (req.method === "GET" && url.pathname === "/api/health") {
    try {
      const cfg = fs.existsSync(GATEWAY_FILE) ? JSON.parse(fs.readFileSync(GATEWAY_FILE, "utf8")) : null;
      const token = readVault().GATEWAY_TOKEN;
      if (!cfg || !token) return send(res, 200, { connected: false, message: "Chưa cấu hình OpenClaw Gateway." });
      const response = await fetch(cfg.url + "/healthz", { headers: { authorization: "Bearer " + token }, signal: AbortSignal.timeout(8000) });
      return send(res, 200, { connected: response.ok, status: response.status, message: response.ok ? "Gateway phản hồi." : "Gateway chưa sẵn sàng." });
    } catch { return send(res, 200, { connected: false, message: "Không thể kiểm tra Gateway hoặc kho bí mật." }); }
  }
  return send(res, 404, { error: "Không tìm thấy." });
}
http.createServer((req, res) => route(req, res).catch(() => send(res, 500, { error: "Lỗi máy chủ." }))).listen(PORT, "0.0.0.0", () => console.log("AI Control Center listening on " + PORT));

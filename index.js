import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";

const appRoot = process.env.APP_DIR || process.cwd();
const port = Number(process.env.APP_PORT || process.env.PORT || 8000);
const statusPath = path.join(os.homedir(), ".openclaw-bootstrap-status.json");

const gatewayTokenPath = path.join(os.homedir(), ".openclaw-gateway-token");
if (!process.env.OPENCLAW_GATEWAY_TOKEN || process.env.OPENCLAW_GATEWAY_TOKEN.length < 32) {
  let persistedToken = "";
  try {
    persistedToken = fs.readFileSync(gatewayTokenPath, "utf8").trim();
  } catch {}
  if (persistedToken.length < 32) {
    persistedToken = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(gatewayTokenPath, persistedToken + "\\n", { mode: 0o600 });
    fs.chmodSync(gatewayTokenPath, 0o600);
    console.log("Generated a new private OpenClaw gateway token.");
  } else {
    console.log("Loaded the private OpenClaw gateway token from the protected state file.");
  }
  process.env.OPENCLAW_GATEWAY_TOKEN = persistedToken;
}

function validOrigin(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password
      ? parsed.origin
      : null;
  } catch {
    return null;
  }
}

if (!process.env.OPENCLAW_CONTROL_UI_ORIGIN) {
  for (const name of ["UPPCODER_SELF_URL", "UPPCODER_APP_URL", "APP_URL", "PUBLIC_URL", "UPPCODER_URL"]) {
    const candidate = validOrigin(process.env[name] || "");
    if (candidate) {
      process.env.OPENCLAW_CONTROL_UI_ORIGIN = candidate;
      console.log(`Derived OPENCLAW_CONTROL_UI_ORIGIN from ${name}.`);
      break;
    }
  }
}

if (!process.env.OPENCLAW_CONTROL_UI_ORIGIN) {
  process.env.OPENCLAW_CONTROL_UI_ORIGIN = "https://kwuictt7-express-openclaw-gateway.apps-2.websson.cloud";
  console.log("Using the verified private Uppcoder app origin.");
}

const required = {
  OPENCLAW_GATEWAY_TOKEN: Boolean(process.env.OPENCLAW_GATEWAY_TOKEN && process.env.OPENCLAW_GATEWAY_TOKEN.length >= 32),
  OPENCLAW_CONTROL_UI_ORIGIN: Boolean(validOrigin(process.env.OPENCLAW_CONTROL_UI_ORIGIN || ""))
};
const providerKeys = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GROQ_API_KEY", "VAAYA_API_KEY", "OPENROUTER_API_KEY"];
const status = {
  updatedAt: new Date().toISOString(),
  appRoot,
  nodeVersion: process.version,
  port,
  required,
  missing: Object.entries(required).filter(([, present]) => !present).map(([name]) => name),
  modelProviderConfigured: providerKeys.some((name) => Boolean(process.env[name])),
  controlUiOrigin: validOrigin(process.env.OPENCLAW_CONTROL_UI_ORIGIN || "")
};
fs.writeFileSync(statusPath, JSON.stringify(status, null, 2) + "\n", { mode: 0o600 });

if (status.missing.length) {
  console.error(`OpenClaw is waiting for required Uppcoder variables: ${status.missing.join(", ")}`);
  const server = http.createServer((_req, res) => {
    res.writeHead(503, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenClaw setup required</title><style>body{font:16px system-ui;background:#10151d;color:#eef2f7;padding:24px;max-width:720px;margin:auto}code{background:#202b39;padding:3px 7px;border-radius:6px}li{margin:10px 0}.muted{color:#aab7c7}</style><h1>OpenClaw gateway is prepared</h1><p>The runtime is deployed, but Uppcoder is missing required environment variables:</p><ul>${status.missing.map((name) => `<li><code>${name}</code></li>`).join("")}</ul><p>Set the missing variable in the Uppcoder app's environment/secrets, then restart the app. The gateway token must be at least 32 random characters.</p>${status.modelProviderConfigured ? "" : "<p>For AI replies, also add a free-tier <code>GEMINI_API_KEY</code> or <code>GROQ_API_KEY</code>. This is separate from Gateway startup.</p>"}<p class="muted">No secret values are shown or stored in this page.</p></html>`);
  });
  server.listen(port, "0.0.0.0", () => console.log(`OpenClaw setup page listening on port ${port}.`));
} else {
  process.env.APP_DIR = appRoot;
  process.env.PORT = String(port);
  const child = spawn("bash", [path.join(appRoot, "startup-app.sh")], {
    cwd: appRoot,
    stdio: "inherit",
    env: process.env
  });
  let stopping = false;
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      if (child.exitCode === null) child.kill(signal);
    });
  }
  child.on("error", (error) => {
    console.error("Could not launch OpenClaw startup hook:", error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    console.log(`OpenClaw startup hook stopped (code=${code}, signal=${signal}).`);
    process.exitCode = code ?? 1;
  });
}

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const serverFile = path.join(root, "server.mjs");

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function startServer(port, dataDir, key) {
  const child = spawn(process.execPath, [serverFile], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, VAULT_MASTER_KEY: key },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", b => output += b.toString());
  child.stderr.on("data", b => output += b.toString());
  const base = "http://127.0.0.1:" + port;
  for (let i = 0; i < 50; i++) {
    if (child.exitCode !== null) throw new Error("server exited: " + output);
    try {
      const response = await fetch(base + "/api/state");
      if (response.ok) return { child, base, output: () => output };
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  child.kill("SIGKILL");
  throw new Error("server did not start: " + output);
}
async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    new Promise(resolve => setTimeout(resolve, 2000)),
  ]);
  if (child.exitCode === null) child.kill("SIGKILL");
}
async function post(base, route, body, cookie) {
  return fetch(base + route, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

test("secret vault requires login and persists encrypted values across restart", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-control-center-test-"));
  const key = Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1)).toString("base64");
  const token = "apify-test-secret-never-store-plaintext";
  const password = "a-long-test-password-12345";
  const port = await freePort();
  let app = await startServer(port, dataDir, key);
  try {
    const denied = await fetch(app.base + "/api/secrets");
    assert.equal(denied.status, 401);

    const setup = await post(app.base, "/api/setup", { password });
    assert.equal(setup.status, 200);
    const cookie = setup.headers.get("set-cookie").split(";")[0];

    const saved = await post(app.base, "/api/secrets", { name: "APIFY_TOKEN", value: token }, cookie);
    assert.equal(saved.status, 200);
    const customSaved = await post(app.base, "/api/secrets", { name: "CUSTOM_DATABASE_PASSWORD", value: "database-test-password-123" }, cookie);
    assert.equal(customSaved.status, 200);
    const listing = await fetch(app.base + "/api/secrets", { headers: { cookie } });
    const listingBody = await listing.text();
    assert.match(listingBody, /APIFY_TOKEN/);
    assert.match(listingBody, /CUSTOM_DATABASE_PASSWORD/);
    assert.doesNotMatch(listingBody, new RegExp(token));

    const encrypted = fs.readFileSync(path.join(dataDir, "secrets.enc"), "utf8");
    assert.doesNotMatch(encrypted, new RegExp(token));
    assert.doesNotMatch(encrypted, /database-test-password-123/);

    await stopServer(app.child);
    app = await startServer(port, dataDir, key);
    const login = await post(app.base, "/api/login", { password });
    assert.equal(login.status, 200);
    const newCookie = login.headers.get("set-cookie").split(";")[0];
    const afterRestart = await fetch(app.base + "/api/secrets", { headers: { cookie: newCookie } });
    assert.match(await afterRestart.text(), /APIFY_TOKEN/);
    assert.match(await (await fetch(app.base + "/api/secrets", { headers: { cookie: newCookie } })).text(), /CUSTOM_DATABASE_PASSWORD/);
  } finally {
    await stopServer(app.child);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

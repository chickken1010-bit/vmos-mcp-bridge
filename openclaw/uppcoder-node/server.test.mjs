import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync(new URL("./server.mjs", import.meta.url), "utf8");

test("runtime requires a long gateway token before starting", () => {
  assert.match(source, /OPENCLAW_GATEWAY_TOKEN/);
  assert.match(source, /token\.length < 32/);
});

test("runtime persists state and uses the platform port", () => {
  assert.match(source, /OPENCLAW_STATE_DIR/);
  assert.match(source, /process\.env\.PORT/);
  assert.match(source, /openclaw\.json/);
});

test("runtime keeps one agent and disables optional background services", () => {
  assert.match(source, /maxConcurrent: 1/);
  assert.match(source, /plugins: \{ enabled: false \}/);
  assert.match(source, /cron: \{ enabled: false \}/);
});

test("runtime never passes the gateway token as a process argument", () => {
  assert.doesNotMatch(source, /\["--token",\s*token\]/);
  assert.match(source, /OPENCLAW_GATEWAY_PORT/);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.join(here, "server.mjs");
const token = "test-only-token-0123456789-abcdefghijklmnopqrstuvwxyz";
const origin = "https://openclaw-test.example";

function launch(env = {}, cwd = os.tmpdir()) {
  return spawn(process.execPath, [server], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
}
function collect(child) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

test("runtime rejects missing or short gateway tokens", async () => {
  const result = await collect(launch({ OPENCLAW_GATEWAY_TOKEN: "" }));
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /OPENCLAW_GATEWAY_TOKEN/);
});

test("runtime rejects missing and unsafe Control UI origins", async () => {
  for (const value of ["", "http://openclaw-test.example", "https://openclaw-test.example/path", "https://openclaw-test.example/"]) {
    const result = await collect(launch({ OPENCLAW_GATEWAY_TOKEN: token, OPENCLAW_CONTROL_UI_ORIGIN: value }));
    assert.notEqual(result.code, 0, `origin should be rejected: ${value}`);
    assert.match(result.stderr, /OPENCLAW_CONTROL_UI_ORIGIN/);
  }
});

test("runtime rejects invalid platform ports", async () => {
  const result = await collect(launch({ PORT: "123abc", OPENCLAW_GATEWAY_TOKEN: token, OPENCLAW_CONTROL_UI_ORIGIN: origin }));
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /PORT/);
});

test("runtime writes a protected first-run config and launches one authenticated Gateway", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-runtime-test-"));
  const cliDir = path.join(dir, "node_modules", ".bin");
  const stateDir = path.join(dir, "persistent-state");
  fs.mkdirSync(cliDir, { recursive: true });
  const argsPath = path.join(dir, "args.json");
  const fakeCli = path.join(cliDir, "openclaw");
  fs.writeFileSync(fakeCli, `#!/usr/bin/env node
const fs = require("node:fs");
fs.writeFileSync(process.env.TEST_ARGS_PATH, JSON.stringify({ args: process.argv.slice(2), token: process.env.OPENCLAW_GATEWAY_TOKEN, nodeOptions: process.env.NODE_OPTIONS, freeMediaCli: process.env.OPENCLAW_FREE_MEDIA_CLI }));
setInterval(() => {}, 1000);
`);
  fs.chmodSync(fakeCli, 0o755);

  const child = launch({
    PORT: "18789",
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_STATE_DIR: stateDir,
    TEST_ARGS_PATH: argsPath
  }, dir);

  try {
    for (let attempt = 0; attempt < 40 && !fs.existsSync(argsPath); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(fs.existsSync(argsPath), "fake OpenClaw CLI should launch");
    const args = JSON.parse(fs.readFileSync(argsPath, "utf8"));
    assert.ok(args.args.includes("gateway"));
    assert.ok(args.args.includes("--auth"));
    assert.ok(args.args.includes("token"));
    assert.ok(!args.args.includes(token), "secret must not appear in process arguments");
    assert.equal(args.token, token);
    assert.match(args.nodeOptions, /--max-old-space-size=1024/);
    assert.equal(args.freeMediaCli, path.join(here, "free-media-cli.mjs"));
    assert.ok(fs.existsSync(args.freeMediaCli), "free media CLI path must be exposed to the agent");

    const configPath = path.join(stateDir, "openclaw.json");
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(config.gateway.publicOrigin, origin);
    assert.deepEqual(config.gateway.controlUi.allowedOrigins, [origin]);
    assert.equal(config.gateway.auth.mode, "token");
    assert.equal(config.agents.defaults.model.primary, "google/gemini-3.8-flash");
    assert.equal(config.agents.defaults.maxConcurrent, 1);
    assert.equal(config.tools.swarm.enabled, false);
    assert.equal(config.plugins.enabled, true);
    assert.deepEqual(config.plugins.allow, ["google", "duckduckgo", "parallel"]);
    assert.equal(config.plugins.entries.duckduckgo.enabled, true);
    assert.equal(config.plugins.entries.parallel.enabled, true);
    assert.ok(config.plugins.load.paths.includes(path.join(here, "node_modules", "@openclaw", "parallel-plugin")));
    assert.ok(config.plugins.load.paths.includes(path.join(here, "node_modules", "@openclaw", "duckduckgo-plugin")));
    assert.equal(config.tools.web.search.provider, "parallel-free");
    assert.equal(config.tools.web.search.enabled, true);
    assert.equal(config.plugins.entries.google.enabled, true);
    assert.equal(config.cron.enabled, false);
    assert.deepEqual(config.skills.load.extraDirs, [path.resolve(here, "..", "skills")]);
    assert.equal(fs.statSync(configPath).mode & 0o777, 0o600);
  } finally {
    child.kill("SIGTERM");
    await collect(child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test("runtime supports an OpenAI-compatible free-tier provider without exposing its key", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-groq-test-"));
  const cliDir = path.join(dir, "node_modules", ".bin");
  const stateDir = path.join(dir, "persistent-state");
  fs.mkdirSync(cliDir, { recursive: true });
  const fakeCli = path.join(cliDir, "openclaw");
  fs.writeFileSync(fakeCli, "#!/usr/bin/env node\\nsetInterval(() => {}, 1000);\\n");
  fs.chmodSync(fakeCli, 0o755);
  const child = launch({
    PORT: "18789",
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_STATE_DIR: stateDir,
    GROQ_API_KEY: "test-groq-key-not-real"
  }, dir);
  try {
    const configPath = path.join(stateDir, "openclaw.json");
    for (let attempt = 0; attempt < 40 && !fs.existsSync(configPath); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(fs.existsSync(configPath), "custom provider config should be created");
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(config.agents.defaults.model.primary, "groq/openai/gpt-oss-120b");
    assert.equal(config.models.providers.groq.baseUrl, "https://api.groq.com/openai/v1");
    assert.equal(config.models.providers.groq.api, "openai-completions");
    assert.equal(config.models.providers.groq.apiKey, "${GROQ_API_KEY}");
    assert.equal(config.models.providers.groq.models[0].id, "openai/gpt-oss-120b");
    assert.equal(JSON.stringify(config).includes("test-groq-key-not-real"), false);
    assert.deepEqual(config.plugins.allow, ["duckduckgo", "parallel"]);
    assert.equal(config.plugins.entries.duckduckgo.enabled, true);
    assert.equal(config.tools.web.search.provider, "parallel-free");
  } finally {
    child.kill("SIGTERM");
    await collect(child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("runtime rejects a custom provider when its API key is absent", async () => {
  const result = await collect(launch({
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_MODEL_PROVIDER: "groq",
    OPENCLAW_MODEL_ID: "openai/gpt-oss-120b",
    GROQ_API_KEY: ""
  }));
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /Missing model API credential/);
});


test("runtime switches an existing generated config when the provider env changes", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-provider-switch-test-"));
  const cliDir = path.join(dir, "node_modules", ".bin");
  const stateDir = path.join(dir, "persistent-state");
  fs.mkdirSync(cliDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  const configPath = path.join(stateDir, "openclaw.json");
  fs.writeFileSync(configPath, JSON.stringify({
    gateway: { mode: "local", bind: "lan", port: 18789, publicOrigin: origin, auth: { mode: "token" }, controlUi: { allowedOrigins: [origin] } },
    agents: { defaults: { model: { primary: "google/gemini-3.8-flash" }, maxConcurrent: 1 } },
    plugins: { enabled: true, allow: ["google"], entries: { google: { enabled: true } } },
    tools: { swarm: { enabled: false } },
    cron: { enabled: false }
  }));
  const fakeCli = path.join(cliDir, "openclaw");
  fs.writeFileSync(fakeCli, "#!/usr/bin/env node\\nsetInterval(() => {}, 1000);\\n");
  fs.chmodSync(fakeCli, 0o755);
  const child = launch({
    PORT: "18789",
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_STATE_DIR: stateDir,
    OPENCLAW_MODEL_PROVIDER: "groq",
    OPENCLAW_MODEL_ID: "openai/gpt-oss-120b",
    GROQ_API_KEY: "test-groq-key-not-real"
  }, dir);
  try {
    for (let attempt = 0; attempt < 40; attempt++) {
      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (config.agents.defaults.model.primary.startsWith("groq/")) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(config.gateway.mode, "local", "unrelated gateway config must be preserved");
    assert.equal(config.tools.swarm.enabled, false, "safety settings must be preserved");
    assert.equal(config.agents.defaults.model.primary, "groq/openai/gpt-oss-120b");
    assert.equal(config.models.providers.groq.apiKey, "${GROQ_API_KEY}");
    assert.deepEqual(config.plugins.allow, ["duckduckgo", "parallel"]);
    assert.equal(config.plugins.entries.duckduckgo.enabled, true);
    assert.equal(config.tools.web.search.provider, "parallel-free");
  } finally {
    child.kill("SIGTERM");
    await collect(child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test("runtime configures Groq as automatic failover when both free provider keys exist", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-model-failover-test-"));
  const cliDir = path.join(dir, "node_modules", ".bin");
  const stateDir = path.join(dir, "persistent-state");
  fs.mkdirSync(cliDir, { recursive: true });
  const fakeCli = path.join(cliDir, "openclaw");
  fs.writeFileSync(fakeCli, "#!/usr/bin/env node\\nsetInterval(() => {}, 1000);\\n");
  fs.chmodSync(fakeCli, 0o755);
  const child = launch({
    PORT: "18789",
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_STATE_DIR: stateDir,
    GEMINI_API_KEY: "test-gemini-key-not-real",
    GROQ_API_KEY: "test-groq-key-not-real"
  }, dir);
  try {
    const configPath = path.join(stateDir, "openclaw.json");
    for (let attempt = 0; attempt < 40 && !fs.existsSync(configPath); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(fs.existsSync(configPath), "failover config should be created");
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(config.agents.defaults.model.primary, "google/gemini-3.8-flash");
    assert.deepEqual(config.agents.defaults.model.fallbacks, ["groq/openai/gpt-oss-120b"]);
    assert.equal(config.models.providers.groq.apiKey, "${GROQ_API_KEY}");
    assert.equal(config.plugins.allow.includes("google"), true);
    assert.equal(JSON.stringify(config).includes("test-gemini-key-not-real"), false);
    assert.equal(JSON.stringify(config).includes("test-groq-key-not-real"), false);
  } finally {
    child.kill("SIGTERM");
    await collect(child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test("runtime configures Vaaya free DeepSeek as primary and OpenRouter free GPT-OSS as failover", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-free-provider-chain-test-"));
  const cliDir = path.join(dir, "node_modules", ".bin");
  const stateDir = path.join(dir, "persistent-state");
  fs.mkdirSync(cliDir, { recursive: true });
  const fakeCli = path.join(cliDir, "openclaw");
  fs.writeFileSync(fakeCli, "#!/usr/bin/env node\\nsetInterval(() => {}, 1000);\\n");
  fs.chmodSync(fakeCli, 0o755);
  const child = launch({
    PORT: "18789",
    OPENCLAW_GATEWAY_TOKEN: token,
    OPENCLAW_CONTROL_UI_ORIGIN: origin,
    OPENCLAW_STATE_DIR: stateDir,
    VAAYA_API_KEY: "test-vaaya-key-not-real",
    OPENROUTER_API_KEY: "test-openrouter-key-not-real"
  }, dir);
  try {
    const configPath = path.join(stateDir, "openclaw.json");
    for (let attempt = 0; attempt < 40 && !fs.existsSync(configPath); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(fs.existsSync(configPath), "free provider chain config should be created");
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    assert.equal(config.agents.defaults.model.primary, "vaaya/deepseek/deepseek-v4.1-flash:free");
    assert.deepEqual(config.agents.defaults.model.fallbacks, ["openrouter/openrouter/free"]);
    assert.equal(config.models.providers.vaaya.baseUrl, "https://vaaya.ai/api/llm/v1");
    assert.equal(config.models.providers.vaaya.apiKey, "${VAAYA_API_KEY}");
    assert.equal(config.models.providers.openrouter.baseUrl, "https://openrouter.ai/api/v1");
    assert.equal(config.models.providers.openrouter.apiKey, "${OPENROUTER_API_KEY}");
    const serialized = JSON.stringify(config);
    assert.equal(serialized.includes("test-vaaya-key-not-real"), false);
    assert.equal(serialized.includes("test-openrouter-key-not-real"), false);
  } finally {
    child.kill("SIGTERM");
    await collect(child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

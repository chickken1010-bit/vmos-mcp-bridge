import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
const freeMediaCliPath = path.join(runtimeDir, "free-media-cli.mjs");
const portValue = process.env.PORT ?? process.env.OPENCLAW_GATEWAY_PORT ?? "18789";
const port = Number(portValue);
const token = process.env.OPENCLAW_GATEWAY_TOKEN;
const origin = process.env.OPENCLAW_CONTROL_UI_ORIGIN;
const googleKeyAvailable = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
const groqKeyAvailable = Boolean(process.env.GROQ_API_KEY);
const vaayaKeyAvailable = Boolean(process.env.VAAYA_API_KEY);
const openrouterKeyAvailable = Boolean(process.env.OPENROUTER_API_KEY);
const providerDefaults = {
  google: { model: "gemini-3.8-flash" },
  groq: { model: "openai/gpt-oss-120b", key: "GROQ_API_KEY", baseUrl: "https://api.groq.com/openai/v1" },
  vaaya: { model: "deepseek/deepseek-v4.1-flash:free", key: "VAAYA_API_KEY", baseUrl: "https://vaaya.ai/api/llm/v1" },
  openrouter: { model: "openrouter/free", key: "OPENROUTER_API_KEY", baseUrl: "https://openrouter.ai/api/v1" }
};
const availableProviders = [
  ...(googleKeyAvailable ? ["google"] : []),
  ...(groqKeyAvailable ? ["groq"] : []),
  ...(vaayaKeyAvailable ? ["vaaya"] : []),
  ...(openrouterKeyAvailable ? ["openrouter"] : [])
];
const modelProvider = process.env.OPENCLAW_MODEL_PROVIDER || availableProviders[0] || "google";
const selectedProvider = providerDefaults[modelProvider];
const modelId = process.env.OPENCLAW_MODEL_ID || selectedProvider?.model || "gemini-3.8-flash";
const modelApiKeyEnv = process.env.OPENCLAW_MODEL_API_KEY_ENV || (modelProvider === "google" ? (process.env.GEMINI_API_KEY ? "GEMINI_API_KEY" : process.env.GOOGLE_API_KEY ? "GOOGLE_API_KEY" : "GEMINI_API_KEY") : selectedProvider?.key);
const modelBaseUrl = process.env.OPENCLAW_MODEL_BASE_URL || selectedProvider?.baseUrl;
const fallbackModels = availableProviders
  .filter((provider) => provider !== modelProvider)
  .map((provider) => `${provider}/${providerDefaults[provider].model}`);
const googleEnabled = availableProviders.includes("google") || modelProvider === "google";

if (!/^[a-z][a-z0-9_-]{0,63}$/i.test(modelProvider) || !/^[A-Za-z0-9_]{1,80}$/.test(modelApiKeyEnv)) {
  console.error("OPENCLAW_MODEL_PROVIDER or OPENCLAW_MODEL_API_KEY_ENV is invalid.");
  process.exit(1);
}
if (!modelId || modelId.length > 200) {
  console.error("OPENCLAW_MODEL_ID must be a non-empty model identifier under 200 characters.");
  process.exit(1);
}
if (modelProvider !== "google") {
  let parsedModelUrl;
  try { parsedModelUrl = new URL(modelBaseUrl); } catch {}
  if (!parsedModelUrl || parsedModelUrl.protocol !== "https:" || parsedModelUrl.username || parsedModelUrl.password) {
    console.error("A non-Google model requires OPENCLAW_MODEL_BASE_URL to be an HTTPS URL.");
    process.exit(1);
  }
  if (!modelApiKeyEnv || !process.env[modelApiKeyEnv]) {
    console.error(`Missing model API credential in environment variable ${modelApiKeyEnv || "OPENCLAW_MODEL_API_KEY_ENV"}.`);
    process.exit(1);
  }
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("PORT must be a valid TCP port.");
  process.exit(1);
}
if (!token || token.length < 32) {
  console.error("OPENCLAW_GATEWAY_TOKEN is missing or too short. Set a random secret of at least 32 characters.");
  process.exit(1);
}
let parsedOrigin;
try {
  parsedOrigin = new URL(origin);
} catch {
  console.error("OPENCLAW_CONTROL_UI_ORIGIN must be the app's exact HTTPS origin.");
  process.exit(1);
}
if (parsedOrigin.protocol !== "https:" || parsedOrigin.origin !== origin || parsedOrigin.username || parsedOrigin.password) {
  console.error("OPENCLAW_CONTROL_UI_ORIGIN must be a bare HTTPS origin without a path, query, credentials, or trailing slash.");
  process.exit(1);
}

function addOpenAIProvider(config, provider, id, baseUrl, apiKeyEnv) {
  config.models ??= {};
  config.models.mode = config.models.mode || "merge";
  config.models.providers ??= {};
  config.models.providers[provider] = {
    ...(config.models.providers[provider] || {}),
    baseUrl,
    apiKey: "${" + apiKeyEnv + "}",
    api: "openai-completions",
    models: [{ id, name: `${provider} ${id}`, input: ["text"], reasoning: false, contextWindow: 131072, maxTokens: 8192 }]
  };
}

function applyModelConfig(config) {
  config.agents ??= {};
  config.agents.defaults ??= {};
  config.agents.defaults.model = {
    ...(config.agents.defaults.model || {}),
    primary: `${modelProvider}/${modelId}`,
    fallbacks: fallbackModels
  };
  config.plugins = {
    ...(config.plugins || {}),
    enabled: true,
    allow: googleEnabled ? ["google", "duckduckgo", "parallel"] : ["duckduckgo", "parallel"],
    entries: {
      ...(config.plugins?.entries || {}),
      ...(googleEnabled ? { google: { ...(config.plugins?.entries?.google || {}), enabled: true } } : {}),
      duckduckgo: { ...(config.plugins?.entries?.duckduckgo || {}), enabled: true },
      parallel: { ...(config.plugins?.entries?.parallel || {}), enabled: true }
    }
  };
  for (const provider of availableProviders) {
    if (provider === "google") continue;
    const definition = providerDefaults[provider];
    addOpenAIProvider(
      config,
      provider,
      provider === modelProvider ? modelId : definition.model,
      provider === modelProvider ? modelBaseUrl : definition.baseUrl,
      provider === modelProvider ? modelApiKeyEnv : definition.key
    );
  }
  for (const provider of ["groq", "vaaya", "openrouter"]) {
    if (!availableProviders.includes(provider) && provider !== modelProvider && config.models?.providers?.[provider]) {
      delete config.models.providers[provider];
    }
  }
  config.plugins.load ??= {};
  const pluginPaths = Array.isArray(config.plugins.load.paths) ? config.plugins.load.paths : [];
  const duckDuckGoPluginPath = path.join(runtimeDir, "node_modules", "@openclaw", "duckduckgo-plugin");
  if (!pluginPaths.includes(duckDuckGoPluginPath)) pluginPaths.push(duckDuckGoPluginPath);
  const parallelPluginPath = path.join(runtimeDir, "node_modules", "@openclaw", "parallel-plugin");
  if (!pluginPaths.includes(parallelPluginPath)) pluginPaths.push(parallelPluginPath);
  config.plugins.load.paths = pluginPaths;
  config.tools ??= {};
  config.tools.web ??= {};
  config.tools.web.search = {
    ...(config.tools.web.search || {}),
    enabled: true,
    provider: "parallel-free",
    maxResults: 5
  };
  config.skills ??= {};
  config.skills.load ??= {};
  const extraDirs = Array.isArray(config.skills.load.extraDirs) ? config.skills.load.extraDirs : [];
  const projectSkillsDir = path.resolve(runtimeDir, "..", "skills");
  if (!extraDirs.includes(projectSkillsDir)) extraDirs.push(projectSkillsDir);
  config.skills.load.extraDirs = extraDirs;
  return config;
}

const stateDir = process.env.OPENCLAW_STATE_DIR || path.join(os.homedir(), ".openclaw");
fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
const configPath = process.env.OPENCLAW_CONFIG_PATH || path.join(stateDir, "openclaw.json");

if (!fs.existsSync(configPath)) {
  const config = applyModelConfig({
    gateway: {
      mode: "local",
      bind: "lan",
      port,
      publicOrigin: origin,
      auth: { mode: "token" },
      controlUi: { allowedOrigins: [origin] }
    },
    agents: {
      defaults: {
        maxConcurrent: 1,
        subagents: { maxConcurrent: 1, maxChildrenPerAgent: 1, maxSpawnDepth: 1 }
      }
    },
    tools: { swarm: { enabled: false } },
    cron: { enabled: false }
  });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  console.log("Created first-run OpenClaw config with single-agent limits and an exact HTTPS origin allowlist.");
} else {
  let existingConfig;
  try {
    existingConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {
    console.error("Existing OpenClaw config is not strict JSON; refusing to overwrite it while applying model settings.");
    process.exit(1);
  }
  const updatedConfig = applyModelConfig(existingConfig);
  fs.writeFileSync(configPath, JSON.stringify(updatedConfig, null, 2) + "\n", { mode: 0o600 });
  fs.chmodSync(configPath, 0o600);
}


const cli = path.resolve("node_modules", ".bin", "openclaw");
if (!fs.existsSync(cli)) {
  console.error("OpenClaw CLI is missing. Run npm install before starting the app.");
  process.exit(1);
}

const child = spawn(cli, ["gateway", "--bind", "lan", "--port", String(port), "--auth", "token", "--allow-unconfigured"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_OPTIONS: process.env.NODE_OPTIONS || "--max-old-space-size=1024",
    OPENCLAW_GATEWAY_PORT: String(port),
    OPENCLAW_STATE_DIR: stateDir,
    OPENCLAW_CONFIG_PATH: configPath,
    OPENCLAW_FREE_MEDIA_CLI: freeMediaCliPath
  }
});

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null) child.kill(signal);
}
process.on("SIGTERM", () => stop("SIGTERM"));
process.on("SIGINT", () => stop("SIGINT"));
child.on("error", (error) => {
  console.error("Could not launch OpenClaw Gateway:", error.message);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  console.log(`OpenClaw Gateway stopped (code=${code}, signal=${signal}).`);
  process.exitCode = code ?? 1;
});

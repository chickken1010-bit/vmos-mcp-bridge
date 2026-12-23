import { defineToolPlugin } from "openclaw/plugin-sdk/tool-plugin";
import { Type } from "typebox";

const API = "https://api.apify.com/v2";
const TOKEN_ENV = "APIFY_TOKEN";
const allowedActorId = value => /^[A-Za-z0-9_.~-]{1,160}$/.test(value);

async function apify(path, options = {}) {
  const token = process.env[TOKEN_ENV];
  if (!token) return { ok: false, error: "APIFY_TOKEN is not configured. Add it through the private Control Center vault." };
  const response = await fetch(API + path, {
    method: options.method || "GET",
    headers: {
      authorization: "Bearer " + token,
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    signal: AbortSignal.timeout(30000),
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: "Apify returned a non-JSON response." }; }
  if (!response.ok) {
    return { ok: false, status: response.status, error: data?.error?.message || data?.message || "Apify request failed." };
  }
  return { ok: true, data };
}

export default defineToolPlugin({
  id: "apify",
  name: "Apify",
  description: "Search Apify actors, inspect account details, read datasets, and optionally start an actor run when explicitly enabled.",
  configSchema: Type.Object({}),
  tools: tool => [
    tool({
      name: "apify_account_info",
      label: "Apify account",
      description: "Check the configured Apify account and plan limits. Does not start an actor or spend actor compute.",
      parameters: Type.Object({}),
      async execute() {
        const result = await apify("/users/me");
        if (!result.ok) return result;
        const u = result.data.data || result.data;
        return {
          ok: true,
          username: u.username || null,
          email: u.email || null,
          plan: u.plan?.name || u.plan || null,
          status: u.status || null,
        };
      },
    }),
    tool({
      name: "apify_search_actors",
      label: "Search Apify actors",
      description: "Search the Apify Store for actors. Searching does not run actors or consume actor compute.",
      parameters: Type.Object({
        query: Type.String({ minLength: 2, maxLength: 160 }),
        limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 20 })),
      }),
      async execute({ query, limit = 10 }) {
        const params = new URLSearchParams({ search: query, limit: String(limit) });
        const result = await apify("/store?" + params.toString());
        if (!result.ok) return result;
        const items = result.data.data?.items || result.data.items || [];
        return {
          ok: true,
          count: items.length,
          actors: items.map(item => ({
            id: item.username && item.name ? item.username + "/" + item.name : item.id || null,
            title: item.title || item.name || null,
            description: item.description || null,
            username: item.username || null,
            pricingModel: item.pricingInfo?.pricingModel || null,
            url: item.url || null,
          })),
        };
      },
    }),
    tool({
      name: "apify_dataset_items",
      label: "Read Apify dataset",
      description: "Read items from an existing Apify dataset. Does not start a run. Use only dataset IDs the user is authorized to access.",
      parameters: Type.Object({
        datasetId: Type.String({ minLength: 1, maxLength: 160 }),
        limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
      }),
      async execute({ datasetId, limit = 20 }) {
        if (!allowedActorId(datasetId)) return { ok: false, error: "Invalid dataset ID." };
        const params = new URLSearchParams({ limit: String(limit), format: "json", clean: "true" });
        const result = await apify("/datasets/" + encodeURIComponent(datasetId) + "/items?" + params.toString());
        if (!result.ok) return result;
        const items = Array.isArray(result.data) ? result.data : result.data.items || [];
        return { ok: true, count: items.length, items };
      },
    }),
    tool({
      name: "apify_run_actor",
      label: "Run Apify actor",
      description: "Start an Apify actor run. This may consume Apify credits or incur charges. It is disabled unless APIFY_ALLOW_PAID_RUNS=true is explicitly configured by the operator.",
      parameters: Type.Object({
        actorId: Type.String({ minLength: 1, maxLength: 160 }),
        inputJson: Type.String({ minLength: 2, maxLength: 12000, description: "JSON object string passed as the actor input." }),
      }),
      async execute({ actorId, inputJson }) {
        if (process.env.APIFY_ALLOW_PAID_RUNS !== "true") {
          return { ok: false, blocked: true, error: "Actor execution is disabled to prevent unexpected credit usage. Search and dataset reading remain available." };
        }
        if (!allowedActorId(actorId)) return { ok: false, error: "Invalid actor ID." };
        let input;
        try { input = JSON.parse(inputJson); } catch { return { ok: false, error: "inputJson must contain valid JSON." }; }
        if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Actor input must be a JSON object." };
        const result = await apify("/acts/" + encodeURIComponent(actorId) + "/runs?waitForFinish=0", { method: "POST", body: input });
        if (!result.ok) return result;
        const run = result.data.data || result.data;
        return { ok: true, runId: run.id || null, status: run.status || null, datasetId: run.defaultDatasetId || null };
      },
    }),
  ],
});

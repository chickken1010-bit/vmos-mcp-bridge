#!/usr/bin/env node
import fs from "node:fs";

const fail = (message) => {
  console.error(`Invalid content job: ${message}`);
  process.exitCode = 1;
};

const file = process.argv[2];
if (!file) {
  console.error("Usage: node openclaw/validate-job.mjs <job.json>");
  process.exit(2);
}

let job;
try {
  job = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (error) {
  fail(`cannot read JSON: ${error.message}`);
}

if (job === null || typeof job !== "object" || Array.isArray(job)) {
  fail("job must be a JSON object");
} else {
  const allowed = new Set(["type", "goal", "constraints"]);
  for (const key of Object.keys(job)) if (!allowed.has(key)) fail(`unknown top-level field '${key}'`);
  if (job.type !== "content.create") fail("type must be content.create");
  if (typeof job.goal !== "string" || job.goal.trim().length < 8 || job.goal.length > 4000) fail("goal must contain 8–4000 characters");
  const c = job.constraints;
  if (!c || typeof c !== "object" || Array.isArray(c)) fail("constraints object is required");
  else {
    const allowedConstraints = new Set(["budget_usd", "publish_mode", "max_retries_per_step", "platform", "language", "duration_seconds", "aspect_ratio"]);
    for (const key of Object.keys(c)) if (!allowedConstraints.has(key)) fail(`unknown constraint '${key}'`);
    if (c.budget_usd !== 0) fail("budget_usd must be exactly 0; paid services are disabled");
    if (c.publish_mode !== "draft_only") fail("publish_mode must be draft_only");
    if (!Number.isInteger(c.max_retries_per_step) || c.max_retries_per_step < 0 || c.max_retries_per_step > 2) fail("max_retries_per_step must be an integer from 0 to 2");
    if (c.platform !== undefined && !["youtube_shorts", "tiktok", "instagram_reels", "facebook_reels", "unspecified"].includes(c.platform)) fail("unsupported platform");
    if (c.language !== undefined && (typeof c.language !== "string" || c.language.length > 40)) fail("language must be a string of at most 40 characters");
    if (c.duration_seconds !== undefined && (!Number.isInteger(c.duration_seconds) || c.duration_seconds < 5 || c.duration_seconds > 180)) fail("duration_seconds must be 5–180");
    if (c.aspect_ratio !== undefined && c.aspect_ratio !== "9:16") fail("aspect_ratio must be 9:16");
  }
}

if (process.exitCode === undefined) console.log("Content job valid. Budget: $0. Publish mode: draft only.");

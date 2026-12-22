import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const validator = path.join(root, "validate-job.mjs");
const sample = JSON.parse(fs.readFileSync(path.join(root, "examples/sample-job.json"), "utf8"));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "content-job-tests-"));

function run(value, raw = false) {
  const file = path.join(temp, "case.json");
  fs.writeFileSync(file, raw ? value : JSON.stringify(value));
  return spawnSync(process.execPath, [validator, file], { encoding: "utf8" });
}
function rejects(value, message) {
  const result = run(value);
  assert.notEqual(result.status, 0, message);
}
try {
  assert.equal(run(sample).status, 0, "sample job should pass");
  rejects([], "array must not pass as a job");
  rejects(null, "null must not pass as a job");
  rejects({ ...sample, constraints: { ...sample.constraints, budget_usd: 0.01 } }, "paid budget must fail");
  rejects({ ...sample, constraints: { ...sample.constraints, publish_mode: "public" } }, "public publishing must fail");
  rejects({ ...sample, constraints: { ...sample.constraints, max_retries_per_step: 3 } }, "retry count above limit must fail");
  rejects({ ...sample, constraints: { ...sample.constraints, platform: "unknown" } }, "unknown platform must fail");
  rejects({ ...sample, constraints: { ...sample.constraints, duration_seconds: 181 } }, "duration above limit must fail");
  rejects({ ...sample, constraints: { ...sample.constraints, language: 41 * "x" } }, "long language must fail");
  rejects({ ...sample, extra: true }, "unknown top-level field must fail");
  assert.notEqual(run("{broken", true).status, 0, "malformed JSON must fail");
  console.log("Validator tests passed: 10 negative cases + 1 positive case.");
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

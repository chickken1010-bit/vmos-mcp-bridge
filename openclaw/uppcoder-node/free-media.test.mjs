import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateFreeSpaceImage, DEFAULT_FREE_IMAGE_SPACE, generateFreeSpaceVideo, DEFAULT_FREE_VIDEO_SPACE, generatePollinationsClassicImage, saveFreeAsset } from "./free-media.mjs";
import { runFreeMediaCommand } from "./free-media-cli.mjs";

test("free Space helper submits a prompt and extracts the completed image URL", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === "POST") {
      assert.equal(JSON.parse(options.body).data[0], "test image");
      return new Response(JSON.stringify({ event_id: "event-123" }), { status: 200 });
    }
    return new Response("event: heartbeat\ndata: null\n\nevent: complete\ndata: [{\"url\":\"https://example.hf.space/image.png\"}, 42, \"23.8s\"]\n\n", { status: 200 });
  };
  const result = await generateFreeSpaceImage({ prompt: " test image ", fetchImpl });
  assert.equal(result.imageUrl, "https://example.hf.space/image.png");
  assert.equal(result.eventId, "event-123");
  assert.equal(result.provider, "huggingface-zerogpu-space");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, DEFAULT_FREE_IMAGE_SPACE + "/gradio_api/call/square_1_1/event-123");
});

test("free Space helper rejects non-Hugging-Face or non-HTTPS hosts", async () => {
  await assert.rejects(
    generateFreeSpaceImage({ prompt: "x", spaceUrl: "https://evil.example", fetchImpl: async () => { throw new Error("must not fetch"); } }),
    /HTTPS Hugging Face public Space/
  );
  await assert.rejects(
    generateFreeSpaceImage({ prompt: "x", spaceUrl: "http://demo.hf.space", fetchImpl: async () => { throw new Error("must not fetch"); } }),
    /HTTPS Hugging Face public Space/
  );
});

test("free Space helper reports provider errors", async () => {
  const fetchImpl = async (_url, options = {}) => options.method === "POST"
    ? new Response(JSON.stringify({ event_id: "event-err" }), { status: 200 })
    : new Response("event: error\ndata: out of GPU quota\n\n", { status: 200 });
  await assert.rejects(generateFreeSpaceImage({ prompt: "x", fetchImpl }), /out of GPU quota/);
});


test("free LTX Space helper submits a bounded text-to-video request and extracts MP4 URL", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (options.method === "POST") {
      const data = JSON.parse(options.body).data;
      assert.equal(data[0], "test clip");
      assert.equal(data[4], 256);
      assert.equal(data[5], 256);
      assert.equal(data[6], "text-to-video");
      assert.equal(data[7], 2);
      assert.equal(data[8], 9);
      return new Response(JSON.stringify({ event_id: "ltx-123" }), { status: 200 });
    }
    return new Response(`event: complete\ndata: [{"video":{"url":"https://example.hf.space/clip.mp4"}}, 12345]\n\n`, { status: 200 });
  };
  const result = await generateFreeSpaceVideo({ prompt: " test clip ", fetchImpl });
  assert.equal(result.videoUrl, "https://example.hf.space/clip.mp4");
  assert.equal(result.eventId, "ltx-123");
  assert.equal(result.provider, "huggingface-zerogpu-ltx-space");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, DEFAULT_FREE_VIDEO_SPACE + "/gradio_api/call/text_to_video/ltx-123");
});

test("free LTX Space helper rejects invalid duration and dimensions", async () => {
  const noFetch = async () => { throw new Error("must not fetch"); };
  await assert.rejects(generateFreeSpaceVideo({ prompt: "x", durationSeconds: 20, fetchImpl: noFetch }), /duration/);
  await assert.rejects(generateFreeSpaceVideo({ prompt: "x", width: 128, fetchImpl: noFetch }), /dimensions/);
});

test("free LTX Space helper reports provider quota errors", async () => {
  const fetchImpl = async (_url, options = {}) => options.method === "POST"
    ? new Response(JSON.stringify({ event_id: "ltx-err" }), { status: 200 })
    : new Response(`event: error\ndata: ZeroGPU quota exhausted\n\n`, { status: 200 });
  await assert.rejects(generateFreeSpaceVideo({ prompt: "x", fetchImpl }), /ZeroGPU quota exhausted/);
});


test("saveFreeAsset stores an image from its exact Space origin with private permissions", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "free-media-save-"));
  try {
    const saved = await saveFreeAsset({
      assetUrl: DEFAULT_FREE_IMAGE_SPACE + "/gradio_api/file=/tmp/test.png",
      spaceUrl: DEFAULT_FREE_IMAGE_SPACE,
      outputDir: dir,
      mediaType: "image",
      fetchImpl: async () => new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { "content-type": "image/png", "content-length": "4" }
      })
    });
    assert.equal(saved.contentType, "image/png");
    assert.equal(saved.bytes, 4);
    assert.ok(saved.filePath.startsWith(dir));
    assert.equal(fs.statSync(saved.filePath).mode & 0o777, 0o600);
    assert.deepEqual(fs.readFileSync(saved.filePath), Buffer.from([137, 80, 78, 71]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("saveFreeAsset rejects cross-origin URLs and unexpected media types", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "free-media-reject-"));
  try {
    await assert.rejects(saveFreeAsset({
      assetUrl: "https://evil.example/file.png",
      spaceUrl: DEFAULT_FREE_IMAGE_SPACE,
      outputDir: dir,
      mediaType: "image",
      fetchImpl: async () => { throw new Error("must not fetch"); }
    }), /exact approved HTTPS media source/);
    await assert.rejects(saveFreeAsset({
      assetUrl: DEFAULT_FREE_IMAGE_SPACE + "/file.png",
      spaceUrl: DEFAULT_FREE_IMAGE_SPACE,
      outputDir: dir,
      mediaType: "image",
      fetchImpl: async () => new Response("not an image", { status: 200, headers: { "content-type": "text/plain" } })
    }), /Unexpected image content type/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test("free media CLI rejects missing or unsupported commands without contacting a provider", async () => {
  await assert.rejects(runFreeMediaCommand([]), /Usage:/);
  await assert.rejects(runFreeMediaCommand(["audio", "test"]), /Usage:/);
  await assert.rejects(runFreeMediaCommand(["image"]), /Usage:/);
});


test("Pollinations Classic helper uses the no-key image host and enforces its 768px limit", async () => {
  let requested;
  const result = await generatePollinationsClassicImage({
    prompt: "test art",
    width: 768,
    height: 768,
    seed: 42,
    fetchImpl: async (url) => {
      requested = new URL(url);
      return new Response(new Uint8Array([255, 216, 255]), { status: 200, headers: { "content-type": "image/jpeg" } });
    }
  });
  assert.equal(requested.origin, "https://image.pollinations.ai");
  assert.equal(requested.searchParams.get("width"), "768");
  assert.equal(requested.searchParams.get("height"), "768");
  assert.equal(requested.searchParams.get("seed"), "42");
  assert.equal(result.provider, "pollinations-classic");
  assert.equal(result.metadata.noKey, true);
  await assert.rejects(generatePollinationsClassicImage({ prompt: "x", width: 1024, fetchImpl: async () => { throw new Error("must not fetch"); } }), /256 to 768/);
});

test("saveFreeAsset accepts the exact Pollinations Classic image origin", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pollinations-save-"));
  try {
    const saved = await saveFreeAsset({
      assetUrl: "https://image.pollinations.ai/prompt/test",
      spaceUrl: "https://image.pollinations.ai",
      outputDir: dir,
      mediaType: "image",
      fetchImpl: async () => new Response(new Uint8Array([255, 216, 255]), { status: 200, headers: { "content-type": "image/jpeg", "content-length": "3" } })
    });
    assert.equal(saved.contentType, "image/jpeg");
    assert.equal(saved.bytes, 3);
    assert.ok(saved.filePath.endsWith(".jpg"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

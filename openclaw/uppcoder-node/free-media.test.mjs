import test from "node:test";
import assert from "node:assert/strict";
import { generateFreeSpaceImage, DEFAULT_FREE_IMAGE_SPACE } from "./free-media.mjs";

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

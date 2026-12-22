const DEFAULT_SPACE = "https://akhaliq-qwen-image-21-turbo-studio.hf.space";

function checkedSpaceUrl(value) {
  const url = new URL(value || DEFAULT_SPACE);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".hf.space") || url.username || url.password) {
    throw new Error("Image Space URL must be an HTTPS Hugging Face public Space host.");
  }
  return url.origin;
}

function parseCompletedEvent(sse) {
  const events = String(sse).split(/\r?\n\r?\n/);
  for (const event of events) {
    const lines = event.split(/\r?\n/);
    const name = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
    const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
    if (name === "error") throw new Error(`Image Space generation failed: ${data || "unknown provider error"}`);
    if (name === "complete") return JSON.parse(data || "null");
  }
  return null;
}

/**
 * Generate an image through a public Hugging Face Gradio Space.
 * This uses the Space's public free ZeroGPU queue, not a paid inference API.
 * The output URL is temporary; callers should download it into their own storage promptly.
 */
export async function generateFreeSpaceImage({
  prompt,
  spaceUrl = DEFAULT_SPACE,
  apiName = "/square_1_1",
  timeoutMs = 180_000,
  pollIntervalMs = 1_500,
  fetchImpl = fetch
}) {
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("A non-empty image prompt is required.");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 300_000) throw new Error("timeoutMs must be between 5000 and 300000.");
  const base = checkedSpaceUrl(spaceUrl);
  const endpoint = apiName.startsWith("/") ? apiName : `/${apiName}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Image Space timeout")), timeoutMs);
  try {
    const submit = await fetchImpl(`${base}/gradio_api/call${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: [prompt.trim()] }),
      signal: controller.signal
    });
    if (!submit.ok) throw new Error(`Image Space submit failed: HTTP ${submit.status} ${(await submit.text()).slice(0, 300)}`);
    const { event_id: eventId } = await submit.json();
    if (typeof eventId !== "string" || !eventId) throw new Error("Image Space returned no event_id.");
    const response = await fetchImpl(`${base}/gradio_api/call${endpoint}/${encodeURIComponent(eventId)}`, {
      method: "GET",
      headers: { accept: "text/event-stream" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Image Space result failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    const result = parseCompletedEvent(await response.text());
    if (!Array.isArray(result)) throw new Error("Image Space returned no completed output array.");
    const files = result.filter((item) => item && typeof item === "object" && typeof item.url === "string");
    if (!files.length) throw new Error("Image Space completed without a downloadable image URL.");
    return {
      provider: "huggingface-zerogpu-space",
      spaceUrl: base,
      eventId,
      imageUrl: files[0].url,
      metadata: result.filter((item) => typeof item === "string" || typeof item === "number")
    };
  } finally {
    clearTimeout(timer);
  }
}

export { DEFAULT_SPACE as DEFAULT_FREE_IMAGE_SPACE };

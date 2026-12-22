import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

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


const DEFAULT_LTX_SPACE = "https://deeprat-ltx-video-zerogpu-optimized.hf.space";

/**
 * Generate a short text-to-video clip through a public LTX Video ZeroGPU Space.
 * The endpoint is a public Gradio queue; the returned MP4 URL is temporary.
 */
export async function generateFreeSpaceVideo({
  prompt,
  negativePrompt = "worst quality, inconsistent motion, blurry, jittery, distorted",
  spaceUrl = DEFAULT_LTX_SPACE,
  width = 256,
  height = 256,
  durationSeconds = 2,
  frames = 9,
  seed = 42,
  randomizeSeed = true,
  guidanceScale = 1,
  improveTexture = false,
  slowMotion = false,
  timeoutMs = 240_000,
  fetchImpl = fetch
}) {
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("A non-empty video prompt is required.");
  if (![width, height].every((n) => Number.isInteger(n) && n >= 256 && n <= 1280)) throw new Error("Video dimensions must be integers from 256 to 1280.");
  if (typeof durationSeconds !== "number" || durationSeconds < 0.3 || durationSeconds > 8.5) throw new Error("Video duration must be between 0.3 and 8.5 seconds.");
  if (!Number.isInteger(frames) || frames < 9 || frames > 257) throw new Error("Video frame count must be from 9 to 257.");
  if (typeof guidanceScale !== "number" || guidanceScale < 1 || guidanceScale > 10) throw new Error("Guidance scale must be between 1 and 10.");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 300_000) throw new Error("timeoutMs must be between 5000 and 300000.");
  const base = checkedSpaceUrl(spaceUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Video Space timeout")), timeoutMs);
  try {
    const data = [
      prompt.trim(), negativePrompt, "", "", height, width, "text-to-video",
      durationSeconds, frames, seed, Boolean(randomizeSeed), guidanceScale,
      Boolean(improveTexture), Boolean(slowMotion)
    ];
    const submit = await fetchImpl(`${base}/gradio_api/call/text_to_video`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data }),
      signal: controller.signal
    });
    if (!submit.ok) throw new Error(`Video Space submit failed: HTTP ${submit.status} ${(await submit.text()).slice(0, 300)}`);
    const { event_id: eventId } = await submit.json();
    if (typeof eventId !== "string" || !eventId) throw new Error("Video Space returned no event_id.");
    const response = await fetchImpl(`${base}/gradio_api/call/text_to_video/${encodeURIComponent(eventId)}`, {
      method: "GET",
      headers: { accept: "text/event-stream" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Video Space result failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
    const result = parseCompletedEvent(await response.text());
    if (!Array.isArray(result)) throw new Error("Video Space returned no completed output array.");
    const video = result.find((item) => item && typeof item === "object" && item.video && typeof item.video.url === "string");
    if (!video) throw new Error("Video Space completed without a downloadable MP4 URL.");
    return {
      provider: "huggingface-zerogpu-ltx-space",
      spaceUrl: base,
      eventId,
      videoUrl: video.video.url,
      metadata: result.filter((item) => typeof item === "string" || typeof item === "number")
    };
  } finally {
    clearTimeout(timer);
  }
}

export { DEFAULT_LTX_SPACE as DEFAULT_FREE_VIDEO_SPACE };


/**
 * Download a temporary public Space asset into persistent local storage.
 * Only the exact originating Space host is accepted to avoid URL substitution.
 */
export async function saveFreeAsset({
  assetUrl,
  spaceUrl,
  outputDir,
  mediaType,
  maxBytes = 50 * 1024 * 1024,
  fetchImpl = fetch
}) {
  if (!["image", "video"].includes(mediaType)) throw new Error("mediaType must be image or video.");
  if (!outputDir || typeof outputDir !== "string") throw new Error("outputDir is required.");
  const source = new URL(spaceUrl);
  const isHuggingFaceSpace = source.protocol === "https:" && source.hostname.endsWith(".hf.space");
  const isPollinationsClassicImage = source.origin === "https://image.pollinations.ai" && mediaType === "image";
  if (!isHuggingFaceSpace && !isPollinationsClassicImage) throw new Error("Source must be a public HTTPS Hugging Face Space or the Pollinations Classic image host.");
  const base = source.origin;
  const url = new URL(assetUrl);
  if (url.protocol !== "https:" || url.origin !== base) throw new Error("Asset URL must come from the exact approved HTTPS media source.");
  const response = await fetchImpl(url.href, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Asset download failed: HTTP ${response.status}`);
  const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const allowed = mediaType === "image" ? ["image/png", "image/jpeg", "image/webp"] : ["video/mp4", "video/webm"];
  if (!allowed.includes(contentType)) throw new Error(`Unexpected ${mediaType} content type: ${contentType || "missing"}`);
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > maxBytes) throw new Error("Generated media exceeds the configured maximum size.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes) throw new Error("Generated media is empty or exceeds the configured maximum size.");
  const extension = contentType === "image/png" ? ".png"
    : contentType === "image/jpeg" ? ".jpg"
      : contentType === "image/webp" ? ".webp"
        : contentType === "video/mp4" ? ".mp4" : ".webm";
  const directory = path.resolve(outputDir);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const filePath = path.join(directory, `${mediaType}-${Date.now()}-${randomUUID()}${extension}`);
  await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
  return { filePath, bytes: bytes.length, contentType };
}


/**
 * Free, no-key Pollinations Classic image route.
 * It is rate-limited to one image per 45 seconds per IP and max 768×768.
 */
export async function generatePollinationsClassicImage({
  prompt,
  width = 768,
  height = 768,
  seed = Math.floor(Date.now() / 1000),
  timeoutMs = 120_000,
  fetchImpl = fetch
}) {
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("A non-empty image prompt is required.");
  if (![width, height].every((n) => Number.isInteger(n) && n >= 256 && n <= 768)) throw new Error("Pollinations Classic dimensions must be integers from 256 to 768.");
  const url = new URL(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.trim())}`);
  url.searchParams.set("width", String(width));
  url.searchParams.set("height", String(height));
  url.searchParams.set("seed", String(seed));
  url.searchParams.set("nologo", "true");
  url.searchParams.set("safe", "true");
  const response = await fetchImpl(url.href, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`Pollinations Classic image failed: HTTP ${response.status}`);
  const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) throw new Error(`Pollinations Classic returned unexpected content type: ${contentType || "missing"}`);
  return {
    provider: "pollinations-classic",
    spaceUrl: "https://image.pollinations.ai",
    imageUrl: url.href,
    metadata: { width, height, seed, contentType, free: true, noKey: true }
  };
}

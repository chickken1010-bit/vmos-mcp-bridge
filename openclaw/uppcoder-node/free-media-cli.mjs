import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  generateFreeSpaceImage,
  generatePollinationsClassicImage,
  generateFreeSpaceVideo,
  saveFreeAsset
} from "./free-media.mjs";

export async function runFreeMediaCommand(args = process.argv.slice(2), env = process.env) {
  const [kind, ...promptParts] = args;
  const prompt = promptParts.join(" ").trim();
  if (!["image", "video"].includes(kind) || !prompt) {
    throw new Error('Usage: node free-media-cli.mjs <image|video> "<prompt>"');
  }
  const outputDir = env.OPENCLAW_MEDIA_DIR || path.join(env.OPENCLAW_STATE_DIR || path.join(os.homedir(), ".openclaw"), "media");
  let result;
  if (kind === "image") {
    try {
      result = await generateFreeSpaceImage({ prompt });
    } catch (primaryError) {
      try {
        result = await generatePollinationsClassicImage({ prompt });
      } catch (fallbackError) {
        throw new AggregateError([primaryError, fallbackError], "Both free image providers failed; no paid fallback was attempted.");
      }
    }
  } else {
    result = await generateFreeSpaceVideo({ prompt });
  }
  const saved = await saveFreeAsset({
    assetUrl: kind === "image" ? result.imageUrl : result.videoUrl,
    spaceUrl: result.spaceUrl,
    outputDir,
    mediaType: kind
  });
  return {
    status: "success",
    mediaType: kind,
    provider: result.provider,
    filePath: saved.filePath,
    bytes: saved.bytes,
    contentType: saved.contentType,
    eventId: result.eventId
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runFreeMediaCommand().then((result) => {
    process.stdout.write(JSON.stringify(result) + "\n");
  }).catch((error) => {
    process.stderr.write(JSON.stringify({ status: "error", message: error.message }) + "\n");
    process.exitCode = 1;
  });
}

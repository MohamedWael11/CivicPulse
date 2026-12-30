import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { getStorageProvider, type StorageProvider } from "./env";

const MAX_BYTES = Number(process.env.UPLOAD_MAX_BYTES || 5 * 1024 * 1024);

const ALLOWED_SIGNATURES: { ext: string; mime: string; check: (b: Buffer) => boolean }[] = [
  {
    ext: "png",
    mime: "image/png",
    check: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    ext: "jpg",
    mime: "image/jpeg",
    check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: "gif",
    mime: "image/gif",
    check: (b) =>
      b.length >= 6 &&
      b[0] === 0x47 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x38,
  },
  {
    ext: "webp",
    mime: "image/webp",
    check: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

export interface StoredImageResult {
  url: string;
  mime: string;
  size: number;
  filename: string;
  provider: StorageProvider;
}

export async function saveValidatedImage(file: File): Promise<StoredImageResult> {
  if (!file || file.size === 0) {
    throw new Error("No image file provided.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error(
      `Image exceeds the maximum allowed size (${Math.round(MAX_BYTES / 1024 / 1024)} MB).`
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const matched = ALLOWED_SIGNATURES.find((sig) => sig.check(buffer));
  if (!matched) {
    throw new Error("Unsupported or invalid image format. Allowed: PNG, JPEG, WEBP, GIF.");
  }

  const safeName = `${Date.now()}-${crypto.randomUUID()}.${matched.ext}`;
  const provider = getStorageProvider();

  if (provider === "vercel-blob") {
    const blob = await put(`civicpulse/reports/${safeName}`, buffer, {
      access: "public",
      contentType: matched.mime,
      addRandomSuffix: false,
    });
    return {
      url: blob.url,
      mime: matched.mime,
      size: buffer.length,
      filename: safeName,
      provider: "vercel-blob",
    };
  }

  if (provider === "unconfigured") {
    throw new Error(
      "Persistent image storage is not configured. Set BLOB_READ_WRITE_TOKEN in Vercel project settings."
    );
  }

  // Local development disk fallback (non-Vercel only)
  const uploadsDir = path.resolve(process.cwd(), "public", "uploads");
  await fs.mkdir(uploadsDir, { recursive: true });

  const fullPath = path.resolve(uploadsDir, safeName);
  if (!fullPath.startsWith(uploadsDir)) {
    throw new Error("Invalid upload destination.");
  }

  await fs.writeFile(fullPath, buffer);

  return {
    url: `/uploads/${safeName}`,
    mime: matched.mime,
    size: buffer.length,
    filename: safeName,
    provider: "local-disk",
  };
}

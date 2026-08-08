import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  ALLOWED_UPLOADS,
  MAX_UPLOAD_BYTES,
  formatBytes,
} from "@/lib/media-types";

/**
 * The server half of upload handling.
 *
 * Files land in `public/uploads`, which Next.js serves as static assets, so an
 * uploaded image is reachable at `/uploads/<name>` with no route of our own.
 * That convenience is exactly why the checks below matter: anything written
 * here is served from our own origin.
 *
 * The rules themselves (accepted types, size limit) live in `media-types.ts`
 * so the upload form can show them without importing anything server-only.
 */

export type UploadCheck =
  | { ok: true; ext: string; mime: string }
  | { ok: false; message: string };

/**
 * Decide whether these bytes may be stored.
 *
 * The declared MIME type comes from the browser and is trivially forged, so it
 * is checked against the file's actual leading bytes. A ".png" that begins
 * with an executable header is refused whatever it claims to be.
 */
export function checkUpload(
  declaredMime: string,
  size: number,
  bytes: Uint8Array
): UploadCheck {
  if (size === 0) return { ok: false, message: "That file is empty." };

  if (size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      message: `That file is ${formatBytes(size)}. The limit is ${formatBytes(MAX_UPLOAD_BYTES)}.`,
    };
  }

  const allowed = ALLOWED_UPLOADS.find((a) => a.mime === declaredMime);

  if (!allowed) {
    return {
      ok: false,
      message: "Only JPEG, PNG, GIF and WebP images can be uploaded.",
    };
  }

  const magicMatches = allowed.magic.every((byte, i) => bytes[i] === byte);

  if (!magicMatches) {
    return {
      ok: false,
      message: "That file's contents do not match its type. It was not saved.",
    };
  }

  return { ok: true, ext: allowed.ext, mime: allowed.mime };
}

/**
 * Build the name the file is stored under.
 *
 * The original name is only ever used as a *label* — the stored name is built
 * from scratch, so nothing a person can type ends up in a filesystem path.
 * That rules out `../` traversal and awkward characters by construction rather
 * than by filtering.
 */
export function buildStoredFilename(originalName: string, ext: string): string {
  const base = path
    .basename(originalName)
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  const unique = globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 10);

  return `${base || "image"}-${unique}${ext}`;
}

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

export async function saveUpload(
  storedFilename: string,
  bytes: Uint8Array
): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, storedFilename), bytes);
  return `/uploads/${storedFilename}`;
}

/**
 * Remove a stored file.
 *
 * The path is rebuilt from the basename and then checked to be inside the
 * upload directory — belt and braces, since a database row could in principle
 * have been edited by hand.
 */
export async function deleteUpload(url: string): Promise<void> {
  const name = path.basename(url);
  const target = path.join(UPLOAD_DIR, name);

  if (!target.startsWith(UPLOAD_DIR + path.sep)) return;

  try {
    await unlink(target);
  } catch {
    // Already gone is a fine outcome for a delete.
  }
}

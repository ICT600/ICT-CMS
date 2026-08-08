/**
 * Upload rules and formatting that BOTH sides need.
 *
 * Deliberately free of `node:fs` and `server-only`: the upload form has to
 * know the accepted types and the size limit to show them, and it runs in the
 * browser. The server half lives in `media.ts` and imports from here — so
 * there is still one source of truth for what may be uploaded.
 */

/** 5 MB. Large enough for a photo, small enough to not fill a disk by accident. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * SVG is deliberately absent.
 *
 * An SVG is a document, not just a picture: it can carry <script>, and served
 * from our own origin that is stored cross-site scripting against the admin.
 * Supporting it safely means sanitising it or serving uploads from a separate
 * domain — both worth doing later, neither worth guessing at now.
 */
export const ALLOWED_UPLOADS = [
  { mime: "image/jpeg", ext: ".jpg", magic: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: ".png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/gif", ext: ".gif", magic: [0x47, 0x49, 0x46, 0x38] },
  // WebP is "RIFF" then 4 size bytes then "WEBP"; the RIFF prefix is enough
  // to tell it apart from the others here.
  { mime: "image/webp", ext: ".webp", magic: [0x52, 0x49, 0x46, 0x46] },
] as const;

export const ACCEPTED_MIME_TYPES = ALLOWED_UPLOADS.map((a) => a.mime).join(",");

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

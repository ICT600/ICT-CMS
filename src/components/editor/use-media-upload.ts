"use client";

import { useCallback, useState } from "react";

import { uploadMediaAction, type MediaItem } from "@/app/admin/media/actions";
import {
  ALLOWED_UPLOADS,
  MAX_UPLOAD_BYTES,
  formatBytes,
} from "@/lib/media-types";

/**
 * Uploading from inside the editor.
 *
 * There is deliberately no upload code here - this calls the same
 * `uploadMediaAction` the Media screen posts to, so every file gets the same
 * magic-byte check, the same SVG refusal and the same constructed filename,
 * and lands in the same library. One store, two entry points.
 *
 * The checks below are a courtesy, not a control: they save a round trip and
 * give a faster answer for the two mistakes people actually make. The server
 * re-checks everything and is the only opinion that counts.
 */

const ACCEPTED_MIMES: readonly string[] = ALLOWED_UPLOADS.map((a) => a.mime);

export function describeUnacceptableFile(file: File): string | null {
  if (!ACCEPTED_MIMES.includes(file.type)) {
    // Worth naming SVG specifically - it is the one people are surprised by.
    return file.type === "image/svg+xml"
      ? "SVG cannot be uploaded: it can carry scripts, and these files are served from your own site."
      : "Only JPEG, PNG, GIF and WebP images can be uploaded.";
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return `That file is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_UPLOAD_BYTES)}.`;
  }

  if (file.size === 0) return "That file is empty.";

  return null;
}

/** The first acceptable-looking image in a drop, or null. */
export function imageFromDrop(dataTransfer: DataTransfer): File | null {
  return Array.from(dataTransfer.files).find((f) => f.type.startsWith("image/")) ?? null;
}

export type UploadOutcome =
  | { ok: true; item: MediaItem }
  | { ok: false; message: string };

export function useMediaUpload() {
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (file: File, alt: string): Promise<UploadOutcome> => {
      const localProblem = describeUnacceptableFile(file);
      if (localProblem) return { ok: false, message: localProblem };

      const formData = new FormData();
      formData.append("file", file);
      formData.append("alt", alt);

      setUploading(true);
      try {
        const result = await uploadMediaAction({ status: "idle" }, formData);

        if (result.status !== "uploaded" || !result.item) {
          return {
            ok: false,
            message: result.message ?? "The upload failed.",
          };
        }

        return { ok: true, item: result.item };
      } catch (error) {
        // A Server Action can fail at the network layer, before it returns a
        // state at all. Without this the editor would simply hang on "Uploading".
        console.error("upload failed:", error);
        return { ok: false, message: "The upload could not be sent. Are you still signed in?" };
      } finally {
        setUploading(false);
      }
    },
    []
  );

  return { upload, uploading };
}

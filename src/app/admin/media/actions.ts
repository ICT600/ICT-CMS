"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import {
  buildStoredFilename,
  checkUpload,
  deleteUpload,
  saveUpload,
} from "@/lib/media";
import { getCurrentProject } from "@/lib/project";

export type UploadState = {
  status: "idle" | "error" | "uploaded";
  message?: string;
};

export async function uploadMediaAction(
  _prevState: UploadState,
  formData: FormData
): Promise<UploadState> {
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return { status: "error", message: "Choose an image to upload." };
  }

  const project = await getCurrentProject();

  if (!project) {
    return { status: "error", message: "No project exists yet." };
  }

  // Read once, then validate the bytes rather than the browser's claims.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(file.type, bytes.byteLength, bytes);

  if (!check.ok) {
    return { status: "error", message: check.message };
  }

  const storedFilename = buildStoredFilename(file.name, check.ext);

  let url: string;
  try {
    url = await saveUpload(storedFilename, bytes);
  } catch (error) {
    console.error("saveUpload failed:", error);
    return {
      status: "error",
      message: "Could not write the file. Check the folder is writable.",
    };
  }

  try {
    await db.media.create({
      data: {
        projectId: project.id,
        // The original name is kept as a human label only; `url` is what is
        // actually on disk.
        filename: file.name,
        url,
        mimeType: check.mime,
        size: bytes.byteLength,
        alt: "",
      },
    });
  } catch (error) {
    // Don't leave an orphan file behind if the row could not be written.
    await deleteUpload(url);
    console.error("media.create failed:", error);
    return { status: "error", message: "Could not save the file's details." };
  }

  revalidatePath("/admin/media");
  revalidatePath("/admin");

  return { status: "uploaded", message: `Uploaded ${file.name}.` };
}

export async function updateMediaAltAction(
  id: string,
  alt: string
): Promise<{ ok: boolean; message?: string }> {
  try {
    await db.media.update({
      where: { id },
      data: { alt: alt.trim().slice(0, 300) },
    });
  } catch (error) {
    console.error("updateMediaAltAction failed:", error);
    return { ok: false, message: "Could not save the alt text." };
  }

  revalidatePath("/admin/media");
  return { ok: true };
}

/**
 * How many pages reference this file.
 *
 * A text search over the stored JSON rather than a structured query: the URL
 * appears as a plain string value inside `content`, and this is only used to
 * warn someone before they delete something still in use.
 */
export async function countMediaUsage(url: string): Promise<number> {
  const rows = await db.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count
    FROM "Page"
    WHERE content::text LIKE ${"%" + url + "%"}
  `;

  return Number(rows[0]?.count ?? 0);
}

export async function deleteMediaAction(
  id: string
): Promise<{ ok: boolean; message?: string }> {
  const media = await db.media.findUnique({ where: { id } });

  if (!media) return { ok: true };

  try {
    await db.media.delete({ where: { id } });
    await deleteUpload(media.url);
  } catch (error) {
    console.error("deleteMediaAction failed:", error);
    return { ok: false, message: "Could not delete that file." };
  }

  revalidatePath("/admin/media");
  revalidatePath("/admin");

  return { ok: true };
}

export type MediaItem = {
  id: string;
  filename: string;
  url: string;
  alt: string;
  size: number;
};

/** Used by the editor's image picker, which cannot query the database itself. */
export async function listMediaAction(): Promise<MediaItem[]> {
  const project = await getCurrentProject();
  if (!project) return [];

  const media = await db.media.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return media.map((item) => ({
    id: item.id,
    filename: item.filename,
    url: item.url,
    alt: item.alt ?? "",
    size: item.size ?? 0,
  }));
}

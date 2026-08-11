"use server";

import { revalidatePath } from "next/cache";

import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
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
  /**
   * The row that was just created.
   *
   * The Media screen ignores this - it re-renders from the database anyway.
   * The editor's picker needs it, because it has to select the new image the
   * moment it arrives. Returning it here is what lets both entry points share
   * one action instead of growing a second, editor-only upload path.
   */
  item?: MediaItem;
};

export async function uploadMediaAction(
  _prevState: UploadState,
  formData: FormData
): Promise<UploadState> {
  // Without this, anyone who can reach the server could write files into
  // public/uploads — an unauthenticated file drop on your own domain.
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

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

  // Optional, and only the editor sends it: the picker asks for alt text at
  // the moment of upload, which is when you actually know what the picture is.
  // The Media screen omits the field and gets today's behaviour, an empty alt
  // edited in place afterwards.
  const alt = String(formData.get("alt") ?? "").trim().slice(0, 300);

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

  let created;
  try {
    created = await db.media.create({
      data: {
        projectId: project.id,
        // The original name is kept as a human label only; `url` is what is
        // actually on disk.
        filename: file.name,
        url,
        mimeType: check.mime,
        size: bytes.byteLength,
        alt,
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

  return {
    status: "uploaded",
    message: `Uploaded ${file.name}.`,
    item: toMediaItem(created),
  };
}

export async function updateMediaAltAction(
  id: string,
  alt: string
): Promise<{ ok: boolean; message?: string }> {
  if (!(await getActionUser())) return { ok: false, message: NOT_SIGNED_IN };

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
  if (!(await getActionUser())) return 0;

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
  if (!(await getActionUser())) return { ok: false, message: NOT_SIGNED_IN };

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

/** The browser-facing shape of a Media row. Kept in one place so the list and
 * a fresh upload can never describe the same file differently. */
function toMediaItem(row: {
  id: string;
  filename: string;
  url: string;
  alt: string | null;
  size: number | null;
}): MediaItem {
  return {
    id: row.id,
    filename: row.filename,
    url: row.url,
    alt: row.alt ?? "",
    size: row.size ?? 0,
  };
}

/** Used by the editor's image picker, which cannot query the database itself. */
export async function listMediaAction(): Promise<MediaItem[]> {
  if (!(await getActionUser())) return [];

  const project = await getCurrentProject();
  if (!project) return [];

  const media = await db.media.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return media.map(toMediaItem);
}

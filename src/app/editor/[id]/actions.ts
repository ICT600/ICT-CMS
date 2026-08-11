"use server";

import { revalidatePath } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import type { RevisionSource } from "@/generated/prisma/enums";
import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { countComponents, parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";
import { snapshotBeforeSave } from "@/lib/revisions";
import type { PageDocument } from "@/lib/blocks/schema";

export type SaveResult =
  | { ok: true; document: PageDocument; componentCount: number }
  | { ok: false; message: string };

/**
 * What the editor says produced this save. A label for the history, nothing
 * more - it grants no permission and changes no behaviour, so accepting it
 * from the client costs nothing beyond validating its shape.
 */
export type SaveOrigin = { source?: string; note?: string };

const REVISION_SOURCES: readonly string[] = ["MANUAL", "AI", "RESTORE"];

function toRevisionSource(value: string | undefined): RevisionSource {
  return REVISION_SOURCES.includes(value ?? "")
    ? (value as RevisionSource)
    : "MANUAL";
}

/**
 * Persist the editor's document.
 *
 * The client sends its in-memory document, but this action does NOT trust it.
 * Server Actions are reachable by any POST request, and even our own editor
 * could send something stale after a schema change. So the payload goes back
 * through `parsePageDocument` here - unknown component types are dropped and
 * every prop is re-validated against the current definitions - and it is the
 * *parsed* result that gets stored.
 *
 * The parsed document is returned so the editor can sync its state to exactly
 * what is now in the database, rather than assuming its own copy was accepted.
 */
export async function savePageContentAction(
  pageId: string,
  document: unknown,
  origin?: SaveOrigin
): Promise<SaveResult> {
  const user = await getActionUser();

  if (!user) {
    return { ok: false, message: NOT_SIGNED_IN };
  }

  if (typeof pageId !== "string" || pageId.length === 0) {
    return { ok: false, message: "Missing page id." };
  }

  const parsed = parsePageDocument(document);

  // Snapshot what is about to be replaced. Deliberately before the write and
  // deliberately unable to fail the save - see lib/revisions.ts.
  await snapshotBeforeSave(
    pageId,
    { id: user.id, email: user.email },
    toRevisionSource(origin?.source),
    origin?.note
  );

  try {
    await db.page.update({
      where: { id: pageId },
      data: { content: parsed as unknown as Prisma.InputJsonValue },
    });
  } catch (error) {
    console.error("savePageContentAction failed:", error);
    return {
      ok: false,
      message:
        "Could not save. Check that the database is running, then try again.",
    };
  }

  revalidatePath(`/editor/${pageId}`);
  revalidatePath(`/admin/pages/${pageId}`);
  revalidatePath(`/admin/pages/${pageId}/revisions`);
  revalidatePath(`/preview/${pageId}`);
  revalidatePath("/admin/pages");

  return {
    ok: true,
    document: parsed,
    componentCount: countComponents(parsed),
  };
}

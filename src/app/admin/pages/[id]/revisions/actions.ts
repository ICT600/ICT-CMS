"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Prisma } from "@/generated/prisma/client";
import { getActionUser } from "@/lib/auth/guard";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";
import { snapshotBeforeSave } from "@/lib/revisions";

/**
 * Put a page back to an earlier revision.
 *
 * Restoring is itself a save: the version being replaced is snapshotted first,
 * so restoring never destroys what came after and a restore can be undone the
 * same way as anything else. That is the difference between a history and a
 * trapdoor.
 */
export async function restoreRevisionAction(
  formData: FormData
): Promise<void> {
  const user = await getActionUser();
  if (!user) redirect("/login");

  const revisionId = String(formData.get("revisionId") ?? "");
  const pageId = String(formData.get("pageId") ?? "");

  if (!revisionId || !pageId) return;

  const revision = await db.pageRevision.findUnique({
    where: { id: revisionId },
  });

  // Belt and braces: a revision id from the form must belong to the page it
  // claims, or one page could be overwritten with another's content.
  if (!revision || revision.pageId !== pageId) {
    redirect(`/admin/pages/${pageId}/revisions?error=notfound`);
  }

  // Re-validate on the way back in. A revision stored before a block schema
  // change may contain component types or props that no longer exist, and old
  // history must not be a route around today's rules.
  const document = parsePageDocument(revision.content);

  await snapshotBeforeSave(
    pageId,
    { id: user.id, email: user.email },
    "RESTORE",
    `Restored the version from ${revision.createdAt.toISOString()}`
  );

  try {
    await db.page.update({
      where: { id: pageId },
      data: { content: document as unknown as Prisma.InputJsonValue },
    });
  } catch (error) {
    console.error("restoreRevisionAction failed:", error);
    redirect(`/admin/pages/${pageId}/revisions?error=save`);
  }

  revalidatePath(`/admin/pages/${pageId}/revisions`);
  revalidatePath(`/admin/pages/${pageId}`);
  revalidatePath(`/editor/${pageId}`);
  revalidatePath(`/preview/${pageId}`);
  revalidatePath("/admin/pages");

  redirect(`/admin/pages/${pageId}/revisions?restored=1`);
}

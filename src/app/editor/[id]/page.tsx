import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PageEditor } from "@/components/editor/page-editor";
import { requireUser } from "@/lib/auth/guard";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Editor" };

/**
 * The visual editor route.
 *
 * Deliberately OUTSIDE /admin: the editor wants the full window, and the admin
 * sidebar, topbar and page padding would all fight it. This is the same reason
 * WordPress opens its block editor as a separate full-screen view.
 *
 * This Server Component does the database read, then hands a plain document to
 * the Client Component that does the editing.
 */
export default async function EditorPage(props: PageProps<"/editor/[id]">) {
  const { id } = await props.params;

  // The editor is outside /admin, so it does not inherit that layout's check.
  await requireUser(`/editor/${id}`);

  const page = await db.page.findUnique({ where: { id } });

  if (!page) notFound();

  return (
    <PageEditor
      pageId={page.id}
      pageTitle={page.title}
      pageSlug={page.slug}
      initialDocument={parsePageDocument(page.content)}
    />
  );
}

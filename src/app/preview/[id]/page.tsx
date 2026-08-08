import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PageRenderer } from "@/components/renderer";
import { db } from "@/lib/db";
import { parsePageDocument } from "@/lib/blocks/document";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Preview" };

/**
 * Full-page preview.
 *
 * Deliberately OUTSIDE /admin so the admin sidebar and topbar are not part of
 * the layout - what you see here is the page itself, rendered by the same
 * PageRenderer the public site will use. Only the slim bar at the top is ours,
 * and Phase 9 turns it into the desktop/tablet/mobile switcher.
 */
export default async function PreviewPage(props: PageProps<"/preview/[id]">) {
  const { id } = await props.params;

  const page = await db.page.findUnique({ where: { id } });

  if (!page) notFound();

  const document = parsePageDocument(page.content);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-2 text-sm">
        <div className="flex items-center gap-2 text-neutral-600">
          <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-xs font-medium text-white">
            Preview
          </span>
          <span className="font-medium text-neutral-900">{page.title}</span>
          <span className="font-mono text-xs text-neutral-500">
            /{page.slug}
          </span>
        </div>
        <Link
          href={`/admin/pages/${page.id}`}
          className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-neutral-700 transition-colors hover:bg-neutral-50"
        >
          Back to editor
        </Link>
      </div>

      {document.children.length === 0 ? (
        <div className="grid min-h-[60vh] place-items-center px-6 text-center">
          <div>
            <p className="text-neutral-900">This page has no components yet.</p>
            <p className="mt-1 text-sm text-neutral-500">
              Add some in the editor, or generate them with AI.
            </p>
          </div>
        </div>
      ) : (
        <PageRenderer document={document} />
      )}
    </>
  );
}

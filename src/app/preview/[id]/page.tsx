import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { DevicePreview } from "@/components/preview/device-preview";
import { requireUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Preview" };

/**
 * Preview, with a device switcher.
 *
 * Deliberately outside /admin so the admin sidebar and topbar are not part of
 * the layout. The bar at the top is the only chrome; the page itself renders
 * inside an iframe (see the frame route for why).
 */
export default async function PreviewPage(props: PageProps<"/preview/[id]">) {
  const { id } = await props.params;

  // Preview shows unpublished drafts, so it needs the same protection as the
  // editor.
  await requireUser(`/preview/${id}`);

  const page = await db.page.findUnique({ where: { id } });

  if (!page) notFound();

  const published = page.status === "PUBLISHED";

  return (
    <div className="flex h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-100 px-4 py-2 text-sm">
        <div className="flex items-center gap-2 text-neutral-600">
          <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-xs font-medium text-white">
            Preview
          </span>
          <span className="font-medium text-neutral-900">{page.title}</span>
          <span className="font-mono text-xs text-neutral-500">
            /{page.slug}
          </span>
          {!published ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
              Draft — not on the public site
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {published ? (
            <Link
              href={`/${page.slug}`}
              target="_blank"
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              View live
            </Link>
          ) : null}
          <Link
            href={`/editor/${page.id}`}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Back to editor
          </Link>
        </div>
      </div>

      <DevicePreview src={`/preview/${page.id}/frame`} />
    </div>
  );
}

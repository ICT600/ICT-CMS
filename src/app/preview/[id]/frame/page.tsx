import { notFound } from "next/navigation";

import { PageRenderer } from "@/components/renderer";
import { requireUser } from "@/lib/auth/guard";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * The page with no chrome at all, for the preview iframe to load.
 *
 * The device switcher works by resizing this iframe. That matters: CSS media
 * queries respond to the *viewport*, and an iframe has its own. Narrowing a
 * plain <div> would change the layout width without ever crossing a
 * breakpoint, so `sm:` and `lg:` rules would stay on the desktop side and the
 * preview would quietly lie about what a phone shows.
 */
export default async function PreviewFramePage(
  props: PageProps<"/preview/[id]/frame">
) {
  const { id } = await props.params;

  // Checked here too, not just on the page that embeds this. The iframe's URL
  // is a route of its own and can be requested directly.
  await requireUser();

  const page = await db.page.findUnique({ where: { id } });

  if (!page) notFound();

  const document = parsePageDocument(page.content);

  if (document.children.length === 0) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="text-neutral-900">This page has no components yet.</p>
          <p className="mt-1 text-sm text-neutral-500">
            Add some in the editor, or generate them with AI.
          </p>
        </div>
      </div>
    );
  }

  return <PageRenderer document={document} />;
}

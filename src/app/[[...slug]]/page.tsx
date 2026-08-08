import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PageRenderer } from "@/components/renderer";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/project";

/**
 * The public website.
 *
 * An optional catch-all, so one file serves "/" and every published page.
 * Static segments win over a catch-all in Next.js routing, so /admin, /editor
 * and /preview still resolve to their own routes and are never treated as page
 * slugs. `admin`, `api` and `_next` are also refused as slugs when a page is
 * created, so a page cannot be made that would shadow the CMS.
 *
 * Rendering is dynamic for now: correctness first, and a published page must
 * never serve a stale copy after an edit. Caching this route with
 * revalidate-on-save is a worthwhile V2 change.
 */
export const dynamic = "force-dynamic";

/** "/" means the page whose slug is "home". */
function resolveSlug(segments: string[] | undefined): string {
  if (!segments || segments.length === 0) return "home";
  return segments.join("/");
}

async function findPublishedPage(slug: string) {
  const project = await getCurrentProject();
  if (!project) return null;

  return db.page.findFirst({
    where: { projectId: project.id, slug, status: "PUBLISHED" },
  });
}

export async function generateMetadata(
  props: PageProps<"/[[...slug]]">
): Promise<Metadata> {
  const { slug } = await props.params;
  const page = await findPublishedPage(resolveSlug(slug));

  if (!page) return { title: "Not found" };

  const project = await getCurrentProject();

  return {
    // Absolute, so the admin's "· AI CMS" template does not leak onto the
    // public site.
    title: { absolute: project ? `${page.title} — ${project.name}` : page.title },
    description: project?.description ?? undefined,
  };
}

export default async function PublicPage(props: PageProps<"/[[...slug]]">) {
  const { slug } = await props.params;
  const resolved = resolveSlug(slug);

  const project = await getCurrentProject();

  // Nothing set up yet: a person visiting their own new install should get a
  // pointer, not a 404.
  if (!project) return <NotSetUp />;

  const page = await findPublishedPage(resolved);

  // A draft is indistinguishable from a missing page to the public, which is
  // what "draft" should mean.
  if (!page) notFound();

  const document = parsePageDocument(page.content);

  return <PageRenderer document={document} />;
}

function NotSetUp() {
  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 px-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          Nothing here yet
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          This CMS has not been set up.
        </p>
        <Link
          href="/admin"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Open dashboard
        </Link>
      </div>
    </main>
  );
}

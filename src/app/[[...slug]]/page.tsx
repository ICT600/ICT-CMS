import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PageRenderer } from "@/components/renderer";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";
import { isMissingTable } from "@/lib/installation";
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

/**
 * The project, or null if this database has never been migrated.
 *
 * Between unzipping the CMS and finishing the installer, the public site is
 * reachable and its tables do not exist yet. Letting that throw would greet a
 * new operator with a 500 on their own homepage; answering "no project" gets
 * them the "nothing here yet" screen and a link to the admin instead.
 */
async function findProject() {
  try {
    return await getCurrentProject();
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
}

async function findPublishedPage(slug: string) {
  const project = await findProject();
  if (!project) return null;

  return db.page.findFirst({
    where: { projectId: project.id, slug, status: "PUBLISHED" },
  });
}

export async function generateMetadata(
  props: PageProps<"/[[...slug]]">
): Promise<Metadata> {
  const { slug } = await props.params;
  const resolved = resolveSlug(slug);
  const page = await findPublishedPage(resolved);

  if (!page) return { title: "Not found" };

  const project = await findProject();

  // The site URL from Settings, when one has been set, is what lets Next.js
  // turn relative metadata into absolute URLs. Without it we simply omit the
  // canonical link rather than guess at a domain - a wrong canonical is worse
  // than none, because it tells search engines the real page is somewhere else.
  const base = safeBaseUrl(project?.siteUrl);

  return {
    // Absolute, so the admin's "· AI CMS" template does not leak onto the
    // public site.
    title: { absolute: project ? `${page.title} — ${project.name}` : page.title },
    description: project?.description ?? undefined,
    ...(base
      ? {
          metadataBase: base,
          alternates: { canonical: resolved === "home" ? "/" : `/${resolved}` },
        }
      : {}),
  };
}

/**
 * Settings validates the URL before storing it, but this value is read on
 * every public request and a throw here would take the whole page down. A
 * malformed row - restored from an old backup, or edited in psql - costs a
 * canonical link, not the site.
 */
function safeBaseUrl(siteUrl: string | null | undefined): URL | null {
  if (!siteUrl) return null;
  try {
    return new URL(siteUrl);
  } catch {
    return null;
  }
}

export default async function PublicPage(props: PageProps<"/[[...slug]]">) {
  const { slug } = await props.params;
  const resolved = resolveSlug(slug);

  const project = await findProject();

  // Nothing set up yet: a person visiting their own new install should get a
  // pointer, not a 404.
  if (!project) return <NotSetUp />;

  const page = await findPublishedPage(resolved);

  if (!page) {
    // A freshly installed site has a project but nothing published yet, and
    // its owner's first act is to visit its address. A 404 there reads as a
    // broken install rather than an empty one — so the root says so plainly.
    // Any other slug still 404s: "not published" must stay indistinguishable
    // from "does not exist".
    if (resolved === "home" && (await db.page.count({ where: { projectId: project.id, status: "PUBLISHED" } })) === 0) {
      return <NoPagesYet name={project.name} />;
    }

    // A draft is indistinguishable from a missing page to the public, which is
    // what "draft" should mean.
    notFound();
  }

  const document = parsePageDocument(page.content);

  return <PageRenderer document={document} />;
}

function NoPagesYet({ name }: { name: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 px-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          {name}
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          This site is installed but has nothing published yet. Create a page in
          the admin and publish it, and it will appear here.
        </p>
        <Link
          href="/admin/pages/new"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Create your first page
        </Link>
      </div>
    </main>
  );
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

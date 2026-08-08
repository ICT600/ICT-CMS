import { db } from "@/lib/db";

/**
 * This CMS manages exactly one website, so "the project" is simply the first
 * Project row. Wrapping that assumption in a function means that if we ever
 * support multiple sites, only this file has to change.
 *
 * Returns null when the CMS has not been set up yet - callers should handle
 * that rather than assume a project exists.
 */
export async function getCurrentProject() {
  return db.project.findFirst({ orderBy: { createdAt: "asc" } });
}

/** Counts shown on the dashboard, fetched in one round trip. */
export async function getProjectStats(projectId: string) {
  const [pages, published, drafts, media] = await Promise.all([
    db.page.count({ where: { projectId } }),
    db.page.count({ where: { projectId, status: "PUBLISHED" } }),
    db.page.count({ where: { projectId, status: "DRAFT" } }),
    db.media.count({ where: { projectId } }),
  ]);

  return { pages, published, drafts, media };
}

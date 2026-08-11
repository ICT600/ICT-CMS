import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { RevisionSource } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

/**
 * Page revisions - the durable half of undo.
 *
 * The editor's own undo lives in browser memory and dies on reload. This does
 * not, which is what makes it the safety net for Phases 16 and 17, where an AI
 * instruction can rewrite an entire page or a site-wide template at once.
 *
 * **A revision holds the content a page had BEFORE a save replaced it.**
 * Snapshotting the outgoing version rather than the incoming one means every
 * row is a distinct state you can return to, and the current page is never
 * stored twice. The trade is that a page saved once has one revision - the
 * empty document it started as - which is correct, if briefly uninteresting.
 */

/**
 * How many revisions to keep per page.
 *
 * An env var rather than a settings row: it is an operator's disk-space
 * decision, not an editorial one, and it must be readable before any database
 * query. 0 disables revisions entirely.
 */
export function revisionLimit(): number {
  const raw = process.env.PAGE_REVISION_LIMIT;
  if (raw === undefined || raw.trim() === "") return 20;

  const parsed = Number.parseInt(raw, 10);

  // A typo must not silently switch history off, so anything unparseable
  // falls back to the default rather than to zero.
  if (!Number.isFinite(parsed) || parsed < 0) return 20;

  return parsed;
}

export type RevisionAuthor = { id: string; email: string };

/**
 * Record the page's current content as a revision, then drop anything beyond
 * the retention limit.
 *
 * Call this BEFORE writing new content. Returns quietly if the page has gone
 * or revisions are disabled - a snapshot failure must never be the reason a
 * save fails, because that would trade a working editor for a history feature.
 */
export async function snapshotBeforeSave(
  pageId: string,
  author: RevisionAuthor,
  source: RevisionSource,
  note?: string | null
): Promise<void> {
  const limit = revisionLimit();
  if (limit === 0) return;

  try {
    const page = await db.page.findUnique({
      where: { id: pageId },
      select: { title: true, content: true },
    });

    if (!page) return;

    await db.pageRevision.create({
      data: {
        pageId,
        title: page.title,
        content: page.content as Prisma.InputJsonValue,
        source,
        // Long enough for a real instruction, short enough not to become a
        // second content column.
        note: note?.trim().slice(0, 500) || null,
        userId: author.id,
        userEmail: author.email,
      },
    });

    await pruneRevisions(pageId, limit);
  } catch (error) {
    console.error("snapshotBeforeSave failed:", error);
  }
}

/**
 * Keep only the newest `limit` revisions for a page.
 *
 * Pruning happens on write rather than on a schedule. A cron job is one more
 * thing to install and one more thing to forget; doing it here means the table
 * is bounded at every moment, with no operator step at all.
 */
async function pruneRevisions(pageId: string, limit: number): Promise<void> {
  const survivors = await db.pageRevision.findMany({
    where: { pageId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true },
  });

  await db.pageRevision.deleteMany({
    where: { pageId, id: { notIn: survivors.map((row) => row.id) } },
  });
}

export type RevisionSummary = {
  id: string;
  title: string;
  source: RevisionSource;
  note: string | null;
  userEmail: string;
  createdAt: Date;
  componentCount: number;
};

/** The list shown on the revisions screen. Content is not sent - it is large. */
export async function listRevisions(pageId: string): Promise<RevisionSummary[]> {
  const rows = await db.pageRevision.findMany({
    where: { pageId },
    orderBy: { createdAt: "desc" },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    source: row.source,
    note: row.note,
    userEmail: row.userEmail,
    createdAt: row.createdAt,
    componentCount: countChildren(row.content),
  }));
}

/** Component count without trusting the stored shape - old rows may predate a change. */
function countChildren(content: unknown): number {
  if (typeof content !== "object" || content === null) return 0;
  const children = (content as { children?: unknown }).children;
  return Array.isArray(children) ? children.length : 0;
}

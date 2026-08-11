import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { restoreRevisionAction } from "@/app/admin/pages/[id]/revisions/actions";
import { buttonStyles } from "@/components/ui/button";
import type { RevisionSource } from "@/generated/prisma/enums";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { diffDocuments } from "@/lib/blocks/diff";
import { parsePageDocument } from "@/lib/blocks/document";
import { db } from "@/lib/db";
import { listRevisions, revisionLimit } from "@/lib/revisions";

export const metadata: Metadata = { title: "Revisions" };

const SOURCE_LABEL: Record<RevisionSource, string> = {
  MANUAL: "Edited",
  AI: "AI",
  RESTORE: "Restored",
};

export default async function PageRevisionsPage(
  props: PageProps<"/admin/pages/[id]/revisions">
) {
  const { id } = await props.params;
  const search = await props.searchParams;

  const page = await db.page.findUnique({ where: { id } });
  if (!page) notFound();

  const revisions = await listRevisions(page.id);
  const compareId = typeof search.compare === "string" ? search.compare : null;

  const current = parsePageDocument(page.content);

  // Only fetch the heavy content column for the one revision being compared.
  const comparing = compareId
    ? await db.pageRevision.findUnique({ where: { id: compareId } })
    : null;

  const diff =
    comparing && comparing.pageId === page.id
      ? diffDocuments(parsePageDocument(comparing.content), current)
      : null;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Revisions"
        description={`Earlier versions of "${page.title}". Each save records what the page looked like before it.`}
        action={
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/pages/${page.id}`}
              className={buttonStyles.secondary}
            >
              Page settings
            </Link>
            <Link href={`/editor/${page.id}`} className={buttonStyles.primary}>
              ← Back to editor
            </Link>
          </div>
        }
      />

      {search.restored ? (
        <p
          role="status"
          className="mb-5 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
        >
          Restored. The version you were on was saved as a revision first, so
          this can be undone.
        </p>
      ) : null}

      {search.error ? (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {search.error === "notfound"
            ? "That revision no longer exists."
            : "Could not restore that revision. Check the database is running."}
        </p>
      ) : null}

      {revisions.length === 0 ? (
        <EmptyState
          title="No revisions yet"
          description="A revision is recorded each time this page is saved, holding what it looked like beforehand. Save once in the editor and one will appear here."
        />
      ) : (
        <div className="space-y-3">
          {revisions.map((revision) => {
            const selected = revision.id === compareId;

            return (
              <Card key={revision.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-900">
                      <time dateTime={revision.createdAt.toISOString()}>
                        {revision.createdAt.toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                      <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-normal text-neutral-600">
                        {SOURCE_LABEL[revision.source]}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {revision.userEmail} ·{" "}
                      {revision.componentCount === 1
                        ? "1 component"
                        : `${revision.componentCount} components`}
                      {revision.title !== page.title
                        ? ` · titled "${revision.title}"`
                        : ""}
                    </p>
                    {revision.note ? (
                      <p className="mt-1.5 max-w-lg text-xs text-neutral-600 italic">
                        “{revision.note}”
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={
                        selected
                          ? `/admin/pages/${page.id}/revisions`
                          : `/admin/pages/${page.id}/revisions?compare=${revision.id}`
                      }
                      className={buttonStyles.secondary}
                    >
                      {selected ? "Hide changes" : "Compare with current"}
                    </Link>

                    <form action={restoreRevisionAction}>
                      <input type="hidden" name="revisionId" value={revision.id} />
                      <input type="hidden" name="pageId" value={page.id} />
                      <button type="submit" className={buttonStyles.secondary}>
                        Restore
                      </button>
                    </form>
                  </div>
                </div>

                {selected && diff ? (
                  <div className="mt-4 border-t border-neutral-200 pt-4">
                    {diff.identical ? (
                      <p className="text-sm text-neutral-500">
                        Identical to the page as it is now.
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-neutral-700">
                          Restoring this would{" "}
                          {describe(diff.totals)}.
                        </p>
                        <ul className="mt-3 space-y-1.5">
                          {diff.changes.map((change) => (
                            <li
                              key={`${change.id}-${change.kind}`}
                              className="flex flex-wrap items-baseline gap-x-2 text-sm"
                            >
                              <span
                                className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                                  change.kind === "removed"
                                    ? "bg-green-100 text-green-800"
                                    : change.kind === "added"
                                      ? "bg-red-100 text-red-800"
                                      : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {restoreVerb(change.kind)}
                              </span>
                              <span className="font-medium text-neutral-800">
                                {change.label}
                              </span>
                              {change.fields.length > 0 ? (
                                <span className="text-xs text-neutral-500">
                                  {change.fields.join(", ")}
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ) : null}
              </Card>
            );
          })}

          <p className="pt-2 text-xs text-neutral-500">
            The newest {revisionLimit()} revisions of a page are kept; older
            ones are removed automatically. Set{" "}
            <code className="font-mono">PAGE_REVISION_LIMIT</code> to change
            that.
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * The labels are written from the reader's point of view — what restoring
 * would do — not from the diff's. A component missing from the page now is
 * one that restoring brings *back*, so it reads "restores", in green.
 */
function restoreVerb(kind: string): string {
  if (kind === "removed") return "restores";
  if (kind === "added") return "deletes";
  if (kind === "moved") return "moves";
  return "changes";
}

function describe(totals: {
  added: number;
  removed: number;
  changed: number;
  moved: number;
}): string {
  const parts: string[] = [];

  if (totals.removed) parts.push(`bring back ${totals.removed}`);
  if (totals.added) parts.push(`delete ${totals.added}`);
  if (totals.changed) parts.push(`change ${totals.changed}`);
  if (totals.moved) parts.push(`move ${totals.moved}`);

  const list =
    parts.length > 1
      ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
      : parts[0];

  return `${list} component${
    totals.added + totals.removed + totals.changed + totals.moved === 1
      ? ""
      : "s"
  }`;
}

import Link from "next/link";
import type { Metadata } from "next";

import { DeletePageButton } from "@/components/admin/delete-page-button";
import { buttonStyles } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/project";

export const metadata: Metadata = { title: "Pages" };

export default async function AdminPagesPage(
  props: PageProps<"/admin/pages">
) {
  // searchParams is a Promise in Next 16 - synchronous access was removed.
  const params = await props.searchParams;
  const justDeleted = params.deleted === "1";
  const savedId = typeof params.saved === "string" ? params.saved : null;

  const project = await getCurrentProject();

  if (!project) {
    return (
      <>
        <PageHeader title="Pages" />
        <EmptyState
          title="No project yet"
          description="Create a project before adding pages."
          action={
            <code className="rounded-lg bg-neutral-900 px-3 py-2 font-mono text-xs text-white">
              npm run db:seed
            </code>
          }
        />
      </>
    );
  }

  const pages = await db.page.findMany({
    where: { projectId: project.id },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <>
      <PageHeader
        title="Pages"
        description="Create, edit and publish the pages of your website."
        action={
          <Link href="/admin/pages/new" className={buttonStyles.primary}>
            <Icon name="plus" className="size-4" />
            New page
          </Link>
        }
      />

      {justDeleted ? <Notice>Page deleted.</Notice> : null}
      {savedId ? <Notice>Changes saved.</Notice> : null}

      {pages.length === 0 ? (
        <EmptyState
          title="No pages yet"
          description="Create your first page to get started."
          action={
            <Link href="/admin/pages/new" className={buttonStyles.primary}>
              <Icon name="plus" className="size-4" />
              New page
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-left">
                <th className="px-5 py-3 font-medium text-neutral-600">Title</th>
                <th className="hidden px-5 py-3 font-medium text-neutral-600 sm:table-cell">
                  Slug
                </th>
                <th className="px-5 py-3 font-medium text-neutral-600">Status</th>
                <th className="hidden px-5 py-3 font-medium text-neutral-600 lg:table-cell">
                  Updated
                </th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {pages.map((page) => (
                <tr
                  key={page.id}
                  className="border-b border-neutral-100 last:border-0"
                >
                  <td className="px-5 py-3">
                    <Link
                      href={`/editor/${page.id}`}
                      className="font-medium text-neutral-900 hover:underline"
                    >
                      {page.title}
                    </Link>
                  </td>
                  <td className="hidden px-5 py-3 font-mono text-xs text-neutral-500 sm:table-cell">
                    /{page.slug}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={page.status} />
                  </td>
                  <td className="hidden px-5 py-3 text-neutral-500 lg:table-cell">
                    {page.updatedAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/editor/${page.id}`}
                        className={buttonStyles.secondary}
                      >
                        Edit
                      </Link>
                      <Link
                        href={`/admin/pages/${page.id}`}
                        className={`${buttonStyles.secondary} hidden sm:inline-flex`}
                      >
                        Settings
                      </Link>
                      <DeletePageButton id={page.id} title={page.title} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800">
      {children}
    </div>
  );
}

function StatusBadge({ status }: { status: "DRAFT" | "PUBLISHED" }) {
  const published = status === "PUBLISHED";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        published
          ? "bg-green-100 text-green-800"
          : "bg-neutral-100 text-neutral-600"
      }`}
    >
      {published ? "Published" : "Draft"}
    </span>
  );
}

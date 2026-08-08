import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { updatePageAction } from "@/app/admin/pages/actions";
import { DeletePageButton } from "@/components/admin/delete-page-button";
import { PageForm } from "@/components/admin/page-form";
import { Card, PageHeader } from "@/components/ui/card";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditPagePage(
  props: PageProps<"/admin/pages/[id]">
) {
  // params is a Promise in Next 16 - synchronous access was removed in v16.
  const { id } = await props.params;

  const page = await db.page.findUnique({ where: { id } });

  if (!page) notFound();

  // Binding the id server-side means it travels with the action reference
  // instead of sitting in a hidden input the browser could tamper with.
  const action = updatePageAction.bind(null, page.id);

  const componentCount = Array.isArray(
    (page.content as { children?: unknown[] })?.children
  )
    ? (page.content as { children: unknown[] }).children.length
    : 0;

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={page.title}
        description="Edit this page's title, URL and publish status."
        action={<DeletePageButton id={page.id} title={page.title} />}
      />

      <PageForm
        action={action}
        initialValues={{
          title: page.title,
          slug: page.slug,
          pageStatus: page.status,
        }}
        submitLabel="Save changes"
      />

      <Card className="mt-8 p-5">
        <h2 className="text-sm font-semibold text-neutral-900">Content</h2>
        <p className="mt-1 text-sm text-neutral-500">
          {componentCount === 0
            ? "This page has no components yet."
            : `${componentCount} component${componentCount === 1 ? "" : "s"}.`}{" "}
          The visual editor arrives in Phase 6.
        </p>
        <pre className="mt-4 max-h-64 overflow-auto rounded-lg bg-neutral-50 p-3 font-mono text-xs text-neutral-600">
          {JSON.stringify(page.content, null, 2)}
        </pre>
      </Card>
    </div>
  );
}

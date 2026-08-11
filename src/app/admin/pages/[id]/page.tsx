import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { updatePageAction } from "@/app/admin/pages/actions";
import { DeletePageButton } from "@/components/admin/delete-page-button";
import { PageForm } from "@/components/admin/page-form";
import { buttonStyles } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { countComponents, parsePageDocument } from "@/lib/blocks/document";
import { getDefinition } from "@/lib/blocks/schema";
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

  // Parse rather than trust: the stored JSON is normalised against the current
  // component definitions, so a stale or hand-edited row still reads cleanly.
  const document = parsePageDocument(page.content);
  const componentCount = countComponents(document);

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={page.title}
        description="Edit this page's title, URL and publish status."
        action={
          <div className="flex items-center gap-2">
            <Link
              href={`/preview/${page.id}`}
              target="_blank"
              className={buttonStyles.secondary}
            >
              <Icon name="external" className="size-3.5" />
              Preview
            </Link>
            <Link
              href={`/admin/pages/${page.id}/revisions`}
              className={buttonStyles.secondary}
            >
              Revisions
            </Link>
            <Link href={`/editor/${page.id}`} className={buttonStyles.primary}>
              Open editor
            </Link>
            <DeletePageButton id={page.id} title={page.title} />
          </div>
        }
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
          Edit them in the{" "}
          <Link
            href={`/editor/${page.id}`}
            className="font-medium text-neutral-900 underline"
          >
            visual editor
          </Link>
          .
        </p>
        {document.children.length > 0 ? (
          <ul className="mt-4 space-y-1.5">
            {document.children.map((node) => (
              <li
                key={node.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 px-3 py-2 text-sm"
              >
                <span className="font-medium text-neutral-800">
                  {getDefinition(node.type)?.label ?? node.type}
                </span>
                <code className="font-mono text-xs text-neutral-400">
                  {node.id}
                </code>
              </li>
            ))}
          </ul>
        ) : null}

        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-neutral-500">
            Show page JSON
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-neutral-50 p-3 font-mono text-xs text-neutral-600">
            {JSON.stringify(document, null, 2)}
          </pre>
        </details>
      </Card>
    </div>
  );
}

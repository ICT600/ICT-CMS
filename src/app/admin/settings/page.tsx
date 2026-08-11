import type { Metadata } from "next";

import { SettingsForm } from "@/components/admin/settings-form";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { getCurrentProject } from "@/lib/project";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const project = await getCurrentProject();

  if (!project) {
    return (
      <>
        <PageHeader title="Settings" />
        <EmptyState
          title="No project yet"
          description="Run `npm run db:seed` to create one, then come back here to name it."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your site's name, what it is about, and where it lives."
      />

      <div className="max-w-2xl space-y-5">
        <SettingsForm
          initialValues={{
            name: project.name,
            description: project.description ?? "",
            siteUrl: project.siteUrl ?? "",
          }}
        />

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">
            Internal identifier
          </h2>
          <p className="mt-2 text-sm text-neutral-600">
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
              {project.slug}
            </code>
          </p>
          <p className="mt-3 text-xs text-neutral-500">
            Fixed at creation and not editable. Nothing on your public site uses
            it — page URLs come from each page&apos;s own slug — so renaming the
            site above does not change it.
          </p>
        </Card>
      </div>
    </>
  );
}

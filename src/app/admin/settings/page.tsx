import type { Metadata } from "next";

import { Card, PageHeader } from "@/components/ui/card";
import { getCurrentProject } from "@/lib/project";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const project = await getCurrentProject();

  return (
    <>
      <PageHeader
        title="Settings"
        description="Project name, description and site URL."
      />
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-neutral-900">
          Current project
        </h2>
        {project ? (
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Name</dt>
              <dd className="truncate font-medium">{project.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Description</dt>
              <dd className="max-w-md truncate text-neutral-700">
                {project.description ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Slug</dt>
              <dd className="font-mono text-xs text-neutral-700">
                {project.slug}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm text-neutral-500">
            No project yet. Run{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
              npm run db:seed
            </code>{" "}
            to create one.
          </p>
        )}
        <p className="mt-5 border-t border-neutral-200 pt-4 text-xs text-neutral-400">
          Editing these values is read-only for now — the settings form arrives
          alongside the setup wizard.
        </p>
      </Card>
    </>
  );
}

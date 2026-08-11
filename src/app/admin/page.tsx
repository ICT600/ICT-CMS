import Link from "next/link";
import type { Metadata } from "next";

import { Card, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { getAiSettings } from "@/lib/ai/provider";
import { getInstallation } from "@/lib/installation";
import { getCurrentProject, getProjectStats } from "@/lib/project";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * The dashboard.
 *
 * This is a Server Component (the default in the App Router). It is an async
 * function that awaits the database directly - no API route, no fetch, no
 * loading spinner. Next.js runs it on the server and sends the finished HTML.
 * That is why importing `db` here is safe: this code never reaches the browser.
 */
export default async function AdminDashboardPage() {
  const project = await getCurrentProject();

  if (!project) {
    return (
      <>
        <PageHeader
          title="Dashboard"
          description="No project has been created yet."
        />
        <EmptyState
          title="This CMS is not set up"
          description="The database is connected, but there is no project row yet. The setup wizard is not built — for now, create a demo project from the terminal."
          action={
            <code className="rounded-lg bg-neutral-900 px-3 py-2 font-mono text-xs text-white">
              npm run db:seed
            </code>
          }
        />
      </>
    );
  }

  const stats = await getProjectStats(project.id);

  // Read on the server and reduced to a boolean plus the model name — the key
  // itself never leaves this function.
  const installation = await getInstallation();
  const aiSettings = await getAiSettings();
  const aiConfigured = Boolean(aiSettings.apiKey);
  const aiModel = aiSettings.model;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={project.description ?? "Overview of your website."}
        action={
          <Link
            href="/admin/pages"
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
          >
            <Icon name="plus" className="size-4" />
            New page
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pages" value={stats.pages} hint="All pages" />
        <StatCard label="Published" value={stats.published} hint="Live on the site" />
        <StatCard label="Drafts" value={stats.drafts} hint="Not yet published" />
        <StatCard label="Media" value={stats.media} hint="Uploaded files" />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">Project</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Name</dt>
              <dd className="truncate font-medium">{project.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Site URL</dt>
              <dd className="truncate text-neutral-700">
                {project.siteUrl ? (
                  <a
                    href={project.siteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs underline underline-offset-2"
                  >
                    {project.siteUrl}
                  </a>
                ) : (
                  <Link
                    href="/admin/settings"
                    className="text-xs text-neutral-400 underline underline-offset-2"
                  >
                    Not set
                  </Link>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">CMS version</dt>
              <dd className="font-mono text-xs text-neutral-700">
                {installation.runningVersion}
                {installation.versionChanged ? (
                  <span
                    className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-amber-800"
                    title={`Installed as ${installation.installedVersion}. Check the update steps in OPERATIONS.md.`}
                  >
                    was {installation.installedVersion}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Created</dt>
              <dd className="text-neutral-700">
                {project.createdAt.toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-900">Status</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="flex items-center gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
                <Icon name="check" className="size-3" />
              </span>
              <span className="text-neutral-700">
                Database connected (PostgreSQL)
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              {aiConfigured ? (
                <>
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-green-100 text-green-700">
                    <Icon name="check" className="size-3" />
                  </span>
                  <span className="text-neutral-700">
                    AI ready ({aiModel})
                  </span>
                </>
              ) : (
                <>
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-400">
                    <Icon name="alert" className="size-3" />
                  </span>
                  <span className="text-neutral-500">
                    AI not configured —{" "}
                    <Link href="/admin/ai" className="underline">
                      add an API key
                    </Link>
                  </span>
                </>
              )}
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}

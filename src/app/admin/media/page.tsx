import type { Metadata } from "next";

import { listMediaAction } from "@/app/admin/media/actions";
import { MediaLibrary } from "@/components/admin/media-library";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { getCurrentProject } from "@/lib/project";

export const metadata: Metadata = { title: "Media" };

export default async function AdminMediaPage() {
  const project = await getCurrentProject();

  if (!project) {
    return (
      <>
        <PageHeader title="Media" />
        <EmptyState
          title="No project yet"
          description="Create a project before uploading files."
          action={
            <code className="rounded-lg bg-neutral-900 px-3 py-2 font-mono text-xs text-white">
              npm run db:seed
            </code>
          }
        />
      </>
    );
  }

  const items = await listMediaAction();

  return (
    <>
      <PageHeader
        title="Media"
        description="Images you can place into pages with the Image component."
      />
      <MediaLibrary items={items} />
    </>
  );
}

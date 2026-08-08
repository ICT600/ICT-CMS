import type { Metadata } from "next";

import { EmptyState, PageHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "Media" };

export default function AdminMediaPage() {
  return (
    <>
      <PageHeader
        title="Media"
        description="Images and files you can place into pages."
      />
      <EmptyState
        title="Not built yet"
        description="Uploads and the media library arrive in Phase 10."
      />
    </>
  );
}

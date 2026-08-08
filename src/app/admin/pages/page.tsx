import type { Metadata } from "next";

import { EmptyState, PageHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "Pages" };

export default function AdminPagesPage() {
  return (
    <>
      <PageHeader
        title="Pages"
        description="Create, edit and publish the pages of your website."
      />
      <EmptyState
        title="Not built yet"
        description="Page listing and CRUD arrive in Phase 4. This route exists now so the navigation works end to end."
      />
    </>
  );
}

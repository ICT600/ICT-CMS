import type { Metadata } from "next";

import { createPageAction } from "@/app/admin/pages/actions";
import { PageForm } from "@/components/admin/page-form";
import { PageHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "New page" };

export default function NewPagePage() {
  return (
    <div className="max-w-2xl">
      <PageHeader
        title="New page"
        description="Give the page a title and a URL. You can add content next."
      />
      <PageForm
        action={createPageAction}
        initialValues={{ title: "", slug: "", pageStatus: "DRAFT" }}
        submitLabel="Create page"
        autoSlug
      />
    </div>
  );
}

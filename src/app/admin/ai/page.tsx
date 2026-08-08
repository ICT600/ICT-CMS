import type { Metadata } from "next";

import { EmptyState, PageHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "AI" };

export default function AdminAiPage() {
  return (
    <>
      <PageHeader
        title="AI"
        description="Choose a provider and model, and store the API key that the server uses to generate pages."
      />
      <EmptyState
        title="Not built yet"
        description="AI provider settings and the server-side AI client arrive in Phase 7. The API key will be stored server-side only and never sent to the browser."
      />
    </>
  );
}

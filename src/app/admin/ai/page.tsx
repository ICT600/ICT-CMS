import type { Metadata } from "next";

import { AiSettingsForm } from "@/components/admin/ai-settings-form";
import { Card, PageHeader } from "@/components/ui/card";
import {
  SUPPORTED_MODELS,
  getAiSettings,
  toPublicSettings,
} from "@/lib/ai/provider";

export const metadata: Metadata = { title: "AI" };

export default async function AdminAiPage() {
  // Read the full settings on the server, then hand the client only the
  // public view. The key stops here.
  const settings = await getAiSettings();

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="AI"
        description="Choose a provider and model, and store the key the server uses to generate pages."
      />

      <AiSettingsForm
        settings={toPublicSettings(settings)}
        models={SUPPORTED_MODELS}
      />

      <Card className="mt-8 p-5">
        <h2 className="text-sm font-semibold text-neutral-900">
          Where your key goes
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-neutral-600">
          <li>
            The browser never receives the key. Your browser calls this CMS, and
            this CMS calls the AI provider.
          </li>
          <li>
            It is stored as plain text in your own PostgreSQL database. This is
            a self-hosted CMS — anyone with database access can read it.
          </li>
          <li>
            To avoid storing it at all, set{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
              AI_API_KEY
            </code>{" "}
            in{" "}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
              .env.local
            </code>
            . It takes priority over anything saved here.
          </li>
        </ul>
      </Card>
    </div>
  );
}

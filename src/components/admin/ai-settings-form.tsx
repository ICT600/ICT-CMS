"use client";

import { useActionState, useState, useTransition } from "react";

import {
  clearAiKeyAction,
  saveAiSettingsAction,
  testAiConnectionAction,
  type AiSettingsState,
  type TestResult,
} from "@/app/admin/ai/actions";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FormError, inputClassName } from "@/components/ui/form";
import type { PublicAiSettings } from "@/lib/ai/provider";

/**
 * The AI settings form.
 *
 * It receives `PublicAiSettings` - provider, model, and a masked key - never
 * the key itself. That is the whole point of the split: this component is
 * Client Component code, so anything it is given is in the browser bundle.
 */
export function AiSettingsForm({
  settings,
  models,
}: {
  settings: PublicAiSettings;
  models: readonly { value: string; label: string }[];
}) {
  const [state, formAction, saving] = useActionState<AiSettingsState, FormData>(
    saveAiSettingsAction,
    { status: "idle" }
  );

  const [test, setTest] = useState<TestResult | null>(null);
  const [testing, startTest] = useTransition();
  const [clearing, startClear] = useTransition();

  const envManaged = settings.keySource === "env";

  return (
    <div className="space-y-5">
      <form action={formAction} className="space-y-5">
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "saved" ? (
          <div className="rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800">
            {state.message}
          </div>
        ) : null}

        <Card className="space-y-5 p-5">
          <Field
            label="Provider"
            htmlFor="provider"
            hint="Anthropic is the only provider for now."
          >
            <select id="provider" disabled className={inputClassName}>
              <option>Anthropic (Claude)</option>
            </select>
          </Field>

          <Field
            label="Model"
            htmlFor="model"
            hint="More capable models write better pages but cost more per generation."
          >
            <select
              id="model"
              name="model"
              defaultValue={settings.model}
              className={inputClassName}
            >
              {models.map((model) => (
                <option key={model.value} value={model.value}>
                  {model.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="API key"
            htmlFor="apiKey"
            hint={
              envManaged ? (
                <>
                  Set by the <code className="font-mono">AI_API_KEY</code>{" "}
                  environment variable, which takes priority. Remove it from{" "}
                  <code className="font-mono">.env.local</code> to manage the key
                  here instead.
                </>
              ) : settings.hasKey ? (
                <>
                  A key is saved. Leave this blank to keep it, or paste a new one
                  to replace it.
                </>
              ) : (
                <>
                  From{" "}
                  <a
                    href="https://console.anthropic.com/settings/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    console.anthropic.com
                  </a>
                  . Stored in your database and never sent to the browser.
                </>
              )
            }
          >
            <input
              id="apiKey"
              name="apiKey"
              type="password"
              autoComplete="off"
              disabled={envManaged}
              placeholder={
                settings.maskedKey ? settings.maskedKey : "sk-ant-…"
              }
              className={`${inputClassName} font-mono`}
            />
          </Field>
        </Card>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save settings"}
          </Button>

          <button
            type="button"
            disabled={testing || !settings.hasKey}
            onClick={() =>
              startTest(async () => setTest(await testAiConnectionAction()))
            }
            className={buttonStyles.secondary}
          >
            {testing ? "Testing…" : "Test connection"}
          </button>

          {settings.hasKey && !envManaged ? (
            <button
              type="button"
              disabled={clearing}
              onClick={() => {
                if (!window.confirm("Remove the stored API key?")) return;
                startClear(async () => {
                  await clearAiKeyAction();
                  setTest(null);
                });
              }}
              className={buttonStyles.danger}
            >
              {clearing ? "Removing…" : "Remove key"}
            </button>
          ) : null}
        </div>
      </form>

      {test ? (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-sm ${
            test.ok
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {test.message}
        </div>
      ) : null}
    </div>
  );
}

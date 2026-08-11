"use client";

import { useState, useTransition } from "react";

import { generatePageAction } from "@/app/editor/[id]/ai-actions";
import { Button, buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { PageDocument } from "@/lib/blocks/schema";

const EXAMPLES = [
  "A homepage for an AI logistics company with a hero, six service cards, statistics and a call to action.",
  "An about page covering our history, the team, and what we believe in.",
  "A services page for a small accountancy firm, with pricing tiers and testimonials.",
];

/**
 * The AI assistant panel.
 *
 * Generation replaces the page's contents, so when the page already has
 * sections this asks before discarding them. The result is applied to the
 * editor's state, not saved — the person reviews it and presses Save.
 */
export function AiPanel({
  pageId,
  hasExistingContent,
  onGenerated,
  onClose,
}: {
  pageId: string;
  hasExistingContent: boolean;
  onGenerated: (document: PageDocument, instruction: string) => void;
  onClose: () => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleGenerate() {
    if (hasExistingContent) {
      const confirmed = window.confirm(
        "Generating will replace everything currently on this page. Continue?"
      );
      if (!confirmed) return;
    }

    setError(null);

    startTransition(async () => {
      const result = await generatePageAction(pageId, instruction);

      if (result.status === "error") {
        setError(result.message);
        return;
      }

      if (result.status === "success") {
        onGenerated(result.document, instruction.trim());
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-neutral-900/40 p-4">
      <div className="w-full max-w-xl rounded-xl border border-neutral-200 bg-white shadow-lg">
        <header className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <Icon name="ai" className="size-4" />
            Generate this page with AI
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-7 place-items-center rounded text-neutral-500 transition-colors hover:bg-neutral-100"
          >
            ✕
          </button>
        </header>

        <div className="space-y-4 p-5">
          <div>
            <label
              htmlFor="ai-instruction"
              className="mb-1.5 block text-sm font-medium text-neutral-800"
            >
              Describe the page you want
            </label>
            <textarea
              id="ai-instruction"
              rows={4}
              autoFocus
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              disabled={pending}
              placeholder="A homepage for an AI logistics company with a hero, features, statistics and a call to action."
              className="w-full resize-y rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none transition-colors placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 disabled:bg-neutral-50"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-neutral-500">
              Or start from an example
            </p>
            <div className="space-y-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={pending}
                  onClick={() => setInstruction(example)}
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-left text-xs text-neutral-600 transition-colors hover:bg-neutral-50 disabled:opacity-50"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          {hasExistingContent ? (
            <p className="text-xs text-amber-700">
              This page already has sections. Generating replaces all of them.
            </p>
          ) : null}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-neutral-200 px-5 py-3.5">
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancel
          </button>
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={pending || instruction.trim().length < 10}
          >
            {pending ? "Generating…" : "Generate page"}
          </Button>
        </footer>
      </div>
    </div>
  );
}

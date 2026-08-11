"use client";

import { useState, useTransition } from "react";

import { editComponentAction } from "@/app/editor/[id]/ai-actions";
import { Icon } from "@/components/ui/icon";
import type { ComponentNode } from "@/lib/blocks/schema";

/**
 * The AI assistant for the selected component.
 *
 * Lives inside the properties panel rather than in a separate dialog, so
 * "change this by hand" and "ask AI to change this" sit side by side on the
 * same thing. The panel already knows what is selected; the assistant needs no
 * separate notion of context.
 *
 * A change is applied straight to the editor - not saved - and the previous
 * props are kept so a bad suggestion is one click away from being undone.
 *
 * The parent renders this with `key={node.id}`, so selecting a different
 * component remounts it and every piece of state here resets on its own. That
 * matters most for the undo buffer: applying one component's saved props to
 * another would write the wrong values.
 */

const QUICK_ACTIONS = [
  "Make this more premium",
  "Make the copy shorter",
  "Make it more direct",
];

export function AiComponentEditor({
  pageId,
  node,
  onApply,
}: {
  pageId: string;
  node: ComponentNode;
  /** The instruction is passed along so a saved revision can say what produced it. */
  onApply: (props: Record<string, unknown>, instruction?: string) => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Props as they were before the last AI change, for one-click undo.
  const [previousProps, setPreviousProps] = useState<Record<string, unknown> | null>(
    null
  );

  function run(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;

    setError(null);

    startTransition(async () => {
      const before = node.props;
      const result = await editComponentAction(
        pageId,
        { type: node.type, props: node.props },
        trimmed
      );

      if (result.status === "error") {
        setError(result.message);
        return;
      }

      setPreviousProps(before);
      onApply(result.props, trimmed);
      setInstruction("");
    });
  }

  return (
    <div className="border-t border-neutral-200 bg-neutral-50 p-4">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
        <Icon name="ai" className="size-3.5" />
        Ask AI
      </h3>

      <textarea
        rows={2}
        value={instruction}
        disabled={pending}
        onChange={(event) => setInstruction(event.target.value)}
        onKeyDown={(event) => {
          // Enter sends; Shift+Enter for a newline, as in any chat box.
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            run(instruction);
          }
        }}
        placeholder="Make this section more premium…"
        className="mt-2 w-full resize-y rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-sm outline-none transition-colors placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10 disabled:opacity-60"
      />

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          disabled={pending || instruction.trim().length < 3}
          onClick={() => run(instruction)}
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Thinking…" : "Send"}
        </button>

        {previousProps ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              onApply(previousProps);
              setPreviousProps(null);
            }}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100"
          >
            Undo AI change
          </button>
        ) : null}
      </div>

      {!pending ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => run(action)}
              className="rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-600 transition-colors hover:bg-neutral-100"
            >
              {action}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2.5 text-xs text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

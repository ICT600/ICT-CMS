"use client";

import { BLOCK_DEFINITIONS } from "@/lib/blocks/schema";

/**
 * The left panel: every component that can be added.
 *
 * Built straight from BLOCK_DEFINITIONS, so a component added to schema.ts
 * appears here automatically.
 */
export function ComponentPalette({
  onAdd,
  insertHint,
}: {
  onAdd: (type: string) => void;
  /** Explains where the new component will land. */
  insertHint: string;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-neutral-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-neutral-900">Components</h2>
        <p className="mt-0.5 text-xs text-neutral-500">{insertHint}</p>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-3">
        {BLOCK_DEFINITIONS.map((definition) => (
          <button
            key={definition.type}
            type="button"
            onClick={() => onAdd(definition.type)}
            title={definition.description}
            className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-left transition-colors hover:border-neutral-300 hover:bg-neutral-50"
          >
            <span className="block text-sm font-medium text-neutral-800">
              {definition.label}
            </span>
            <span className="mt-0.5 block text-xs text-neutral-500">
              {definition.description}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { NodeRenderer } from "@/components/renderer";
import { getDefinition, type PageDocument } from "@/lib/blocks/schema";

/**
 * The centre panel: the page itself, made selectable.
 *
 * Each block is drawn by the same NodeRenderer the preview and public site
 * use, wrapped in a frame that handles selection and shows a small toolbar.
 * Nothing about the block components changes for the editor - which is what
 * keeps "what you edit" identical to "what visitors see".
 */
export function EditorCanvas({
  document,
  selectedId,
  onSelect,
  onMove,
  onDuplicate,
  onDelete,
}: {
  document: PageDocument;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, offset: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (document.children.length === 0) {
    return (
      <div className="grid min-h-full place-items-center p-10 text-center">
        <div>
          <p className="text-sm font-medium text-neutral-800">
            This page is empty
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            Choose a component from the left to add your first section.
          </p>
        </div>
      </div>
    );
  }

  return (
    // Clicking the background deselects, so there is always a way out of a
    // selection without using the toolbar.
    <div className="min-h-full bg-neutral-200 p-4" onClick={() => onSelect(null)}>
      <div className="mx-auto max-w-[1400px] overflow-hidden rounded-lg bg-white shadow-sm">
        {document.children.map((node, index) => {
          const selected = node.id === selectedId;
          const definition = getDefinition(node.type);

          return (
            <div
              key={node.id}
              onClick={(event) => {
                // Without this the click reaches the background handler above
                // and immediately deselects what we just selected.
                event.stopPropagation();
                onSelect(node.id);
              }}
              className={`relative cursor-pointer transition-shadow ${
                selected
                  ? "z-10 ring-2 ring-indigo-500 ring-inset"
                  : "hover:ring-2 hover:ring-indigo-200 hover:ring-inset"
              }`}
            >
              {selected ? (
                <div className="absolute top-2 right-2 z-20 flex items-center gap-1 rounded-lg border border-neutral-200 bg-white p-1 shadow-sm">
                  <span className="px-1.5 text-xs font-medium text-neutral-500">
                    {definition?.label ?? node.type}
                  </span>
                  <ToolbarButton
                    label="Move up"
                    disabled={index === 0}
                    onClick={() => onMove(node.id, -1)}
                  >
                    ↑
                  </ToolbarButton>
                  <ToolbarButton
                    label="Move down"
                    disabled={index === document.children.length - 1}
                    onClick={() => onMove(node.id, 1)}
                  >
                    ↓
                  </ToolbarButton>
                  <ToolbarButton
                    label="Duplicate"
                    onClick={() => onDuplicate(node.id)}
                  >
                    ⧉
                  </ToolbarButton>
                  <ToolbarButton
                    label="Delete"
                    danger
                    onClick={() => onDelete(node.id)}
                  >
                    ✕
                  </ToolbarButton>
                </div>
              ) : null}

              {/*
                pointer-events-none stops links and buttons inside a block from
                firing while editing - a click on the hero's "Get started"
                should select the hero, not navigate away.
              */}
              <div className="pointer-events-none select-none">
                <NodeRenderer node={node} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`grid size-7 place-items-center rounded text-sm transition-colors disabled:opacity-30 ${
        danger
          ? "text-red-600 hover:bg-red-50"
          : "text-neutral-600 hover:bg-neutral-100"
      }`}
    >
      {children}
    </button>
  );
}

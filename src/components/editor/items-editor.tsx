"use client";

import { Icon } from "@/components/ui/icon";
import type { PropField } from "@/lib/blocks/schema";

/**
 * Editor for a repeatable group - the cards in a Features block, the numbers
 * in a Statistics block, and so on.
 *
 * Sub-fields are always scalar (text, textarea, url, select), so this renders
 * them directly rather than recursing. Groups do not nest, by design: nesting
 * makes the panel confusing and gives the AI more ways to produce something
 * malformed.
 */

const controlClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none transition-colors focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10";

export function ItemsEditor({
  field,
  items,
  onChange,
}: {
  field: Extract<PropField, { type: "items" }>;
  items: Record<string, unknown>[];
  onChange: (next: Record<string, unknown>[]) => void;
}) {
  function updateItem(index: number, name: string, value: unknown) {
    onChange(
      items.map((item, i) => (i === index ? { ...item, [name]: value } : item))
    );
  }

  function addItem() {
    const blank = Object.fromEntries(field.fields.map((f) => [f.name, ""]));
    onChange([...items, blank]);
  }

  function removeItem(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function moveItem(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= items.length) return;

    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  }

  const atMax = items.length >= field.max;

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-neutral-600">
        {field.label}{" "}
        <span className="font-normal text-neutral-400">
          ({items.length}/{field.max})
        </span>
      </p>

      <div className="space-y-2">
        {items.map((item, index) => (
          <div
            key={index}
            className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">
                {field.itemLabel} {index + 1}
              </span>
              <div className="flex items-center gap-0.5">
                <IconButton
                  label="Move up"
                  disabled={index === 0}
                  onClick={() => moveItem(index, -1)}
                >
                  ↑
                </IconButton>
                <IconButton
                  label="Move down"
                  disabled={index === items.length - 1}
                  onClick={() => moveItem(index, 1)}
                >
                  ↓
                </IconButton>
                <IconButton
                  label={`Remove ${field.itemLabel.toLowerCase()}`}
                  onClick={() => removeItem(index)}
                  danger
                >
                  ✕
                </IconButton>
              </div>
            </div>

            <div className="space-y-2">
              {field.fields.map((sub) => (
                <div key={sub.name}>
                  <label className="mb-0.5 block text-xs text-neutral-500">
                    {sub.label}
                  </label>
                  {sub.type === "textarea" ? (
                    <textarea
                      rows={2}
                      value={String(item[sub.name] ?? "")}
                      onChange={(event) =>
                        updateItem(index, sub.name, event.target.value)
                      }
                      className={`${controlClass} resize-y`}
                    />
                  ) : sub.type === "select" ? (
                    <select
                      value={String(item[sub.name] ?? "")}
                      onChange={(event) =>
                        updateItem(index, sub.name, event.target.value)
                      }
                      className={controlClass}
                    >
                      {sub.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={String(item[sub.name] ?? "")}
                      onChange={(event) =>
                        updateItem(index, sub.name, event.target.value)
                      }
                      className={controlClass}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addItem}
        disabled={atMax}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 py-2 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Icon name="plus" className="size-3.5" />
        {atMax ? `Maximum ${field.max}` : `Add ${field.itemLabel.toLowerCase()}`}
      </button>
    </div>
  );
}

function IconButton({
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
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid size-6 place-items-center rounded text-xs transition-colors disabled:opacity-30 ${
        danger
          ? "text-red-600 hover:bg-red-50"
          : "text-neutral-500 hover:bg-neutral-200"
      }`}
    >
      {children}
    </button>
  );
}

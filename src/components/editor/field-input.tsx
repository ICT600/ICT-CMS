"use client";

import { ItemsEditor } from "@/components/editor/items-editor";
import type { PropField } from "@/lib/blocks/schema";

/**
 * Renders the right input for one declared field.
 *
 * This is what makes the properties panel build itself. Nothing here knows
 * about heroes or testimonials - it only knows field *types*. Add a component
 * to schema.ts and it gets a full editing UI with no extra code.
 */

const controlClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10";

export function FieldInput({
  field,
  value,
  onChange,
}: {
  field: PropField;
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  const id = `field-${field.name}`;

  if (field.type === "items") {
    return (
      <ItemsEditor
        field={field}
        items={Array.isArray(value) ? (value as Record<string, unknown>[]) : []}
        onChange={onChange}
      />
    );
  }

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-medium text-neutral-600"
      >
        {field.label}
      </label>

      {field.type === "select" ? (
        <select
          id={id}
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          className={controlClass}
        >
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          id={id}
          rows={4}
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          className={`${controlClass} resize-y`}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={String(value ?? "")}
          onChange={(event) => onChange(event.target.value)}
          placeholder={
            field.placeholder ??
            (field.type === "url"
              ? "/contact"
              : field.type === "image"
                ? "/uploads/photo.jpg"
                : undefined)
          }
          className={controlClass}
        />
      )}

      {field.type === "image" ? (
        <p className="mt-1 text-xs text-neutral-400">
          Paste an image URL. The media picker arrives in Phase 10.
        </p>
      ) : null}
    </div>
  );
}

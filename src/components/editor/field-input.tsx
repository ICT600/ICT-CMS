"use client";

import { useState } from "react";

import { ItemsEditor } from "@/components/editor/items-editor";
import { MediaPicker } from "@/components/editor/media-picker";
import { imageFromDrop } from "@/components/editor/use-media-upload";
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
  onChangeFields,
  siblingValues,
}: {
  field: PropField;
  value: unknown;
  onChange: (next: unknown) => void;
  /** Set several props at once — the image picker sets src and alt together. */
  onChangeFields?: (changes: Record<string, unknown>) => void;
  /** The component's other props, so a field can react to them. */
  siblingValues?: Record<string, unknown>;
}) {
  const id = `field-${field.name}`;

  if (field.type === "image") {
    return (
      <ImageField
        id={id}
        field={field}
        value={value}
        onChange={onChange}
        onChangeFields={onChangeFields}
        currentAlt={String(siblingValues?.alt ?? "")}
      />
    );
  }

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
            field.placeholder ?? (field.type === "url" ? "/contact" : undefined)
          }
          className={controlClass}
        />
      )}
    </div>
  );
}

/**
 * The image field: a thumbnail, a picker, and the path as an escape hatch.
 *
 * The path stays editable so an external URL still works — the picker is the
 * convenient route, not the only one.
 */
function ImageField({
  id,
  field,
  value,
  onChange,
  onChangeFields,
  currentAlt,
}: {
  id: string;
  field: PropField;
  value: unknown;
  onChange: (next: unknown) => void;
  onChangeFields?: (changes: Record<string, unknown>) => void;
  currentAlt: string;
}) {
  const [picking, setPicking] = useState(false);
  // A file dropped straight onto the thumbnail. It opens the picker with the
  // file already staged, so dropping and choosing end in the same place.
  const [dropped, setDropped] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const src = String(value ?? "");

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-medium text-neutral-600"
      >
        {field.label}
      </label>

      <div
        onDragOver={(event) => {
          // Without preventDefault the browser opens the dropped file and the
          // unsaved page goes with it.
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          // Moving onto a child element fires dragleave on the parent, which
          // would flash the highlight off and on. Only a genuine exit counts.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = imageFromDrop(event.dataTransfer);
          if (!file) return;
          setDropped(file);
          setPicking(true);
        }}
        className={`mb-2 grid aspect-video place-items-center overflow-hidden rounded-lg border bg-neutral-100 ${
          dragging
            ? "border-2 border-dashed border-neutral-900 bg-neutral-200"
            : "border-neutral-200"
        }`}
      >
        {dragging ? (
          <span className="text-xs font-medium text-neutral-700">
            Drop to upload
          </span>
        ) : src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="px-2 text-center text-xs text-neutral-400">
            No image — choose one, or drop a file here
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Choose image
        </button>
        {src ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Remove
          </button>
        ) : null}
      </div>

      <input
        id={id}
        type="text"
        value={src}
        onChange={(event) => onChange(event.target.value)}
        placeholder="/uploads/photo.jpg"
        className={`${controlClass} mt-2 font-mono text-xs`}
      />

      {picking ? (
        <MediaPicker
          currentAlt={currentAlt}
          initialFile={dropped}
          onPick={(changes) =>
            onChangeFields ? onChangeFields(changes) : onChange(changes.src)
          }
          onClose={() => {
            setPicking(false);
            setDropped(null);
          }}
        />
      ) : null}
    </div>
  );
}

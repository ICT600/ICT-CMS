"use client";

import { useActionState, useRef, useState, useTransition } from "react";

import {
  countMediaUsage,
  deleteMediaAction,
  updateMediaAltAction,
  uploadMediaAction,
  type MediaItem,
  type UploadState,
} from "@/app/admin/media/actions";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { FormError, inputClassName } from "@/components/ui/form";
import { ACCEPTED_MIME_TYPES, formatBytes } from "@/lib/media-types";

/**
 * Upload form plus the grid of what has been uploaded.
 *
 * Alt text is edited in place and saved on blur - it is the field most likely
 * to be skipped, so it should cost as little as possible to fill in.
 */
export function MediaLibrary({ items }: { items: MediaItem[] }) {
  const [state, formAction, uploading] = useActionState<UploadState, FormData>(
    uploadMediaAction,
    { status: "idle" }
  );
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <form
          ref={formRef}
          action={(formData) => {
            formAction(formData);
            // Clear the chosen file so the same one can be picked again.
            formRef.current?.reset();
          }}
          className="space-y-3"
        >
          <label
            htmlFor="file"
            className="block text-sm font-medium text-neutral-800"
          >
            Upload an image
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="file"
              name="file"
              type="file"
              required
              accept={ACCEPTED_MIME_TYPES}
              disabled={uploading}
              className="flex-1 text-sm text-neutral-600 file:mr-3 file:rounded-lg file:border file:border-neutral-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-neutral-700 hover:file:bg-neutral-50"
            />
            <Button type="submit" disabled={uploading}>
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </div>
          <p className="text-xs text-neutral-500">
            JPEG, PNG, GIF or WebP, up to 5 MB. SVG is not accepted — it can
            carry scripts, and these files are served from your own site.
          </p>
        </form>

        {state.status === "error" ? (
          <div className="mt-3">
            <FormError message={state.message} />
          </div>
        ) : null}
        {state.status === "uploaded" ? (
          <p className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800">
            {state.message}
          </p>
        ) : null}
      </Card>

      {items.length === 0 ? (
        <EmptyState
          title="No files yet"
          description="Upload an image above, then place it on a page with the Image component."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <MediaCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

function MediaCard({ item }: { item: MediaItem }) {
  const [alt, setAlt] = useState(item.alt);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function saveAlt() {
    if (alt === item.alt) return;

    startTransition(async () => {
      const result = await updateMediaAltAction(item.id, alt);
      if (!result.ok) {
        setError(result.message ?? "Could not save.");
        return;
      }
      setError(null);
      setSaved(true);
    });
  }

  function remove() {
    startTransition(async () => {
      const uses = await countMediaUsage(item.url);

      const warning =
        uses > 0
          ? `This image is used on ${uses} page${uses === 1 ? "" : "s"}. Deleting it will leave a broken image there.\n\nDelete anyway?`
          : `Delete ${item.filename}?`;

      if (!window.confirm(warning)) return;

      const result = await deleteMediaAction(item.id);
      if (!result.ok) setError(result.message ?? "Could not delete.");
    });
  }

  return (
    <Card className="overflow-hidden">
      <div className="grid aspect-video place-items-center bg-neutral-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.url}
          alt={item.alt || item.filename}
          className="max-h-full max-w-full object-contain"
        />
      </div>

      <div className="space-y-2.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-medium text-neutral-800">
            {item.filename}
          </p>
          <span className="shrink-0 text-xs text-neutral-400">
            {formatBytes(item.size)}
          </span>
        </div>

        <div>
          <label
            htmlFor={`alt-${item.id}`}
            className="mb-1 block text-xs font-medium text-neutral-600"
          >
            Alt text
          </label>
          <input
            id={`alt-${item.id}`}
            type="text"
            value={alt}
            disabled={pending}
            onChange={(event) => {
              setAlt(event.target.value);
              setSaved(false);
            }}
            onBlur={saveAlt}
            placeholder="Describe the image for screen readers"
            className={`${inputClassName} text-xs`}
          />
          {saved ? (
            <p className="mt-1 text-xs text-green-700">Saved.</p>
          ) : (
            <p className="mt-1 text-xs text-neutral-400">
              Saved when you click away.
            </p>
          )}
        </div>

        {error ? (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(item.url)}
            className={`${buttonStyles.secondary} !px-2.5 !py-1 !text-xs`}
          >
            Copy path
          </button>
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className={`${buttonStyles.danger} !px-2.5 !py-1 !text-xs`}
          >
            Delete
          </button>
        </div>
      </div>
    </Card>
  );
}

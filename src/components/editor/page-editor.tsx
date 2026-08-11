"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { savePageContentAction } from "@/app/editor/[id]/actions";
import { AiPanel } from "@/components/editor/ai-panel";
import { ComponentPalette } from "@/components/editor/component-palette";
import { EditorCanvas } from "@/components/editor/editor-canvas";
import { PropertiesPanel } from "@/components/editor/properties-panel";
import { Icon } from "@/components/ui/icon";
import {
  addComponent,
  deleteComponent,
  duplicateComponent,
  findComponent,
  moveComponent,
  updateComponentProps,
} from "@/lib/blocks/operations";
import { getDefinition, type PageDocument } from "@/lib/blocks/schema";

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * The visual editor.
 *
 * All page state lives here in one `document` object. Every panel is a
 * controlled child: the canvas and properties panel render from `document`,
 * and any change goes back through one of the pure operations in
 * `lib/blocks/operations.ts`. There is no second source of truth to drift.
 *
 * A Client Component, because editing is inherently interactive - selection,
 * typing, undo of a sort. The blocks it renders are still the same plain
 * server-safe components used by the preview and the public site.
 */
export function PageEditor({
  pageId,
  pageTitle,
  pageSlug,
  initialDocument,
}: {
  pageId: string;
  pageTitle: string;
  pageSlug: string;
  initialDocument: PageDocument;
}) {
  const [document, setDocument] = useState<PageDocument>(initialDocument);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  // The AI instruction behind the unsaved changes, if any. It labels the
  // revision the next save records, so history can distinguish "I rewrote the
  // hero" from "the AI did, and this is what I asked for". Cleared on save.
  const [aiNote, setAiNote] = useState<string | null>(null);

  const selectedNode = selectedId ? findComponent(document, selectedId) : null;

  /** Every edit funnels through here so "dirty" can never be forgotten. */
  const applyEdit = useCallback((next: PageDocument) => {
    setDocument(next);
    setDirty(true);
    setSaveState("idle");
  }, []);

  const handleSave = useCallback(async () => {
    setSaveState("saving");
    setErrorMessage(null);

    const result = await savePageContentAction(pageId, document, {
      source: aiNote ? "AI" : "MANUAL",
      note: aiNote ?? undefined,
    });

    if (!result.ok) {
      setSaveState("error");
      setErrorMessage(result.message);
      return;
    }

    // Sync to what the server actually stored, not to what we sent. If the
    // server repaired anything, the editor now shows the repaired version.
    setDocument(result.document);
    setDirty(false);
    setSaveState("saved");
    setAiNote(null);
  }, [pageId, document, aiNote]);

  // Warn before leaving with unsaved work. The browser shows its own generic
  // message; the text we return is ignored by modern browsers.
  useEffect(() => {
    if (!dirty) return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Ctrl/Cmd+S saves, as in any editor.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSave();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  function handleAdd(type: string) {
    const result = addComponent(document, type, selectedId);
    if (!result.newId) return;

    applyEdit(result.document);
    setSelectedId(result.newId);
  }

  function handleUpdateProps(changes: Record<string, unknown>) {
    if (!selectedId) return;
    applyEdit(updateComponentProps(document, selectedId, changes));
  }

  /**
   * Replace every prop at once — used by the AI assistant and its undo.
   *
   * It goes through the same `updateComponentProps` a hand edit uses, which
   * re-normalises against the component definition. An AI change cannot take a
   * shape you could not have produced yourself.
   */
  function handleReplaceProps(
    props: Record<string, unknown>,
    instruction?: string
  ) {
    if (!selectedId) return;
    applyEdit(updateComponentProps(document, selectedId, props));
    // Undo passes no instruction, so undoing an AI change also drops the
    // attribution rather than crediting the AI with taking it back.
    setAiNote(instruction ?? null);
  }

  function handleDuplicate(id: string) {
    const result = duplicateComponent(document, id);
    applyEdit(result.document);
    if (result.newId) setSelectedId(result.newId);
  }

  function handleDelete(id: string) {
    applyEdit(deleteComponent(document, id));
    if (selectedId === id) setSelectedId(null);
  }

  const insertHint = selectedNode
    ? `Adds below the selected ${
        getDefinition(selectedNode.type)?.label.toLowerCase() ?? "component"
      }`
    : "Adds to the end of the page";

  return (
    <div className="flex h-screen flex-col bg-neutral-50">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/admin/pages/${pageId}`}
            className="shrink-0 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            ← Back
          </Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-neutral-900">
              {pageTitle}
            </p>
            <p className="truncate font-mono text-xs text-neutral-400">
              /{pageSlug}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SaveStatus state={saveState} dirty={dirty} />

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <Icon name="ai" className="size-3.5" />
            Generate with AI
          </button>

          {/*
            Same tab, unlike Preview. Restoring in a second tab would leave
            this editor holding the pre-restore document, and one Save here
            would silently undo the restore. Navigating away is protected by
            the unsaved-changes warning below.
          */}
          <Link
            href={`/admin/pages/${pageId}/revisions`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <Icon name="history" className="size-3.5" />
            Revisions
          </Link>

          <Link
            href={`/preview/${pageId}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <Icon name="external" className="size-3.5" />
            Preview
          </Link>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveState === "saving" || !dirty}
            className="rounded-lg bg-neutral-900 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveState === "saving" ? "Saving…" : "Save"}
          </button>
        </div>
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      ) : null}

      {/*
        Below 1024px there is not enough room for canvas plus two panels, so
        both are hidden. Rather than leave a canvas you can select on but not
        edit, say so plainly.
      */}
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 lg:hidden">
        The visual editor needs a screen at least 1024px wide. You can still
        preview this page and edit its settings.
      </div>

      {/* Three panels */}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 border-r border-neutral-200 bg-white lg:block">
          <ComponentPalette onAdd={handleAdd} insertHint={insertHint} />
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto">
          <EditorCanvas
            document={document}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={(id, offset) => applyEdit(moveComponent(document, id, offset))}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
          />
        </main>

        <aside className="hidden w-80 shrink-0 border-l border-neutral-200 bg-white lg:block">
          <PropertiesPanel
            pageId={pageId}
            node={selectedNode}
            onChange={handleUpdateProps}
            onReplaceProps={handleReplaceProps}
          />
        </aside>
      </div>

      {aiOpen ? (
        <AiPanel
          pageId={pageId}
          hasExistingContent={document.children.length > 0}
          onClose={() => setAiOpen(false)}
          onGenerated={(next, instruction) => {
            // Applied to the editor only. The person reviews it and saves.
            applyEdit(next);
            setSelectedId(null);
            setAiNote(instruction);
          }}
        />
      ) : null}
    </div>
  );
}

function SaveStatus({ state, dirty }: { state: SaveState; dirty: boolean }) {
  if (state === "saving") {
    return <span className="text-xs text-neutral-500">Saving…</span>;
  }

  if (state === "saved" && !dirty) {
    return <span className="text-xs text-green-700">All changes saved</span>;
  }

  if (dirty) {
    return <span className="text-xs text-amber-700">Unsaved changes</span>;
  }

  return null;
}

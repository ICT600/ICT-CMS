"use client";

import { AiComponentEditor } from "@/components/editor/ai-component-editor";
import { FieldInput } from "@/components/editor/field-input";
import { getDefinition, type ComponentNode } from "@/lib/blocks/schema";

/**
 * The right panel: edit the selected component.
 *
 * Like the palette, this is generated from the field definitions rather than
 * hand-written per component. It has no idea what a Hero is - it just walks
 * `definition.fields` and asks FieldInput to draw each one.
 */
export function PropertiesPanel({
  pageId,
  node,
  onChange,
  onReplaceProps,
}: {
  pageId: string;
  node: ComponentNode | null;
  /** A single field changed by hand. */
  onChange: (changes: Record<string, unknown>) => void;
  /** The whole prop set replaced at once, by AI or by undo. */
  onReplaceProps: (
    props: Record<string, unknown>,
    instruction?: string
  ) => void;
}) {
  if (!node) {
    return (
      <div className="flex h-full flex-col">
        <PanelHeader title="Properties" />
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <p className="text-sm text-neutral-500">
            Select a component on the canvas to edit it.
          </p>
        </div>
      </div>
    );
  }

  const definition = getDefinition(node.type);

  if (!definition) {
    return (
      <div className="flex h-full flex-col">
        <PanelHeader title="Properties" />
        <div className="p-4 text-sm text-amber-700">
          Unknown component type{" "}
          <code className="font-mono">{node.type}</code>.
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <PanelHeader title={definition.label} subtitle={node.id} />

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {definition.fields.map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            value={node.props[field.name]}
            onChange={(next) => onChange({ [field.name]: next })}
            // The image picker sets src and alt together, so it needs the
            // multi-field form and a view of the component's other props.
            onChangeFields={onChange}
            siblingValues={node.props}
          />
        ))}
      </div>

      {/*
        key={node.id} remounts the assistant when the selection changes, so its
        draft text, error, and undo buffer reset without an effect.
      */}
      <AiComponentEditor
        key={node.id}
        pageId={pageId}
        node={node}
        onApply={onReplaceProps}
      />
    </div>
  );
}

function PanelHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="border-b border-neutral-200 px-4 py-3">
      <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
      {subtitle ? (
        <p className="mt-0.5 truncate font-mono text-xs text-neutral-400">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

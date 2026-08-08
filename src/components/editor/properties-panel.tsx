"use client";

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
  node,
  onChange,
}: {
  node: ComponentNode | null;
  onChange: (changes: Record<string, unknown>) => void;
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
          />
        ))}
      </div>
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

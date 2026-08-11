import { getDefinition, type PageDocument } from "@/lib/blocks/schema";

/**
 * Comparing a stored revision with the page as it is now.
 *
 * Deliberately structural rather than textual. A character-level diff of the
 * JSON would be technically accurate and useless: what a person needs to know
 * before restoring is "this brings back the testimonials section and undoes
 * the hero rewrite", not that byte 4,812 changed.
 *
 * Components are matched by id, which the editor assigns once and never reuses,
 * so a component that moved is recognised as the same component rather than as
 * one deleted and another added.
 *
 * Pure and React-free, so it can be unit tested and used from a Server
 * Component alike.
 */

export type ComponentChange = {
  id: string;
  type: string;
  /** The block's human label, e.g. "Hero" - falls back to the raw type. */
  label: string;
  kind: "added" | "removed" | "changed" | "moved";
  /** Which props differ, for `changed`. */
  fields: string[];
};

export type DocumentDiff = {
  changes: ComponentChange[];
  identical: boolean;
  /** Counts for a one-line summary. */
  totals: { added: number; removed: number; changed: number; moved: number };
};

function labelFor(type: string): string {
  return getDefinition(type)?.label ?? type;
}

/** Prop names whose values differ between two components. */
function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): string[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  const differing: string[] = [];

  for (const name of names) {
    // JSON comparison rather than a deep walk: props are plain data by
    // construction, and `items` arrays compare correctly this way.
    if (JSON.stringify(before[name]) !== JSON.stringify(after[name])) {
      differing.push(name);
    }
  }

  return differing.sort();
}

/**
 * What changed between a revision (`before`) and the current page (`after`).
 *
 * Read the result as "restoring this revision would…": a component marked
 * `removed` is in the revision and gone from the page now, so restoring brings
 * it back.
 */
export function diffDocuments(
  before: PageDocument,
  after: PageDocument
): DocumentDiff {
  const beforeById = new Map(before.children.map((node) => [node.id, node]));
  const afterById = new Map(after.children.map((node) => [node.id, node]));

  const changes: ComponentChange[] = [];

  before.children.forEach((node, beforeIndex) => {
    const current = afterById.get(node.id);

    if (!current) {
      changes.push({
        id: node.id,
        type: node.type,
        label: labelFor(node.type),
        kind: "removed",
        fields: [],
      });
      return;
    }

    const fields = changedFields(node.props, current.props);

    if (fields.length > 0 || node.type !== current.type) {
      changes.push({
        id: node.id,
        type: node.type,
        label: labelFor(node.type),
        kind: "changed",
        fields,
      });
      return;
    }

    // Same content, different place. Worth reporting separately: a reorder is
    // a real change, but not one you need a field list for.
    if (after.children.findIndex((n) => n.id === node.id) !== beforeIndex) {
      changes.push({
        id: node.id,
        type: node.type,
        label: labelFor(node.type),
        kind: "moved",
        fields: [],
      });
    }
  });

  for (const node of after.children) {
    if (beforeById.has(node.id)) continue;

    changes.push({
      id: node.id,
      type: node.type,
      label: labelFor(node.type),
      kind: "added",
      fields: [],
    });
  }

  const totals = {
    added: changes.filter((c) => c.kind === "added").length,
    removed: changes.filter((c) => c.kind === "removed").length,
    changed: changes.filter((c) => c.kind === "changed").length,
    moved: changes.filter((c) => c.kind === "moved").length,
  };

  return { changes, identical: changes.length === 0, totals };
}

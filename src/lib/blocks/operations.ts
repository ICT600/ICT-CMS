import {
  createComponentNode,
  generateComponentId,
  normalizeProps,
} from "@/lib/blocks/document";
import { getDefinition, type ComponentNode, type PageDocument } from "@/lib/blocks/schema";

/**
 * The complete set of edits that can be made to a page.
 *
 * Every one is a PURE FUNCTION: it takes a document and returns a new one,
 * never mutating the input. React state updates need that, and it also means
 * each operation can be tested on its own with no browser involved.
 *
 * These are deliberately the same operations the AI will be given as tools in
 * Phases 7-8 - addComponent, updateComponent, deleteComponent, moveComponent.
 * The editor and the AI go through this identical code path, so a change the
 * AI makes cannot be shaped differently from one you make by hand.
 */

export function findComponent(
  document: PageDocument,
  id: string
): ComponentNode | null {
  return document.children.find((node) => node.id === id) ?? null;
}

export function indexOfComponent(document: PageDocument, id: string): number {
  return document.children.findIndex((node) => node.id === id);
}

/**
 * Insert a new component.
 *
 * `afterId` places it directly below an existing component - which is what you
 * want when something is selected. Otherwise it goes to the end.
 * Returns the id of the new node so the caller can select it.
 */
export function addComponent(
  document: PageDocument,
  type: string,
  afterId?: string | null
): { document: PageDocument; newId: string | null } {
  const node = createComponentNode(type);

  // An unknown type is refused rather than inserted as something broken.
  if (!node) return { document, newId: null };

  const children = [...document.children];
  const afterIndex = afterId ? indexOfComponent(document, afterId) : -1;
  const insertAt = afterIndex >= 0 ? afterIndex + 1 : children.length;

  children.splice(insertAt, 0, node);

  return { document: { ...document, children }, newId: node.id };
}

/**
 * Change some props of one component.
 *
 * `changes` is merged over the existing props and the result is run back
 * through `normalizeProps`. That means a bad value - from a mistyped field or
 * from an AI response - is repaired here rather than stored.
 */
export function updateComponentProps(
  document: PageDocument,
  id: string,
  changes: Record<string, unknown>
): PageDocument {
  return {
    ...document,
    children: document.children.map((node) => {
      if (node.id !== id) return node;

      const definition = getDefinition(node.type);
      if (!definition) return node;

      return {
        ...node,
        props: normalizeProps(definition, { ...node.props, ...changes }),
      };
    }),
  };
}

export function deleteComponent(
  document: PageDocument,
  id: string
): PageDocument {
  return {
    ...document,
    children: document.children.filter((node) => node.id !== id),
  };
}

/** Copy a component and place the copy directly below the original. */
export function duplicateComponent(
  document: PageDocument,
  id: string
): { document: PageDocument; newId: string | null } {
  const index = indexOfComponent(document, id);
  if (index < 0) return { document, newId: null };

  const original = document.children[index];
  const copy: ComponentNode = {
    ...original,
    // A fresh id: duplicate ids would break React keys and make "edit
    // component X" ambiguous for both the editor and the AI.
    id: generateComponentId(original.type),
    props: structuredClone(original.props),
  };

  const children = [...document.children];
  children.splice(index + 1, 0, copy);

  return { document: { ...document, children }, newId: copy.id };
}

/**
 * Move a component up or down. `offset` is -1 for up, +1 for down.
 * Moving past either end is a no-op rather than an error.
 */
export function moveComponent(
  document: PageDocument,
  id: string,
  offset: number
): PageDocument {
  const from = indexOfComponent(document, id);
  if (from < 0) return document;

  const to = from + offset;
  if (to < 0 || to >= document.children.length) return document;

  const children = [...document.children];
  const [node] = children.splice(from, 1);
  children.splice(to, 0, node);

  return { ...document, children };
}

/** Move a component to an absolute position, for drag-and-drop later. */
export function moveComponentTo(
  document: PageDocument,
  id: string,
  toIndex: number
): PageDocument {
  const from = indexOfComponent(document, id);
  if (from < 0) return document;

  const clamped = Math.max(0, Math.min(toIndex, document.children.length - 1));
  if (clamped === from) return document;

  return moveComponent(document, id, clamped - from);
}

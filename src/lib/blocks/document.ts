import {
  EMPTY_PAGE_DOCUMENT,
  getDefinition,
  type ComponentDefinition,
  type ComponentNode,
  type PageDocument,
  type PropField,
} from "@/lib/blocks/schema";

/**
 * Reading and repairing page documents.
 *
 * Everything here treats its input as untrusted `unknown`. That matters more
 * than it looks: the JSON in the database was written by an earlier version of
 * this app, by the editor, or - from Phase 7 - by a language model. Any of
 * those can be wrong or out of date.
 *
 * The rule is REPAIR, NEVER THROW. A page with one malformed component should
 * render the rest of the page, not blank the whole site.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Short, readable, unique enough for the components of one page. */
export function generateComponentId(type: string): string {
  const random = globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `${type}-${random}`;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

function normalizeField(
  field: PropField,
  raw: unknown,
  fallback: unknown
): unknown {
  switch (field.type) {
    case "text":
    case "textarea":
    case "url":
    case "image":
      return typeof raw === "string" ? raw : (fallback ?? "");

    case "select": {
      const allowed = field.options.map((option) => option.value);
      if (typeof raw === "string" && allowed.includes(raw)) return raw;
      // Prefer the declared default; if that is somehow invalid too, fall back
      // to the first option so the component always has a usable value.
      if (typeof fallback === "string" && allowed.includes(fallback)) {
        return fallback;
      }
      return allowed[0];
    }

    case "items": {
      const source = Array.isArray(raw)
        ? raw
        : Array.isArray(fallback)
          ? fallback
          : [];

      return source.slice(0, field.max).map((item) => {
        const record = isRecord(item) ? item : {};
        const normalized: Record<string, unknown> = {};
        for (const sub of field.fields) {
          normalized[sub.name] = normalizeField(sub, record[sub.name], "");
        }
        return normalized;
      });
    }
  }
}

/**
 * Coerce arbitrary props into exactly the shape a component declares.
 *
 * Unknown keys are dropped, missing keys get their default, and wrong types
 * are replaced. This is the single choke point that stops AI output - or a
 * hand-edited database row - from reaching a React component in a broken state.
 */
export function normalizeProps(
  definition: ComponentDefinition,
  rawProps: unknown
): Record<string, unknown> {
  const raw = isRecord(rawProps) ? rawProps : {};
  const props: Record<string, unknown> = {};

  for (const field of definition.fields) {
    props[field.name] = normalizeField(
      field,
      raw[field.name],
      definition.defaults[field.name]
    );
  }

  return props;
}

// ---------------------------------------------------------------------------
// Nodes and documents
// ---------------------------------------------------------------------------

/** Build a fresh component of the given type, filled with its defaults. */
export function createComponentNode(type: string): ComponentNode | null {
  const definition = getDefinition(type);
  if (!definition) return null;

  return {
    id: generateComponentId(type),
    type,
    props: normalizeProps(definition, definition.defaults),
  };
}

function parseNode(value: unknown): ComponentNode | null {
  if (!isRecord(value)) return null;

  const type = typeof value.type === "string" ? value.type : null;
  if (!type) return null;

  const definition = getDefinition(type);
  // A component type we no longer ship is dropped rather than rendered blank.
  if (!definition) return null;

  const id =
    typeof value.id === "string" && value.id.length > 0
      ? value.id
      : generateComponentId(type);

  const node: ComponentNode = {
    id,
    type,
    props: normalizeProps(definition, value.props),
  };

  if (Array.isArray(value.children)) {
    node.children = parseNodes(value.children);
  }

  return node;
}

function parseNodes(value: unknown[]): ComponentNode[] {
  const seen = new Set<string>();

  return value.flatMap((entry) => {
    const node = parseNode(entry);
    if (!node) return [];

    // Duplicate ids would break React keys and make "edit component X"
    // ambiguous for the editor and the AI. Re-issue rather than drop.
    if (seen.has(node.id)) {
      node.id = generateComponentId(node.type);
    }
    seen.add(node.id);

    return [node];
  });
}

/**
 * Turn the `content` column - or an AI response - into a document we can
 * safely render. Anything unrecognisable becomes an empty page.
 */
export function parsePageDocument(value: unknown): PageDocument {
  if (!isRecord(value)) return EMPTY_PAGE_DOCUMENT;
  if (!Array.isArray(value.children)) return EMPTY_PAGE_DOCUMENT;

  return { type: "page", children: parseNodes(value.children) };
}

/** Count components including nested ones, for the admin UI. */
export function countComponents(document: PageDocument): number {
  const countIn = (nodes: ComponentNode[]): number =>
    nodes.reduce(
      (total, node) => total + 1 + (node.children ? countIn(node.children) : 0),
      0
    );

  return countIn(document.children);
}

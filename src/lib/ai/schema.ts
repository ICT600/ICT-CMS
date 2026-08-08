import { BLOCK_DEFINITIONS, type ComponentDefinition, type PropField } from "@/lib/blocks/schema";

/**
 * Turns our component definitions into a JSON Schema the model is *constrained*
 * to follow.
 *
 * This is the payoff of keeping definitions as pure data in Phase 5. The same
 * file that drives the renderer and the properties panel now generates the
 * contract the AI must satisfy - so the three can never disagree.
 *
 * The API enforces this schema during generation rather than checking it
 * afterwards, which means malformed JSON is not a failure case we handle: it
 * is a state the model cannot reach. `normalizeProps` still runs on the way
 * in as a second line of defence, because "cannot happen" and "must not be
 * trusted" are different standards.
 *
 * Constraints the structured-outputs feature imposes, which shape what we emit:
 *   - every object needs `additionalProperties: false`
 *   - no recursive schemas
 *   - no length or numeric bounds (so item caps stay in normalizeProps)
 */

type JsonSchema = Record<string, unknown>;

/** One prop field -> its JSON Schema fragment. */
function fieldSchema(field: PropField): JsonSchema {
  switch (field.type) {
    case "select":
      return {
        type: "string",
        enum: field.options.map((option) => option.value),
        description: field.label,
      };

    case "items":
      return {
        type: "array",
        description: `${field.label} (at most ${field.max})`,
        items: {
          type: "object",
          properties: Object.fromEntries(
            field.fields.map((sub) => [sub.name, fieldSchema(sub)])
          ),
          required: field.fields.map((sub) => sub.name),
          additionalProperties: false,
        },
      };

    case "image":
      return {
        type: "string",
        description: `${field.label}. Leave as an empty string - the AI cannot choose images.`,
      };

    case "url":
      return {
        type: "string",
        description: `${field.label}. A site-relative path such as /contact.`,
      };

    default:
      return { type: "string", description: field.label };
  }
}

/** One component definition -> a schema for a node of that type. */
function componentSchema(definition: ComponentDefinition): JsonSchema {
  return {
    type: "object",
    description: definition.description,
    properties: {
      type: { const: definition.type },
      props: {
        type: "object",
        properties: Object.fromEntries(
          definition.fields.map((field) => [field.name, fieldSchema(field)])
        ),
        // Every prop is required. The model must be explicit rather than
        // relying on defaults, which keeps generated pages fully specified.
        required: definition.fields.map((field) => field.name),
        additionalProperties: false,
      },
    },
    required: ["type", "props"],
    additionalProperties: false,
  };
}

/**
 * The schema for a whole page.
 *
 * Note there is no `id` field: ids are assigned server-side after generation.
 * Asking a model to invent unique identifiers is a reliable way to get
 * duplicates, and it has no reason to care what they are.
 */
export function buildPageJsonSchema(): JsonSchema {
  return {
    type: "object",
    properties: {
      type: { const: "page" },
      children: {
        type: "array",
        description: "The sections of the page, in order from top to bottom.",
        items: {
          anyOf: BLOCK_DEFINITIONS.map(componentSchema),
        },
      },
    },
    required: ["type", "children"],
    additionalProperties: false,
  };
}

/** The schema for changing one existing component (Phase 8). */
export function buildComponentPropsJsonSchema(type: string): JsonSchema | null {
  const definition = BLOCK_DEFINITIONS.find((d) => d.type === type);
  if (!definition) return null;

  return {
    type: "object",
    properties: Object.fromEntries(
      definition.fields.map((field) => [field.name, fieldSchema(field)])
    ),
    required: definition.fields.map((field) => field.name),
    additionalProperties: false,
  };
}

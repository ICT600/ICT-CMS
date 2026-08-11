/**
 * Checks that the block schema layer repairs bad input instead of throwing.
 *
 * This matters more than it looks. From Phase 7 a language model produces page
 * JSON, and models get things wrong: an invented component type, a missing
 * prop, a number where a string belongs. None of that may be allowed to reach
 * a React component or blank out a page.
 *
 * Run with:  npm run test:blocks
 */
import {
  countComponents,
  createComponentNode,
  normalizeProps,
  parsePageDocument,
} from "../src/lib/blocks/document";
import {
  addComponent,
  deleteComponent,
  duplicateComponent,
  findComponent,
  moveComponent,
  updateComponentProps,
} from "../src/lib/blocks/operations";
import {
  buildComponentPropsJsonSchema,
  buildPageJsonSchema,
} from "../src/lib/ai/schema";
import { diffDocuments } from "../src/lib/blocks/diff";
import { BLOCK_DEFINITIONS, getDefinition } from "../src/lib/blocks/schema";

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
    if (detail !== undefined) console.error("        got:", detail);
  }
}

console.log("\n1. Every definition produces a valid default component\n");

for (const definition of BLOCK_DEFINITIONS) {
  const node = createComponentNode(definition.type);
  const fieldNames = definition.fields.map((f) => f.name).sort();
  const propNames = Object.keys(node?.props ?? {}).sort();

  check(
    `${definition.type}: props match declared fields`,
    node !== null && JSON.stringify(fieldNames) === JSON.stringify(propNames),
    propNames
  );
}

console.log("\n2. Unknown component types are rejected\n");

check("createComponentNode('nonsense') returns null", createComponentNode("nonsense") === null);

const withUnknown = parsePageDocument({
  type: "page",
  children: [
    { id: "a", type: "hero", props: {} },
    { id: "b", type: "carousel-3000", props: {} },
    { id: "c", type: "cta", props: {} },
  ],
});
check(
  "an invented type is dropped, siblings survive",
  withUnknown.children.length === 2 &&
    withUnknown.children.map((n) => n.type).join(",") === "hero,cta",
  withUnknown.children.map((n) => n.type)
);

console.log("\n3. Malformed props are repaired, not trusted\n");

const heroDef = getDefinition("hero")!;

const repaired = normalizeProps(heroDef, {
  heading: 12345, // wrong type
  background: "chartreuse", // not an allowed option
  buttonText: "Click me", // valid, should survive
  sneakyExtra: "<script>alert(1)</script>", // undeclared key
});

check("wrong-typed prop falls back to default", typeof repaired.heading === "string", repaired.heading);
check("invalid select value falls back to default", repaired.background === "neutral", repaired.background);
check("valid prop is preserved", repaired.buttonText === "Click me", repaired.buttonText);
check("undeclared key is dropped", !("sneakyExtra" in repaired), Object.keys(repaired));
check("missing prop is filled from defaults", typeof repaired.description === "string", repaired.description);

console.log("\n4. Repeatable items are normalised and capped\n");

const featuresDef = getDefinition("features")!;
const items = normalizeProps(featuresDef, {
  items: [
    { title: "Kept", description: "Fine" },
    { title: 42 }, // wrong type, missing description
    "not an object", // junk entry
    ...Array.from({ length: 20 }, (_, i) => ({ title: `Extra ${i}`, description: "" })),
  ],
}).items as { title: unknown; description: unknown }[];

check("item list is capped at the declared max", items.length === 12, items.length);
check("valid item survives", items[0]?.title === "Kept", items[0]);
check("wrong-typed item field becomes a string", items[1]?.title === "", items[1]);
check("junk entry becomes an empty item", items[2]?.title === "", items[2]);

console.log("\n5. Structural rubbish becomes an empty page\n");

for (const [label, value] of [
  ["null", null],
  ["a string", "hello"],
  ["an array", [1, 2, 3]],
  ["missing children", { type: "page" }],
  ["children not an array", { type: "page", children: "nope" }],
] as const) {
  const doc = parsePageDocument(value);
  check(`${label} -> empty page`, doc.type === "page" && doc.children.length === 0);
}

console.log("\n6. Duplicate ids are re-issued\n");

const dupes = parsePageDocument({
  type: "page",
  children: [
    { id: "same", type: "hero", props: {} },
    { id: "same", type: "cta", props: {} },
  ],
});
check(
  "second duplicate id is replaced",
  dupes.children[0].id !== dupes.children[1].id,
  dupes.children.map((n) => n.id)
);
check("component count is correct", countComponents(dupes) === 2, countComponents(dupes));

console.log("\n7. A missing id is generated\n");

const noId = parsePageDocument({
  type: "page",
  children: [{ type: "hero", props: {} }],
});
check(
  "node without an id gets one",
  typeof noId.children[0]?.id === "string" && noId.children[0].id.startsWith("hero-"),
  noId.children[0]?.id
);

console.log("\n8. Editor operations\n");

const base = parsePageDocument({
  type: "page",
  children: [
    { id: "one", type: "hero", props: { heading: "First" } },
    { id: "two", type: "cta", props: { heading: "Second" } },
  ],
});

// add
const added = addComponent(base, "stats", "one");
check(
  "addComponent inserts directly below the given component",
  added.document.children.map((n) => n.type).join(",") === "hero,stats,cta",
  added.document.children.map((n) => n.type)
);
check("addComponent leaves the original untouched", base.children.length === 2);
check(
  "addComponent with no anchor appends to the end",
  addComponent(base, "stats").document.children[2]?.type === "stats"
);
check(
  "addComponent refuses an unknown type",
  addComponent(base, "carousel-3000").newId === null
);

// update
const updated = updateComponentProps(base, "one", { heading: "Changed" });
check(
  "updateComponentProps changes the target",
  findComponent(updated, "one")?.props.heading === "Changed"
);
check(
  "updateComponentProps leaves siblings alone",
  findComponent(updated, "two")?.props.heading === "Second"
);
check(
  "updateComponentProps repairs an invalid value",
  findComponent(updateComponentProps(base, "one", { background: "chartreuse" }), "one")
    ?.props.background === "neutral"
);

// move
check(
  "moveComponent down reorders",
  moveComponent(base, "one", 1).children.map((n) => n.id).join(",") === "two,one"
);
check(
  "moveComponent past the end is a no-op",
  moveComponent(base, "two", 1).children.map((n) => n.id).join(",") === "one,two"
);
check(
  "moveComponent past the start is a no-op",
  moveComponent(base, "one", -1).children.map((n) => n.id).join(",") === "one,two"
);

// duplicate
const duplicated = duplicateComponent(base, "one");
check("duplicateComponent inserts a copy below", duplicated.document.children.length === 3);
check(
  "the copy gets a new id",
  duplicated.document.children[1].id !== "one" &&
    duplicated.document.children[1].id === duplicated.newId
);
check(
  "the copy keeps the props",
  duplicated.document.children[1].props.heading === "First"
);

// The copy must not share prop objects with the original, or editing one
// would silently change the other.
const dupItems = duplicateComponent(
  parsePageDocument({
    type: "page",
    children: [{ id: "f", type: "features", props: { items: [{ title: "Shared" }] } }],
  }),
  "f"
);
const originalItems = dupItems.document.children[0].props.items as { title: string }[];
const copiedItems = dupItems.document.children[1].props.items as { title: string }[];
copiedItems[0].title = "Edited copy";
check("duplicate deep-copies nested items", originalItems[0].title === "Shared", originalItems[0]);

// delete
check(
  "deleteComponent removes only the target",
  deleteComponent(base, "one").children.map((n) => n.id).join(",") === "two"
);
check(
  "deleting a missing id is harmless",
  deleteComponent(base, "nope").children.length === 2
);

console.log("\n9. AI JSON Schema generation\n");

/** Just enough of JSON Schema to assert against what we generate. */
type SchemaNode = {
  type?: string;
  const?: string;
  enum?: string[];
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  anyOf?: SchemaNode[];
  required?: string[];
  additionalProperties?: boolean;
};

const pageSchema = buildPageJsonSchema() as SchemaNode;
const variants = pageSchema.properties!.children.items!.anyOf!;

check(
  "one schema variant per component definition",
  variants.length === BLOCK_DEFINITIONS.length,
  variants.length
);

check(
  "the page root forbids extra keys",
  pageSchema.additionalProperties === false
);

// Structured outputs reject any object that omits additionalProperties:false,
// so a single missed nesting level fails the whole request at runtime. Walk
// the entire tree rather than spot-checking the top.
function everyObjectIsClosed(
  node: SchemaNode,
  path: string,
  problems: string[]
): void {
  if (!node || typeof node !== "object") return;

  if (node.type === "object" && node.additionalProperties !== false) {
    problems.push(path);
  }
  if (node.type === "object" && node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      everyObjectIsClosed(child, `${path}.${key}`, problems);
    }
  }
  if (node.type === "array" && node.items) {
    everyObjectIsClosed(node.items, `${path}[]`, problems);
  }
  if (node.anyOf) {
    node.anyOf.forEach((child, i) =>
      everyObjectIsClosed(child, `${path}|${i}`, problems)
    );
  }
}

const openObjects: string[] = [];
everyObjectIsClosed(pageSchema, "page", openObjects);
check(
  "every nested object sets additionalProperties:false",
  openObjects.length === 0,
  openObjects
);

/** The `props` sub-schema for one component type, if it exists. */
function propsSchemaFor(type: string): SchemaNode | undefined {
  return variants.find((v) => v.properties?.type?.const === type)?.properties
    ?.props;
}

for (const definition of BLOCK_DEFINITIONS) {
  const props = propsSchemaFor(definition.type);

  check(
    `${definition.type}: schema props match the definition's fields`,
    JSON.stringify(Object.keys(props?.properties ?? {}).sort()) ===
      JSON.stringify(definition.fields.map((f) => f.name).sort()),
    Object.keys(props?.properties ?? {})
  );

  check(
    `${definition.type}: every prop is required`,
    (props?.required ?? []).length === definition.fields.length
  );
}

// Select fields must reach the model as enums, or it can invent a background
// colour that our renderer has no class for.
const heroBackground = propsSchemaFor("hero")?.properties?.background;
check(
  "select fields become enums",
  JSON.stringify(heroBackground?.enum) ===
    JSON.stringify(["white", "neutral", "dark", "accent"]),
  heroBackground
);

const featureItems = propsSchemaFor("features")?.properties?.items;
check(
  "items fields become arrays of objects",
  featureItems?.type === "array" && featureItems.items?.type === "object"
);

check(
  "component ids are not requested from the model",
  variants.every((v) => !("id" in (v.properties ?? {})))
);

check(
  "buildComponentPropsJsonSchema returns null for an unknown type",
  buildComponentPropsJsonSchema("carousel-3000") === null
);

// A page shaped exactly as the schema describes must survive our own parser -
// otherwise the contract we give the model and the one we enforce disagree.
const schemaShapedPage = {
  type: "page",
  children: BLOCK_DEFINITIONS.map((definition) => ({
    type: definition.type,
    props: definition.defaults,
  })),
};
const parsedFromSchemaShape = parsePageDocument(schemaShapedPage);
check(
  "a schema-shaped page (no ids) parses to all components",
  parsedFromSchemaShape.children.length === BLOCK_DEFINITIONS.length,
  parsedFromSchemaShape.children.length
);
check(
  "parsing assigns an id to every generated component",
  parsedFromSchemaShape.children.every((n) => n.id.startsWith(`${n.type}-`))
);

console.log("\n10. AI single-component edit schema\n");

for (const definition of BLOCK_DEFINITIONS) {
  const schema = buildComponentPropsJsonSchema(definition.type) as SchemaNode;

  check(
    `${definition.type}: edit schema covers exactly the declared fields`,
    JSON.stringify(Object.keys(schema.properties ?? {}).sort()) ===
      JSON.stringify(definition.fields.map((f) => f.name).sort()),
    Object.keys(schema.properties ?? {})
  );

  check(
    `${definition.type}: edit schema is closed`,
    schema.additionalProperties === false
  );
}

const editOpenObjects: string[] = [];
everyObjectIsClosed(
  buildComponentPropsJsonSchema("features") as SchemaNode,
  "features",
  editOpenObjects
);
check(
  "nested item objects in an edit schema are closed",
  editOpenObjects.length === 0,
  editOpenObjects
);

// The whole safety story for AI editing rests on this: whatever the model
// returns is run back through the same normaliser a hand edit uses. Simulate
// a response that is schema-shaped but semantically wrong.
const heroDefinition = getDefinition("hero")!;
const aiReply = normalizeProps(heroDefinition, {
  heading: "Premium heading",
  description: "Refined copy.",
  buttonText: "Get started",
  buttonUrl: "/contact",
  background: "gold", // not one of our options
  paddingY: "xl",
  align: "center",
});
check(
  "an out-of-range value from AI is repaired, not stored",
  aiReply.background === "neutral",
  aiReply.background
);
check("valid AI values survive", aiReply.heading === "Premium heading");
check(
  "AI output keeps exactly the declared prop set",
  JSON.stringify(Object.keys(aiReply).sort()) ===
    JSON.stringify(heroDefinition.fields.map((f) => f.name).sort())
);

// Replacing every prop at once (what the AI assistant and its undo do) must
// behave the same as a hand edit.
const beforeEdit = parsePageDocument({
  type: "page",
  children: [{ id: "h1", type: "hero", props: { heading: "Original" } }],
});
const afterEdit = updateComponentProps(beforeEdit, "h1", aiReply);
check(
  "replacing all props goes through the same update path",
  findComponent(afterEdit, "h1")?.props.heading === "Premium heading"
);
check(
  "the original document is untouched by an AI edit",
  findComponent(beforeEdit, "h1")?.props.heading === "Original"
);

console.log("\n11. Responsive visibility\n");

for (const definition of BLOCK_DEFINITIONS) {
  check(
    `${definition.type}: declares a visibility field`,
    definition.fields.some((f) => f.name === "visibility")
  );
}

const visibilityField = getDefinition("hero")!.fields.find(
  (f) => f.name === "visibility"
);
check(
  "visibility offers all / hideOnMobile / mobileOnly",
  visibilityField?.type === "select" &&
    JSON.stringify(visibilityField.options.map((o) => o.value)) ===
      JSON.stringify(["all", "hideOnMobile", "mobileOnly"])
);

// Pages stored before this field existed must keep working and default to
// being shown, not hidden.
const legacyPage = parsePageDocument({
  type: "page",
  children: [{ id: "old", type: "hero", props: { heading: "From before" } }],
});
check(
  "a page saved before visibility existed defaults to 'all'",
  findComponent(legacyPage, "old")?.props.visibility === "all",
  findComponent(legacyPage, "old")?.props.visibility
);
check(
  "and its existing props are untouched",
  findComponent(legacyPage, "old")?.props.heading === "From before"
);

check(
  "an invalid visibility value falls back to 'all'",
  findComponent(
    updateComponentProps(legacyPage, "old", { visibility: "only-on-fridays" }),
    "old"
  )?.props.visibility === "all"
);

check(
  "visibility reaches the AI schema as an enum",
  JSON.stringify(propsSchemaFor("hero")?.properties?.visibility?.enum) ===
    JSON.stringify(["all", "hideOnMobile", "mobileOnly"])
);

console.log("\n9. Comparing a revision with the current page\n");

const docA = parsePageDocument({
  type: "page",
  children: [
    { id: "a", type: "hero", props: { heading: "Before" } },
    { id: "b", type: "text", props: { text: "Kept" } },
    { id: "c", type: "cta", props: {} },
  ],
});

check(
  "a document is identical to itself",
  diffDocuments(docA, docA).identical
);

const removedOne = parsePageDocument({
  type: "page",
  children: [
    { id: "a", type: "hero", props: { heading: "Before" } },
    { id: "b", type: "text", props: { text: "Kept" } },
  ],
});

check(
  "a component missing from the page reads as 'restores'",
  diffDocuments(docA, removedOne).totals.removed === 1
);

const addedOne = parsePageDocument({
  type: "page",
  children: [
    ...docA.children,
    { id: "d", type: "text", props: { text: "New" } },
  ],
});

check(
  "a component added since reads as 'deletes'",
  diffDocuments(docA, addedOne).totals.added === 1
);

const editedHeading = updateComponentProps(docA, "a", { heading: "After" });
const headingDiff = diffDocuments(docA, editedHeading);

check("an edited prop is reported as changed", headingDiff.totals.changed === 1);
check(
  "the changed prop is named",
  headingDiff.changes[0]?.fields.includes("heading") === true,
  headingDiff.changes[0]?.fields
);

const reordered = moveComponent(docA, "a", 1);
const moveDiff = diffDocuments(docA, reordered);

check("a reorder is reported as a move", moveDiff.totals.moved > 0);
check("a reorder changes no props", moveDiff.totals.changed === 0);

check(
  "an empty page against a full one restores everything",
  diffDocuments(docA, parsePageDocument({ type: "page", children: [] })).totals
    .removed === 3
);

console.log(`\n${passed} passed, ${failed} failed\n`);

if (failed > 0) process.exitCode = 1;

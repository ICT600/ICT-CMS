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

console.log(`\n${passed} passed, ${failed} failed\n`);

if (failed > 0) process.exitCode = 1;

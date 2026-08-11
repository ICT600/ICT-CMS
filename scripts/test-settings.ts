/**
 * Checks the site-settings validation.
 *
 * The site URL is the interesting one. It is typed by a person, stored, and
 * later used as a base for links and page metadata - so it has to be pinned
 * down here rather than trusted at the point of use. A `javascript:` URL that
 * reached the database would eventually be rendered as a link.
 *
 * Run with:  npm run test:settings
 */
import {
  normaliseSiteUrl,
  validateSettingsInput,
} from "../src/lib/validation";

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

/** The normalised value, or null when the input was rejected. */
function normalised(input: string): string | null | undefined {
  const result = normaliseSiteUrl(input);
  return result.ok ? result.value : undefined;
}

function rejected(input: string): boolean {
  return !normaliseSiteUrl(input).ok;
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

console.log("\n1. A site URL is normalised to one canonical form\n");

check("https URL is kept", normalised("https://example.com") === "https://example.com");
check("http URL is kept", normalised("http://example.com") === "http://example.com");
check(
  "a bare domain gains https",
  normalised("example.com") === "https://example.com"
);
check(
  "a trailing slash is stripped",
  normalised("https://example.com/") === "https://example.com"
);
check(
  "surrounding whitespace is ignored",
  normalised("  https://example.com  ") === "https://example.com"
);
check(
  "a sub-path is preserved",
  normalised("https://example.com/shop") === "https://example.com/shop"
);
check(
  "a trailing slash after a sub-path is stripped",
  normalised("https://example.com/shop/") === "https://example.com/shop"
);
check(
  "a query string is dropped",
  normalised("https://example.com/?utm_source=x") === "https://example.com"
);
check(
  "a fragment is dropped",
  normalised("https://example.com/#top") === "https://example.com"
);
check(
  "a port is preserved",
  normalised("http://localhost:3000") === "http://localhost:3000"
);

console.log("\n2. Blank means 'no site URL yet', not an error\n");

check("empty string becomes null", normalised("") === null);
check("whitespace becomes null", normalised("   ") === null);

console.log("\n3. Dangerous or nonsensical URLs are refused\n");

check("javascript: is refused", rejected("javascript:alert(1)"));
check("data: is refused", rejected("data:text/html,<script>alert(1)</script>"));
check("file: is refused", rejected("file:///etc/passwd"));
check("a bare word is refused", rejected("mysite"));
check("a sentence is refused", rejected("my site is at example dot com"));
check(
  "an over-long URL is refused",
  rejected(`https://example.com/${"a".repeat(400)}`)
);

console.log("\n4. The form as a whole\n");

const valid = validateSettingsInput(
  form({ name: "Acme", description: "We move things.", siteUrl: "acme.com" })
);
check("a complete form passes", valid.ok);
check(
  "the stored URL is the normalised one",
  valid.ok && valid.siteUrl === "https://acme.com",
  valid.ok ? valid.siteUrl : undefined
);
check(
  "the echoed value shows what was stored, not what was typed",
  valid.values.siteUrl === "https://acme.com",
  valid.values.siteUrl
);

const noName = validateSettingsInput(form({ name: "   ", description: "", siteUrl: "" }));
check("a blank name is rejected", !noName.ok);
check(
  "the error is attached to the name field",
  !noName.ok && Boolean(noName.fieldErrors.name)
);

const noUrl = validateSettingsInput(form({ name: "Acme", description: "", siteUrl: "" }));
check("a site URL is optional", noUrl.ok && noUrl.siteUrl === null);

const badUrl = validateSettingsInput(
  form({ name: "Acme", description: "Fine", siteUrl: "javascript:alert(1)" })
);
check("a bad URL fails the whole form", !badUrl.ok);
check(
  "the error is attached to the siteUrl field",
  !badUrl.ok && Boolean(badUrl.fieldErrors.siteUrl)
);
check(
  "typing survives a failed submit",
  !badUrl.ok && badUrl.values.name === "Acme" && badUrl.values.description === "Fine"
);

const longDescription = validateSettingsInput(
  form({ name: "Acme", description: "x".repeat(501), siteUrl: "" })
);
check("an over-long description is rejected", !longDescription.ok);

const missingFields = validateSettingsInput(new FormData());
check("a form with no fields at all is rejected, not crashed", !missingFields.ok);

console.log(`\n${passed} passed, ${failed} failed\n`);

if (failed > 0) process.exitCode = 1;

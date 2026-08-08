import type { PageStatus } from "@/generated/prisma/enums";

/**
 * Input validation for page forms.
 *
 * Written by hand rather than pulled from a library. There are three fields,
 * so a validation library would be more code to learn than to write. When we
 * reach AI responses in Phase 7 - arbitrary JSON from a model, with nested
 * component trees - a schema library earns its place and we will add one.
 *
 * The important principle either way: NEVER trust what arrives from a form.
 * A Server Action is reachable by any POST request, not only by our own UI.
 */

/** Which field failed, and why - keyed so the form can show errors inline. */
export type FieldErrors = Partial<Record<"title" | "slug", string>>;

/** What a page form hands back to the browser after a submit attempt. */
export type PageFormState = {
  status: "idle" | "error";
  /** Whole-form message, e.g. a database failure. */
  message?: string;
  fieldErrors?: FieldErrors;
  /** Echoed back so the user does not lose their typing on a failed submit. */
  values?: PageFormValues;
};

export type PageFormValues = {
  title: string;
  slug: string;
  pageStatus: PageStatus;
};

export const IDLE_PAGE_FORM_STATE: PageFormState = { status: "idle" };

/**
 * Turn arbitrary text into a URL-safe slug.
 * "Our Services & Pricing!" -> "our-services-pricing"
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Lowercase words joined by single hyphens. No leading, trailing or doubled hyphens. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const MAX_TITLE_LENGTH = 200;
const MAX_SLUG_LENGTH = 100;

/**
 * Slugs that would collide with our own routes if used as a public page.
 * "admin" is reserved so a page can never shadow the dashboard.
 */
const RESERVED_SLUGS = new Set(["admin", "api", "_next"]);

export type ValidationResult =
  | { ok: true; values: PageFormValues }
  | { ok: false; fieldErrors: FieldErrors; values: PageFormValues };

export function validatePageInput(formData: FormData): ValidationResult {
  const title = String(formData.get("title") ?? "").trim();
  const rawSlug = String(formData.get("slug") ?? "").trim();
  const rawStatus = String(formData.get("pageStatus") ?? "DRAFT");

  // Fall back to deriving the slug from the title if the field was left blank.
  const slug = slugify(rawSlug || title);

  const pageStatus: PageStatus = rawStatus === "PUBLISHED" ? "PUBLISHED" : "DRAFT";

  const values: PageFormValues = { title, slug, pageStatus };
  const fieldErrors: FieldErrors = {};

  if (!title) {
    fieldErrors.title = "Title is required.";
  } else if (title.length > MAX_TITLE_LENGTH) {
    fieldErrors.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
  }

  if (!slug) {
    fieldErrors.slug = "Slug is required.";
  } else if (slug.length > MAX_SLUG_LENGTH) {
    fieldErrors.slug = `Slug must be ${MAX_SLUG_LENGTH} characters or fewer.`;
  } else if (!SLUG_PATTERN.test(slug)) {
    fieldErrors.slug =
      "Use lowercase letters, numbers and single hyphens, e.g. about-us.";
  } else if (RESERVED_SLUGS.has(slug)) {
    fieldErrors.slug = `"${slug}" is reserved by the CMS. Choose another slug.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors, values };
  }

  return { ok: true, values };
}

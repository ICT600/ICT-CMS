import type { PageStatus } from "@/generated/prisma/enums";

/**
 * Input validation for admin forms - pages and settings.
 *
 * Written by hand rather than pulled from a library. There are a handful of
 * fields, so a validation library would be more code to learn than to write.
 * When we reach AI responses in Phase 7 - arbitrary JSON from a model, with
 * nested component trees - a schema library earns its place and we will add one.
 *
 * The important principle either way: NEVER trust what arrives from a form.
 * A Server Action is reachable by any POST request, not only by our own UI.
 *
 * This file must stay free of server-only imports: `slugify` is used by client
 * components too.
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

// ---------------------------------------------------------------------------
// Site settings
// ---------------------------------------------------------------------------

export type SettingsFieldErrors = Partial<
  Record<"name" | "description" | "siteUrl", string>
>;

export type SettingsFormValues = {
  name: string;
  description: string;
  siteUrl: string;
};

export type SettingsFormState = {
  status: "idle" | "saved" | "error";
  message?: string;
  fieldErrors?: SettingsFieldErrors;
  /** Echoed back so a failed submit does not discard what was typed. */
  values?: SettingsFormValues;
};

export const IDLE_SETTINGS_FORM_STATE: SettingsFormState = { status: "idle" };

const MAX_NAME_LENGTH = 120;

/**
 * The description is fed into every AI prompt, so its length is a real cost
 * paid on every generation, not just a database concern. Long enough for a
 * useful paragraph, short enough that it cannot quietly become the prompt.
 */
const MAX_DESCRIPTION_LENGTH = 500;

const MAX_URL_LENGTH = 300;

/**
 * Normalise a site URL, or explain why it cannot be used.
 *
 * Deliberately strict about the scheme. A stored `javascript:` URL would later
 * be rendered as a link somewhere, and "somewhere" is exactly the kind of
 * assumption that turns into a vulnerability. Only http and https survive.
 *
 * The trailing slash is stripped so `${siteUrl}/about` never produces a double
 * slash, and so two people typing the same address store the same string.
 */
export function normaliseSiteUrl(
  input: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = input.trim();

  // Blank is valid: a site being built has no domain yet.
  if (!trimmed) return { ok: true, value: null };

  if (trimmed.length > MAX_URL_LENGTH) {
    return { ok: false, error: `Keep the URL under ${MAX_URL_LENGTH} characters.` };
  }

  // "example.com" is what people type. Assume https rather than rejecting it.
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, error: "That is not a valid URL. Example: https://example.com" };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "The URL must start with http:// or https://" };
  }

  if (!url.hostname.includes(".") && url.hostname !== "localhost") {
    return { ok: false, error: "That does not look like a domain. Example: https://example.com" };
  }

  // Keep any sub-path (some sites live at /shop) but drop a bare trailing
  // slash, query string and fragment - none of which belong in a base URL.
  const path = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");

  return { ok: true, value: `${url.protocol}//${url.host}${path}` };
}

export type SettingsValidationResult =
  | { ok: true; values: SettingsFormValues; siteUrl: string | null }
  | { ok: false; fieldErrors: SettingsFieldErrors; values: SettingsFormValues };

export function validateSettingsInput(
  formData: FormData
): SettingsValidationResult {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const rawSiteUrl = String(formData.get("siteUrl") ?? "").trim();

  const fieldErrors: SettingsFieldErrors = {};

  if (!name) {
    fieldErrors.name = "A site name is required.";
  } else if (name.length > MAX_NAME_LENGTH) {
    fieldErrors.name = `Keep the name to ${MAX_NAME_LENGTH} characters or fewer.`;
  }

  if (description.length > MAX_DESCRIPTION_LENGTH) {
    fieldErrors.description = `Keep the description to ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }

  const url = normaliseSiteUrl(rawSiteUrl);
  if (!url.ok) fieldErrors.siteUrl = url.error;

  // Echo back the normalised URL when it parsed, so a successful save shows
  // the person what was actually stored rather than what they typed.
  const values: SettingsFormValues = {
    name,
    description,
    siteUrl: url.ok ? (url.value ?? "") : rawSiteUrl,
  };

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors, values };
  }

  return { ok: true, values, siteUrl: url.ok ? url.value : null };
}

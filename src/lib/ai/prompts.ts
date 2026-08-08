import { BLOCK_DEFINITIONS } from "@/lib/blocks/schema";

/**
 * Prompts, kept in one place.
 *
 * Note what these do NOT contain: instructions about JSON syntax, reminders to
 * close brackets, or threats about output format. The response shape is
 * enforced by the JSON Schema in `schema.ts`, not requested in prose. The
 * prompt's job is editorial judgement - what makes a good page - which is the
 * part a schema cannot express.
 */

/** A compact description of the component library, generated from definitions. */
function describeComponents(): string {
  return BLOCK_DEFINITIONS.map(
    (definition) => `- ${definition.type}: ${definition.description}`
  ).join("\n");
}

export type PageContext = {
  projectName: string;
  projectDescription: string | null;
  pageTitle: string;
  pageSlug: string;
};

export function buildPageGenerationSystemPrompt(context: PageContext): string {
  return `You build pages for a website content management system.

The site
- Name: ${context.projectName}
${context.projectDescription ? `- About: ${context.projectDescription}` : ""}

The page you are building
- Title: ${context.pageTitle}
- URL: /${context.pageSlug}

Components available to you
${describeComponents()}

How to build a good page
- Order sections the way a visitor reads: what this is, why it matters, proof, then what to do next.
- Open with a hero unless the page's purpose says otherwise, and close with a call to action.
- Alternate section backgrounds so the page has rhythm. Long runs of white read as flat; every section shouting reads as noise.
- Six to nine sections suits most pages. Fewer for a focused landing page.
- Write real copy for this specific site. No "Lorem ipsum", no "Your headline here", no square-bracket placeholders.
- Keep headings short and concrete. Say what the business does rather than describing it in the abstract.
- Link buttons to site-relative paths such as /contact or /services.
- Leave image sources as an empty string. You cannot choose images; the person will add them.
- Invent specific-sounding statistics only if the description supports them. Do not fabricate awards, named customers, or certifications.`;
}

export function buildComponentEditSystemPrompt(context: PageContext): string {
  return `You edit a single component on a page of a website content management system.

The site
- Name: ${context.projectName}
${context.projectDescription ? `- About: ${context.projectDescription}` : ""}

The page
- Title: ${context.pageTitle}
- URL: /${context.pageSlug}

You will be given the component's current properties and an instruction.
Return the complete set of properties for that component after the change.

Rules
- Change only what the instruction calls for. Leave everything else exactly as it was.
- Return every property, including the ones you did not change.
- Keep copy in the voice of the existing content.
- Do not invent facts, statistics, or names that are not already present or clearly implied.`;
}

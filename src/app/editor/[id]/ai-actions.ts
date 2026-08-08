"use server";

import { editComponentProps } from "@/lib/ai/edit";
import { generatePageDocument } from "@/lib/ai/generate";
import type { PageContext } from "@/lib/ai/prompts";
import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import type { PageDocument } from "@/lib/blocks/schema";

/**
 * Load the context the AI is given, from the page id alone.
 *
 * Assembled here rather than accepted from the browser, so a request cannot
 * claim to be editing a different project than it is.
 */
async function loadContext(
  pageId: string
): Promise<PageContext | null> {
  const page = await db.page.findUnique({
    where: { id: pageId },
    include: { project: true },
  });

  if (!page) return null;

  return {
    projectName: page.project.name,
    projectDescription: page.project.description,
    pageTitle: page.title,
    pageSlug: page.slug,
  };
}

export type GeneratePageState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "success";
      document: PageDocument;
      componentCount: number;
      usage: { input: number; output: number };
    };

/**
 * Generate a page from a description.
 *
 * The result is returned to the editor rather than written to the database.
 * The person sees what the AI produced, can change or discard it, and saves
 * deliberately. An AI that silently overwrites your page is a worse tool than
 * one that proposes and waits.
 *
 * Context is assembled here, on the server, from the page id alone - the
 * browser cannot claim to be editing a different project than it is.
 */
export async function generatePageAction(
  pageId: string,
  instruction: string
): Promise<GeneratePageState> {
  // Checked before anything else: this action spends money at a paid API, so
  // an unauthenticated caller must not get as far as the provider.
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const context = await loadContext(pageId);

  if (!context) {
    return { status: "error", message: "This page no longer exists." };
  }

  const result = await generatePageDocument(instruction, context);

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  return {
    status: "success",
    document: result.document,
    componentCount: result.document.children.length,
    usage: result.usage,
  };
}

export type EditComponentState =
  | { status: "error"; message: string }
  | { status: "success"; props: Record<string, unknown> };

/**
 * Ask the AI to change one component.
 *
 * The component's current props come from the browser rather than the
 * database, because the editor may be holding unsaved changes and it is the
 * on-screen version the person means. That is fine: the type is checked
 * against our definitions, and the props are normalised both before they are
 * sent and after they come back.
 *
 * Like generation, the result is returned rather than saved.
 */
export async function editComponentAction(
  pageId: string,
  node: { type: string; props: Record<string, unknown> },
  instruction: string
): Promise<EditComponentState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const context = await loadContext(pageId);

  if (!context) {
    return { status: "error", message: "This page no longer exists." };
  }

  const result = await editComponentProps(instruction, node, context);

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  return { status: "success", props: result.props };
}

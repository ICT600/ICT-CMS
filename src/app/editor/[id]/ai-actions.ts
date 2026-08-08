"use server";

import { generatePageDocument } from "@/lib/ai/generate";
import { db } from "@/lib/db";
import type { PageDocument } from "@/lib/blocks/schema";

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
  const page = await db.page.findUnique({
    where: { id: pageId },
    include: { project: true },
  });

  if (!page) {
    return { status: "error", message: "This page no longer exists." };
  }

  const result = await generatePageDocument(instruction, {
    projectName: page.project.name,
    projectDescription: page.project.description,
    pageTitle: page.title,
    pageSlug: page.slug,
  });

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

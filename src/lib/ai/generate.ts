import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { AiNotConfiguredError, getAiClient } from "@/lib/ai/provider";
import { buildPageGenerationSystemPrompt, type PageContext } from "@/lib/ai/prompts";
import { buildPageJsonSchema } from "@/lib/ai/schema";
import { parsePageDocument } from "@/lib/blocks/document";
import type { PageDocument } from "@/lib/blocks/schema";

/**
 * AI page generation.
 *
 * The flow, and where each guarantee comes from:
 *
 *   prompt + context
 *        ↓
 *   provider, constrained by our JSON Schema   ← shape guaranteed here
 *        ↓
 *   parsePageDocument + normalizeProps         ← values re-checked here
 *        ↓
 *   PageDocument, safe to render
 *
 * The schema is enforced *during* generation, so malformed JSON is not
 * something we recover from - it is a state the model cannot produce. We still
 * run the result through the same repair layer the editor and the database
 * use, because a guarantee from someone else's service is not the same as a
 * check of our own.
 */

export type GenerateResult =
  | { ok: true; document: PageDocument; usage: { input: number; output: number } }
  | { ok: false; message: string };

const MAX_TOKENS = 32000;

export async function generatePageDocument(
  instruction: string,
  context: PageContext
): Promise<GenerateResult> {
  const trimmed = instruction.trim();

  if (trimmed.length < 10) {
    return {
      ok: false,
      message: "Describe the page in a bit more detail — at least a sentence.",
    };
  }

  let client: Anthropic;
  let model: string;

  try {
    ({ client, model } = await getAiClient());
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  try {
    // Streaming, then collecting the final message. The request can run for a
    // while on a capable model; a non-streaming call of this size risks
    // hitting the HTTP timeout before the response is finished.
    const stream = client.messages.stream({
      model,
      max_tokens: MAX_TOKENS,
      system: buildPageGenerationSystemPrompt(context),
      output_config: {
        format: { type: "json_schema", schema: buildPageJsonSchema() },
      },
      messages: [{ role: "user", content: trimmed }],
    });

    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      return {
        ok: false,
        message:
          "The AI declined this request. Try describing the page differently.",
      };
    }

    if (message.stop_reason === "max_tokens") {
      return {
        ok: false,
        message:
          "The response was cut short. Ask for a shorter page, or fewer sections.",
      };
    }

    const text = message.content.find((block) => block.type === "text")?.text;

    if (!text) {
      return { ok: false, message: "The AI returned an empty response." };
    }

    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      // Should be unreachable - the schema is enforced during generation.
      console.error("AI returned unparseable JSON:", text.slice(0, 500));
      return { ok: false, message: "The AI returned a response we could not read." };
    }

    // The same repair pass the editor and database use. Unknown component
    // types are dropped, every prop is re-checked, ids are assigned here.
    const document = parsePageDocument(raw);

    if (document.children.length === 0) {
      return {
        ok: false,
        message: "The AI produced no usable sections. Try rephrasing.",
      };
    }

    return {
      ok: true,
      document,
      usage: {
        input: message.usage.input_tokens,
        output: message.usage.output_tokens,
      },
    };
  } catch (error) {
    return { ok: false, message: describeAiError(error) };
  }
}

/**
 * Turn a provider error into something a person can act on.
 *
 * Typed SDK error classes, not string matching on the message - the classes
 * are the supported contract and the messages are not.
 */
export function describeAiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) {
    return "The API key was rejected. Check it in Settings → AI.";
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return "This API key does not have access to the selected model.";
  }
  if (error instanceof Anthropic.NotFoundError) {
    return "The selected model was not found. Choose a different one in Settings → AI.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Rate limited by the provider. Wait a moment and try again.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "Could not reach the AI provider. Check your internet connection.";
  }
  if (error instanceof Anthropic.APIError) {
    return `The AI provider returned an error (${error.status ?? "unknown"}).`;
  }

  console.error("Unexpected AI error:", error);
  return "Something went wrong talking to the AI provider.";
}

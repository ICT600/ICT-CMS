import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { describeAiError } from "@/lib/ai/generate";
import { AiNotConfiguredError, getAiClient } from "@/lib/ai/provider";
import { buildComponentEditSystemPrompt, type PageContext } from "@/lib/ai/prompts";
import { buildComponentPropsJsonSchema } from "@/lib/ai/schema";
import { normalizeProps } from "@/lib/blocks/document";
import { getDefinition } from "@/lib/blocks/schema";

/**
 * AI editing of a single component.
 *
 * The schema handed to the model is the one generated for *this component
 * type only*, so the response is constrained to exactly the props that
 * component declares. It cannot rename a field, add one, or return a value
 * outside a select's options.
 *
 * Props are normalised on the way out as well as on the way in. Sending the
 * model something malformed would waste a request; trusting what it sends back
 * would defeat the point of having a repair layer at all.
 */

export type EditResult =
  | { ok: true; props: Record<string, unknown>; usage: { input: number; output: number } }
  | { ok: false; message: string };

const MAX_TOKENS = 8000;

export async function editComponentProps(
  instruction: string,
  node: { type: string; props: unknown },
  context: PageContext
): Promise<EditResult> {
  const trimmed = instruction.trim();

  if (trimmed.length < 3) {
    return { ok: false, message: "Say what you would like changed." };
  }

  const definition = getDefinition(node.type);
  const schema = buildComponentPropsJsonSchema(node.type);

  // The component type arrives from the browser, so it is checked rather than
  // assumed - an unknown type stops here instead of reaching the provider.
  if (!definition || !schema) {
    return { ok: false, message: `Unknown component type "${node.type}".` };
  }

  const currentProps = normalizeProps(definition, node.props);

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
    const stream = client.messages.stream({
      model,
      max_tokens: MAX_TOKENS,
      system: buildComponentEditSystemPrompt(context),
      output_config: { format: { type: "json_schema", schema } },
      messages: [
        {
          role: "user",
          content: [
            `Component type: ${node.type} (${definition.label})`,
            "",
            "Current properties:",
            JSON.stringify(currentProps, null, 2),
            "",
            `Instruction: ${trimmed}`,
          ].join("\n"),
        },
      ],
    });

    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      return {
        ok: false,
        message: "The AI declined this request. Try wording it differently.",
      };
    }

    if (message.stop_reason === "max_tokens") {
      return {
        ok: false,
        message: "The response was cut short. Try a simpler instruction.",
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
      console.error("AI returned unparseable JSON:", text.slice(0, 500));
      return { ok: false, message: "The AI returned a response we could not read." };
    }

    return {
      ok: true,
      // Normalised again: the schema constrains the shape, this constrains the
      // values, and it is the same function the editor's own edits go through.
      props: normalizeProps(definition, raw),
      usage: {
        input: message.usage.input_tokens,
        output: message.usage.output_tokens,
      },
    };
  } catch (error) {
    return { ok: false, message: describeAiError(error) };
  }
}

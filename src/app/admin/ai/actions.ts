"use server";

import { revalidatePath } from "next/cache";

import { describeAiError } from "@/lib/ai/generate";
import {
  DEFAULT_MODEL,
  SUPPORTED_MODELS,
  getAiClient,
  getAiSettings,
  AiNotConfiguredError,
} from "@/lib/ai/provider";
import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";

export type AiSettingsState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

const MODEL_VALUES = SUPPORTED_MODELS.map((m) => m.value) as string[];

/**
 * Save the AI settings.
 *
 * The key field is write-only in both directions: the form never receives the
 * stored key, and submitting the form blank leaves the existing key alone
 * rather than wiping it. Clearing is a separate, explicit action.
 */
export async function saveAiSettingsAction(
  _prevState: AiSettingsState,
  formData: FormData
): Promise<AiSettingsState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const model = String(formData.get("model") ?? "");
  const apiKey = String(formData.get("apiKey") ?? "").trim();

  if (!MODEL_VALUES.includes(model)) {
    return { status: "error", message: "Choose a model from the list." };
  }

  // A pasted key that is obviously not one is worth catching before we store
  // it and let the user discover the problem on their first generation.
  if (apiKey && !apiKey.startsWith("sk-ant-")) {
    return {
      status: "error",
      message: "That does not look like an Anthropic API key (they start with sk-ant-).",
    };
  }

  try {
    await db.aiSetting.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        provider: "anthropic",
        model,
        apiKey: apiKey || null,
      },
      update: {
        model,
        // Empty field means "leave the key as it is".
        ...(apiKey ? { apiKey } : {}),
      },
    });
  } catch (error) {
    console.error("saveAiSettingsAction failed:", error);
    return { status: "error", message: "Could not save. Is the database running?" };
  }

  revalidatePath("/admin/ai");
  revalidatePath("/admin");

  return { status: "saved", message: "Settings saved." };
}

export async function clearAiKeyAction(): Promise<void> {
  if (!(await getActionUser())) return;

  await db.aiSetting.upsert({
    where: { id: "default" },
    create: { id: "default", provider: "anthropic", model: DEFAULT_MODEL, apiKey: null },
    update: { apiKey: null },
  });

  revalidatePath("/admin/ai");
  revalidatePath("/admin");
}

export type TestResult = { ok: boolean; message: string };

/**
 * Send the smallest possible real request, to prove the key and model work.
 *
 * Worth doing as its own action: without it, the first sign of a bad key is a
 * failed page generation, which is slow, costs tokens, and is ambiguous about
 * what actually went wrong.
 */
export async function testAiConnectionAction(): Promise<TestResult> {
  if (!(await getActionUser())) {
    return { ok: false, message: NOT_SIGNED_IN };
  }

  try {
    const { client, model } = await getAiClient();

    const response = await client.messages.create({
      model,
      max_tokens: 16,
      messages: [{ role: "user", content: "Reply with the single word: ready" }],
    });

    const text = response.content.find((block) => block.type === "text")?.text ?? "";

    return {
      ok: true,
      message: `Connected to ${model}. Replied: "${text.trim()}"`,
    };
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: describeAiError(error) };
  }
}

/** Read-only status for the dashboard. */
export async function getAiStatus() {
  if (!(await getActionUser())) return { configured: false, model: "" };

  const settings = await getAiSettings();
  return { configured: Boolean(settings.apiKey), model: settings.model };
}

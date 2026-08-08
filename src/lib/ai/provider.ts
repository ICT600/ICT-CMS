import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { db } from "@/lib/db";

/**
 * Where the AI credentials live, and how we reach the provider.
 *
 * `import "server-only"` at the top makes this a build error if anything with
 * "use client" ever imports it - Next.js refuses to bundle the module for the
 * browser. That turns "don't leak the API key" from a rule people have to
 * remember into something the compiler enforces.
 *
 * One provider for now (Anthropic). The shape here - resolve settings, build a
 * client - is what a second provider would slot into.
 */

export const SUPPORTED_MODELS = [
  { value: "claude-opus-5", label: "Claude Opus 5 — most capable" },
  { value: "claude-sonnet-5", label: "Claude Sonnet 5 — faster, cheaper" },
  { value: "claude-haiku-4-5", label: "Claude Haiku 4.5 — fastest" },
] as const;

export const DEFAULT_MODEL = "claude-opus-5";

export type AiSettings = {
  provider: string;
  model: string;
  /** Present only on the server. Never include this in anything returned to a page. */
  apiKey: string | null;
  /** Where the key came from, so the settings UI can explain itself. */
  keySource: "env" | "database" | "none";
};

/**
 * Read the effective settings.
 *
 * The AI_API_KEY environment variable wins over the database. That gives you a
 * way to run the CMS without ever writing a key to disk in the database -
 * useful in a deployment where secrets come from the environment.
 */
export async function getAiSettings(): Promise<AiSettings> {
  const row = await db.aiSetting.findUnique({ where: { id: "default" } });

  const envKey = process.env.AI_API_KEY?.trim() || null;
  const dbKey = row?.apiKey?.trim() || null;

  return {
    provider: row?.provider ?? "anthropic",
    model: row?.model ?? process.env.AI_MODEL ?? DEFAULT_MODEL,
    apiKey: envKey ?? dbKey,
    keySource: envKey ? "env" : dbKey ? "database" : "none",
  };
}

/**
 * What the settings page is allowed to know.
 *
 * The key itself never leaves the server - only whether one exists and how it
 * ends, which is enough for a person to recognise which key is configured.
 */
export type PublicAiSettings = {
  provider: string;
  model: string;
  hasKey: boolean;
  keySource: AiSettings["keySource"];
  maskedKey: string | null;
};

export function toPublicSettings(settings: AiSettings): PublicAiSettings {
  return {
    provider: settings.provider,
    model: settings.model,
    hasKey: Boolean(settings.apiKey),
    keySource: settings.keySource,
    maskedKey: settings.apiKey ? maskKey(settings.apiKey) : null,
  };
}

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 7)}…${key.slice(-4)}`;
}

/** Raised when AI is used before it has been configured. */
export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI is not configured. Add an API key in Settings → AI.");
    this.name = "AiNotConfiguredError";
  }
}

/**
 * Build a client for the configured provider.
 *
 * Constructed per request rather than cached, so a key changed in Settings
 * takes effect immediately instead of after a restart.
 */
export async function getAiClient(): Promise<{
  client: Anthropic;
  model: string;
}> {
  const settings = await getAiSettings();

  if (!settings.apiKey) throw new AiNotConfiguredError();

  return {
    client: new Anthropic({ apiKey: settings.apiKey }),
    model: settings.model,
  };
}

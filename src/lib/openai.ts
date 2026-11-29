import "server-only";

import OpenAI from "openai";
import { getChatGPTAccessToken } from "@/lib/chatgpt-auth";

export type AvailableModel = { slug: string; display_name: string };

export async function getOpenAIClient(): Promise<OpenAI> {
  const token = await getChatGPTAccessToken();
  return new OpenAI({
    apiKey: token,
    baseURL: "https://api.openai.com/v1",
    maxRetries: 0,
  });
}

export async function listAvailableModels(): Promise<AvailableModel[]> {
  const token = await getChatGPTAccessToken();
  const response = await fetch("https://api.openai.com/v1/models", {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("The ChatGPT account could not load its model list.");
  const payload = await response.json() as {
    models?: Array<{ slug?: string; display_name?: string; visibility?: string }>;
    data?: Array<{ id?: string; name?: string }>;
  };
  const models = (payload.models || [])
    .filter((model) => model.visibility === "list" && model.slug)
    .map((model) => ({ slug: model.slug!, display_name: model.display_name || model.slug! }));
  if (models.length) return models;

  return (payload.data || [])
    .filter((model) => Boolean(model.id))
    .map((model) => ({ slug: model.id!, display_name: model.name || model.id! }));
}

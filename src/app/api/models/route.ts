import { NextResponse } from "next/server";
import { ChatGPTAuthError } from "@/lib/chatgpt-auth";
import { listAvailableModels } from "@/lib/openai";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ models: await listAvailableModels() }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const reconnect = error instanceof ChatGPTAuthError && error.reconnect;
    return NextResponse.json({ error: safeError(error), reconnect }, { status: reconnect ? 401 : 503 });
  }
}

function safeError(error: unknown): string {
  return error instanceof Error ? error.message : "No se pudieron cargar los modelos.";
}

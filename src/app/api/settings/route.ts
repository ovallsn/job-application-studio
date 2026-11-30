import { NextResponse } from "next/server";
import { z } from "zod";
import { getApplicationSettings, setAutoSendEmail } from "@/lib/application-settings";
import { isSameOriginRequest } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const schema = z.object({ autoSendEmail: z.boolean() });

export async function GET() {
  return NextResponse.json(await getApplicationSettings(), { headers: { "cache-control": "no-store" } });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  const input = await request.json().catch(() => null);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Preferencia no válida." }, { status: 400 });
  try {
    await setAutoSendEmail(parsed.data.autoSendEmail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar la preferencia.";
    return NextResponse.json({ error: message }, { status: 409 });
  }
  return NextResponse.json(await getApplicationSettings(), { headers: { "cache-control": "no-store" } });
}

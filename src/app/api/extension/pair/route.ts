import { NextResponse } from "next/server";
import { z } from "zod";
import { pairExtension } from "@/lib/application-settings";
import { extensionCorsHeaders, isRoleKitExtensionOrigin } from "@/lib/extension-origin";

export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().min(40).max(100) });

export async function POST(request: Request) {
  if (!isRoleKitExtensionOrigin(request)) return NextResponse.json({ error: "Origen no autorizado." }, { status: 403, headers: extensionCorsHeaders(request) });
  const input = await request.json().catch(() => null);
  const parsed = schema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Código de enlace no válido." }, { status: 400, headers: extensionCorsHeaders(request) });
  const paired = await pairExtension(parsed.data.code);
  if (!paired) return NextResponse.json({ error: "Código incorrecto, caducado o ya usado." }, { status: 403, headers: extensionCorsHeaders(request) });
  return NextResponse.json(paired, { headers: extensionCorsHeaders(request) });
}

export function OPTIONS(request: Request) {
  if (!isRoleKitExtensionOrigin(request)) return new NextResponse(null, { status: 403 });
  return new NextResponse(null, { status: 204, headers: extensionCorsHeaders(request) });
}

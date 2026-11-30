import { NextResponse } from "next/server";
import { z } from "zod";
import { createExtensionPairingCode } from "@/lib/application-settings";
import { extensionCorsHeaders, isRoleKitExtensionOrigin } from "@/lib/extension-origin";
import { isSameOriginRequest } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.literal("create") });

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  const input = await request.json().catch(() => null);
  if (!schema.safeParse(input).success) return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  const pairing = await createExtensionPairingCode();
  return NextResponse.json(pairing, { headers: { "cache-control": "no-store" } });
}

export function OPTIONS(request: Request) {
  if (!isRoleKitExtensionOrigin(request)) return new NextResponse(null, { status: 403 });
  return new NextResponse(null, { status: 204, headers: extensionCorsHeaders(request) });
}

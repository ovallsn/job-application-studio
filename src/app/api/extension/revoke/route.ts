import { NextResponse } from "next/server";
import { revokeExtensionToken } from "@/lib/application-settings";
import { isSameOriginRequest } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  await revokeExtensionToken();
  return NextResponse.json({ revoked: true }, { headers: { "cache-control": "no-store" } });
}

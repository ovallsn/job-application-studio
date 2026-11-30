import { NextResponse } from "next/server";
import { getApplication } from "@/lib/applications";
import type { ApplicationEmail } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const application = await getApplication(id);
  if (!application) return NextResponse.json({ error: "No se encontró esta candidatura." }, { status: 404 });
  const email: ApplicationEmail = { ...(application.email || { state: "not_started" }) };
  delete email.previewToken;
  return NextResponse.json({ application: { ...application, email } }, { headers: { "cache-control": "no-store" } });
}

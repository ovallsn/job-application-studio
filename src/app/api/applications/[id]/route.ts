import { NextResponse } from "next/server";
import { getApplication } from "@/lib/applications";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const application = await getApplication(id);
  if (!application) return NextResponse.json({ error: "No se encontró esta candidatura." }, { status: 404 });
  return NextResponse.json({ application }, { headers: { "cache-control": "no-store" } });
}

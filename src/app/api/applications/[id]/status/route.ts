import { NextResponse } from "next/server";
import { z } from "zod";
import { isApplicationId } from "@/lib/applications";
import { ensurePrivateDirectories, readPrivateJson, writePrivateJson } from "@/lib/private-store";
import type { ApplicationStatus, SavedApplication } from "@/lib/types";
import path from "node:path";
import { isSameOriginRequest } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const schema = z.object({ status: z.enum(["draft_ready", "applied_manually", "interview", "closed"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  }
  const { id } = await context.params;
  if (!isApplicationId(id)) return NextResponse.json({ error: "No se encontró esta candidatura." }, { status: 404 });
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });

  try {
    const dirs = await ensurePrivateDirectories();
    const filePath = path.join(dirs.applications, id, "application.json");
    const application = await readPrivateJson<SavedApplication>(filePath);
    if (!application) return NextResponse.json({ error: "No se encontró esta candidatura." }, { status: 404 });
    const updated: SavedApplication = { ...application, status: parsed.data.status as ApplicationStatus, updatedAt: new Date().toISOString() };
    await writePrivateJson(filePath, updated);
    return NextResponse.json({ status: updated.status, updatedAt: updated.updatedAt });
  } catch {
    return NextResponse.json({ error: "No se pudo actualizar el estado." }, { status: 500 });
  }
}

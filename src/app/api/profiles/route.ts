import { NextResponse } from "next/server";
import { importBaseProfile, listBaseProfiles } from "@/lib/profiles";
import { isSameOriginRequest } from "@/lib/same-origin";
import type { CvLanguage, Track } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ profiles: await listBaseProfiles() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron leer los CV base." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  }
  try {
    const form = await request.formData();
    const files: Array<{ track: Track; language: CvLanguage; name: string; bytes: Buffer }> = [];
    let totalSize = 0;
    for (const track of ["A", "B", "C"] as const) {
      for (const language of ["es", "en"] as const) {
        const value = form.get(`${track}-${language}`);
        if (!(value instanceof File)) {
          return NextResponse.json({ error: `Selecciona el CV ${track} en ${language === "es" ? "español" : "inglés"}.` }, { status: 400 });
        }
        if (value.size > 12 * 1024 * 1024) {
          return NextResponse.json({ error: "Cada CV debe pesar 12 MB o menos." }, { status: 413 });
        }
        totalSize += value.size;
        files.push({ track, language, name: value.name, bytes: Buffer.from(await value.arrayBuffer()) });
      }
    }
    if (totalSize > 36 * 1024 * 1024) {
      return NextResponse.json({ error: "El conjunto de CV supera 36 MB." }, { status: 413 });
    }

    for (const item of files) await importBaseProfile(item.track, item.language, item.name, item.bytes);
    return NextResponse.json({ profiles: await listBaseProfiles() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron importar los CV.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

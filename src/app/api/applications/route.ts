import { NextResponse } from "next/server";
import { z } from "zod";
import { listApplications, saveApplication } from "@/lib/applications";
import { createCvFiles } from "@/lib/documents";
import { tailorCv } from "@/lib/tailoring";
import { isSameOriginRequest } from "@/lib/same-origin";
import type { LanguageChoice, TrackChoice } from "@/lib/types";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  jobTitle: z.string().trim().max(160).default(""),
  company: z.string().trim().max(160).default(""),
  sourceUrl: z.string().trim().max(1000).default(""),
  jobDescription: z.string().trim().min(120, "Pega la descripción completa de la oferta.").max(50_000),
  requestedTrack: z.enum(["auto", "A", "B", "C"]).default("auto"),
  requestedLanguage: z.enum(["auto", "es", "en"]).default("auto"),
  model: z.string().trim().max(120).optional(),
}).superRefine((value, context) => {
  if (!value.sourceUrl) return;
  try {
    const url = new URL(value.sourceUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocol");
  } catch {
    context.addIssue({ code: "custom", path: ["sourceUrl"], message: "El enlace debe empezar por http:// o https://." });
  }
});

export async function GET() {
  try {
    const applications = await listApplications();
    return NextResponse.json({
      applications: applications.map(({ id, createdAt, updatedAt, jobTitle, company, sourceUrl, status, cv }) => ({
        id, createdAt, updatedAt, jobTitle, company, sourceUrl, status,
        track: cv.track, language: cv.language, headline: cv.headline,
        unverifiedClaims: Math.max(0, cv.unverifiedClaimCount),
      })),
    }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el historial." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  }
  const input = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Revisa los datos de la oferta." }, { status: 400 });
  }

  try {
    const values = parsed.data;
    const tailored = await tailorCv({
      jobTitle: values.jobTitle,
      company: values.company,
      jobDescription: values.jobDescription,
      requestedTrack: values.requestedTrack as TrackChoice,
      requestedLanguage: values.requestedLanguage as LanguageChoice,
      model: values.model,
    });
    const files = await createCvFiles(tailored.cv);
    const saved = await saveApplication({
      jobTitle: values.jobTitle,
      company: values.company,
      sourceUrl: values.sourceUrl,
      jobDescription: values.jobDescription,
      requestedTrack: values.requestedTrack as TrackChoice,
      requestedLanguage: values.requestedLanguage as LanguageChoice,
      selectedModel: tailored.model,
      cv: tailored.cv,
    }, files);

    return NextResponse.json({
      application: saved,
      files: {
        pdf: `/api/applications/${saved.id}/file?format=pdf`,
        docx: `/api/applications/${saved.id}/file?format=docx`,
      },
      languageDetected: tailored.languageDetected,
    }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo preparar la candidatura.";
    const status = message.toLowerCase().includes("not imported") ? 409 : 503;
    return NextResponse.json({ error: message }, { status });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getApplication, getApplicationFile, updateApplicationEmail } from "@/lib/applications";
import { getApplicationSettings, markFirstEmailApproved } from "@/lib/application-settings";
import {
  previewApplicationEmail,
  readApplicationEmailStatus,
  sendApplicationEmail,
  WorkerBridgeError,
} from "@/lib/job-search-worker";
import type { ApplicationEmail } from "@/lib/types";
import { isSameOriginRequest } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

const actionSchema = z.object({ action: z.enum(["preview", "send", "status"]) });

function publicEmail(email: ApplicationEmail | undefined) {
  if (!email) return { state: "not_started" as const };
  const safe = { ...email };
  delete safe.previewToken;
  return safe;
}

function fromWorker(email: ApplicationEmail | undefined, result: Record<string, unknown>): ApplicationEmail {
  const allowed = new Set([
    "not_started", "preview_ready", "sent", "send_uncertain", "email_bounced", "manual_required",
    "not_sent_retryable", "reauth_required", "sending", "unavailable",
  ]);
  const state = typeof result.state === "string" && allowed.has(result.state)
    ? result.state as ApplicationEmail["state"]
    : "manual_required";
  return {
    state,
    recipient: typeof result.recipient === "string" ? result.recipient : email?.recipient,
    evidenceUrl: typeof result.evidence_url === "string" ? result.evidence_url : email?.evidenceUrl,
    subject: email?.subject,
    body: email?.body,
    attachmentFilename: email?.attachmentFilename,
    sentAt: typeof result.sent_at === "string" ? result.sent_at : email?.sentAt,
    updatedAt: typeof result.updated_at === "string" ? result.updated_at : new Date().toISOString(),
    reason: state === "sent" || state === "email_bounced"
      ? undefined
      : typeof result.reason === "string" ? result.reason : undefined,
  };
}

async function sendOnce(id: string, application: NonNullable<Awaited<ReturnType<typeof getApplication>>>, email: ApplicationEmail) {
  if (!email.previewToken || !email.previewExpiresAt || Date.parse(email.previewExpiresAt) <= Date.now()) {
    const expired = { ...email, state: "manual_required" as const, reason: "La vista previa caducó. Vuelve a revisar el destinatario antes de enviar.", previewToken: undefined };
    await updateApplicationEmail(id, expired);
    return expired;
  }
  const pdf = await getApplicationFile(id, "pdf");
  if (!pdf) throw new Error("No se encontró el PDF privado de esta candidatura.");
  try {
    const result = await sendApplicationEmail(application, pdf, email.previewToken);
    return fromWorker(email, result as unknown as Record<string, unknown>);
  } catch (error) {
    if (!(error instanceof WorkerBridgeError)) throw error;
    try {
      const status = await readApplicationEmailStatus(id);
      if (status.state !== "not_started") return fromWorker(email, status as unknown as Record<string, unknown>);
      return { ...email, state: "preview_ready" as const, reason: "No se confirmó el envío. Comprueba el estado y vuelve a pulsar enviar solo si sigue sin iniciar." };
    } catch {
      return { ...email, state: "send_uncertain" as const, reason: "No se pudo confirmar el resultado. Consulta el estado antes de volver a intentarlo.", previewToken: undefined };
    }
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Solicitud no válida." }, { status: 403 });
  const { id } = await context.params;
  const input = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Acción no válida." }, { status: 400 });

  const application = await getApplication(id);
  if (!application) return NextResponse.json({ error: "No se encontró esta candidatura." }, { status: 404 });
  const current = application.email || { state: "not_started" as const };

  try {
    if (parsed.data.action === "status") {
      const result = await readApplicationEmailStatus(id);
      const email = fromWorker(current, result as unknown as Record<string, unknown>);
      const saved = await updateApplicationEmail(id, { ...email, previewToken: undefined });
      return NextResponse.json({ email: publicEmail(saved?.email) }, { headers: { "cache-control": "no-store" } });
    }

    if (parsed.data.action === "send") {
      if (["sent", "send_uncertain", "email_bounced", "sending"].includes(current.state)) {
        const result = await readApplicationEmailStatus(id);
        const email = fromWorker(current, result as unknown as Record<string, unknown>);
        const saved = await updateApplicationEmail(id, { ...email, previewToken: undefined });
        return NextResponse.json({ email: publicEmail(saved?.email) }, { headers: { "cache-control": "no-store" } });
      }
      const email = await sendOnce(id, application, current);
      const saved = await updateApplicationEmail(id, email);
      if (current.previewToken && current.previewExpiresAt && Date.parse(current.previewExpiresAt) > Date.now()
        && ["sent", "send_uncertain", "not_sent_retryable"].includes(email.state)) {
        await markFirstEmailApproved().catch(() => undefined);
      }
      return NextResponse.json({ email: publicEmail(saved?.email) }, { headers: { "cache-control": "no-store" } });
    }

    const settings = await getApplicationSettings();
    const pdf = await getApplicationFile(id, "pdf");
    if (!pdf) return NextResponse.json({ error: "No se encontró el PDF privado de esta candidatura." }, { status: 404 });
    const preview = await previewApplicationEmail(application, pdf);
    if (preview.state !== "preview_ready" || !preview.preview_token) {
      const email = fromWorker(current, preview as unknown as Record<string, unknown>);
      email.reason = preview.reason || "La oferta no cumple los requisitos de envío automático.";
      const saved = await updateApplicationEmail(id, email);
      return NextResponse.json({ email: publicEmail(saved?.email) }, { headers: { "cache-control": "no-store" } });
    }

    const prepared: ApplicationEmail = {
      state: "preview_ready",
      recipient: preview.recipient,
      evidenceUrl: preview.evidence_url,
      subject: preview.subject,
      body: preview.body,
      attachmentFilename: preview.attachment_filename,
      previewToken: preview.preview_token,
      previewExpiresAt: preview.expires_at,
      updatedAt: new Date().toISOString(),
    };
    await updateApplicationEmail(id, prepared);
    if (!settings.autoSendEmail || !settings.firstEmailApproved) {
      return NextResponse.json({ email: publicEmail(prepared) }, { headers: { "cache-control": "no-store" } });
    }

    const result = await sendOnce(id, application, prepared);
    const saved = await updateApplicationEmail(id, result);
    return NextResponse.json({ email: publicEmail(saved?.email) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof WorkerBridgeError) {
      const email: ApplicationEmail = { ...current, state: "unavailable", reason: error.message, updatedAt: new Date().toISOString() };
      const saved = await updateApplicationEmail(id, email).catch(() => null);
      return NextResponse.json({ email: publicEmail(saved?.email || email) }, { headers: { "cache-control": "no-store" } });
    }
    const message = error instanceof Error ? error.message : "No se pudo procesar el correo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

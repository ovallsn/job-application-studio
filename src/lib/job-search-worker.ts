import "server-only";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import type { SavedApplication } from "@/lib/types";

export type WorkerEmailPreview = {
  state: string;
  reason?: string;
  preview_token?: string;
  recipient?: string;
  evidence_url?: string;
  subject?: string;
  body?: string;
  attachment_filename?: string;
  expires_at?: string;
};

export type WorkerEmailResult = {
  state: string;
  reason?: string;
  recipient?: string;
  evidence_url?: string;
  sent_at?: string;
  retry_after?: string;
  updated_at?: string;
};

export class WorkerBridgeError extends Error {
  constructor(message = "No se pudo conectar con el worker privado.") {
    super(message);
    this.name = "WorkerBridgeError";
  }
}

function workerBaseUrl(): URL {
  const raw = process.env.JOB_SEARCH_WORKER_URL?.trim();
  if (!raw) throw new WorkerBridgeError("El worker de Gmail aún no está configurado.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WorkerBridgeError("La dirección privada del worker no es válida.");
  }
  if (url.protocol !== "http:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new WorkerBridgeError("La dirección del worker debe ser una URL HTTP privada sin ruta adicional.");
  }
  const host = url.hostname.toLowerCase();
  const ipVersion = isIP(host);
  const privateLiteral = ipVersion === 4
    ? isPrivateIpv4(host)
    : ipVersion === 6 && (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:"));
  const internalName = host === "localhost" || host === "job-search-worker" || host === "host.containers.internal" || host.endsWith(".internal");
  if (!privateLiteral && !internalName) throw new WorkerBridgeError("Solo se permiten direcciones privadas para el worker.");
  return url;
}

function isPrivateIpv4(value: string): boolean {
  const parts = value.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

function workerToken(): string {
  const token = process.env.JOB_SEARCH_WORKER_API_TOKEN?.trim();
  if (!token || token.length < 32) throw new WorkerBridgeError("Falta el token privado del worker.");
  return token;
}

function endpoint(path: string): string {
  const base = workerBaseUrl();
  return new URL(path.replace(/^\//, ""), base).toString();
}

async function request<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint(path), {
      method,
      headers: {
        authorization: `Bearer ${workerToken()}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(35_000),
    });
  } catch {
    throw new WorkerBridgeError();
  }
  const value = await response.json().catch(() => null) as T | null;
  if (!response.ok || !value || typeof value !== "object") throw new WorkerBridgeError();
  return value;
}

function applicationPayload(application: SavedApplication, pdf: Buffer, previewToken?: string) {
  if (pdf.byteLength > 5 * 1024 * 1024) throw new Error("El PDF supera el límite de 5 MiB para envío por email.");
  const pdfSha256 = createHash("sha256").update(pdf).digest("hex");
  return {
    application_id: application.id,
    title: application.jobTitle,
    company: application.company,
    source_url: application.sourceUrl,
    description: application.jobDescription,
    language: application.cv.language,
    pdf_filename: `Oriol_Valls_CV_${application.cv.track}_${application.cv.language.toUpperCase()}.pdf`,
    pdf_base64: pdf.toString("base64"),
    pdf_sha256: pdfSha256,
    ...(previewToken ? { preview_token: previewToken } : {}),
  };
}

export async function previewApplicationEmail(application: SavedApplication, pdf: Buffer): Promise<WorkerEmailPreview> {
  return request<WorkerEmailPreview>("/v1/rolekit/email/preview", "POST", applicationPayload(application, pdf));
}

export async function sendApplicationEmail(application: SavedApplication, pdf: Buffer, previewToken: string): Promise<WorkerEmailResult> {
  return request<WorkerEmailResult>("/v1/rolekit/email/send", "POST", applicationPayload(application, pdf, previewToken));
}

export async function readApplicationEmailStatus(applicationId: string): Promise<WorkerEmailResult> {
  return request<WorkerEmailResult>(`/v1/rolekit/email/status/${encodeURIComponent(applicationId)}`, "GET");
}

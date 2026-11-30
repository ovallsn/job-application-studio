import "server-only";

import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { ensurePrivateDirectories, readPrivateBuffer, readPrivateJson, writePrivateBuffer, writePrivateJson } from "@/lib/private-store";
import type { ApplicationEmail, SavedApplication } from "@/lib/types";

export async function saveApplication(
  record: Omit<SavedApplication, "id" | "createdAt" | "updatedAt" | "status">,
  files: { docx: Buffer; pdf: Buffer },
): Promise<SavedApplication> {
  const dirs = await ensurePrivateDirectories();
  const id = randomUUID();
  const now = new Date().toISOString();
  const saved: SavedApplication = { ...record, id, createdAt: now, updatedAt: now, status: "draft_ready", email: { state: "not_started" } };
  const folder = path.join(dirs.applications, id);
  await writePrivateBuffer(path.join(folder, "tailored-cv.docx"), files.docx);
  await writePrivateBuffer(path.join(folder, "tailored-cv.pdf"), files.pdf);
  await writePrivateJson(path.join(folder, "application.json"), saved);
  return saved;
}

export async function listApplications(): Promise<SavedApplication[]> {
  const dirs = await ensurePrivateDirectories();
  const folders = await readdir(dirs.applications, { withFileTypes: true });
  const records: SavedApplication[] = [];
  for (const folder of folders) {
    if (!folder.isDirectory() || !isApplicationId(folder.name)) continue;
    const record = await readPrivateJson<SavedApplication>(path.join(dirs.applications, folder.name, "application.json"));
    if (record) records.push(record);
  }
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getApplication(id: string): Promise<SavedApplication | null> {
  if (!isApplicationId(id)) return null;
  const dirs = await ensurePrivateDirectories();
  return readPrivateJson<SavedApplication>(path.join(dirs.applications, id, "application.json"));
}

let applicationUpdateQueue: Promise<unknown> = Promise.resolve();

export async function updateApplicationEmail(id: string, email: ApplicationEmail): Promise<SavedApplication | null> {
  if (!isApplicationId(id)) return null;
  const operation = applicationUpdateQueue.then(async () => {
    const dirs = await ensurePrivateDirectories();
    const filePath = path.join(dirs.applications, id, "application.json");
    const application = await readPrivateJson<SavedApplication>(filePath);
    if (!application) return null;
    const updated: SavedApplication = { ...application, email, updatedAt: new Date().toISOString() };
    await writePrivateJson(filePath, updated);
    return updated;
  });
  applicationUpdateQueue = operation.catch(() => undefined);
  return operation;
}

export async function getApplicationFile(id: string, format: "docx" | "pdf"): Promise<Buffer | null> {
  if (!isApplicationId(id)) return null;
  const dirs = await ensurePrivateDirectories();
  return readPrivateBuffer(path.join(dirs.applications, id, `tailored-cv.${format}`));
}

export function isApplicationId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

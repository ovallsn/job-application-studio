import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { ensurePrivateDirectories, readPrivateJson, writePrivateJson } from "@/lib/private-store";

type StoredSettings = {
  autoSendEmail: boolean;
  firstEmailApproved?: boolean;
  pairingCodeHash?: string;
  pairingExpiresAt?: string;
  pairingAttempts?: number;
  extensionTokenHash?: string;
  extensionTokenCreatedAt?: string;
};

const PAIRING_TTL_MS = 5 * 60 * 1000;
const MAX_PAIRING_ATTEMPTS = 5;
let settingsQueue: Promise<unknown> = Promise.resolve();

async function settingsPath(): Promise<string> {
  const dirs = await ensurePrivateDirectories();
  return path.join(dirs.root, "application-settings.json");
}

async function loadSettings(): Promise<StoredSettings> {
  const value = await readPrivateJson<StoredSettings>(await settingsPath());
  return {
    autoSendEmail: value?.autoSendEmail === true,
    firstEmailApproved: value?.firstEmailApproved === true,
    pairingCodeHash: value?.pairingCodeHash,
    pairingExpiresAt: value?.pairingExpiresAt,
    pairingAttempts: value?.pairingAttempts,
    extensionTokenHash: value?.extensionTokenHash,
    extensionTokenCreatedAt: value?.extensionTokenCreatedAt,
  };
}

async function updateSettings<T>(update: (current: StoredSettings) => Promise<{ next: StoredSettings; result: T }> | { next: StoredSettings; result: T }): Promise<T> {
  const operation = settingsQueue.then(async () => {
    const current = await loadSettings();
    const { next, result } = await update(current);
    await writePrivateJson(await settingsPath(), next);
    return result;
  });
  settingsQueue = operation.catch(() => undefined);
  return operation;
}

function hash(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function secureEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

export async function getApplicationSettings() {
  const settings = await loadSettings();
  return {
    autoSendEmail: settings.autoSendEmail,
    firstEmailApproved: settings.firstEmailApproved === true,
    workerConfigured: Boolean(process.env.JOB_SEARCH_WORKER_URL && process.env.JOB_SEARCH_WORKER_API_TOKEN),
    extensionPaired: Boolean(settings.extensionTokenHash),
  };
}

export async function setAutoSendEmail(enabled: boolean): Promise<void> {
  await updateSettings(async (current) => {
    if (enabled && current.firstEmailApproved !== true) throw new Error("Antes de activar el autoenvío, confirma manualmente la primera candidatura por email.");
    return { next: { ...current, autoSendEmail: enabled }, result: undefined };
  });
}

export async function markFirstEmailApproved(): Promise<void> {
  await updateSettings(async (current) => ({ next: { ...current, firstEmailApproved: true }, result: undefined }));
}

export async function createExtensionPairingCode(): Promise<{ code: string; expiresAt: string }> {
  const code = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS).toISOString();
  await updateSettings(async (current) => ({
    next: { ...current, pairingCodeHash: hash(code), pairingExpiresAt: expiresAt, pairingAttempts: 0 },
    result: undefined,
  }));
  return { code, expiresAt };
}

export async function pairExtension(code: string): Promise<{ token: string } | null> {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(code)) return null;
  return updateSettings(async (current) => {
    const expires = current.pairingExpiresAt ? Date.parse(current.pairingExpiresAt) : 0;
    const attempts = current.pairingAttempts || 0;
    if (!current.pairingCodeHash || attempts >= MAX_PAIRING_ATTEMPTS || expires <= Date.now()) {
      return {
        next: {
          autoSendEmail: current.autoSendEmail,
          firstEmailApproved: current.firstEmailApproved === true,
          ...(current.extensionTokenHash ? { extensionTokenHash: current.extensionTokenHash } : {}),
          ...(current.extensionTokenCreatedAt ? { extensionTokenCreatedAt: current.extensionTokenCreatedAt } : {}),
        },
        result: null,
      };
    }
    const matches = secureEqual(hash(code), current.pairingCodeHash);
    if (!matches) {
      return {
        next: { ...current, pairingAttempts: attempts + 1 },
        result: null,
      };
    }
    const token = randomBytes(32).toString("base64url");
    const next: StoredSettings = {
      autoSendEmail: current.autoSendEmail,
      firstEmailApproved: current.firstEmailApproved === true,
      extensionTokenHash: hash(token),
      extensionTokenCreatedAt: new Date().toISOString(),
    };
    return { next, result: { token } };
  });
}

export async function isExtensionTokenValid(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return false;
  const stored = (await loadSettings()).extensionTokenHash;
  return Boolean(stored && secureEqual(hash(token), stored));
}

export async function revokeExtensionToken(): Promise<void> {
  await updateSettings(async (current) => ({
    next: { autoSendEmail: current.autoSendEmail, firstEmailApproved: current.firstEmailApproved === true },
    result: undefined,
  }));
}

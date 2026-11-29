import "server-only";

import { ensurePrivateDirectories, readPrivateJson, writePrivateJson } from "@/lib/private-store";

const TOKEN_URL = "https://auth.openai.com/api/accounts/oauth/token";
const PLAN_SCOPE = "chatgpt.tokens.use.direct";

export type ChatGPTCredential = {
  email: string;
  issuer: "https://auth.openai.com";
  subject: string;
  client_id: string;
  ext_agent_host_id: string;
  id_token: string;
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  expires_in: number;
  expires_at: number;
  scopes: string[];
  saved_at: string;
};

export class ChatGPTAuthError extends Error {
  constructor(message: string, readonly reconnect = false) {
    super(message);
    this.name = "ChatGPTAuthError";
  }
}

export async function readChatGPTCredential(): Promise<ChatGPTCredential | null> {
  const dirs = await ensurePrivateDirectories();
  const record = await readPrivateJson<ChatGPTCredential>(dirs.credentials);
  if (!record) return null;
  if (!record.client_id || !record.access_token || !record.refresh_token || !record.subject) {
    throw new ChatGPTAuthError("The ChatGPT connection file is incomplete. Reconnect ChatGPT.", true);
  }
  if (!record.scopes?.includes(PLAN_SCOPE)) {
    throw new ChatGPTAuthError("The ChatGPT connection does not include Responses API access. Reconnect and approve plan usage.", true);
  }
  return record;
}

export async function chatGPTStatus(): Promise<{ connected: boolean; email?: string; expiresAt?: string }> {
  try {
    const record = await readChatGPTCredential();
    if (!record) return { connected: false };
    return {
      connected: true,
      email: record.email || undefined,
      expiresAt: new Date(record.expires_at).toISOString(),
    };
  } catch {
    return { connected: false };
  }
}

export async function getChatGPTAccessToken(): Promise<string> {
  const record = await readChatGPTCredential();
  if (!record) {
    throw new ChatGPTAuthError("Connect ChatGPT from your computer before generating a CV.", true);
  }
  if (record.expires_at > Date.now() + 90_000) return record.access_token;

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: record.client_id,
    refresh_token: record.refresh_token,
    resource: "https://api.openai.com/v1",
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    if (response.status === 400 && payload?.error === "invalid_grant") {
      throw new ChatGPTAuthError("The saved ChatGPT session expired or was disconnected. Reconnect ChatGPT.", true);
    }
    throw new ChatGPTAuthError("ChatGPT could not refresh the connection. Try again shortly.");
  }

  const tokens = await response.json() as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    token_type?: string;
    expires_in?: number;
    scope?: string;
  };
  if (!tokens.access_token || !tokens.refresh_token || !tokens.expires_in) {
    throw new ChatGPTAuthError("ChatGPT returned an incomplete refresh response. Reconnect ChatGPT.", true);
  }

  const scopes = tokens.scope?.split(/\s+/).filter(Boolean) || record.scopes;
  if (!scopes.includes(PLAN_SCOPE)) {
    throw new ChatGPTAuthError("Responses API access is no longer authorized. Reconnect ChatGPT.", true);
  }

  const refreshed: ChatGPTCredential = {
    ...record,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    id_token: tokens.id_token || record.id_token,
    token_type: "Bearer",
    expires_in: tokens.expires_in,
    expires_at: Date.now() + tokens.expires_in * 1000,
    scopes,
    saved_at: new Date().toISOString(),
  };
  const dirs = await ensurePrivateDirectories();
  await writePrivateJson(dirs.credentials, refreshed);
  return refreshed.access_token;
}

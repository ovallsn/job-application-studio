export const ROLEKIT_EXTENSION_ID = "jkligpajclplcelnofpdlehjakpcjjno";
export const ROLEKIT_EXTENSION_ORIGIN = `chrome-extension://${ROLEKIT_EXTENSION_ID}`;

export function isRoleKitExtensionOrigin(request: Request): boolean {
  return request.headers.get("origin") === ROLEKIT_EXTENSION_ORIGIN;
}

export function extensionCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("origin");
  if (origin !== ROLEKIT_EXTENSION_ORIGIN) return { "cache-control": "no-store", vary: "Origin" };
  return {
    "access-control-allow-origin": ROLEKIT_EXTENSION_ORIGIN,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    "cache-control": "no-store",
    vary: "Origin",
  };
}

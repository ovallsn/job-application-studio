import { NextResponse } from "next/server";
import { isExtensionTokenValid } from "@/lib/application-settings";
import { extensionCorsHeaders, isRoleKitExtensionOrigin } from "@/lib/extension-origin";
import { listApplications } from "@/lib/applications";
import { readBaseProfile } from "@/lib/profiles";
import { buildApplicationFacts } from "@/lib/form-facts";
import type { CvLanguage, Track } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isRoleKitExtensionOrigin(request)) return NextResponse.json({ error: "Origen no autorizado." }, { status: 403, headers: extensionCorsHeaders(request) });
  const match = /^Bearer ([A-Za-z0-9_-]{40,100})$/.exec(request.headers.get("authorization") || "");
  if (!match || !(await isExtensionTokenValid(match[1]))) {
    return NextResponse.json({ error: "El enlace de RoleKit caducó o fue revocado." }, { status: 401, headers: extensionCorsHeaders(request) });
  }

  try {
    const applications = (await listApplications()).slice(0, 10);
    const sourceCache = new Map<string, Promise<string>>();
    const items = await Promise.all(applications.map(async (application) => {
      const profileId = `${application.cv.track}-${application.cv.language}`;
      if (!sourceCache.has(profileId)) {
        sourceCache.set(profileId, readBaseProfile(application.cv.track as Track, application.cv.language as CvLanguage).catch(() => ""));
      }
      const sourceText = await sourceCache.get(profileId)!;
      return {
        id: application.id,
        title: application.jobTitle || "Puesto sin título",
        company: application.company || "Empresa no indicada",
        createdAt: application.createdAt,
        language: application.cv.language,
        facts: await buildApplicationFacts(application, sourceText),
      };
    }));
    return NextResponse.json({ applications: items }, { headers: extensionCorsHeaders(request) });
  } catch {
    return NextResponse.json({ error: "No se pudieron leer los datos verificados." }, { status: 500, headers: extensionCorsHeaders(request) });
  }
}

export function OPTIONS(request: Request) {
  if (!isRoleKitExtensionOrigin(request)) return new NextResponse(null, { status: 403 });
  return new NextResponse(null, { status: 204, headers: extensionCorsHeaders(request) });
}

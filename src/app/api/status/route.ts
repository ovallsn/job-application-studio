import { NextResponse } from "next/server";
import { listApplications } from "@/lib/applications";
import { chatGPTStatus } from "@/lib/chatgpt-auth";
import { listBaseProfiles } from "@/lib/profiles";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [chatgpt, profiles, applications] = await Promise.all([
      chatGPTStatus(), listBaseProfiles(), listApplications(),
    ]);
    return NextResponse.json({
      chatgpt,
      profiles,
      applicationsCount: applications.length,
      setupComplete: chatgpt.connected && profiles.every((profile) => profile.available),
    }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer la configuración privada." }, { status: 500 });
  }
}

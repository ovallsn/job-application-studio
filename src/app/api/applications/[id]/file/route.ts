import { NextResponse } from "next/server";
import { getApplicationFile } from "@/lib/applications";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "pdf" && format !== "docx") {
    return NextResponse.json({ error: "Formato no válido." }, { status: 400 });
  }
  const buffer = await getApplicationFile(id, format);
  if (!buffer) return NextResponse.json({ error: "No se encontró el archivo." }, { status: 404 });

  const type = format === "pdf"
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const filename = `rolekit-cv-${id}.${format}`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${filename}"`,
      "content-length": String(buffer.byteLength),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

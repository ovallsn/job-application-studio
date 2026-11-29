import "server-only";

import PDFDocument from "pdfkit";
import {
  AlignmentType,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  TextRun,
} from "docx";
import type { TailoredCv, TailoredEntry, TailoredExperience } from "@/lib/types";

const INK = "123D52";
const MUTED = "526D7B";
const ACCENT = "0369A1";

export async function createCvFiles(cv: TailoredCv): Promise<{ docx: Buffer; pdf: Buffer }> {
  const docx = await createDocx(cv);
  const pdf = await createPdf(cv);
  return { docx, pdf };
}

async function createDocx(cv: TailoredCv): Promise<Buffer> {
  const children: Paragraph[] = [];
  children.push(paragraph(cv.candidateName || "Candidate", { size: 24, bold: true, color: INK, after: 60 }));
  if (cv.headline) children.push(paragraph(cv.headline, { size: 11, bold: true, color: ACCENT, after: 60 }));
  if (cv.contactLine) children.push(paragraph(cv.contactLine, { size: 9, color: MUTED, after: 220 }));

  if (cv.summary) {
    children.push(sectionHeading(cv.language === "es" ? "PERFIL" : "PROFILE"));
    children.push(paragraph(cv.summary, { size: 9.5, color: INK, after: 140 }));
  }

  if (cv.experience.length) {
    children.push(sectionHeading(cv.language === "es" ? "EXPERIENCIA" : "EXPERIENCE"));
    for (const job of cv.experience) {
      children.push(experienceHeading(job));
      for (const bullet of job.bullets) {
        children.push(new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 65, line: 260 },
          children: [new TextRun({ text: clean(bullet.text), font: "Arial", size: 19, color: INK })],
        }));
      }
    }
  }

  const sections: Array<[string, TailoredEntry[]]> = [
    [cv.language === "es" ? "FORMACIÓN" : "EDUCATION", cv.education],
    [cv.language === "es" ? "HABILIDADES" : "SKILLS", cv.skills],
    [cv.language === "es" ? "IDIOMAS" : "LANGUAGES", cv.languages],
    [cv.language === "es" ? "ENLACES" : "LINKS", cv.links],
  ];
  for (const [heading, entries] of sections) {
    if (!entries.length) continue;
    children.push(sectionHeading(heading));
    for (const item of entries) children.push(paragraph(item.text, { size: 9.5, color: INK, after: 60 }));
  }

  const footer = new Footer({
    children: [new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], font: "Arial", size: 8, color: MUTED })],
    })],
  });
  const document = new Document({
    creator: "RoleKit",
    title: cv.headline || (cv.language === "es" ? "Currículum" : "Curriculum Vitae"),
    description: "ATS-readable CV draft generated for manual review.",
    sections: [{
      properties: { page: { margin: { top: 720, right: 810, bottom: 720, left: 810 } } },
      footers: { default: footer },
      children,
    }],
  });
  return Packer.toBuffer(document);
}

function paragraph(text: string, options: { size?: number; bold?: boolean; color?: string; after?: number }): Paragraph {
  return new Paragraph({
    spacing: { after: options.after ?? 80, line: 260 },
    children: [new TextRun({
      text: clean(text),
      font: "Arial",
      size: Math.round((options.size ?? 10) * 2),
      bold: options.bold,
      color: options.color ?? INK,
    })],
  });
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 190, after: 90 },
    border: { bottom: { color: "B9D7E3", size: 5, space: 4, style: "single" } },
    children: [new TextRun({ text: clean(text), font: "Arial", size: 18, bold: true, color: ACCENT })],
  });
}

function experienceHeading(job: TailoredExperience): Paragraph {
  const details = [job.organization, job.period, job.location].filter(Boolean).join(" · ");
  return new Paragraph({
    spacing: { before: 80, after: 45 },
    children: [
      new TextRun({ text: clean(job.position), font: "Arial", size: 20, bold: true, color: INK }),
      ...(details ? [new TextRun({ text: `\n${clean(details)}`, font: "Arial", size: 17, color: MUTED })] : []),
    ],
  });
}

async function createPdf(cv: TailoredCv): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: "A4", margins: { top: 48, right: 54, bottom: 52, left: 54 }, bufferPages: true });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    document.fillColor(`#${INK}`).font("Helvetica-Bold").fontSize(21).text(clean(cv.candidateName || "Candidate"), { lineBreak: false });
    document.moveDown(0.35);
    if (cv.headline) document.fillColor(`#${ACCENT}`).font("Helvetica-Bold").fontSize(10.5).text(clean(cv.headline));
    if (cv.contactLine) {
      document.moveDown(0.25);
      document.fillColor(`#${MUTED}`).font("Helvetica").fontSize(8.5).text(clean(cv.contactLine));
    }

    if (cv.summary) {
      pdfHeading(document, cv.language === "es" ? "PERFIL" : "PROFILE");
      document.fillColor(`#${INK}`).font("Helvetica").fontSize(9.2).text(clean(cv.summary), { lineGap: 2, paragraphGap: 3 });
    }

    if (cv.experience.length) {
      pdfHeading(document, cv.language === "es" ? "EXPERIENCIA" : "EXPERIENCE");
      for (const job of cv.experience) {
        const details = [job.organization, job.period, job.location].filter(Boolean).join(" · ");
        document.fillColor(`#${INK}`).font("Helvetica-Bold").fontSize(9.5).text(clean(job.position), { continued: Boolean(details) });
        if (details) document.fillColor(`#${MUTED}`).font("Helvetica").fontSize(8.2).text(`   ${clean(details)}`);
        for (const bullet of job.bullets) {
          document.moveDown(0.12);
          document.fillColor(`#${INK}`).font("Helvetica").fontSize(9).text(`•  ${clean(bullet.text)}`, { indent: 8, lineGap: 1 });
        }
        document.moveDown(0.35);
      }
    }

    const sections: Array<[string, TailoredEntry[]]> = [
      [cv.language === "es" ? "FORMACIÓN" : "EDUCATION", cv.education],
      [cv.language === "es" ? "HABILIDADES" : "SKILLS", cv.skills],
      [cv.language === "es" ? "IDIOMAS" : "LANGUAGES", cv.languages],
      [cv.language === "es" ? "ENLACES" : "LINKS", cv.links],
    ];
    for (const [heading, entries] of sections) {
      if (!entries.length) continue;
      pdfHeading(document, heading);
      document.fillColor(`#${INK}`).font("Helvetica").fontSize(9).text(entries.map((entry) => clean(entry.text)).join("  ·  "), { lineGap: 2 });
    }

    const range = document.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      document.switchToPage(index);
      document.font("Helvetica").fontSize(8).fillColor(`#${MUTED}`)
        .text(String(index + 1), 54, 790, { align: "center", width: 487 });
    }
    document.end();
  });
}

function pdfHeading(document: PDFKit.PDFDocument, text: string): void {
  document.moveDown(0.8);
  document.fillColor(`#${ACCENT}`).font("Helvetica-Bold").fontSize(9.2).text(clean(text), { characterSpacing: 0.8 });
  document.moveDown(0.25);
  const y = document.y;
  document.strokeColor("#B9D7E3").lineWidth(0.6).moveTo(54, y).lineTo(541, y).stroke();
  document.moveDown(0.35);
}

function clean(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
}

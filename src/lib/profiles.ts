import "server-only";

import mammoth from "mammoth";
import path from "node:path";
import { ensurePrivateDirectories, readPrivateBuffer, writePrivateBuffer } from "@/lib/private-store";
import type { BaseProfileSummary, CvLanguage, Track } from "@/lib/types";

const TRACK_LABELS: Record<Track, string> = {
  A: "Soporte técnico y operaciones",
  B: "Soporte de aplicaciones y backend",
  C: "Atención al cliente y operaciones",
};

export function profileId(track: Track, language: CvLanguage): `${Track}-${CvLanguage}` {
  return `${track}-${language}`;
}

export async function listBaseProfiles(): Promise<BaseProfileSummary[]> {
  const dirs = await ensurePrivateDirectories();
  const profiles: BaseProfileSummary[] = [];
  for (const track of ["A", "B", "C"] as const) {
    for (const language of ["es", "en"] as const) {
      const id = profileId(track, language);
      const file = await readPrivateBuffer(path.join(dirs.profiles, `${id}.docx`));
      profiles.push({
        id,
        track,
        language,
        label: TRACK_LABELS[track],
        available: Boolean(file),
      });
    }
  }
  return profiles;
}

export async function readBaseProfile(track: Track, language: CvLanguage): Promise<string> {
  const dirs = await ensurePrivateDirectories();
  const file = await readPrivateBuffer(path.join(dirs.profiles, `${profileId(track, language)}.docx`));
  if (!file) {
    throw new Error(`The base CV ${track}-${language.toUpperCase()} is not imported.`);
  }
  const { value } = await mammoth.extractRawText({ buffer: file });
  const text = value.trim();
  if (text.length < 250) {
    throw new Error(`The base CV ${track}-${language.toUpperCase()} could not be read as text.`);
  }
  return text.slice(0, 30_000);
}

export async function importBaseProfile(
  track: Track,
  language: CvLanguage,
  fileName: string,
  file: Buffer,
): Promise<void> {
  const name = fileName.toLowerCase();
  if (!name.endsWith(".docx")) throw new Error("Only DOCX source files are supported.");
  if (file.length > 12 * 1024 * 1024) throw new Error("A source CV must be 12 MB or smaller.");
  if (file.length < 8 || file[0] !== 0x50 || file[1] !== 0x4b) {
    throw new Error("This file does not look like a DOCX document.");
  }
  const text = (await mammoth.extractRawText({ buffer: file })).value.trim();
  if (text.length < 250) throw new Error("The DOCX file contains too little readable text.");

  const dirs = await ensurePrivateDirectories();
  await writePrivateBuffer(path.join(dirs.profiles, `${profileId(track, language)}.docx`), file);
}

export function getTrackLabel(track: Track): string {
  return TRACK_LABELS[track];
}

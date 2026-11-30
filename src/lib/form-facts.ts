import "server-only";

import { readBaseProfile } from "@/lib/profiles";
import type { EvidenceReference, SavedApplication, Track, CvLanguage } from "@/lib/types";

type Fact = { value: string; evidence: string };
export type ApplicationFacts = {
  fullName?: Fact;
  email?: Fact;
  phone?: Fact;
  linkedin?: Fact;
  github?: Fact;
  portfolio?: Fact;
  experience?: Fact;
  education?: Fact;
  skills?: Fact;
  languages?: Fact;
};

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function exactExcerpt(reference: EvidenceReference, source: string): boolean {
  const excerpt = normalize(reference.excerpt);
  return reference.verified && excerpt.length >= 15 && normalize(source).includes(excerpt);
}

function valueInEvidence(value: string, references: EvidenceReference[], source: string): Fact | undefined {
  const normalizedValue = normalize(value);
  if (!normalizedValue || !normalize(source).includes(normalizedValue)) return undefined;
  const reference = references.find((item) => exactExcerpt(item, source) && normalize(item.excerpt).includes(normalizedValue));
  return reference ? { value, evidence: reference.excerpt } : undefined;
}

function verifiedExcerpts(references: EvidenceReference[], source: string, limit: number): string[] {
  return [...new Set(references
    .filter((reference) => exactExcerpt(reference, source))
    .map((reference) => reference.excerpt.trim())
    .filter((excerpt) => excerpt.length >= 15 && excerpt.length <= 400))]
    .slice(0, limit);
}

function urlsFromSource(source: string): string[] {
  return [...new Set(source.match(/https?:\/\/[^\s<>()\[\]{}"']+/gi) || [])]
    .map((value) => value.replace(/[.,;!?]+$/, ""))
    .filter((value) => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
      } catch {
        return false;
      }
    });
}

function uniquePlatformLink(source: string, references: EvidenceReference[], platform: "linkedin" | "github"): Fact | undefined {
  const values = [...new Set(references
    .filter((reference) => exactExcerpt(reference, source))
    .flatMap((reference) => urlsFromSource(reference.excerpt))
    .filter((value) => urlsFromSource(source).includes(value)))].filter((value) => {
    const host = new URL(value).hostname.toLowerCase();
    if (platform === "linkedin") return host === "linkedin.com" || host.endsWith(".linkedin.com");
    return host === "github.com" || host.endsWith(".github.com");
  });
  return values.length === 1 ? { value: values[0], evidence: values[0] } : undefined;
}

function uniquePortfolioLink(entries: SavedApplication["cv"]["links"], source: string): Fact | undefined {
  const portfolioLabel = /\b(?:portfolio|portafolio|personal website|personal site|sitio web personal|pagina web personal)\b/;
  const values = [...new Set(entries.flatMap((entry) => {
    if (!portfolioLabel.test(normalize(entry.text))) return [];
    return entry.evidence
      .filter((reference) => exactExcerpt(reference, source) && portfolioLabel.test(normalize(reference.excerpt)))
      .flatMap((reference) => urlsFromSource(reference.excerpt))
      .filter((value) => urlsFromSource(source).includes(value));
  }))];
  return values.length === 1 ? { value: values[0], evidence: values[0] } : undefined;
}

function makeAggregateFact(references: EvidenceReference[], source: string, maxItems: number): Fact | undefined {
  const excerpts = verifiedExcerpts(references, source, maxItems);
  return excerpts.length ? { value: excerpts.join("\n"), evidence: excerpts.join("\n") } : undefined;
}

export async function buildApplicationFacts(application: SavedApplication, sourceText?: string): Promise<ApplicationFacts> {
  let source = sourceText;
  if (!source) {
    source = await readBaseProfile(application.cv.track as Track, application.cv.language as CvLanguage).catch(() => "");
  }
  if (!source) return {};

  const facts: ApplicationFacts = {};
  const name = valueInEvidence(application.cv.candidateName, application.cv.candidateNameEvidence || [], source);
  if (name) facts.fullName = name;

  const contactReferences = application.cv.contactEvidence || [];
  const contactText = application.cv.contactLine || "";
  const emailMatches = [...new Set(source.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])];
  const emailMatch = emailMatches.filter((value) => normalize(contactText).includes(normalize(value)));
  if (emailMatch.length === 1) {
    const fact = valueInEvidence(emailMatch[0], contactReferences, source);
    if (fact) facts.email = fact;
  }
  const phoneMatches = [...new Set(source.match(/\+?\d[\d\s().-]{7,}\d/g) || [])]
    .map((value) => value.trim())
    .filter((value) => (value.match(/\d/g) || []).length >= 9 && (value.match(/\d/g) || []).length <= 15);
  const phoneMatch = phoneMatches.filter((value) => normalize(contactText).includes(normalize(value)));
  if (phoneMatch.length === 1) {
    const fact = valueInEvidence(phoneMatch[0], contactReferences, source);
    if (fact) facts.phone = fact;
  }

  const linkEvidence = application.cv.links.flatMap((item) => item.evidence);
  facts.linkedin = uniquePlatformLink(source, linkEvidence, "linkedin");
  facts.github = uniquePlatformLink(source, linkEvidence, "github");
  facts.portfolio = uniquePortfolioLink(application.cv.links, source);
  facts.experience = makeAggregateFact(
    application.cv.experience.flatMap((item) => [...item.evidence, ...item.bullets.flatMap((bullet) => bullet.evidence)]),
    source,
    3,
  );
  facts.education = makeAggregateFact(application.cv.education.flatMap((item) => item.evidence), source, 3);
  facts.skills = makeAggregateFact(application.cv.skills.flatMap((item) => item.evidence), source, 5);
  facts.languages = makeAggregateFact(application.cv.languages.flatMap((item) => item.evidence), source, 4);
  return Object.fromEntries(Object.entries(facts).filter(([, fact]) => Boolean(fact))) as ApplicationFacts;
}

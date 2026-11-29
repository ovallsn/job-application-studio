export type Track = "A" | "B" | "C";
export type CvLanguage = "es" | "en";
export type TrackChoice = Track | "auto";
export type LanguageChoice = CvLanguage | "auto";

export type EvidenceReference = {
  track: Track;
  excerpt: string;
  verified: boolean;
};

export type CvBullet = {
  text: string;
  evidence: EvidenceReference[];
};

export type TailoredExperience = {
  position: string;
  organization: string;
  period: string;
  location: string;
  evidence: EvidenceReference[];
  bullets: CvBullet[];
};

export type TailoredEntry = {
  text: string;
  evidence: EvidenceReference[];
};

export type RequirementEvidence = {
  requirement: string;
  status: "supported" | "partial" | "missing";
  evidence: EvidenceReference[];
  explanation: string;
};

export type TailoredCv = {
  track: Track;
  language: CvLanguage;
  candidateName: string;
  contactLine: string;
  headline: string;
  headlineEvidence: EvidenceReference[];
  summary: string;
  summaryEvidence: EvidenceReference[];
  experience: TailoredExperience[];
  education: TailoredEntry[];
  skills: TailoredEntry[];
  languages: TailoredEntry[];
  links: TailoredEntry[];
  requirements: RequirementEvidence[];
  reviewNotes: string[];
  unverifiedClaimCount: number;
};

export type ApplicationStatus = "draft_ready" | "applied_manually" | "interview" | "closed";

export type SavedApplication = {
  id: string;
  createdAt: string;
  updatedAt: string;
  jobTitle: string;
  company: string;
  sourceUrl: string;
  jobDescription: string;
  requestedTrack: TrackChoice;
  requestedLanguage: LanguageChoice;
  selectedModel: string;
  status: ApplicationStatus;
  cv: TailoredCv;
};

export type BaseProfileSummary = {
  id: `${Track}-${CvLanguage}`;
  track: Track;
  language: CvLanguage;
  label: string;
  available: boolean;
};

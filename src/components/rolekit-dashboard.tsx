"use client";

import {
  ArrowDownToLine,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  Circle,
  Clipboard,
  Clock3,
  CloudUpload,
  FileCheck2,
  FileText,
  History,
  Languages,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { cloneElement, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import type {
  ApplicationEmail,
  ApplicationStatus,
  BaseProfileSummary,
  CvLanguage,
  EvidenceReference,
  RequirementEvidence,
  SavedApplication,
  Track,
  TrackChoice,
  LanguageChoice,
} from "@/lib/types";

type Section = "prepare" | "applications" | "profiles" | "settings";
type AppSummary = Pick<SavedApplication, "id" | "createdAt" | "updatedAt" | "jobTitle" | "company" | "sourceUrl" | "status"> & {
  track: Track;
  language: CvLanguage;
  headline: string;
  unverifiedClaims: number;
};
type ModelOption = { slug: string; display_name: string };
type AppStatus = {
  chatgpt: { connected: boolean; email?: string; expiresAt?: string };
  profiles: BaseProfileSummary[];
  applicationsCount: number;
  setupComplete: boolean;
};
type DashboardSettings = { autoSendEmail: boolean; firstEmailApproved: boolean; workerConfigured: boolean; extensionPaired: boolean };
type GeneratedResponse = {
  application: SavedApplication;
  files: { pdf: string; docx: string };
  languageDetected: CvLanguage;
};
type ProfileFileKey = `${Track}-${CvLanguage}`;

const sections: Array<{ id: Section; label: string; icon: typeof Sparkles }> = [
  { id: "prepare", label: "Preparar CV", icon: Sparkles },
  { id: "applications", label: "Candidaturas", icon: History },
  { id: "profiles", label: "CV base", icon: FileText },
  { id: "settings", label: "Conexión y privacidad", icon: Settings2 },
];

const trackLabels: Record<Track, string> = {
  A: "Soporte técnico y operaciones",
  B: "Soporte de aplicaciones y backend",
  C: "Atención al cliente y operaciones",
};

const languageLabels: Record<CvLanguage, string> = { es: "Español", en: "English" };

const statusLabels: Record<ApplicationStatus, string> = {
  draft_ready: "Borrador listo",
  applied_manually: "Enviada por ti",
  interview: "Entrevista",
  closed: "Cerrada",
};

const cvFileNames: Record<ProfileFileKey, string> = {
  "A-es": "CV A · Español",
  "A-en": "CV A · Inglés",
  "B-es": "CV B · Español",
  "B-en": "CV B · Inglés",
  "C-es": "CV C · Español",
  "C-en": "CV C · Inglés",
};

async function readJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) throw new Error(body.error || "No se pudo completar la solicitud.");
  return body;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium" }).format(new Date(value));
}

export default function RolekitDashboard() {
  const [section, setSection] = useState<Section>("prepare");
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [appSettings, setAppSettings] = useState<DashboardSettings | null>(null);
  const [applications, setApplications] = useState<AppSummary[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedApplication, setSelectedApplication] = useState<SavedApplication | null>(null);
  const [fileLinks, setFileLinks] = useState<{ pdf: string; docx: string } | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [requestedTrack, setRequestedTrack] = useState<TrackChoice>("auto");
  const [requestedLanguage, setRequestedLanguage] = useState<LanguageChoice>("auto");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loadingApplication, setLoadingApplication] = useState(false);
  const [modelError, setModelError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [profileFiles, setProfileFiles] = useState<Partial<Record<ProfileFileKey, File>>>({});
  const [copied, setCopied] = useState("");

  const refreshDashboard = useCallback(async () => {
    const [statusResult, applicationsResult, settingsResult] = await Promise.allSettled([
      readJson<AppStatus>("/api/status"),
      readJson<{ applications: AppSummary[] }>("/api/applications"),
      readJson<DashboardSettings>("/api/settings"),
    ]);
    if (statusResult.status === "fulfilled") setStatus(statusResult.value);
    else setError(statusResult.reason instanceof Error ? statusResult.reason.message : "No se pudo leer el estado privado.");
    if (applicationsResult.status === "fulfilled") setApplications(applicationsResult.value.applications);
    else setError(applicationsResult.reason instanceof Error ? applicationsResult.reason.message : "No se pudo leer el historial.");
    if (settingsResult.status === "fulfilled") setAppSettings(settingsResult.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      readJson<AppStatus>("/api/status"),
      readJson<{ applications: AppSummary[] }>("/api/applications"),
      readJson<DashboardSettings>("/api/settings"),
    ]).then(([statusResult, applicationsResult, settingsResult]) => {
      if (cancelled) return;
      if (statusResult.status === "fulfilled") setStatus(statusResult.value);
      else setError(statusResult.reason instanceof Error ? statusResult.reason.message : "No se pudo leer el estado privado.");
      if (applicationsResult.status === "fulfilled") setApplications(applicationsResult.value.applications);
      else setError(applicationsResult.reason instanceof Error ? applicationsResult.reason.message : "No se pudo leer el historial.");
      if (settingsResult.status === "fulfilled") setAppSettings(settingsResult.value);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!status?.chatgpt.connected) return;
    let cancelled = false;
    readJson<{ models: ModelOption[] }>("/api/models")
      .then((result) => {
        if (cancelled) return;
        setModels(result.models);
        setSelectedModel((current) => result.models.some((model) => model.slug === current) ? current : (result.models[0]?.slug || ""));
        setModelError(result.models.length ? "" : "La cuenta no devolvió modelos disponibles.");
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setModels([]);
        setModelError(reason instanceof Error ? reason.message : "No se pudieron cargar los modelos.");
      });
    return () => { cancelled = true; };
  }, [status?.chatgpt.connected]);

  const profileCount = useMemo(() => status?.profiles.filter((profile) => profile.available).length || 0, [status]);
  const readyToGenerate = Boolean(status?.chatgpt.connected && profileCount === 6 && models.length && selectedModel);
  const charCount = jobDescription.trim().length;

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setGenerating(true);
    setSelectedApplication(null);
    setFileLinks(null);
    try {
      const result = await readJson<GeneratedResponse>("/api/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobTitle, company, sourceUrl, jobDescription, requestedTrack, requestedLanguage, model: selectedModel }),
      });
      setSelectedApplication(result.application);
      setFileLinks(result.files);
      setSuccess(`Borrador listo en ${languageLabels[result.languageDetected]}. Revisa cada afirmación antes de usarlo.`);
      await refreshDashboard();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo preparar el CV.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleProfileImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = event.currentTarget;
    const formData = new FormData();
    for (const track of ["A", "B", "C"] as const) {
      for (const language of ["es", "en"] as const) {
        const key: ProfileFileKey = `${track}-${language}`;
        const file = profileFiles[key];
        if (file) formData.set(key, file);
      }
    }
    setImporting(true);
    try {
      const result = await readJson<{ profiles: BaseProfileSummary[] }>("/api/profiles", { method: "POST", body: formData });
      setStatus((current) => current ? { ...current, profiles: result.profiles, setupComplete: current.chatgpt.connected && result.profiles.every((profile) => profile.available) } : current);
      setProfileFiles({});
      form.reset();
      setSuccess("Los seis CV se guardaron en el directorio privado del servidor.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudieron guardar los CV.");
    } finally {
      setImporting(false);
    }
  }

  async function openApplication(id: string) {
    setError("");
    setLoadingApplication(true);
    try {
      const result = await readJson<{ application: SavedApplication }>(`/api/applications/${id}`);
      setSelectedApplication(result.application);
      setFileLinks({
        pdf: `/api/applications/${id}/file?format=pdf`,
        docx: `/api/applications/${id}/file?format=docx`,
      });
      setSection("prepare");
      setSuccess("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo abrir la candidatura.");
    } finally {
      setLoadingApplication(false);
    }
  }

  async function changeApplicationStatus(id: string, nextStatus: ApplicationStatus) {
    setError("");
    try {
      await readJson<{ status: ApplicationStatus }>(`/api/applications/${id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      setApplications((items) => items.map((item) => item.id === id ? { ...item, status: nextStatus } : item));
      setSelectedApplication((item) => item?.id === id ? { ...item, status: nextStatus } : item);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo actualizar el estado.");
    }
  }

  function handleEmailUpdate(email: SavedApplication["email"]) {
    setSelectedApplication((current) => current ? { ...current, email } : current);
  }

  function startNewDraft() {
    setSelectedApplication(null);
    setFileLinks(null);
    setJobTitle("");
    setCompany("");
    setSourceUrl("");
    setJobDescription("");
    setRequestedTrack("auto");
    setRequestedLanguage("auto");
    setSuccess("");
    setError("");
    setSection("prepare");
  }

  async function copyCommand(command: string, key: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("El navegador no permitió copiar. Selecciona el comando y cópialo manualmente.");
    }
  }

  const heading = {
    prepare: ["Nueva candidatura", "Pega una oferta y crea un borrador que puedas revisar antes de enviarlo."],
    applications: ["Tus candidaturas", "Consulta los CV preparados y actualiza el seguimiento manualmente."],
    profiles: ["Tus CV base", "Seis archivos privados en tres trayectorias y dos idiomas."],
    settings: ["Cuenta y privacidad", "Conecta ChatGPT desde tu ordenador y guarda sus credenciales solo en tu servidor."],
  } satisfies Record<Section, [string, string]>;

  return (
    <div className="app-shell">
      <aside className="side-rail" aria-label="Navegación principal">
        <div className="brand"><span className="brand-mark" aria-hidden="true">R</span><span>RoleKit</span></div>
        <p className="rail-caption">Espacio de trabajo</p>
        <nav className="rail-nav">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-current={section === id ? "page" : undefined} onClick={() => { setSection(id); setError(""); setSuccess(""); }}>
              <Icon aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
        <div className="rail-spacer" />
        <div className="privacy-note">
          <strong><LockKeyhole size={14} aria-hidden="true" /> Acceso privado</strong>
          Sin login propio. En VPS, mantén la app en loopback y accede solo por túnel SSH; limita el acceso SSH.
        </div>
        <div className="rail-footer">RoleKit · Uso personal</div>
      </aside>

      <main className="app-main">
        <div className="page-wrap">
          <header className="topbar">
            <p className="breadcrumb">Espacio privado <span aria-hidden="true">/</span> {sections.find((item) => item.id === section)?.label}</p>
            <div className="topbar-actions">
              <span className={`connection-badge ${status?.chatgpt.connected ? "is-ready" : "is-warning"}`}>
                <span className="connection-dot" aria-hidden="true" />
                {loading ? "Comprobando" : status?.chatgpt.connected ? "ChatGPT conectado" : "ChatGPT sin conectar"}
              </span>
            </div>
          </header>

          <div className="page-heading">
            <div><h1>{heading[section][0]}</h1><p>{heading[section][1]}</p></div>
            {section === "applications" && <button type="button" className="button-primary" onClick={startNewDraft}><Plus aria-hidden="true" /> Nueva candidatura</button>}
          </div>

          {error && <div className="error-banner" role="alert">{error}</div>}
          {success && <div className="success-banner" role="status">{success}</div>}

          {loading ? <LoadingState /> : null}

          {!loading && section === "prepare" && (
            <>
              {!readyToGenerate && <SetupNotice status={status} profileCount={profileCount} modelError={modelError} onNavigate={setSection} />}
              <div className="workspace-grid">
                <section className="panel panel-pad" aria-labelledby="job-form-title">
                  <div className="panel-head">
                    <div><h2 className="section-title" id="job-form-title">Pega la descripción del puesto</h2><p className="panel-head-note">No visitamos el enlace ni enviamos la candidatura; solo usamos el texto que pegues.</p></div>
                  </div>
                  <form className="form-stack" onSubmit={handleGenerate}>
                    <div className="form-row">
                      <Field label="Puesto" hint="Opcional, ayuda a identificarla."><input maxLength={160} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="Ej. Technical Support Specialist" autoComplete="off" /></Field>
                      <Field label="Empresa" hint="Opcional."><input maxLength={160} value={company} onChange={(event) => setCompany(event.target.value)} placeholder="Nombre de la empresa" autoComplete="organization" /></Field>
                    </div>
                    <Field label="Enlace de la oferta" hint="Lo guardamos como referencia; no lo abrimos."><input type="url" maxLength={1000} value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://..." autoComplete="url" /></Field>
                    <Field label="Descripción completa" hint={`${charCount.toLocaleString("es-ES")} caracteres. Mínimo 120.`}>
                      <textarea required minLength={120} maxLength={50_000} value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} placeholder="Pega aquí responsabilidades, requisitos y detalles de la oferta…" />
                    </Field>
                    <div className="form-row">
                      <Field label="Trayectoria" hint="En automático comparamos A, B y C.">
                        <select value={requestedTrack} onChange={(event) => setRequestedTrack(event.target.value as TrackChoice)}>
                          <option value="auto">Recomendar según la oferta</option>
                          <option value="A">A · {trackLabels.A}</option>
                          <option value="B">B · {trackLabels.B}</option>
                          <option value="C">C · {trackLabels.C}</option>
                        </select>
                      </Field>
                      <Field label="Idioma del CV" hint="Automático detecta español o inglés.">
                        <select value={requestedLanguage} onChange={(event) => setRequestedLanguage(event.target.value as LanguageChoice)}>
                          <option value="auto">Detectar por la oferta</option>
                          <option value="es">Español</option>
                          <option value="en">English</option>
                        </select>
                      </Field>
                    </div>
                    <Field label="Modelo de ChatGPT" hint={modelError || "La lista depende de la disponibilidad de tu cuenta."}>
                      <select value={selectedModel} onChange={(event) => setSelectedModel(event.target.value)} disabled={!models.length}>
                        {models.length ? models.map((model) => <option key={model.slug} value={model.slug}>{model.display_name}</option>) : <option value="">{status?.chatgpt.connected ? "Cargando modelos…" : "Conecta ChatGPT para ver los modelos"}</option>}
                      </select>
                    </Field>
                    <div className="form-footer">
                    <p className="inline-note"><strong>Antes de generar:</strong> se envía la oferta a OpenAI. En automático se comparan los tres CV del idioma detectado; si eliges una trayectoria, solo se envía ese CV.</p>
                      <button type="submit" className="button-primary" disabled={!readyToGenerate || generating || charCount < 120}>
                        {generating ? <><LoaderCircle className="spin" aria-hidden="true" /> Preparando CV…</> : <><Sparkles aria-hidden="true" /> Preparar borrador <ArrowRight aria-hidden="true" /></>}
                      </button>
                    </div>
                    {generating && <p className="progress-line" role="status">Analizando requisitos, seleccionando evidencias y generando el documento…</p>}
                  </form>
                </section>

                {selectedApplication && fileLinks ? (
                  <ReviewPanel application={selectedApplication} links={fileLinks} onNew={startNewDraft} autoSendEmail={Boolean(appSettings?.autoSendEmail)} onEmailUpdate={handleEmailUpdate} />
                ) : (
                  <section className="panel panel-pad preparation-side" aria-labelledby="review-placeholder-title">
                    <div className="panel-head"><div><h2 className="section-title" id="review-placeholder-title">Revisión</h2><p className="panel-head-note">Borrador y evidencias del CV base.</p></div></div>
                    <div className="empty-state">
                      <span className="empty-icon"><FileCheck2 aria-hidden="true" /></span>
                      <h3>Aquí verás el resultado</h3>
                      <p>El borrador, las evidencias de tus CV base y los requisitos que aún conviene revisar aparecerán juntos.</p>
                    </div>
                    <div className="mini-process">
                      <div><span className="process-number">01</span><p><strong>Comparamos</strong><br />la oferta con tu experiencia real.</p></div>
                      <div><span className="process-number">02</span><p><strong>Redactamos</strong><br />un CV nuevo sin tocar el original.</p></div>
                      <div><span className="process-number">03</span><p><strong>Lo revisas</strong><br />antes de descargarlo o postularte.</p></div>
                    </div>
                  </section>
                )}
              </div>
            </>
          )}

          {!loading && section === "applications" && (
            <ApplicationsList applications={applications} busy={loadingApplication} onOpen={openApplication} onStatus={changeApplicationStatus} />
          )}

          {!loading && section === "profiles" && (
            <ProfilesSection status={status} files={profileFiles} importing={importing} onFile={(key, file) => setProfileFiles((current) => ({ ...current, [key]: file }))} onImport={handleProfileImport} />
          )}

          {!loading && section === "settings" && (
            <SettingsSection status={status} settings={appSettings} copied={copied} onCopy={copyCommand} onNavigate={setSection} onSettings={setAppSettings} />
          )}

          <p className="footer-line">Los documentos generados son borradores. La verificación literal de un fragmento no garantiza que una frase sea semánticamente correcta.</p>
        </div>
      </main>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children as ReactElement<{ id?: string; "aria-describedby"?: string }>, { id, "aria-describedby": hint ? `${id}-hint` : undefined })}{hint && <span className="field-hint" id={`${id}-hint`}>{hint}</span>}</div>;
}

function LoadingState() {
  return <div className="loading-state" role="status"><span>Comprobando conexión, CV base e historial privado…</span><div className="loading-skeletons" aria-hidden="true"><div className="loading-skeleton-panel"><i /><i /><i /><i /></div><div className="loading-skeleton-panel"><i /><i /><i /></div></div></div>;
}

function SetupNotice({ status, profileCount, modelError, onNavigate }: { status: AppStatus | null; profileCount: number; modelError: string; onNavigate: (section: Section) => void }) {
  const missingProfiles = profileCount < 6;
  const missingConnection = !status?.chatgpt.connected;
  return (
    <div className="notice setup-notice">
      <TriangleAlert aria-hidden="true" />
      <div className="setup-notice-copy"><strong>Completa la configuración para generar CV.</strong><span>{missingConnection && "Conecta ChatGPT"}{missingConnection && missingProfiles && " y "}{missingProfiles && `guarda tus seis CV base (${profileCount}/6)`}{modelError && !missingConnection && ` · ${modelError}`}</span></div>
      <div className="setup-notice-actions">
        {missingConnection && <button type="button" onClick={() => onNavigate("settings")}>Configurar cuenta</button>}
        {missingProfiles && <button type="button" onClick={() => onNavigate("profiles")}>Revisar CV base</button>}
      </div>
    </div>
  );
}

function ApplicationsList({ applications, busy, onOpen, onStatus }: { applications: AppSummary[]; busy: boolean; onOpen: (id: string) => void; onStatus: (id: string, status: ApplicationStatus) => void }) {
  if (!applications.length) return <section className="panel panel-pad"><div className="empty-state"><span className="empty-icon"><BriefcaseBusiness aria-hidden="true" /></span><h2>Aún no hay candidaturas</h2><p>Cuando prepares tu primer CV, se guardará aquí con su oferta, evidencias y archivos descargables.</p></div></section>;
  return (
    <section className="panel applications-panel" aria-label="Historial de candidaturas">
      <div className="list-toolbar"><p>{applications.length} {applications.length === 1 ? "candidatura guardada" : "candidaturas guardadas"}. Solo tú actualizas el estado.</p><span className="privacy-inline">Guardadas en el directorio privado</span></div>
      <div className="table-scroll" role="region" tabIndex={0} aria-label="Tabla desplazable de candidaturas">
        <div className="list-head"><span>Oferta</span><span>CV utilizado</span><span>Creada</span><span>Estado</span></div>
        <div className="app-list">
          {applications.map((application) => (
            <div className="app-list-row" key={application.id}>
              <div className="app-list-title"><button type="button" disabled={busy} onClick={() => onOpen(application.id)}>{application.jobTitle || "Puesto sin título"}</button><span>{application.company || "Empresa no indicada"}</span></div>
              <div className="app-track">{application.track} · {languageLabels[application.language]}<span>{trackLabels[application.track]}</span></div>
              <span className="app-list-meta">{formatDate(application.createdAt)}</span>
              <label className="status-select-label"><span className="visually-hidden">Estado de {application.jobTitle || "esta candidatura"}</span><select className="status-control" value={application.status} onChange={(event) => onStatus(application.id, event.target.value as ApplicationStatus)}><StatusOptions /></select></label>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function StatusOptions() {
  return <>{(Object.keys(statusLabels) as ApplicationStatus[]).map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}</>;
}

function ProfilesSection({ status, files, importing, onFile, onImport }: { status: AppStatus | null; files: Partial<Record<ProfileFileKey, File>>; importing: boolean; onFile: (key: ProfileFileKey, file?: File) => void; onImport: (event: FormEvent<HTMLFormElement>) => void }) {
  const profiles = status?.profiles || [];
  const selectedCount = Object.values(files).filter(Boolean).length;
  const available = (track: Track, language: CvLanguage) => profiles.some((profile) => profile.track === track && profile.language === language && profile.available);
  return (
    <div className="profiles-layout">
      <section className="profile-grid" aria-label="Trayectorias de CV">
        {(["A", "B", "C"] as const).map((track) => (
          <article className="profile-card" key={track}>
            <div className="profile-card-top"><h2>{track} · {trackLabels[track]}</h2><span className="profile-count">{Number(available(track, "es")) + Number(available(track, "en"))}/2</span></div>
            <p>Perfil base para adaptar ofertas relacionadas con esta trayectoria.</p>
            <div className="language-row">{(["es", "en"] as const).map((language) => <span className={`language-chip ${available(track, language) ? "is-ready" : ""}`} key={language}>{available(track, language) ? <CheckCircle2 aria-hidden="true" /> : <Circle aria-hidden="true" />}{languageLabels[language]}{available(track, language) ? " guardado" : " pendiente"}</span>)}</div>
          </article>
        ))}
      </section>
      <section className="panel panel-pad" aria-labelledby="import-heading">
        <div className="panel-head"><div><h2 className="section-title" id="import-heading">Guardar los seis CV en este servidor</h2><p className="panel-head-note">Selecciona una vez los mismos seis DOCX. Los archivos no se copian al repositorio público.</p></div></div>
        <form onSubmit={onImport}>
          <div className="upload-grid">
            {(["A", "B", "C"] as const).flatMap((track) => (["es", "en"] as const).map((language) => {
              const key: ProfileFileKey = `${track}-${language}`;
              return <div className="file-field" key={key}><label htmlFor={`upload-${key}`}>{cvFileNames[key]}{available(track, language) && <span className="saved-inline"> · guardado</span>}</label><input id={`upload-${key}`} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required onChange={(event) => onFile(key, event.target.files?.[0])} aria-describedby={`upload-hint-${key}`} /><span className="field-hint" id={`upload-hint-${key}`}>{files[key]?.name || "DOCX · máximo 12 MB"}</span></div>;
            }))}
          </div>
          <div className="form-footer import-footer"><p className="inline-note"><strong>{selectedCount}/6 seleccionados.</strong> Los CV se cargan al servidor privado.</p><button type="submit" className="button-primary" disabled={importing || selectedCount !== 6}>{importing ? <><LoaderCircle className="spin" aria-hidden="true" /> Guardando…</> : <><CloudUpload aria-hidden="true" /> Guardar seis CV</>}</button></div>
        </form>
      </section>
      <div className="notice is-info profile-privacy-note"><LockKeyhole aria-hidden="true" /><span><strong>Privacidad.</strong> RoleKit guarda originales y borradores fuera de Git. Al generar, se envía el texto de la oferta y de los CV comparados: tres en automático, o uno si eliges trayectoria.</span></div>
    </div>
  );
}

function ReviewPanel({ application, links, onNew, autoSendEmail, onEmailUpdate }: { application: SavedApplication; links: { pdf: string; docx: string }; onNew: () => void; autoSendEmail: boolean; onEmailUpdate: (email: ApplicationEmail) => void }) {
  const { cv } = application;
  const supported = cv.requirements.filter((requirement) => requirement.status === "supported").length;
  const partial = cv.requirements.filter((requirement) => requirement.status === "partial").length;
  const missing = cv.requirements.filter((requirement) => requirement.status === "missing").length;
  return (
    <section className="panel review-panel" aria-labelledby="review-title">
      <div className="review-header">
        <div><h2 id="review-title">{application.jobTitle || "CV adaptado"}</h2><p>{application.company || "Empresa no indicada"}{application.sourceUrl && <> · <a href={application.sourceUrl} target="_blank" rel="noreferrer">Ver oferta <Link2 size={12} aria-hidden="true" /></a></>}</p></div>
        <div className="review-actions"><a className="button-secondary" href={links.docx}><ArrowDownToLine aria-hidden="true" /> DOCX</a><a className="button-primary" href={links.pdf}><ArrowDownToLine aria-hidden="true" /> PDF</a><button type="button" className="button-quiet" onClick={onNew}><Plus aria-hidden="true" /> Nueva</button></div>
      </div>
      <div className="review-meta">
        <span className="status-chip">CV {cv.track} · {trackLabels[cv.track]}</span><span className="status-chip"><Languages aria-hidden="true" /> {languageLabels[cv.language]}</span><span className="status-chip">{supported} con evidencia</span><span className="status-chip">{partial} parciales</span><span className="status-chip">{missing} sin evidencia</span><span className="status-chip">{formatDate(application.createdAt)}</span>
      </div>
      <div className="review-content">
        <article className="cv-preview" aria-label="Vista previa del CV generado">
          <p className="cv-preview-title">Vista previa · {cv.language === "es" ? "Español" : "English"}</p>
          <h3 className="cv-candidate">{cv.candidateName || "Nombre no disponible en el CV base"}</h3>
          {cv.headline && <><p className="cv-headline">{cv.headline}</p><EvidenceFold references={cv.headlineEvidence} label="Evidencia del titular" /></>}
          {cv.contactLine && <p className="cv-contact">{cv.contactLine}</p>}
          {cv.summary && <CvSection title={cv.language === "es" ? "Perfil" : "Profile"}><p>{cv.summary}</p><EvidenceFold references={cv.summaryEvidence} label="Evidencia del perfil" /></CvSection>}
          {cv.experience.length > 0 && <CvSection title={cv.language === "es" ? "Experiencia" : "Experience"}>{cv.experience.map((experience, index) => <div className="cv-job" key={`${experience.position}-${index}`}><div className="cv-job-heading"><span>{experience.position}</span><span>{experience.period}</span></div><p className="cv-job-meta">{[experience.organization, experience.location].filter(Boolean).join(" · ")}</p><EvidenceFold references={experience.evidence} label="Evidencia del puesto" />{experience.bullets.length > 0 && <ul className="cv-bullets">{experience.bullets.map((bullet, bulletIndex) => <li key={`${bullet.text}-${bulletIndex}`}>{bullet.text}<EvidenceFold references={bullet.evidence} label="Evidencia de esta afirmación" /></li>)}</ul>}</div>)}</CvSection>}
          {cv.education.length > 0 && <CvSection title={cv.language === "es" ? "Formación" : "Education"}><EntryList entries={cv.education} /></CvSection>}
          {cv.skills.length > 0 && <CvSection title={cv.language === "es" ? "Competencias" : "Skills"}><EntryList entries={cv.skills} /></CvSection>}
          {cv.languages.length > 0 && <CvSection title={cv.language === "es" ? "Idiomas" : "Languages"}><EntryList entries={cv.languages} /></CvSection>}
          {cv.links.length > 0 && <CvSection title={cv.language === "es" ? "Enlaces" : "Links"}><EntryList entries={cv.links} /></CvSection>}
          {!cv.candidateName && <p className="review-warning-line">Revisa manualmente el nombre antes de usar este documento.</p>}
        </article>
        <aside className="evidence-panel" aria-label="Comparación de requisitos y evidencias">
          <h3 className="evidence-title"><span>Requisitos y evidencia</span><ShieldCheck aria-hidden="true" /></h3>
          <p className="evidence-count">{cv.requirements.length} requisitos extraídos de la descripción. No es una puntuación ATS.</p>
          {cv.requirements.length ? <ul className="requirement-list">{cv.requirements.map((requirement, index) => <RequirementItem key={`${requirement.requirement}-${index}`} requirement={requirement} />)}</ul> : <p className="empty-copy">No se devolvieron requisitos para mostrar.</p>}
          {cv.reviewNotes.length > 0 && <div className="review-notes"><h4><TriangleAlert aria-hidden="true" /> Para revisar</h4><ul className="review-note-list">{cv.reviewNotes.map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}</ul></div>}
          <p className="privacy-inline"><strong>Comprobación limitada.</strong> “Coincide” significa que el fragmento aparece en el CV fuente; no confirma por sí solo que la redacción sea correcta.</p>
        </aside>
      </div>
      <EmailApplicationPanel key={application.id} application={application} pdfUrl={links.pdf} autoSendEmail={autoSendEmail} onEmailUpdate={onEmailUpdate} />
    </section>
  );
}

function emailReasonText(reason: string): string {
  const messages: Record<string, string> = {
    gmail_or_sender_not_configured: "El remitente de Gmail aún no está configurado en el VPS.",
    gmail_sender_mismatch: "La cuenta autenticada de Gmail no coincide con el remitente configurado. No se ha consumido la vista previa.",
    gmail_account_verification_unavailable: "No se pudo comprobar qué cuenta de Gmail está autenticada. No se ha enviado el mensaje.",
    public_recruiting_contact_not_verified: "La oferta no publica una dirección de selección verificable con instrucciones claras para postular por email.",
    public_recruiting_contact_changed: "La dirección o la evidencia pública cambió desde la vista previa. Revisa la oferta de nuevo.",
    recipient_or_domain_suppressed: "Esta dirección o dominio está bloqueado por un rebote o una solicitud previa.",
    employer_already_contacted: "Ya existe un contacto registrado con esta empresa en el worker.",
    employer_identity_unavailable: "No se pudo identificar la empresa con suficiente seguridad.",
    preview_expired: "La vista previa caducó. Comprueba de nuevo el destinatario.",
    preview_expired_or_already_used: "La vista previa caducó o ya se utilizó. Comprueba de nuevo antes de enviar.",
    preview_payload_changed: "El PDF, la oferta o el destinatario ya no coinciden con lo que revisaste.",
    preview_token_missing: "Falta una vista previa válida. Vuelve a comprobar el destinatario.",
    preview_already_used: "Esta vista previa ya se utilizó. Consulta el estado del envío.",
    sender_not_verified: "No se pudo verificar la cuenta emisora configurada en el worker.",
    sender_not_configured: "No hay una dirección emisora verificada en el worker.",
    pdf_too_large: "El PDF supera el límite de tamaño del worker.",
    pdf_invalid: "El archivo no pasó la comprobación de PDF.",
    pdf_hash_mismatch: "El PDF cambió desde que se creó la vista previa.",
    provider_delivery_uncertain: "Gmail no confirmó si el mensaje salió. Consulta el estado y no vuelvas a enviarlo a ciegas.",
    stale_send_requires_manual_reconciliation: "El worker detectó un envío interrumpido. Comprueba el estado antes de actuar.",
    provider_rate_or_quota: "Gmail indicó que el mensaje no salió y pidió esperar antes de reintentarlo.",
    gmail_authorization_required: "La autorización de Gmail requiere atención en el VPS.",
  };
  return messages[reason] || (reason.includes(" ") ? reason : "El worker requiere una comprobación manual antes de enviar.");
}

function EmailApplicationPanel({ application, pdfUrl, autoSendEmail, onEmailUpdate }: { application: SavedApplication; pdfUrl: string; autoSendEmail: boolean; onEmailUpdate: (email: ApplicationEmail) => void }) {
  const [email, setEmail] = useState<ApplicationEmail>(application.email || { state: "not_started" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: "preview" | "send" | "status") {
    setBusy(true);
    setError("");
    try {
      const result = await readJson<{ email: ApplicationEmail }>(`/api/applications/${application.id}/email`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      setEmail(result.email);
      onEmailUpdate(result.email);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo completar el paso de email.");
    } finally {
      setBusy(false);
    }
  }

  const statusText: Record<ApplicationEmail["state"], string> = {
    not_started: "Aún no se ha preparado ningún envío.",
    preview_ready: "Destinatario verificado. Revisa el contenido antes de confirmar.",
    sent: "Gmail aceptó el mensaje. Esto no confirma que la empresa lo haya recibido o leído.",
    send_uncertain: "No se pudo confirmar el resultado. Consulta el estado antes de volver a intentarlo.",
    email_bounced: "Gmail confirmó un rebote. No vuelvas a enviar a esta dirección.",
    manual_required: "El worker pide revisión manual; no enviará esta candidatura.",
    not_sent_retryable: "El proveedor confirmó que aún no se envió. Revisa el motivo y el tiempo de espera antes de intentarlo otra vez.",
    reauth_required: "La autorización Gmail necesita atención en el VPS.",
    sending: "El worker está procesando esta candidatura.",
    unavailable: "El puente privado con Gmail no está disponible ahora.",
  };

  const terminal = ["sent", "send_uncertain", "email_bounced", "sending"].includes(email.state);
  const canPreview = !terminal && email.state !== "preview_ready";
  return (
    <section className="email-application-panel" aria-labelledby="email-application-title">
      <div className="email-application-head">
        <div>
          <h3 id="email-application-title">Solicitud por email</h3>
          <p>RoleKit comprobará la dirección publicada y adjuntará este PDF. Nunca usará una dirección inferida.</p>
        </div>
        {application.sourceUrl && <a className="button-secondary email-source-link" href={application.sourceUrl} target="_blank" rel="noreferrer"><Link2 aria-hidden="true" /> Abrir oferta</a>}
      </div>
      <div className={`email-state is-${email.state}`} role="status">
        {email.state === "sent" ? <CheckCircle2 aria-hidden="true" /> : email.state === "send_uncertain" || email.state === "manual_required" || email.state === "email_bounced" ? <TriangleAlert aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
        <span><strong>{statusText[email.state]}</strong>{email.reason && <small>{emailReasonText(email.reason)}</small>}{email.sentAt && <small>Hora de aceptación: {formatDate(email.sentAt)}</small>}</span>
      </div>
      {email.state === "preview_ready" && (
        <div className="email-preview-box">
          <dl><div><dt>Para</dt><dd>{email.recipient}</dd></div><div><dt>Prueba pública</dt><dd>{email.evidenceUrl && <a href={email.evidenceUrl} target="_blank" rel="noreferrer">Ver dónde aparece <Link2 size={12} aria-hidden="true" /></a>}</dd></div><div><dt>Asunto</dt><dd>{email.subject}</dd></div><div><dt>Adjunto</dt><dd>{email.attachmentFilename}</dd></div></dl>
          <div className="email-body-preview"><span>Mensaje</span><pre>{email.body}</pre></div>
          <p className="field-hint">La vista previa caduca en unos minutos. El envío queda bloqueado si cambian el PDF, el destinatario o la oferta.</p>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="email-application-actions">
        {canPreview && <button type="button" className="button-primary" disabled={busy} onClick={() => void run("preview")}>{busy ? <LoaderCircle className="spin" aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}{autoSendEmail ? "Verificar y enviar" : "Comprobar email y preparar vista previa"}</button>}
        {email.state === "preview_ready" && <button type="button" className="button-primary" disabled={busy} onClick={() => void run("send")}>{busy ? <LoaderCircle className="spin" aria-hidden="true" /> : <Check aria-hidden="true" />}Confirmar envío</button>}
        {terminal && email.state !== "sent" && <button type="button" className="button-secondary" disabled={busy} onClick={() => void run("status")}>{busy ? <LoaderCircle className="spin" aria-hidden="true" /> : <Clock3 aria-hidden="true" />}Consultar estado</button>}
        {email.state === "sent" && <a className="button-secondary" href={pdfUrl}><ArrowDownToLine aria-hidden="true" /> Descargar PDF enviado</a>}
      </div>
      {email.state === "not_started" && <p className="field-hint">Autoenvío: {autoSendEmail ? "activado; solo tras pulsar el botón y pasar las comprobaciones" : "desactivado; tendrás que revisar y confirmar cada email"}.</p>}
    </section>
  );
}

function CvSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="cv-section"><h4>{title}</h4>{children}</section>;
}

function EntryList({ entries }: { entries: Array<{ text: string; evidence: EvidenceReference[] }> }) {
  return <ul className="cv-entry-list">{entries.map((entry, index) => <li key={`${entry.text}-${index}`}>{entry.text}<EvidenceFold references={entry.evidence} label="Evidencia" /></li>)}</ul>;
}

function EvidenceFold({ references, label }: { references: EvidenceReference[]; label: string }) {
  if (!references.length) return null;
  return <details className="evidence-fold"><summary>{label} ({references.length})</summary><div className="evidence-quotes">{references.map((reference, index) => <blockquote key={`${reference.track}-${index}`} className={`evidence-quote ${reference.verified ? "" : "is-unverified"}`}><span className="evidence-tag">CV {reference.track} · {reference.verified ? "coincide literalmente" : "revisar"}</span><br />“{reference.excerpt}”</blockquote>)}</div></details>;
}

function RequirementItem({ requirement }: { requirement: RequirementEvidence }) {
  const label = requirement.status === "supported" ? "Con evidencia" : requirement.status === "partial" ? "Parcial" : "Sin evidencia";
  return <li className="requirement-item"><div className="requirement-top"><strong>{requirement.requirement}</strong><span className={`requirement-status is-${requirement.status}`}>{label}</span></div><p>{requirement.explanation}</p>{requirement.evidence.length > 0 && <EvidenceFold references={requirement.evidence} label="Ver fragmentos" />}</li>;
}

function SettingsSection({ status, settings, copied, onCopy, onNavigate, onSettings }: { status: AppStatus | null; settings: DashboardSettings | null; copied: string; onCopy: (command: string, key: string) => void; onNavigate: (section: Section) => void; onSettings: (settings: DashboardSettings) => void }) {
  const connectionCommand = "npm run chatgpt:connect -- --host tu-alias-ssh";
  const importCommand = 'npm run cvs:import -- --source "C:\\ruta\\a\\tus-seis-cv" --host tu-alias-ssh';
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [pairingExpiresAt, setPairingExpiresAt] = useState("");

  async function saveAutoSend(enabled: boolean) {
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const result = await readJson<DashboardSettings>("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ autoSendEmail: enabled }),
      });
      onSettings(result);
    } catch (reason) {
      setSettingsError(reason instanceof Error ? reason.message : "No se pudo guardar la preferencia.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function createPairing() {
    setSettingsBusy(true);
    setSettingsError("");
    try {
      const result = await readJson<{ code: string; expiresAt: string }>("/api/extension/pairing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create" }),
      });
      setPairingCode(result.code);
      setPairingExpiresAt(result.expiresAt);
    } catch (reason) {
      setSettingsError(reason instanceof Error ? reason.message : "No se pudo iniciar el enlace de la extensión.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function revokePairing() {
    setSettingsBusy(true);
    setSettingsError("");
    try {
      await readJson<{ revoked: boolean }>("/api/extension/revoke", { method: "POST" });
      onSettings({ ...(settings || { autoSendEmail: false, firstEmailApproved: false, workerConfigured: false, extensionPaired: false }), extensionPaired: false });
      setPairingCode("");
    } catch (reason) {
      setSettingsError(reason instanceof Error ? reason.message : "No se pudo revocar la extensión.");
    } finally {
      setSettingsBusy(false);
    }
  }
  return (
    <div className="settings-grid">
      <section className="panel panel-pad">
        <h2 className="section-title">Conexión con ChatGPT</h2>
        <p className="section-copy">RoleKit usa el flujo oficial de OpenAI para cuentas elegibles. La autorización se abre en tu ordenador; si alojas RoleKit en VPS, las credenciales protegidas se transfieren por SSH a ese servidor.</p>
        <div className="connection-detail">
          <span className={`connection-badge ${status?.chatgpt.connected ? "is-ready" : "is-warning"}`}><span className="connection-dot" aria-hidden="true" />{status?.chatgpt.connected ? "Cuenta conectada" : "Pendiente de conectar"}</span>
          {status?.chatgpt.email && <span className="account-email"><UserRound aria-hidden="true" /> {status.chatgpt.email}</span>}
        </div>
        {status?.chatgpt.expiresAt && <p className="field-hint">Los tokens se renuevan cuando hace falta. Último vencimiento conocido: {formatDate(status.chatgpt.expiresAt)}.</p>}
        <h3 className="subsection-title">Conectar desde el repositorio en tu ordenador</h3>
        <p className="section-copy">Sustituye <code>tu-alias-ssh</code> por el alias que ya utilizas con SSH para entrar al VPS. Se abrirá el inicio de sesión oficial en tu navegador.</p>
        <CommandLine command={connectionCommand} copied={copied === "connect"} onCopy={() => onCopy(connectionCommand, "connect")} />
        <h3 className="subsection-title">Importar los seis CV directamente al VPS</h3>
        <p className="section-copy">Usa la ruta local donde están los seis archivos DOCX. También puedes seleccionarlos en la sección de CV base a través del túnel SSH.</p>
        <CommandLine command={importCommand} copied={copied === "import"} onCopy={() => onCopy(importCommand, "import")} />
        <p className="settings-callout"><TriangleAlert aria-hidden="true" /><span>El flujo de OpenAI para VPS aún no permite atribuir el uso ni retirar el acceso por servidor de forma individual. Consulta la <a href="https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms" target="_blank" rel="noreferrer">guía oficial de VPS</a> para gestionar la autorización.</span></p>
      </section>
      <section className="panel panel-pad">
        <h2 className="section-title">Qué guarda y qué envía</h2>
        <ul className="settings-list">
          <li><Check aria-hidden="true" /><span>Los seis DOCX, los borradores y el historial se guardan bajo <code>PRIVATE_DATA_DIR</code>, fuera del repositorio.</span></li>
          <li><Check aria-hidden="true" /><span>Al generar, se envían a OpenAI la oferta pegada y el texto de los CV comparados. En automático se comparan las tres trayectorias en el idioma elegido; con una letra fija, solo se usa ese CV. La petición lleva <code>store: false</code>.</span></li>
          <li><Check aria-hidden="true" /><span>RoleKit no lee tus conversaciones de ChatGPT ni abre el enlace de la oferta.</span></li>
          <li><Check aria-hidden="true" /><span>El email solo se envía desde el worker privado de Gmail después de comprobar el destinatario. Los formularios web se rellenan al pulsar desde la extensión; tú adjuntas el PDF, revisas y envías.</span></li>
          <li><Check aria-hidden="true" /><span>Al solicitar el envío por email, el worker consulta la oferta pública para verificar sus instrucciones. No visita ni automatiza portales de candidatura.</span></li>
          <li><Check aria-hidden="true" /><span>Las citas se comprueban por coincidencia literal normalizada; no son una verificación semántica automática.</span></li>
        </ul>
        <div className="setup-list settings-checklist">
          <SetupRow icon={status?.chatgpt.connected ? CheckCircle2 : Circle} label="Conexión ChatGPT" detail={status?.chatgpt.connected ? "Lista para generar" : "Falta completar OAuth"} ready={Boolean(status?.chatgpt.connected)} />
          <SetupRow icon={profileCountIcon(status)} label="CV base" detail={`${status?.profiles.filter((profile) => profile.available).length || 0} de 6 guardados`} ready={Boolean(status?.profiles.every((profile) => profile.available))} />
          <SetupRow icon={BriefcaseBusiness} label="Historial" detail={`${status?.applicationsCount || 0} candidaturas`} ready={Boolean(status?.applicationsCount)} />
        </div>
        {!status?.profiles.every((profile) => profile.available) && <button className="button-secondary settings-next" type="button" onClick={() => onNavigate("profiles")}>Ir a CV base <ArrowRight aria-hidden="true" /></button>}
      </section>
      <section className="panel panel-pad email-settings-panel">
        <h2 className="section-title">Envíos por email</h2>
        <p className="section-copy">La primera candidatura siempre muestra el destinatario y el texto para que confirmes el envío.</p>
        <label className="setting-toggle">
          <input type="checkbox" checked={settings?.autoSendEmail || false} disabled={settingsBusy || (!settings?.autoSendEmail && (!settings?.workerConfigured || !settings?.firstEmailApproved))} onChange={(event) => void saveAutoSend(event.target.checked)} />
          <span><strong>Permitir autoenvío en futuras candidaturas</strong><small>Es una autorización aparte. Primero debes confirmar manualmente el primer email. Después, solo se aplica cuando pulsas “Verificar y enviar”; la comprobación del worker puede bloquear la candidatura.</small></span>
        </label>
        <p className="field-hint">Estado del puente: {settings?.workerConfigured ? "variables privadas configuradas; falta confirmar que el worker esté accesible" : "pendiente de configurar en el VPS"}.</p>
        <h3 className="subsection-title">Extensión para formularios</h3>
        <p className="section-copy">El enlace entrega a Chrome solo los datos que coinciden literalmente con tus CV. La extensión no sube el PDF ni envía la candidatura.</p>
        <div className="extension-pairing-row">
          <span className={`connection-badge ${settings?.extensionPaired ? "is-ready" : "is-warning"}`}><span className="connection-dot" aria-hidden="true" />{settings?.extensionPaired ? "Extensión enlazada" : "Sin extensión enlazada"}</span>
          {settings?.extensionPaired
            ? <button type="button" className="button-secondary" disabled={settingsBusy} onClick={() => void revokePairing()}>Revocar acceso</button>
            : <button type="button" className="button-secondary" disabled={settingsBusy} onClick={() => void createPairing()}>{settingsBusy ? <LoaderCircle className="spin" aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}Generar código de enlace</button>}
        </div>
        {pairingCode && <div className="pairing-code-box"><span>Código de un solo uso · caduca {formatDate(pairingExpiresAt)}</span><code>{pairingCode}</code><p>En la extensión de Chrome, pega este código una vez. El token resultante se guarda en Chrome y puedes revocarlo aquí.</p></div>}
        {settingsError && <p className="form-error" role="alert">{settingsError}</p>}
        <p className="settings-callout"><LockKeyhole aria-hidden="true" /><span>RoleKit sigue limitado a SSH y loopback. El servicio usa la red del host para alcanzar el worker en <code>127.0.0.1:8000</code>, por lo que también puede acceder a otros servicios locales del VPS.</span></p>
      </section>
    </div>
  );
}

function profileCountIcon(status: AppStatus | null) {
  return status?.profiles.every((profile) => profile.available) ? CheckCircle2 : Circle;
}

function SetupRow({ icon: Icon, label, detail, ready }: { icon: typeof Circle; label: string; detail: string; ready: boolean }) {
  return <div className="setup-row"><div className="setup-label"><span className="setup-token"><Icon aria-hidden="true" /></span><div><strong>{label}</strong><span>{detail}</span></div></div><span className={`state-label ${ready ? "is-ready" : "is-missing"}`}>{ready ? <CheckCircle2 aria-hidden="true" /> : <Clock3 aria-hidden="true" />}{ready ? "Listo" : "Pendiente"}</span></div>;
}

function CommandLine({ command, copied, onCopy }: { command: string; copied: boolean; onCopy: () => void }) {
  return <div className="command-line"><code>{command}</code><button type="button" onClick={onCopy} aria-label={copied ? "Comando copiado" : "Copiar comando"} title={copied ? "Copiado" : "Copiar comando"}>{copied ? <Check aria-hidden="true" /> : <Clipboard aria-hidden="true" />}</button></div>;
}

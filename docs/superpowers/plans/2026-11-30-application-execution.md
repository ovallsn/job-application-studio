# Application Execution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add safe email sending through the existing Gmail worker and user-triggered web-form autofill through a private RoleKit Chrome extension.

**Architecture:** RoleKit remains the single-user UI and private record store. A narrow, bearer-token-scoped API in the job-search-vps worker validates public recruiting evidence, attaches RoleKit's exact tailored PDF, and uses the shared employer lock and Gmail ledger. A loopback-only MV3 extension pairs with RoleKit and reads only evidence-filtered facts for the selected application.

**Tech Stack:** Next.js App Router, React, TypeScript, Node.js APIs, existing Python worker, Gmail API credential already held by the worker, Chrome Manifest V3, existing Tailwind/CSS system.

**Spec:** `docs/superpowers/specs/2026-11-30-application-execution-design.md`

## Global Constraints

- Keep RoleKit separate from Valls Solutions.
- Keep the worker API loopback-only on the host; never publish it publicly or return credentials to the browser.
- Only the job-search-vps worker may send Gmail through its existing credential.
- A recipient must be publicly verified, the posting must clearly allow email applications, and the shared employer lock must be acquired atomically.
- The worker must never retry a `send_uncertain` result automatically, and all new normal-worker and RoleKit sends must atomically claim the same employer lock.
- The first actual email requires user approval; auto-send starts disabled, requires a separate explicit opt-in, and is revocable.
- The extension acts only on the active tab after a user click, never submits, never uploads a CV, and leaves unknown or sensitive fields blank.
- Private CVs, generated files, OAuth credentials, API tokens, and application details remain outside Git.
- Do not deploy the worker or send a real email as part of implementation.

## Review Focus

- Malformed, oversized, or non-PDF payloads: reject before parsing/allocating MIME data.
- Stale, reused, mismatched, or expired preview tokens: refuse without sending.
- Duplicate employer aliases and prior uncertain sends: preserve the existing shared lock and never bypass it.
- Linked careers pages require an exact-name company-directory match, a verified company domain, and employer/role confirmation on the page; negative email instructions block sending.
- Forms with ambiguous, prefilled, legal, behavioral, hidden, offscreen, or duplicate controls: leave them untouched; autofill requires exactly one clearly identified application form.

---

### Task 1: Private worker email bridge

**Files:**
- Create: `job-search-vps/worker/rolekit_application.py`
- Modify: `job-search-vps/worker/server.py`
- Modify: `job-search-vps/worker/email_format.py`
- Modify: `job-search-vps/worker/gmail_delivery.py`
- Modify: `job-search-vps/worker/recruiting_contacts.py`
- Modify: `job-search-vps/worker/Containerfile`
- Modify: `job-search-vps/deploy/job-search-worker.container`
- Modify: `job-search-vps/README.md`
- Create: `job-search-vps/docs/rolekit-integration.md`

**Interfaces:**
- Consumes a dedicated `ROLEKIT_API_TOKEN`, existing Gmail sender credentials, restricted public HTTPS page fetcher, shared `employer_contact_lock`, and worker suppression ledger.
- Produces authenticated `POST /v1/rolekit/email/preview`, `POST /v1/rolekit/email/send`, and read-only `GET /v1/rolekit/email/status/{application_uuid}`; only these routes accept the dedicated token.
- Preview request includes application UUID, public listing URL, title, employer, pasted description, language, PDF filename and Base64 PDF, and SHA-256 hash. Worker generates a fixed short template. The preview token binds a canonical hash of all validated fields plus resolved recipient/evidence, expires after ten minutes, and is single-use.

- [x] Add a RoleKit-only auth branch for `/v1/rolekit/*` using constant-time `ROLEKIT_API_TOKEN` comparison; retain existing auth behavior for every other route.
- [x] Add private preview/delivery ledger fields for token hash, application key, payload hash, recipient, evidence URL, employer aliases, PDF hash, and status; never persist body or PDF bytes.
- [x] Add safe discovery/verification for one explicit recruiting contact on the public listing or a linked official company page. Block ambiguous addresses, missing email-application instructions, non-public DNS, external redirects, unsafe ports, oversized pages, and unknown company evidence.
- [x] Add byte-level 5 MiB PDF validation, a RoleKit request limit sized for Base64 expansion, and MIME generation from in-memory bytes without a persistent temporary attachment.
- [x] Before sending, revalidate token, complete payload fingerprint, listing/contact evidence, sender account, suppression state, and employer aliases; atomically claim the same employer lock used by normal worker sends.
- [x] Make new normal-worker email sends atomically claim the shared employer lock and record confirmed bounces in the shared suppression ledger.
- [x] Implement read-only status reconciliation. `send_uncertain` remains terminal for automatic retries.
- [x] Configure the source Quadlets to bind RoleKit at `127.0.0.1:3117` with host networking and publish the worker only at `127.0.0.1:8000`; document loopback reachability and the additional local-service access. Do not deploy.
- [x] Run Python syntax compilation for the changed worker modules; do not send a test email.

### Task 2: RoleKit worker client and email state

**Files:**
- Create: `src/lib/job-search-worker.ts`
- Modify: `src/lib/types.ts`
- Modify: `src/lib/applications.ts`
- Modify: `src/app/api/applications/[id]/route.ts`
- Create: `src/app/api/applications/[id]/email/route.ts`
- Modify: `.env.example`
- Modify: `deploy/rolekit.container`

**Interfaces:**
- Consumes the saved application and its private tailored PDF, plus server-only `JOB_SEARCH_WORKER_URL` and `JOB_SEARCH_WORKER_API_TOKEN`.
- Produces typed preview, send, and status operations; no retries on POST, no client-side token exposure, no logging of request bodies.
- Stores only email state, recipient/evidence URL, sent timestamp, reason code, and worker job key in RoleKit's private application JSON.

- [x] Implement worker requests with an explicit timeout, `cache: no-store`, request-size guard, and error mapping for unavailable, manual-required, sent, and uncertain outcomes.
- [x] Add a private application-update operation that atomically updates delivery metadata without replacing the generated CV.
- [x] Implement preview/send/status API routes with same-origin checks and UUID validation.
- [x] Add server-only environment variables to `.env.example` with empty values and explain the dedicated-token deployment setup.

### Task 3: Email application review and auto-send controls

**Files:**
- Modify: `src/components/rolekit-dashboard.tsx`
- Modify: `src/app/globals.css`
- Modify: `PRODUCT.md`
- Modify: `README.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/PRIVACY.md`

**Interfaces:**
- Consumes the application record, worker readiness/status, and a settings-level auto-send state stored privately in RoleKit.
- Produces a compact verified recipient/evidence preview, an explicit first-preview approval action, revocable auto-send preference, and portal fallback.

- [x] Add application actions for “Enviar por email” and “Abrir formulario”, without changing the existing CV review order.
- [x] Show the actual recipient, evidence URL, email body, attachment name, and worker reason before the first send.
- [x] Keep the first approved send separate from auto-send. Add a separate, disabled-by-default settings opt-in and an obvious pause control.
- [x] Display Gmail accepted, manual review, and uncertain delivery states in plain Spanish. Never label Gmail acceptance as confirmed receipt.
- [x] Update product/privacy/deployment documentation to distinguish auto email, user-triggered form prefill, manual submit, and worker deployment prerequisites.

### Task 4: Evidence-filtered form facts and pairing APIs

**Files:**
- Create: `src/lib/extension-auth.ts`
- Create: `src/lib/form-facts.ts`
- Create: `src/app/api/extension/pairing/route.ts`
- Create: `src/app/api/extension/pair/route.ts`
- Create: `src/app/api/extension/applications/route.ts`
- Modify: `src/lib/private-store.ts`
- Modify: `src/lib/types.ts`
- Modify: `src/lib/tailoring.ts`

**Interfaces:**
- Pairing code is a one-time 256-bit value, expires within five minutes, and is attempt-limited. Extension token is also 256-bit, stored as a hash on the server, and can be revoked.
- Read endpoint returns only application summaries and facts with verified supporting evidence; it does not return raw job description, source CV text, ChatGPT credentials, or generated file bytes.

- [x] Persist pairing-code hash/expiry/attempts, extension-token hash, and revoked state under the private data root with owner-only permissions.
- [x] Expose pairing endpoints and token-protected read-only application facts; reject untrusted origins, invalid tokens, stale codes, and excess attempts. Allow only the extension origin derived from its public manifest key.
- [x] Store candidate-name and contact evidence references in the tailored CV, then verify returned values against exact source-profile text; unknown facts stay absent.
- [x] Build facts only from exact name/contact/link values or verified source excerpts for experience/education/skills. Never derive legal, salary, availability, authorization, or location answers.

### Task 5: RoleKit Chrome extension

**Files:**
- Create: `browser-extension/manifest.json`
- Create: `browser-extension/popup.html`
- Create: `browser-extension/popup.css`
- Create: `browser-extension/popup.js`
- Create: `browser-extension/README.md`

**Interfaces:**
- Consumes loopback RoleKit URL, one-time pairing code, extension token, selected application, and active-tab form labels.
- Produces user-triggered field updates and a list of fields left for review; never submits or attaches files.

- [x] Limit permissions to `activeTab`, `scripting`, and `storage`; allow only loopback RoleKit API origins in host permissions and pin a stable extension origin in the manifest.
- [x] Add pairing, token storage/revocation guidance, application selection, and a clear “Fill known fields” action. The extension identifies exactly one application form from visible form wording or resume/CV fields and fails closed otherwise.
- [x] Match only clear labels and empty enabled visible controls; do not overwrite, submit, attach files, touch CAPTCHA, or answer ambiguous/personal/legal/behavioral questions.
- [x] Report populated fields and manual fields without sending field contents to RoleKit or to a model.

### Task 6: End-to-end documentation and validation

**Files:**
- Modify: RoleKit `README.md`, `PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/PRIVACY.md`
- Modify: `job-search-vps/README.md`, `job-search-vps/docs/rolekit-integration.md`

- [x] Verify both project descriptions match the implemented API contract and private-network topology.
- [x] Run the documented RoleKit lint and production build commands.
- [x] Run Python syntax compilation for modified worker sources.
- [x] Use agent-browser to inspect the dashboard at desktop, tablet, and mobile sizes, including worker-not-configured, preview-ready, error, and uncertain states.
- [x] Inspect the final diff in both project folders for credentials, personal CV data, generated files, and accidental changes.
- [x] Do not deploy or send a real application email. Publish only the user-authorized feature branch after review.

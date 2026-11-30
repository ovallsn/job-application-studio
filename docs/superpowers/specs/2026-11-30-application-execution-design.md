# RoleKit application execution design

## Intent

Extend RoleKit from CV preparation into a private application workspace. After the user pastes an offer and reviews the tailored CV, RoleKit should support the two routes the employer provides: apply by email, or open a web form and prefill information backed by the selected CV. The user wants fewer repeated steps while keeping applications truthful and avoiding duplicate outreach.

## Current context

RoleKit is a single-user Next.js application intended for access through an SSH tunnel. It stores six source CVs, generated drafts, and application history under a private data directory. Its current email and portal actions are manual.

The separate job-search-vps worker owns the already-authorized Gmail OAuth credential and a shared employer-contact lock. Its existing sender accepts only jobs in its own assessment queue and attaches its own source CV, so it cannot safely send a RoleKit-tailored PDF. The VPS worker runs on private Podman networks and publishes no host port. The local worker sources describe a newer image than the one currently active on the VPS; this design prepares code and deployment instructions but does not assume the feature is deployed.

## Goals

- Keep RoleKit independent from Valls Solutions.
- Send email applications through the existing worker and Gmail OAuth credential, attaching the exact PDF generated for the RoleKit application.
- Discover or verify the recipient from the public listing or a linked official recruiting page. Never guess an address. Require clear email-application instructions and record the evidence URL.
- Treat a prohibition on email applications or an online-portal-only instruction as a hard block. A linked page is eligible only on the exact-name company directory's official domain or a subdomain and only if its fetched content confirms the company and role; listing link text alone is not proof.
- Before preview or send, confirm through Gmail's read-only profile endpoint that the authenticated account matches the configured sender. Reject unverified aliases with the current OAuth scopes.
- Reuse the worker's atomic employer lock, delivery ledger, bounce/suppression checks, and no-blind-retry behavior. The current normal email route only seeds historical locks, so it must also claim the shared lock for every new send. Keep the candidate's email body, PDF bytes, and email credential out of worker logs and execution history.
- Provide a one-time preview approval before enabling automatic sends. With auto-send enabled, eligible later applications may send after their generated preview passes all worker checks. The setting starts disabled and can be turned off at any time.
- If email application is unavailable or unverified, provide the source page and a Chrome extension that fills only clearly labelled, empty fields backed by verified CV evidence.
- Scope autofill to exactly one clearly identified application form. Reject hidden/inert ancestors, disabled fieldsets, fully offscreen controls, and ambiguous form selection.
- Require the user to open the extension and press its fill action. Never click an application submit button, attach a file programmatically, solve a CAPTCHA, overwrite a filled field, or invent an answer.
- Keep unknown, behavioral, legal, salary, work-authorization, availability, and other personal-choice questions for the user.
- Keep all credentials and candidate data outside the public repository.

## Non-goals

- No Valls Solutions integration, public multi-user access, job-site scraping, automatic ATS submission, CAPTCHA handling, or CV file upload from the extension.
- No changes to the existing general job-search workflows or their current automatic-send policy. The RoleKit bridge is a distinct API route that shares only the worker's Gmail sender and employer-contact lock.
- No deployment or email send during implementation.

## Approaches considered

1. **Send from RoleKit directly to Gmail.** Rejected because it would require another copy of the Gmail credential and would bypass the worker's cross-system employer lock and delivery ledger.
2. **Use the existing worker API unchanged.** Rejected because it only accepts its own queued job key and selects a worker-owned base PDF, not the tailored RoleKit PDF.
3. **Add a narrow RoleKit bridge to the worker and a paired local Chrome extension.** Chosen. The worker remains the only Gmail sender and adds a RoleKit-only bearer-token scope. The extension receives read-only, evidence-filtered facts from RoleKit and uses active-tab injection only after a user click.

## Email flow

1. RoleKit creates and saves the tailored DOCX/PDF. The user reviews the draft.
2. RoleKit requests a preview from the private worker. The worker checks request size and PDF signature, validates the source URL, confirms the job explicitly allows email applications, discovers one unambiguous public recruiting contact, rechecks the evidence, and checks the shared employer lock and suppression records.
3. The worker validates and MIME-builds the exact email and attached PDF in memory. It returns recipient, evidence URL, subject, short body, and attachment filename, plus a short-lived opaque preview token. The token binds a canonical fingerprint of the listing, employer, role, language, attachment hash and filename, recipient, evidence URL, subject, and body. It is single-use; the worker retains only hashes and delivery metadata, never the PDF or body.
4. The first eligible preview requires explicit review and approval before any send. That first send does not enable auto-send. Auto-send is a separate opt-in in RoleKit settings, starts disabled, and can be switched off at any time. With the setting enabled, clicking “Enviar por email” on a reviewed application may send after the worker generates and validates its preview.
5. A send request includes the same application id, PDF hash, and preview token. The worker rechecks evidence and atomically reserves the job and employer before Gmail. `sent`, `manual_required`, `send_uncertain`, and retryable-not-sent outcomes are recorded without blind retries. A lost or uncertain response is checked via a read-only status endpoint, never resent automatically.
6. When contact evidence, instructions, a matching PDF, or worker configuration is missing, RoleKit shows a manual next step and does not send.

## Portal flow

1. The user opens the source offer from the RoleKit application record and opens the RoleKit extension from the portal tab.
2. Pairing uses a short-lived code generated in RoleKit settings. The extension exchanges it once for a revocable bearer token and stores the token in Chrome extension storage. RoleKit exposes only recent application summaries and evidence-filtered facts through token-protected endpoints.
3. The user selects the matching application and clicks “Rellenar datos conocidos.” The extension uses `activeTab` and `scripting` only for that active page. It fills only clearly labelled empty fields whose values are exact in the selected source CV or are exact, verified source excerpts. A generated paraphrase is never eligible solely because its evidence excerpt exists. Contact-line text is not parsed into an email or phone unless that exact value is present in the source CV.
4. The extension reports what it filled and which visible questions remain manual. The user attaches the downloaded PDF, completes unanswered fields, reviews everything, and submits on the employer site.
5. Unsupported or ambiguous fields remain unchanged. The extension never submits the form.

## Security and data handling

- RoleKit calls only the worker's private network address from its server. The browser never receives the worker token or Gmail OAuth token.
- The worker uses a dedicated `ROLEKIT_API_TOKEN` for `/v1/rolekit/*`; this token cannot access general worker routes. It is supplied to RoleKit and the worker through separate private environment files.
- RoleKit currently runs in rootless Quadlet while the worker is a rootful system service, so they cannot be assumed to share a Podman network. The chosen private bridge uses host networking for RoleKit while binding Next.js only to `127.0.0.1:3117`, plus a worker port publication on `127.0.0.1:8000`; neither port is reachable from external interfaces. RoleKit's host network can reach other loopback services on the VPS, so keep its runtime trusted and keep the worker token scoped to `/v1/rolekit/*`.
- Request and response logs omit bodies, email addresses, tokens, and PDF data. Store only delivery metadata and content hashes in the worker ledger. Keep the generated PDF in RoleKit's private store.
- To verify linked careers pages, the worker may send only the employer name to its existing Himalayas company-directory lookup. It does not send the job description, CV, PDF, or recipient address to that lookup.
- Extension pairing codes are single-use 256-bit random values, expire within five minutes, and have bounded failed attempts. The revocable extension token is also 256-bit and read-only. Cross-origin API access is allowed only from the extension origin fixed by its public manifest key. Extension host permissions are limited to loopback RoleKit ports; job-site access is granted only through `activeTab` after a click.
- Treat job descriptions and all page content as untrusted data. The tailoring model has no external action or web access.

## Visual direction

The new email and extension sections inherit RoleKit's existing evidence-led dashboard: harbor-blue ink, pale-blue background, bordered white work surfaces, Fira Sans, and explicit text labels for statuses. The email preview should read like a compact correspondence proof beside its validation state. The portal helper should make the three remaining user actions obvious: fill known fields, attach the PDF, and review/submit manually. No new visual identity or design-system token changes are needed.

## Implementation decisions left to the builder

- The email subject/body are generated from a fixed short template using only the role title; no model-generated outreach copy or unsupported candidate claims.
- Exact field-label matching permits only clearly labelled name, email, phone, professional-link, skills, and education fields. Name/contact/link values must exactly match source text; experience/education/skills may use only verified source excerpts.
- Preview-token lifetime is ten minutes; the tailored PDF limit is 5 MiB and the RoleKit request cap accounts for Base64 expansion. The worker status route is read-only and `send_uncertain` cannot be retried automatically.
- The rootless/rootful network split is bridged through host loopback: RoleKit uses host network with a loopback-only bind, and the worker publishes only to host loopback. Document the extra local-service reachability and do not deploy or activate as part of code implementation.

# Architecture

RoleKit is a single-user Next.js application intended to run on a personal VPS. The service binds to the VPS loopback interface; the owner opens an SSH tunnel from their computer.

## Components

- **Next.js App Router:** dashboard screens and private API routes.
- **Private file store:** source DOCX files, application JSON, generated DOCX/PDF and ChatGPT OAuth credentials live under `PRIVATE_DATA_DIR`.
- **ChatGPT OAuth helper:** a local Node.js script performs Authorization Code with PKCE, validates the OpenAI ID token and transfers the credential record to a remote host via OpenSSH.
- **Responses API:** server-side generation uses the account's OAuth access token and `store: false`.
- **Document exporters:** `docx` and PDFKit generate new files from the structured draft.
- **Private email bridge:** a server-only client calls the separate `job-search-vps` worker with a scoped token and the saved tailored PDF. The worker alone owns Gmail credentials and public recipient verification.
- **Chrome form assistant:** a paired MV3 extension reads evidence-filtered facts and runs a field filler only in the active tab after a user click.

## Request lifecycle

1. The user pastes a job description and chooses automatic or fixed profile/language settings.
2. RoleKit detects Spanish or English locally when language is set to automatic. If track selection is automatic it reads all three CVs in that language to compare evidence; a fixed track reads just that CV.
3. The app sends the job description and source CV text to the OpenAI Responses API. Job content is treated as untrusted input; the request has no web or tool access.
4. The model returns structured CV content, requirement evidence and source excerpts.
5. RoleKit checks whether each excerpt appears verbatim after whitespace and accent normalization in the source text. This is a review aid, not semantic fact-checking.
6. The application and new DOCX/PDF files are written privately. The original source DOCX files are not changed.

## Private email bridge

1. The user clicks **Comprobar email y preparar vista previa**. RoleKit sends the saved application identity, pasted description, PDF bytes, and PDF hash from its server to the worker; the browser never receives the worker API token.
2. The worker fetches the supplied public HTTPS listing using pinned public DNS, same-host redirects, byte and time limits. It requires a single role mailbox and an affirmative email-application instruction; explicit negative email/portal-only wording blocks automatic email. A linked careers page is considered only after the company directory returns an exact-name official website, the link host is that domain or a subdomain, and the fetched page confirms both employer and role.
3. The worker builds a short fixed email body, validates the attachment in memory, and returns a ten-minute, single-use preview token plus recipient/evidence. A canonical fingerprint binds the token to the exact application, PDF, listing, recipient, evidence URL, sender, subject and body. Only the token hash and metadata are stored by the worker.
4. The first send requires a separate user confirmation. A settings preference can then enable auto-send for later eligible applications; each still requires a user click. The worker atomically claims shared employer aliases before sending, and uncertain outcomes cannot be retried automatically.
5. Gmail accepts the API request, which does not prove employer delivery or reading. RoleKit exposes a status lookup for reconciliation.

The worker has a distinct `ROLEKIT_API_TOKEN`; only `/v1/rolekit/*` accepts it. The existing `WORKER_API_TOKEN` cannot access those routes. The worker's existing employer lock and suppression ledger are shared with the normal email route, which now also claims the lock for new sends and records confirmed email bounces as suppression.

The rootless RoleKit Quadlet uses the host network to reach the rootful worker at `127.0.0.1:8000`. RoleKit binds only to `127.0.0.1:3117` and the worker is published only on host loopback. This keeps both ports off external interfaces, but RoleKit can reach other loopback services on the VPS; run it only as trusted code with the dedicated scoped token. For linked-page identity checks, the worker sends the employer name only to the existing Himalayas company-directory lookup; job descriptions, CVs, PDFs and contact addresses are not sent to that lookup.

## Browser form assistant

Pairing codes and extension token hashes live in `application-settings.json` under the private data root. Pairing codes are random, single-use, expire in five minutes, and are attempt-limited. The extension token is random, revocable, and read-only. Its fixed Chrome origin is the only cross-origin origin permitted for pairing and fact reads.

The facts API returns only values that are exact in the selected source CV or exact verified source excerpts. Candidate name and contact values must also occur in their specific evidence excerpts. The extension sees the active page only after the user clicks **Rellenar datos conocidos**. It fills only empty, enabled, visible, text-like controls inside exactly one clearly identified candidate form, after checking hidden/inert ancestors and disabled fieldsets; duplicate fields and ambiguous forms are left untouched. It does not return field values or page content to RoleKit, attach the PDF, answer sensitive questions, or submit.

## Storage layout

```text
PRIVATE_DATA_DIR/
  chatgpt-credentials.json
  application-settings.json
  profiles/
    A-es.docx
    A-en.docx
    B-es.docx
    B-en.docx
    C-es.docx
    C-en.docx
  applications/<uuid>/
    application.json
    tailored-cv.docx
    tailored-cv.pdf
```

An application's private JSON may contain email status, preview copy, and a short-lived worker preview token. The browser-facing application API always strips that token.

The JSON store is intentionally simple for one user. A multi-user deployment would require authentication, tenant isolation, a database and a review of authorization boundaries before it could be exposed publicly.

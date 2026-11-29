# Architecture

RoleKit is a single-user Next.js application intended to run on a personal VPS. The service binds to the VPS loopback interface; the owner opens an SSH tunnel from their computer.

## Components

- **Next.js App Router:** dashboard screens and private API routes.
- **Private file store:** source DOCX files, application JSON, generated DOCX/PDF and ChatGPT OAuth credentials live under `PRIVATE_DATA_DIR`.
- **ChatGPT OAuth helper:** a local Node.js script performs Authorization Code with PKCE, validates the OpenAI ID token and transfers the credential record to a remote host via OpenSSH.
- **Responses API:** server-side generation uses the account's OAuth access token and `store: false`.
- **Document exporters:** `docx` and PDFKit generate new files from the structured draft.

## Request lifecycle

1. The user pastes a job description and chooses automatic or fixed profile/language settings.
2. RoleKit detects Spanish or English locally when language is set to automatic. If track selection is automatic it reads all three CVs in that language to compare evidence; a fixed track reads just that CV.
3. The app sends the job description and source CV text to the OpenAI Responses API. Job content is treated as untrusted input; the request has no web or tool access.
4. The model returns structured CV content, requirement evidence and source excerpts.
5. RoleKit checks whether each excerpt appears verbatim after whitespace and accent normalization in the source text. This is a review aid, not semantic fact-checking.
6. The application and new DOCX/PDF files are written privately. The original source DOCX files are not changed.

## Storage layout

```text
PRIVATE_DATA_DIR/
  chatgpt-credentials.json
  ext-agent-host-id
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

The JSON store is intentionally simple for one user. A multi-user deployment would require authentication, tenant isolation, a database and a review of authorization boundaries before it could be exposed publicly.

# RoleKit

**A private workspace for tailoring CVs and preparing job applications with evidence-backed data.**

Paste a role once. RoleKit can compare it with three role tracks, select the Spanish or English source CV, show which requirements have supporting text, and prepare a fresh DOCX and PDF. You can review a verified email application or fill known fields on a job site with the Chrome extension. The original CV stays untouched.

RoleKit is a personal, self-hosted project built to make job applications more deliberate and less repetitive. Its first deployment is designed for one user on a VPS, reached through an SSH tunnel.

![RoleKit dashboard in its initial setup state](docs/dashboard-preview.png)

## What it does

- Keeps six DOCX source CVs private: tracks A, B and C in Spanish and English.
- Accepts a pasted job description, title, company and source URL. CV preparation does not crawl the URL; the email worker reads it only when you request email verification.
- Recommends a role track or lets you choose one, and selects or overrides the CV language.
- Produces a tailored CV draft plus a requirement-to-evidence review and a list of gaps to check.
- Exports the draft as DOCX and PDF without overwriting the source file.
- Keeps application history and manual status updates in a private data directory.
- Verifies a public recruiting email and sends the exact tailored PDF through the separate Gmail worker after your first explicit confirmation. Future auto-send is a separate opt-in.
- Fills only clearly labelled, empty web form fields with exact values or source CV excerpts through a user-clicked Chrome extension. It never uploads a CV or submits the form.
- Uses OpenAI's documented **Sign in with ChatGPT for Open Source** flow for eligible ChatGPT plan usage; it does not require an API key.

## Why RoleKit

Most CV workflows make it easy to change words and difficult to check whether the new wording is still true. RoleKit keeps the job requirements beside excerpts from the source CV, then marks excerpts that match the original text so you can inspect the draft before using it.

That check proves only that an excerpt appears in a source file. It does not prove that the generated sentence is semantically correct. Read every line before you submit a CV. RoleKit does not claim to calculate an ATS score or guarantee interviews.

## Data flow and privacy

```mermaid
flowchart LR
    Browser[Browser over SSH tunnel] --> App[RoleKit on your VPS]
    App --> Private[Private VPS folder: CVs, drafts, application history, settings]
    App -->|CV text + pasted job description; store=false| OpenAI[OpenAI Responses API]
    App -->|Private loopback + dedicated token; tailored PDF in memory| Worker[Existing job-search-vps worker]
    Worker -->|Verified email + exact tailored PDF| Gmail[Gmail API]
    Extension[Chrome extension after user click] -->|Pairing token; verified facts only| App
    Local[Computer: one-time ChatGPT authorization] -->|Protected OAuth credentials over SSH| Private
```

- Source CVs, generated files and application records stay in `PRIVATE_DATA_DIR`, outside the public repository.
- For a generation request, RoleKit sends the pasted job description and the source CV text used for comparison to OpenAI. In automatic track selection, that means the three CVs in the detected language; when you choose A, B or C, it sends only that track's CV. Requests set `store: false`; the app does not access your ChatGPT conversation history. This is not a claim about provider-side data retention policies.
- The ChatGPT OAuth access and refresh tokens stay in the private data folder. The helper completes OAuth in your browser and transfers credentials to a remote VPS over SSH. It never writes them into this repository.
- The dashboard has no internet-facing login system. Keep its port bound to loopback and reach it through SSH. Do not expose it through a public reverse proxy without adding authentication first.
- Email sending uses only the existing worker's Gmail credential. The worker verifies that the public listing explicitly invites email applications, refuses ambiguous recipients and duplicate employers, keeps the PDF in memory, and records only delivery metadata. Gmail acceptance is not proof the employer received or read it.
- Auto-send starts off. The first email requires its own review and confirmation; enabling future auto-send requires a separate settings opt-in.
- Portal autofill runs only after you click the extension. It leaves uncertain and personal/legal questions blank; you attach the PDF and submit yourself.
- The sample VPS bridge binds RoleKit to `127.0.0.1:3117` and the worker to `127.0.0.1:8000`. RoleKit's rootless container uses the host network to reach that loopback worker, so it can also reach other loopback services on the VPS. Keep the service trusted and the worker token private and route-scoped.

## Requirements

- Node.js 22 or newer
- npm
- Six source CVs in DOCX format
- An eligible ChatGPT account for plan-based Responses API use
- OpenSSH when connecting to a remote VPS
- The separate `job-search-vps` worker rebuilt with the RoleKit bridge to enable email applications

ChatGPT plan usage is subject to the account's eligibility and shared usage limits. See OpenAI's current [open-source sign-in guide](https://developers.openai.com/siwc/token-sharing-open-source) and [self-hosted VM guide](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms).

## Run locally

```bash
npm install
npm run dev
```

If you want to create `.env.local`, copy `.env.example` to that filename (`Copy-Item .env.example .env.local` in PowerShell, or `cp .env.example .env.local` on macOS/Linux). The default `.private` folder is ignored by Git; for extra separation, set `PRIVATE_DATA_DIR` to a directory outside the checkout.

Import six DOCX files by selecting them in **CV base**, or run the importer:

```bash
npm run cvs:import -- --source "C:\path\to\your\six-docx-folder"
```

Connect ChatGPT locally:

```bash
npm run chatgpt:connect -- --local
```

The OAuth helper opens the official OpenAI sign-in page, validates the ID token and authorized scope, and saves credentials with owner-only permissions under `PRIVATE_DATA_DIR`.

## Use with a remote VPS

The VPS must be reachable from your computer using an SSH alias. Complete OAuth locally and transfer the protected credential file over SSH:

```bash
npm run chatgpt:connect -- --host your-ssh-alias
npm run cvs:import -- --source "C:\path\to\your\six-docx-folder" --host your-ssh-alias
```

Then create a tunnel in a terminal and leave it running:

```bash
ssh -N -L 3117:127.0.0.1:3117 your-ssh-alias
```

Open `http://127.0.0.1:3117` in your browser. The service should listen only on VPS loopback; SSH carries the browser traffic to it.

`deploy/rolekit.container` is a Quadlet example. Review its paths and user settings before installing it. The bridge requires a unique `ROLEKIT_API_TOKEN` in the worker environment and matching server-only `JOB_SEARCH_WORKER_API_TOKEN` and `JOB_SEARCH_WORKER_URL` values in the RoleKit environment file. These secrets are never stored in this repository. The local worker source and the active VPS image differed during implementation; rebuild and deploy the worker before expecting email to work. See [the integration notes](docs/ARCHITECTURE.md#private-email-bridge).

For the form assistant, load the unpacked extension from [browser-extension](browser-extension/README.md) and pair it from **Conexión y privacidad**. The current OpenAI VM credential-transfer flow does not provide host-specific usage attribution or per-host revocation yet; see the official [self-hosted VM documentation](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms).

## Development

```bash
npm run lint
npm run build
npm start
```

`npm start` serves the standalone production build on `127.0.0.1` by default. Set `ROLEKIT_HOSTNAME` only when you intentionally need another bind address; because this version has no login, keep production access behind an SSH tunnel.

See [DESIGN.md](DESIGN.md) for the current interface tokens and component guidance.

The dashboard interface is currently in Spanish; tailored CV output can be Spanish or English. The application is a single-user tool and is not ready to expose directly as a public multi-user service.

## License and affiliation

RoleKit is released under the MIT License. It is an independent open-source project and is not affiliated with OpenAI. OpenAI and ChatGPT are trademarks of OpenAI.

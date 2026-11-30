# Privacy notes

RoleKit is private by deployment design, not by a login screen. The current app has no user authentication and must stay on loopback behind SSH.

## Kept on the VPS

- Source CV DOCX files
- Saved job descriptions and application metadata
- Generated CV content and downloads
- Application email previews, status, and a short-lived one-use worker preview token
- Auto-send preference and hashes of Chrome extension pairing credentials
- ChatGPT OAuth access, refresh and ID tokens

`PRIVATE_DATA_DIR` defaults to `.private` during development and should point to a private directory such as `/var/lib/rolekit/private` in a server deployment. The repository ignores common private-data extensions and folders, but operators should still inspect their Git changes before publishing.

## Sent to OpenAI

When the user requests a tailored draft, RoleKit sends the pasted job description and source CV text to `POST /v1/responses` using the OAuth access token granted for ChatGPT plan usage. Automatic track selection compares all three CVs in the chosen language; a fixed track sends only its matching CV. Requests set `store: false`. RoleKit does not access ChatGPT conversations.

When the user requests email verification, RoleKit sends the worker the application title/company, pasted description, source listing URL, language and exact generated PDF over the private loopback bridge. The worker fetches the public HTTPS listing and sends only the employer name to the existing Himalayas company-directory lookup to establish an exact-name official domain before it considers a linked careers page. Linked pages must be on that verified domain or a subdomain and visibly confirm the employer and role; email-only-on-listing instructions are also checked. Explicit prohibitions on email applications block automatic email. CV text, PDFs and contact addresses are not sent to the company-directory lookup. The worker sends the fixed short message and exact PDF through the authenticated Gmail account only after user approval or a later separate auto-send opt-in. It verifies that Gmail's authenticated account matches the configured sender before issuing a preview or sending. The worker keeps PDF/body data in memory and stores delivery metadata, hashes and the normal email dispatch state; Gmail receives the email content and attachment. Email acceptance does not confirm delivery or reading.

Auto-send defaults off. Even with it enabled, RoleKit does not act on new applications in the background: the user clicks a per-application action, and the worker may block the send. `send_uncertain` is never automatically retried.

When the user pairs the Chrome extension, the server returns only the latest application summaries and facts verified against the selected source CV. The extension receives the active page's structure only through Chrome's `activeTab` grant after the user clicks its fill action. It requires one clearly identified candidate form and skips controls hidden by ancestors, disabled fieldsets, zero opacity, offscreen positioning or ambiguity. Field values are changed in the local browser tab and are not sent back to RoleKit. The extension never uploads files, fills CAPTCHAs, answers legal/personal fields or submits a form.

## Credentials

OAuth credentials must never be committed, logged, returned to the browser, or pasted into support messages. For a remote host, `scripts/connect-chatgpt.mjs` completes OAuth locally and streams the protected credential record to the VPS over SSH. The application refreshes tokens server-side and atomically replaces rotating values.

## Operational limits

- There is no account/login boundary inside the app.
- The generated evidence excerpts are string matches, not a semantic guarantee that the full rewritten claim is correct.
- Users must check generated files and the verified recipient preview before sending them to employers.
- Do not expose the app over public HTTP without adding and reviewing authentication first.
- The deployment's rootless RoleKit container uses the host network to reach the worker's host-loopback port. It can also reach other VPS loopback services. Keep the container trusted, bind the dashboard only to loopback, and protect both the RoleKit worker token and the worker's separate scoped API token.

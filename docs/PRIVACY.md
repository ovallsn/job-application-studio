# Privacy notes

RoleKit is private by deployment design, not by a login screen. The current app has no user authentication and must stay on loopback behind SSH.

## Kept on the VPS

- Source CV DOCX files
- Saved job descriptions and application metadata
- Generated CV content and downloads
- ChatGPT OAuth access, refresh and ID tokens

`PRIVATE_DATA_DIR` defaults to `.private` during development and should point to a private directory such as `/var/lib/rolekit/private` in a server deployment. The repository ignores common private-data extensions and folders, but operators should still inspect their Git changes before publishing.

## Sent to OpenAI

When the user requests a tailored draft, RoleKit sends the pasted job description and source CV text to `POST /v1/responses` using the OAuth access token granted for ChatGPT plan usage. Automatic track selection compares all three CVs in the chosen language; a fixed track sends only its matching CV. Requests set `store: false`. RoleKit does not access ChatGPT conversations, fetch the job URL, or send applications.

## Credentials

OAuth credentials must never be committed, logged, returned to the browser, or pasted into support messages. For a remote host, `scripts/connect-chatgpt.mjs` completes OAuth locally and streams the protected credential record to the VPS over SSH. The application refreshes tokens server-side and atomically replaces rotating values.

## Operational limits

- There is no account/login boundary inside the app.
- The generated evidence excerpts are string matches, not a semantic guarantee that the full rewritten claim is correct.
- Users must check generated files before sending them to employers.
- Do not expose the app over public HTTP without adding and reviewing authentication first.

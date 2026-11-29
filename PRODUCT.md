# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: Next.js, React and TypeScript, chosen to provide a maintainable, self-hosted web dashboard with a single application surface.

## Users

The initial user is one job seeker preparing international remote applications from a personal VPS through an SSH tunnel. A public repository may later help other people deploy the same open-source tool, but the first deployment is for one owner.

## Product Purpose

RoleKit keeps six Spanish and English base CVs for three role tracks, then prepares a role-specific, reviewable CV draft from a pasted job description. Success means reducing repeated tailoring work while making factual changes easy to inspect before the user applies.

## Positioning

RoleKit is a self-hosted CV tailoring workspace. Its first deployment uses the owner's authorized ChatGPT plan through OpenAI's documented open-source sign-in flow, rather than requiring an API key. The application shows which job requirements have evidence in the source CV and where coverage is missing.

## Operating Context

- The dashboard runs on a personal VPS and is accessed through an SSH tunnel; it is not an internet-facing multi-user service.
- The initial source set is CV tracks A, B and C in Spanish and English. Base files and generated applications stay in a private data directory outside the Git repository.
- The user pastes job text and may record a source URL. Applying to an employer remains a separate, manual action.
- For ChatGPT plan usage on a self-hosted VM, authorization is completed on the user's computer and the protected credentials are transferred over SSH to the VPS.

## Capabilities and Constraints

- Accept a job title, employer, source URL and pasted job description.
- Select or recommend one of the three role tracks and a language from the available six base CVs.
- Create a tailored CV draft, an evidence-to-requirement review, a missing-requirement list, and downloadable DOCX/PDF files without overwriting a source CV.
- Keep a local application history so drafts can be revisited and updated.
- Never invent employers, dates, qualifications, skills, language levels or quantified results. The owner reviews every generated draft before use.
- Use only the public Responses API route with `store: false` for inference. Job text and source CV text are transmitted to OpenAI for that request: one selected track, or all three tracks in the detected language when track selection is automatic. The app does not access ChatGPT conversations.
- The initial deployment is single-user and private-by-network: bind the VPS service to loopback and use SSH port forwarding. Do not publish the dashboard port to the public internet.
- Do not submit applications, send outreach, or interact with job sites automatically.
- The first version does not require the Valls Solutions dashboard or its data.

## Product Principles

- Keep source CVs private and unchanged.
- Show evidence for every material claim in an adapted CV.
- Make manual review and application submission the final step.
- Prefer clear, explainable matching over opaque scores.
- Keep the first deployment simple enough to maintain on one VPS.

## Accessibility & Inclusion

The dashboard is a browser application and should support keyboard navigation, visible focus, readable contrast, semantic labels, and usable mobile layouts.

## Evidence on Hand

The owner has six base CV files in the workspace's private output folders. They are inputs for local import or deployment only and must never be copied into the public repository.

# Suhas-Manager

Suhas-Manager is the central AI manager and automation service for the existing SUHAS unified app. It is not a separate installable app.

## Guardrails
- Keep GitHub as the source of truth.
- Add features to the existing SUHAS Group application without replacing or deleting existing pages, routes, data, or modules.
- Use the existing Cloudflare account and existing deployment architecture.
- Prefer Cloudflare free-tier services and existing approved OpenAI/Cloud AI capabilities. Do not enable paid services, paid plans, or billable APIs without explicit approval.
- Keep credentials in Cloudflare secrets/bindings; never commit secrets or expose tokens to browsers.
- Require user approval before external messages are sent, posts are published, orders are changed, or other consequential actions are taken.
- Integrate third-party platforms only through their official APIs and granted permissions. Do not scrape, automate logins, or bypass platform restrictions.
- Preserve current identity boundaries and existing user data.

## Initial architecture
- Manager: task intake, planning, delegation, approvals, audit trail.
- Employee agents: HR/recruitment, garment QA, communications, customer service, social publishing, and operations.
- Runtime: Cloudflare Workers / Pages Functions using the existing account and existing D1 setup where appropriate.
- Source: this repository and a dedicated feature branch; merge only after tests and review.
- UI: a responsive Suhas-Manager dashboard inside the existing SUHAS app.
- Integrations: start with SUHAS-owned services and connected Outlook/Google services where authorized; add WhatsApp, Facebook Messenger, LinkedIn and other platforms only after official API access is confirmed.

## Delivery phases
1. Audit current auth, Cloudflare Pages Functions, D1 schema/bindings, existing AI endpoints, and deployment workflows.
2. Build a read-only dashboard and task/agent registry using additive schema changes only.
3. Add task queue, approval gates, audit events, and safe execution tools.
4. Add one employee workflow at a time, with tests and explicit permissions.
5. Connect external platforms individually after API access and free-tier constraints are verified.

## Initial release acceptance criteria
- No new installable app or duplicate PWA.
- Existing SUHAS Group, Suhas Net, Suhas Messenger, and SUHAS E-Com routes remain intact.
- No existing user records or files are deleted or migrated in the foundation phase.
- Every external action is permission-checked and logged.
- No paid service is activated without explicit approval.
- Unit, integration, and responsive UI checks pass before deployment.

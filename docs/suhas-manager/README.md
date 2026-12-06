# SUHAS MANAGER — Unified Control Center

## Product rule
SUHAS MANAGER is the single operating and automation control center for SUHAS services. It is a module inside the existing SUHAS experience, not a separate installable app. E-COM is one module managed from SUHAS MANAGER, not a second control center.

## Scope
- Central dashboard, activity feed, notifications, approvals, audit history, and service health.
- AI Employees: Personal Assistant, E-COM Operations, Customer Support, Social & Communications, Careers/HR, and Group Operations.
- One shared orchestration layer with role-scoped tools and data permissions.
- Existing Group, E-COM, Net, Messenger, Jobs/Careers and other services remain independently permissioned and retain their existing data.
- Gmail connection starts with the approved account `suhasmax.in@gmail.com` and read-only access. Outlook can be added later.
- External messaging/social integrations must use official supported APIs and the user's approved app credentials. Do not scrape, bypass platform restrictions, or claim an integration is available until permissions and API access are verified.

## AI Employee operating model
Every employee has:
1. A named role and a narrowly scoped list of tools.
2. A task queue and visible task status (queued, running, waiting for approval, completed, failed).
3. An audit record showing trigger, action, connected service, and result.
4. Human approval gates for sending messages/emails, publishing posts, changing customer/order data, issuing refunds, deleting data, or other external/irreversible actions.
5. A pause/disable control and per-integration permission settings.

Initial employees:
- **Personal Assistant** — read and summarize Gmail, identify important/pending messages, prepare reply drafts. No send/delete permission initially.
- **E-COM Operations** — review orders, seller applications, inventory and operational alerts. Changes to orders, refunds, seller status, and customer communication require approval.
- **Customer Support** — prepare answers from approved SUHAS knowledge and customer/order context; sending replies requires approval.
- **Social & Communications** — prepare content and review engagement through official connected APIs; publishing and messaging require approval.
- **Careers & HR** — organize job posts, applications and candidate communications; external messages and candidate decisions require approval.
- **Group Operations** — consolidate reports and operational reminders from explicitly connected services.

## Technical boundaries
- GitHub is the source of truth. All changes remain on a feature branch until reviewed.
- Preserve the current E-COM storefront, Group app, authentication, and all existing customer, seller, product, and order records.
- Use the already-created Cloudflare D1 database binding `SUHAS_MANAGER_DB` for new Manager-owned records only. Do not repurpose or modify the existing auth database or E-COM database.
- Keep OAuth access/refresh tokens server-side and encrypted. Never put secrets in browser code, Git history, logs, or chat.
- Start Gmail with `gmail.readonly`; do not request `gmail.send`, `gmail.modify`, or delete scopes without separate explicit approval.
- Use only the approved stack: OpenAI, Cloud AI/SUHAS AI, GitHub, Supabase where already required, and Cloudflare. Prefer free tiers; do not incur charges or exceed free limits without approval.
- Keep the existing Cloudflare Pages deployment path intact. Do not migrate hosting, add a separate app/PWA, merge to main, or deploy production without approval.

## Delivery sequence
1. Map existing app routes, authentication, E-COM admin permissions, and deployment outputs.
2. Implement the Manager shell and module navigation behind verified admin authentication.
3. Add Manager-only D1 schema and audit/approval records.
4. Complete Gmail OAuth and read-only inbox summaries.
5. Add the first Personal Assistant task queue and approval workflow.
6. Add E-COM operational tools using existing authorized server-side APIs without changing legacy data.
7. Add further employees and official social/messaging integrations only after each platform's API permissions and cost are verified.
8. Test on a preview/staging path; production release remains a user-approved step.

## Not yet implemented
This document records the approved product direction and safeguards. It does not claim that the dashboard, AI employees, OAuth callback, integrations, or automations are already live.

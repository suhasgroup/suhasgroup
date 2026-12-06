# SUHAS MANAGER — Unified AI Control Center

## Product hierarchy
1. **SUHAS MANAGER** — the owner's main dashboard and highest control authority.
2. **SUHAS EMPLOYEE EXECUTIVE** — the AI workforce director reporting to the owner; assigns work, coordinates employees, monitors performance, and escalates approvals.
3. **ALL SUHAS EMPLOYEES** — specialist AI employees reporting through the Executive.
4. **EMPLOYEE-ASSIGNED SERVICES** — each employee can access only the SUHAS apps, sites, systems, and external platforms explicitly assigned to its role.

SUHAS MANAGER is a module inside the existing SUHAS experience, not a separate installable app or PWA. SUHAS MAX remains the single installable app. E-COM is one service/module managed from SUHAS MANAGER, not a second control center.

## Owner dashboard
The owner dashboard provides:
- Overview of employees, tasks, service connections, alerts, and system health.
- Create, assign, pause, resume, and disable AI employees.
- Set each employee's role, service access, data permissions, and operating limits.
- Review task queues, results, activity history, reports, and audit logs.
- Approve or reject sensitive actions before they happen.
- Disconnect integrations and revoke employee permissions.

The owner retains final authority. The Employee Executive cannot override owner settings or grant itself additional permissions.

## SUHAS Employee Executive
The Executive coordinates the workforce. It breaks approved requests into tasks, assigns them to suitable specialist employees, tracks progress, handles dependencies, and brings decisions requiring owner approval back to the dashboard. It must not silently expand an employee's permissions.

## Specialist AI employees
Initial employee roles:
- **Personal Assistant** — calendar and approved inbox review, summaries, reminders, research, and draft preparation.
- **E-COM Operations Employee** — products, seller operations, orders, stock, and marketplace reports.
- **Customer Support Employee** — customer questions, order context, and support drafts.
- **Social Media & Communications Employee** — approved social content, inbox triage, campaign preparation, and engagement reports.
- **Careers & HR Employee** — job posts, applications, candidate organization, and recruitment communications.
- **Group Operations Employee** — Group services, internal reports, workflows, and operational reminders.
- **Marketing & Business Development Employee** — market research, campaign planning, and lead organization.
- **Finance & Accounts Employee** — approved financial records and reporting; no payment or transfer authority by default.
- **IT & Technical Employee** — system health, issue triage, documentation, and approved maintenance tasks.

More employees can be added under the same hierarchy without creating separate apps or control centers.

## Service and platform coverage
Employees may be assigned work across:
- **SUHAS services:** SUHAS Group and its apps/sites, SUHAS E-COM, SUHAS Net, SUHAS Messenger, Jobs/Careers, and future SUHAS systems.
- **Communication and social platforms:** WhatsApp, LinkedIn, Facebook, Facebook Messenger, imo, YouTube, and other platforms where supported.
- **Productivity and web:** Gmail, Google services, websites, and browser-based workflows such as Google Chrome.

These are target integration categories, not a claim that every connection is already available. Each platform must be checked individually for official API access, account authorization, app review, supported actions, and any fees or usage limits. Use official APIs or permitted browser workflows only. Do not scrape, bypass login/security controls, defeat platform restrictions, or automate unsupported actions. If a platform does not offer an approved integration, show it as unavailable/manual rather than pretending it is connected. No paid service or charge without the owner's approval.

## Employee-to-service permission model
- Assign platforms and individual actions to employees by role; access is off by default until explicitly granted.
- Scope access to the minimum data and actions needed for each task.
- Keep each SUHAS service's existing identity, data, and permissions appropriately separated.
- Show connection status and required permissions for every integration.
- Require owner approval for sending emails/messages, publishing content, changing customer/order/candidate records, refunds, payments, deleting data, or other external/irreversible actions.
- Maintain a task record and audit trail: requester, assigned employee, connected service, requested action, approval, result, and timestamp.
- Provide immediate pause/disable and integration-disconnect controls.

## Initial account and Gmail scope
The initial Gmail connection target is `suhasmax.in@gmail.com`. Begin with `gmail.readonly` only: read and summarize messages and prepare drafts for review. Do not send, modify, or delete email. Do not request Gmail send/modify/delete scopes without separate explicit owner approval. Outlook and other accounts can be assessed later.

## Technical and security boundaries
- GitHub is the source of truth. Keep implementation on the approved feature branch until reviewed.
- Preserve the current Group app, E-COM storefront, authentication, and all existing customer, seller, product, and order records.
- Use the Cloudflare D1 binding `SUHAS_MANAGER_DB` for new Manager-owned records only. Do not repurpose or modify the existing auth database or E-COM database.
- Keep OAuth tokens and secrets server-side and encrypted. Never place secrets in browser code, Git history, logs, or chat.
- Use only the approved stack: OpenAI, Cloud AI/SUHAS AI, GitHub, Supabase where already required, and Cloudflare. Prefer free tiers; do not incur charges or exceed free limits without approval.
- Keep the existing Cloudflare Pages deployment path intact. Do not migrate hosting, add a separate app/PWA, merge to main, or deploy production without approval.

## Delivery sequence
1. Audit existing routes, authentication, E-COM admin permissions, integrations, and deployment outputs.
2. Build the owner dashboard and Employee Executive hierarchy behind verified owner authentication.
3. Add Manager-only D1 schema for employees, role permissions, tasks, approvals, integration records, and audit history.
4. Complete Gmail OAuth with read-only scope and a first Personal Assistant workflow.
5. Add the task assignment, execution, approval, pause, and audit mechanisms.
6. Add SUHAS service employees using existing authorized server-side APIs without changing legacy data.
7. Assess WhatsApp, LinkedIn, Facebook/Messenger, imo, YouTube, Google, and browser workflows one by one; implement only official/permitted, authorized, cost-approved integrations.
8. Test on a preview/staging path. Production release remains a separate owner-approved step.

## Not yet implemented
This document records the product hierarchy, target scope, and safeguards. It does not claim that the dashboard, Employee Executive, AI employees, OAuth callback, platform integrations, or automations are already live.

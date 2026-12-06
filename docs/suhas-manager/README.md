# SUHAS MANAGER — Owner's Unified AI Control Center

## Organization and authority

```text
SUHAS MANAGER
Managing Director / Owner (human, final authority)
        |
        v
SENIOR SUHAS EXECUTIVE
Chief AI Executive / Workforce Director
        |
        v
ALL SUHAS EXECUTIVE EMPLOYEES
Specialist AI employees
        |
        v
ASSIGNED SITES, APPS, SYSTEMS AND APPROVED EXTERNAL SERVICES
```

- **SUHAS MANAGER** is the Managing Director's control center. The human owner is at the top and retains final authority over the organization, data, permissions, integrations, and consequential actions.
- **SENIOR SUHAS EXECUTIVE** is the chief AI executive and operational lead. It works directly with the owner, understands instructions, investigates, plans, coordinates, delegates, monitors, verifies, and reports.
- **ALL SUHAS EXECUTIVE EMPLOYEES** are specialist AI workers. They report to the Senior SUHAS Executive for routine work and act only within their assigned role, service scope, and permissions.
- **ASSIGNED SITES AND SYSTEMS** are the work destinations available to each employee. Access is individually assigned and off by default.

SUHAS MANAGER is a module inside the existing SUHAS experience, not a separate installable app or PWA. SUHAS MAX remains the only installable app. E-COM and all other services remain modules/services managed through the unified control center.

## Owner experience — SUHAS MANAGER

The owner dashboard should be a premium, responsive, mobile-friendly command center using the SUHAS deep-blue and metallic-silver visual identity. It should make the authority chain and pending decisions immediately clear.

Primary dashboard areas:
- **Executive Overview:** workforce status, active tasks, pending owner approvals, service connection health, alerts, and verified system status. Never display fabricated activity or health metrics.
- **Senior SUHAS Executive:** direct instruction and conversation area; investigation findings, recommended plan, delegated task breakdown, progress monitoring, and final verified report.
- **Employees:** directory of specialist employees with role, assigned services, permission summary, current state, workload, last activity, and controls to create, assign, pause, resume, or disable.
- **Sites & Integrations:** SUHAS services and external platforms, each showing actual connection state, account, granted scopes, supported actions, limitations, and disconnect/revoke controls.
- **Tasks & Approvals:** task queue, plan details, assigned employee, target system, risk level, requested action, approval decision, execution state, and result.
- **Reports & Audit:** verified outcomes, errors, activity history, approval records, and an auditable timeline.

The owner must be able to issue instructions, inspect the Senior Executive's plan, approve or reject actions, pause employees, revoke permissions, disconnect integrations, and review every result. The Senior Executive cannot override owner decisions, approve its own restricted actions, or grant itself or employees new permissions.

## Senior SUHAS Executive — operating responsibilities

The Senior SUHAS Executive:
1. Receives the owner's instruction and clarifies only when essential information is missing.
2. Investigates the relevant systems and checks available permissions, integration status, and operational constraints.
3. Presents a clear plan, affected systems, assigned employees, expected changes, and risks.
4. Waits for the owner's explicit approval whenever the action requires approval.
5. After approval, delegates tasks to the appropriate specialist employees.
6. Monitors execution, handles coordination and dependencies, and gathers employee reports.
7. Verifies results against the requested outcome and reports completion, partial completion, blockers, and evidence to the owner.

Read-only, low-risk analysis may run automatically within granted scope. Approval must be obtained before sending emails/messages, publishing content, changing customer/order/candidate records, issuing refunds, making payments, deleting data, or performing other external, sensitive, or irreversible actions. A plan is not permission to execute.

## Specialist AI employee structure

All employees report to the **Senior SUHAS Executive**. Initial specialist roles may include:
- **Operations Executive** — cross-service operational checks, task coordination support, and internal reporting.
- **E-COM Executive** — marketplace products, seller operations, order and stock review, and reports.
- **Marketing Executive** — market research, campaign planning, and lead organization.
- **Social Media Executive** — approved content preparation, inbox triage, campaign support, and engagement reports.
- **Customer Support Executive** — customer questions, order context, and response drafts.
- **HR & Careers Executive** — job posts, applications, candidate organization, and recruitment communication drafts.
- **IT & Technical Executive** — system health checks, issue triage, technical research, and approved maintenance.
- **Finance Executive** — authorized financial record review and reporting; no payment or transfer authority by default.
- **Research Executive** — research, comparison, and evidence-backed recommendations.

Additional specialist employees can be created under the same hierarchy. Each employee must have a defined role, assigned services, allowed actions, data scope, operating limits, and escalation rules.

## Assigned sites, apps and services

Depending on role and explicit permissions, employees may be assigned:
- **SUHAS services:** SUHAS Group and its apps/sites, SUHAS E-COM, SUHAS Net, SUHAS Messenger, Jobs/Careers, and future SUHAS systems.
- **Communication and social platforms:** WhatsApp, LinkedIn, Facebook, Facebook Messenger, imo, YouTube, and other supported platforms.
- **Productivity and web:** Gmail, Google services, websites, and permitted browser workflows such as Google Chrome.

These are target integration categories, not a claim that every connection is available or active. Check each platform for official API availability, account authorization, app review, supported actions, and fees or usage limits. Use official APIs or permitted browser workflows only. Never scrape, bypass login/security controls, or defeat platform restrictions. If a platform or action is unsupported, show it as unavailable/manual. No paid service or charge without the owner's explicit approval.

## Permission and approval rules

- Access is off by default. The owner explicitly assigns each employee its services, data scope, and allowed actions.
- Apply least-privilege permissions and keep each SUHAS service's identity and existing data appropriately separated.
- Display real connection status and granted scopes; distinguish connected, not connected, needs authorization, unavailable, and error states.
- Require owner approval for sending emails/messages, publishing content, modifying customer/order/candidate records, refunds, payments, deletion, and other sensitive or irreversible actions.
- Approval must identify the exact action, employee, target account/service, data affected, and expected result. Approval applies only to that presented action.
- Employees cannot approve their own restricted actions or silently expand their access.
- Keep an audit trail containing requester, plan, employee, service, action, approval decision, timestamps, execution result, and verification evidence.
- Provide owner-controlled pause/disable, permission revocation, and integration disconnection.

## Initial Gmail scope

The initial Gmail connection target is `suhasmax.in@gmail.com`. Start with `gmail.readonly` only: read and summarize messages and prepare drafts for owner review. Do not send, modify, or delete email. Do not request additional Gmail scopes without separate explicit owner approval.

## Technical and security boundaries

- GitHub is the source of truth. Keep implementation on the approved feature branch until reviewed.
- Preserve the current Group app, E-COM storefront, authentication, and all existing customer, seller, product, and order records.
- Use Cloudflare D1 binding `SUHAS_MANAGER_DB` for new Manager-owned records only. Do not repurpose or modify the existing auth database or E-COM database.
- Keep OAuth tokens and secrets server-side and encrypted. Never place secrets in browser code, Git history, logs, or chat.
- Use only the approved stack: OpenAI, Cloud AI/SUHAS AI, GitHub, Supabase where already required, and Cloudflare. Prefer free tiers; do not incur charges or exceed free limits without approval.
- Keep the existing Cloudflare Pages deployment path intact. Do not migrate hosting, add a separate app/PWA, merge to main, or deploy production without approval.

## Delivery sequence

1. Audit existing routes, authentication, owner identity verification, E-COM admin permissions, integrations, and deployment outputs.
2. Finalize a secure owner-only entry to SUHAS MANAGER without treating an ordinary seller account as the owner.
3. Design and build the owner dashboard, Senior SUHAS Executive workspace, employee directory, service assignment, task queue, approval center, and audit views.
4. Add Manager-only D1 schema for employees, role permissions, tasks, approvals, integration records, and audit history.
5. Complete Gmail OAuth with read-only scope and a first Personal Assistant workflow.
6. Implement task planning, delegation, execution, approval gates, pause/revoke controls, and result verification.
7. Add SUHAS service employees using existing authorized server-side APIs without changing legacy data.
8. Assess WhatsApp, LinkedIn, Facebook/Messenger, imo, YouTube, Google, and browser workflows one by one; implement only official/permitted, authorized, cost-approved integrations.
9. Test on a preview/staging path. Production release remains a separate owner-approved step.

## Current implementation status

The responsive owner dashboard UI scaffold is now present at `apps/suhas-ecom/manager.html` (served as `/manager.html` by the SUHAS MAX Pages build), with the owner-gated Manager API at `functions/api/manager.js`. The dashboard includes the authority chain, executive overview, specialist employee controls, service assignments, instruction/task queue, approval records, and audit view. Employee records are initialized disabled and service connections start as not connected. Tasks and approval decisions are recorded only; no execution worker or external action is connected. The Manager API checks the signed-in account against the configured owner email and the E-COM admin allowlist before returning Manager data. This UI and API have been added on the feature branch only; they have not been runtime-tested on Cloudflare Pages, deployed, or connected to a live AI executive, Gmail OAuth callback, or external platform automation. Existing work remains on the feature branch until reviewed; no production deployment is authorized.

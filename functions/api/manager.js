// SUHAS MANAGER owner-only control API.
// Uses the existing E-COM Supabase login for owner identity, and only the separate SUHAS_MANAGER_DB for Manager records.
const SUPABASE_URL = "https://pokxiylebwzoxunccuwm.supabase.co";
const SUPABASE_KEY = "sb_publishable_H9F5NLitq2cHMnZyOYm4NA_bdD6Z850";
const OWNER_EMAIL = "suhasmax.in@gmail.com";
const headers = (origin) => ({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": origin || "https://suhasmax.pages.dev",
  "Vary": "Origin"
});
const json = (body, status = 200, origin) => new Response(JSON.stringify(body), { status, headers: headers(origin) });
const EMPLOYEES = [
  ["employee-executive","Senior SUHAS Executive","Chief AI Executive: plans work, coordinates specialist employees, escalates owner approvals and reports to the owner"],
  ["personal-assistant","Personal Assistant","Personal productivity, inbox review, research and reminders"],
  ["ecom-operations","E-COM Operations Employee","Marketplace products, sellers, orders and operations"],
  ["customer-support","Customer Support Employee","Customer questions, order context and support drafts"],
  ["social-communications","Social & Communications Employee","Approved social content and communications"],
  ["careers-hr","Careers & HR Employee","Jobs, applications and recruitment workflows"],
  ["group-operations","Group Operations Employee","SUHAS Group services and operational reports"],
  ["marketing-business","Marketing & Business Development Employee","Market research, campaigns and lead organization"],
  ["finance-accounts","Finance & Accounts Employee","Read-only financial reporting unless separately approved"],
  ["it-technical","IT & Technical Employee","System health, technical triage and documentation"]
];
const SERVICES = [
  ["suhas-group","SUHAS Group","SUHAS","https://suhasgroup.pages.dev/"],
  ["suhas-ecom","SUHAS E-COM","SUHAS","https://suhasmax.pages.dev/"],
  ["suhas-net","SUHAS Net","SUHAS","https://suhasgroup.pages.dev/social.html"],
  ["suhas-messenger","SUHAS Messenger","SUHAS",""],
  ["jobs-careers","Jobs & Careers","SUHAS","https://suhasgroup.pages.dev/"],
  ["gmail","Gmail","Google",""],
  ["outlook","Outlook","Microsoft",""],
  ["whatsapp","WhatsApp Business Platform","Messaging",""],
  ["facebook-pages","Facebook Pages","Meta",""],
  ["facebook-messenger","Facebook Messenger Platform","Meta",""],
  ["linkedin","LinkedIn","Social",""],
  ["imo","imo","Messaging",""],
  ["youtube","YouTube","Google",""],
  ["google-services","Google Services","Google",""],
  ["chrome-browser","Chrome / Browser Workflows","Browser",""]
];
async function schema(db) {
  const statements = [
    `CREATE TABLE IF NOT EXISTS manager_employees (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'disabled', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE IF NOT EXISTS manager_services (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', connection_status TEXT NOT NULL DEFAULT 'not_connected', created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE IF NOT EXISTS manager_employee_services (employee_id TEXT NOT NULL, service_id TEXT NOT NULL, assigned_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(employee_id, service_id))`,
    `CREATE TABLE IF NOT EXISTS manager_tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', employee_id TEXT NOT NULL, service_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', requires_approval INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE IF NOT EXISTS manager_approvals (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, action_type TEXT NOT NULL, summary TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', decided_by TEXT, decided_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE TABLE IF NOT EXISTS manager_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
    `CREATE INDEX IF NOT EXISTS manager_tasks_created_idx ON manager_tasks(created_at)`,
    `CREATE INDEX IF NOT EXISTS manager_approvals_status_idx ON manager_approvals(status, created_at)`,
    `CREATE INDEX IF NOT EXISTS manager_audit_created_idx ON manager_audit(created_at)`
  ];
  for (const sql of statements) await db.prepare(sql).run();
  for (const [id,name,description] of EMPLOYEES) {
    await db.prepare("INSERT OR IGNORE INTO manager_employees(id,name,description,status) VALUES(?,?,?,'disabled')").bind(id,name,description).run();
  }
  for (const [id,name,category,url] of SERVICES) {
    await db.prepare("INSERT OR IGNORE INTO manager_services(id,name,category,url,connection_status) VALUES(?,?,?,?,'not_connected')").bind(id,name,category,url).run();
  }
}
async function owner(request) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token }
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  const email = String(user?.email || "").toLowerCase();
  if (!user?.id || email !== OWNER_EMAIL || !(user.email_confirmed_at || user.confirmed_at)) return null;
  const adminResponse = await fetch(SUPABASE_URL + "/rest/v1/ecom_admins?select=email&email=eq." + encodeURIComponent(email) + "&limit=1", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token }
  });
  if (!adminResponse.ok) return null;
  const admins = await adminResponse.json().catch(() => []);
  if (!Array.isArray(admins) || !admins.length) return null;
  return { id: user.id, email };
}
async function audit(db, actor, action, targetType, targetId, details = "") {
  await db.prepare("INSERT INTO manager_audit(id,actor,action,target_type,target_id,details) VALUES(?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),actor,action,targetType,targetId,String(details).slice(0,1200)).run();
}
export async function onRequestOptions({ request }) {
  const origin = request.headers.get("Origin") || "";
  if (origin && origin !== "https://suhasmax.pages.dev" && !origin.endsWith(".suhasmax.pages.dev")) return new Response(null,{status:403});
  return new Response(null,{status:204,headers:{ "Access-Control-Allow-Origin":origin || "https://suhasmax.pages.dev", "Access-Control-Allow-Headers":"authorization,content-type", "Access-Control-Allow-Methods":"GET,POST,OPTIONS", "Vary":"Origin" }});
}
export async function onRequest({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  if (origin && origin !== "https://suhasmax.pages.dev" && !origin.endsWith(".suhasmax.pages.dev")) return json({error:"origin_not_allowed"},403,origin);
  if (!env.SUHAS_MANAGER_DB) return json({error:"manager_database_not_configured"},503,origin);
  const user = await owner(request);
  if (!user) return json({error:"owner_access_required"},401,origin);
  const db = env.SUHAS_MANAGER_DB;
  try {
    await schema(db);
    if (request.method === "GET") {
      const [employees,services,assignments,tasks,approvals,auditRows] = await Promise.all([
        db.prepare("SELECT * FROM manager_employees ORDER BY name").all(),
        db.prepare("SELECT * FROM manager_services ORDER BY category,name").all(),
        db.prepare("SELECT * FROM manager_employee_services ORDER BY employee_id,service_id").all(),
        db.prepare("SELECT * FROM manager_tasks ORDER BY created_at DESC LIMIT 100").all(),
        db.prepare("SELECT * FROM manager_approvals ORDER BY created_at DESC LIMIT 100").all(),
        db.prepare("SELECT * FROM manager_audit ORDER BY created_at DESC LIMIT 100").all()
      ]);
      return json({ok:true,owner:user.email,employees:employees.results||[],services:services.results||[],assignments:assignments.results||[],tasks:tasks.results||[],approvals:approvals.results||[],audit:auditRows.results||[]},200,origin);
    }
    if (request.method !== "POST") return json({error:"method_not_allowed"},405,origin);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.action !== "string") return json({error:"invalid_request"},400,origin);
    if (body.action === "employee_status") {
      const id = String(body.employee_id || "");
      const status = String(body.status || "");
      if (!EMPLOYEES.some(x=>x[0]===id) || !["active","paused","disabled"].includes(status)) return json({error:"invalid_employee_status"},400,origin);
      await db.prepare("UPDATE manager_employees SET status=?,updated_at=datetime('now') WHERE id=?").bind(status,id).run();
      await audit(db,user.email,"employee_status_changed","employee",id,status);
      return json({ok:true},200,origin);
    }
    if (body.action === "employee_service") {
      const employeeId = String(body.employee_id || ""), serviceId = String(body.service_id || "");
      if (!EMPLOYEES.some(x=>x[0]===employeeId) || !SERVICES.some(x=>x[0]===serviceId)) return json({error:"invalid_assignment"},400,origin);
      if (body.assigned === true) {
        await db.prepare("INSERT OR IGNORE INTO manager_employee_services(employee_id,service_id) VALUES(?,?)").bind(employeeId,serviceId).run();
      } else {
        await db.prepare("DELETE FROM manager_employee_services WHERE employee_id=? AND service_id=?").bind(employeeId,serviceId).run();
      }
      await audit(db,user.email,body.assigned===true?"service_assigned":"service_unassigned","employee",employeeId,serviceId);
      return json({ok:true},200,origin);
    }
    if (body.action === "create_task") {
      const title = String(body.title || "").trim().slice(0,180);
      const details = String(body.details || "").trim().slice(0,3000);
      const employeeId = String(body.employee_id || ""), serviceId = String(body.service_id || "");
      const requiresApproval = body.requires_approval === true;
      if (title.length < 3 || !EMPLOYEES.some(x=>x[0]===employeeId) || !SERVICES.some(x=>x[0]===serviceId)) return json({error:"invalid_task"},400,origin);
      const assigned = await db.prepare("SELECT 1 AS ok FROM manager_employee_services WHERE employee_id=? AND service_id=?").bind(employeeId,serviceId).first();
      if (!assigned) return json({error:"assign_service_to_employee_first"},409,origin);
      const id = crypto.randomUUID();
      await db.prepare("INSERT INTO manager_tasks(id,title,details,employee_id,service_id,status,requires_approval,created_by) VALUES(?,?,?,?,?,?,?,?)")
        .bind(id,title,details,employeeId,serviceId,requiresApproval?"waiting_approval":"queued",requiresApproval?1:0,user.email).run();
      if (requiresApproval) {
        await db.prepare("INSERT INTO manager_approvals(id,task_id,action_type,summary,status) VALUES(?,?,?,?, 'pending')")
          .bind(crypto.randomUUID(),id,"task_authorization",title).run();
      }
      await audit(db,user.email,"task_created","task",id,title);
      return json({ok:true,id,status:requiresApproval?"waiting_approval":"queued",note:"Task is recorded in the queue. An execution worker is not yet connected."},201,origin);
    }
    if (body.action === "approval_decision") {
      const id = String(body.approval_id || ""), decision = String(body.decision || "");
      if (!id || !["approved","rejected"].includes(decision)) return json({error:"invalid_approval_decision"},400,origin);
      const approval = await db.prepare("SELECT task_id FROM manager_approvals WHERE id=? AND status='pending'").bind(id).first();
      if (!approval) return json({error:"approval_not_pending"},404,origin);
      await db.prepare("UPDATE manager_approvals SET status=?,decided_by=?,decided_at=datetime('now') WHERE id=?").bind(decision,user.email,id).run();
      await db.prepare("UPDATE manager_tasks SET status=?,updated_at=datetime('now') WHERE id=?").bind(decision==="approved"?"queued":"rejected",approval.task_id).run();
      await audit(db,user.email,"approval_"+decision,"approval",id,"Decision recorded; no external action was executed.");
      return json({ok:true,note:"Decision recorded. No external action was executed."},200,origin);
    }
    return json({error:"unknown_action"},400,origin);
  } catch (error) {
    return json({error:"manager_request_failed",message:String(error?.message||"Unknown error").slice(0,300)},500,origin);
  }
}

/**
 * Local-only two-level Ops demo seeder (14 Dec 2026).
 *
 * Seeds realistic, invented dummy data for both Ops Person (including Chathuta)
 * and Ops Lead workflows into:
 *   1. Local Docker Convex (http://127.0.0.1:3310) when running and configured in
 *      deploy/local/.env.backend.local.
 *   2. Local JSON store (.data-ui/ops.json) when present.
 *
 * SAFETY: Strictly refuses to talk to any non-127.0.0.1 Convex URL. Never touches live.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const LOCAL_CONVEX_URL = "http://127.0.0.1:3310";
const COLOMBO_OFFSET_MS = 5.5 * 3_600_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function colomboDate(at = Date.now()) {
  return new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(0, 10);
}

function readLocalAdminKey() {
  const envPath = path.join(ROOT, "deploy/local/.env.backend.local");
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, "utf8");
  const match = /^LOCAL_ADMIN_KEY="?([^"\r\n]+)"?/m.exec(text);
  return match ? match[1].trim() : null;
}

async function convexCall(kind, fnPath, args, adminKey) {
  if (!LOCAL_CONVEX_URL.startsWith("http://127.0.0.1:")) {
    throw new Error("Refusing to seed any non-local Convex backend.");
  }
  const res = await fetch(`${LOCAL_CONVEX_URL}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Convex ${adminKey}` },
    body: JSON.stringify({ path: fnPath, args, format: "json" }),
  });
  if (!res.ok) throw new Error(`Convex ${res.status} on ${fnPath}`);
  const body = await res.json();
  if (body.status !== "success") throw new Error(body.errorMessage || `Convex refused ${fnPath}`);
  return body.value;
}

function buildDemoBlueprint(now, today, ids) {
  const { chathutaId, ownerAId, ownerBId, leadId, leadSolarId, leadCloudId } = ids;

  const chathutaTasks = [
    // Reminders & Follow-ups (6 + 1 private)
    {
      kind: "call",
      title: "Follow up with Lanka Solar Tech on intro call slot",
      body: "New website enquiry received today for Senior Electrical Engineer. Confirm intro call slot for tomorrow morning.",
      assigneeId: chathutaId,
      dueAt: now + 2 * HOUR,
      state: "open",
      subjectType: "lead",
      subjectId: leadSolarId,
      link: leadSolarId ? `/leads/${leadSolarId}` : "/leads",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Confirm salary budget and urgency during the intro call.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "call",
      title: "Follow up with Ceylon Cloud Logistics on missing salary band",
      body: "Client sent brief today without package details. Call HR contact to confirm range before handing over to TA.",
      assigneeId: chathutaId,
      dueAt: now + 4 * HOUR,
      state: "open",
      subjectType: "lead",
      subjectId: leadCloudId,
      link: leadCloudId ? `/leads/${leadCloudId}` : "/leads",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 15,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Confirm Stage 1 interview panel for Head of Engineering",
      body: "Verify Teams invite acceptance with both hiring managers and confirm candidate availability.",
      assigneeId: chathutaId,
      dueAt: now + 3 * HOUR,
      state: "open",
      subjectType: "interview",
      subjectId: "demo_iv_1",
      link: "/calendar",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 25,
      expectedFinishAt: null,
      workState: "in_progress",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Ensure JD attachment is included before candidate reminder.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Collect candidate interview feedback after Stage 2",
      body: "Call candidate after today's Stage 2 interview and log client feedback separately.",
      assigneeId: chathutaId,
      dueAt: now + 5 * HOUR,
      state: "open",
      subjectType: "interview",
      subjectId: "demo_iv_2",
      link: "/calendar",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P3",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "14-day pre-joining check-in with offered candidate",
      body: "Confirm resignation acceptance, notice period release date and joining documents.",
      assigneeId: chathutaId,
      dueAt: now + 6 * HOUR,
      state: "open",
      subjectType: "placement",
      subjectId: "demo_pl_1",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Prepare weekly pipeline notes for team huddle",
      body: "Summarize active shortlists and pending client feedback for tomorrow's morning standup.",
      assigneeId: chathutaId,
      dueAt: now + 1 * DAY,
      state: "open",
      subjectType: null,
      subjectId: null,
      link: null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P3",
      estimatedMinutes: 30,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Private note: personal checklist before 1:1",
      body: "Private reminder — visible only to Chathuta, never shown to Ops Lead.",
      assigneeId: chathutaId,
      dueAt: now + 1 * DAY,
      state: "open",
      subjectType: null,
      subjectId: null,
      link: null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "personal",
      priority: "P4",
      estimatedMinutes: 10,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    // Pending Actions (CV sets, agreements, gated approval, waiting/blocker, overdue + extension)
    {
      kind: "check",
      title: "Review Set 2 CVs before sending to Sample Client A",
      body: "Check all 5 CVs are attached, internal interviews passed, and client-safe summary table is ready.",
      assigneeId: chathutaId,
      dueAt: now + 1 * HOUR,
      state: "open",
      subjectType: "clientSet",
      subjectId: "demo_set_2",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 45,
      expectedFinishAt: null,
      workState: "in_progress",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Verify salary currency and notice period for every candidate.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "check",
      title: "Check missing CV attachment for Set 1 candidate",
      body: "TA flagged one updated PDF still missing; confirm attachment before consolidated mail.",
      assigneeId: chathutaId,
      dueAt: now + 3 * HOUR,
      state: "open",
      subjectType: "clientSet",
      subjectId: "demo_set_1",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "record",
      title: "Send ESA draft to Lanka Solar Tech after intro call",
      body: "Fill fee terms, payment days and guarantee period, preview PDF and submit draft.",
      assigneeId: chathutaId,
      dueAt: now + 4 * HOUR,
      state: "open",
      subjectType: "esa",
      subjectId: "demo_esa_1",
      link: "/clients/agreements",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: chathutaId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 30,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "approve",
      title: "Verify shortlist rejection wording before sending to candidate",
      body: "Ops Lead must approve the exact rejection wording before this task can be closed.",
      assigneeId: chathutaId,
      dueAt: now + 2 * HOUR,
      state: "open",
      subjectType: "position",
      subjectId: "demo_pos_1",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 15,
      expectedFinishAt: null,
      workState: "waiting",
      waitingOn: "Ops Lead approval",
      nextCheckAt: null,
      requiresApproval: true,
      approvalState: "pending",
      approvedBy: null,
      approvedAt: null,
      approvalNote: "Drafted polite non-selection response; ready for lead review.",
      instructions: "Do not release email until Ops Lead approves.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Confirm final salary breakdown with client HR",
      body: "Need basic vs allowances split before drafting placement invoice.",
      assigneeId: chathutaId,
      dueAt: now + 5 * HOUR,
      state: "open",
      subjectType: "client",
      subjectId: "demo_cli_1",
      link: "/clients",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 15,
      expectedFinishAt: null,
      workState: "waiting",
      waitingOn: "Client HR salary band confirmation",
      nextCheckAt: now + 1 * DAY,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: "Waiting on CFO sign-off from client side before HR can confirm.",
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Update TopJobs advert closing CV count",
      body: "Two-week paid advert closed yesterday; record final CV count from TA.",
      assigneeId: chathutaId,
      dueAt: now - 18 * HOUR,
      state: "open",
      subjectType: "position",
      subjectId: "demo_pos_2",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 15,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Get final application tally from primary TA.",
      blockerNote: null,
      extensionRequestedDueAt: now + 1 * DAY,
      extensionReason: "TA report arrives at 4 PM today",
      carriedFromDate: colomboDate(now - DAY),
    },
    {
      kind: "call",
      title: "Completed morning client intro call",
      body: "Intro call held with Serendib FinTech Holdings.",
      assigneeId: chathutaId,
      dueAt: now - 2 * HOUR,
      state: "done",
      subjectType: "lead",
      subjectId: leadSolarId,
      link: "/leads",
      outcome: "Client confirmed 2 urgent roles; ESA draft requested.",
      doneBy: chathutaId,
      doneAt: now - 1 * HOUR,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 30,
      expectedFinishAt: null,
      workState: "done",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
  ];

  const ownerATasks = [
    {
      kind: "call",
      title: "Follow up on Serendib FinTech agreement signature",
      body: "ESA sent 3 days ago; call HR director to confirm signing timeline.",
      assigneeId: ownerAId,
      dueAt: now + 2 * HOUR,
      state: "open",
      subjectType: "esa",
      subjectId: "demo_esa_2",
      link: "/clients/agreements",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 25,
      expectedFinishAt: null,
      workState: "in_progress",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Escalate if no response by 3 PM.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "check",
      title: "Prepare consolidated CV set for Tech Lead role",
      body: "Combine 3 internal TA sets into one client-ready shortlist.",
      assigneeId: ownerAId,
      dueAt: now + 4 * HOUR,
      state: "open",
      subjectType: "clientSet",
      subjectId: "demo_set_3",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 45,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: true,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: "Request lead approval before releasing consolidated mail.",
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Confirm Stage 1 interview times with candidate",
      body: "Share 3 slots offered by client.",
      assigneeId: ownerAId,
      dueAt: now + 5 * HOUR,
      state: "open",
      subjectType: "interview",
      subjectId: "demo_iv_3",
      link: "/calendar",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: ownerAId,
      scope: "team",
      priority: "P3",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
  ];

  const ownerBTasks = [
    {
      kind: "call",
      title: "Confirm candidate joining date & onboarding docs",
      body: "1-day pre-joining verification completed.",
      assigneeId: ownerBId,
      dueAt: now - 3 * HOUR,
      state: "done",
      subjectType: "placement",
      subjectId: "demo_pl_2",
      link: "/positions",
      outcome: "Candidate confirmed 9 AM arrival tomorrow with all docs.",
      doneBy: ownerBId,
      doneAt: now - 2 * HOUR,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "done",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "remind",
      title: "Draft weekly client status update",
      body: "Summarize interview outcomes for active openings.",
      assigneeId: ownerBId,
      dueAt: now + 3 * HOUR,
      state: "open",
      subjectType: "position",
      subjectId: "demo_pos_3",
      link: "/positions",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 30,
      expectedFinishAt: null,
      workState: "in_progress",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    {
      kind: "call",
      title: "Urgent mid-day client call: reschedule Stage 2 panel",
      body: "Added mid-day after plan was approved.",
      assigneeId: ownerBId,
      dueAt: now + 2 * HOUR,
      state: "open",
      subjectType: "interview",
      subjectId: "demo_iv_4",
      link: "/calendar",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: leadId,
      scope: "team",
      priority: "P1",
      estimatedMinutes: 15,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: null,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
  ];

  return { chathutaTasks, ownerATasks, ownerBTasks, today };
}

async function seedConvex() {
  const adminKey = readLocalAdminKey();
  if (!adminKey) {
    console.log("Skipping local Convex: deploy/local/.env.backend.local not found.");
    return;
  }
  const snap = await convexCall("query", "ops/data:snapshot", {}, adminKey);
  const now = Date.now();
  const today = colomboDate(now);

  const findOrAddMember = async (name, email, role) => {
    const found = snap.members.find(
      (m) => m.name.toLowerCase() === name.toLowerCase() || m.email.toLowerCase() === email.toLowerCase(),
    );
    if (found) return found;
    return convexCall("mutation", "ops/data:addMember", { name, email, role, active: true, taUserId: null, by: "system" }, adminKey);
  };

  const lead = snap.members.find((m) => m.role === "ops_lead" && m.active) || (await findOrAddMember("Sample Ops lead", "lead@example.test", "ops_lead"));
  const ownerA = snap.members.find((m) => m.role === "ops_owner" && m.name.toLowerCase() !== "chathuta") || (await findOrAddMember("Sample Ops owner", "owner@example.test", "ops_owner"));
  const chathuta = await findOrAddMember("Chathuta", "chathuta@example.test", "ops_owner");
  const ownerB = await findOrAddMember("Sample Ops Person B", "ops.person.b@example.test", "ops_owner");

  const ensureLead = async (company, contactName, contactEmail, source, industry, notes, ownerId, flagged = false) => {
    const existing = snap.leads.find((l) => l.company.toLowerCase() === company.toLowerCase());
    if (existing) return existing.id;
    const created = await convexCall(
      "mutation",
      "ops/data:addLead",
      {
        company,
        nameKey: company.toLowerCase(),
        contactName,
        contactEmail,
        contactPhone: "+94 77 000 0101",
        source,
        industry,
        website: "https://example.test",
        notes,
        industryFlagged: flagged,
        industryBecause: flagged ? "Banking / financial services check required" : null,
        industryConfirmedBy: null,
        state: "new",
        reason: null,
        doNotInvite: false,
        clientTaId: null,
        ownerId,
        createdBy: lead.id,
      },
      adminKey,
    );
    return created.id;
  };

  const leadSolarId = await ensureLead(
    "Lanka Solar Tech (Pvt) Ltd",
    "Nimal Perera",
    "hr@lankasolar.example.test",
    "website",
    "Renewable Energy",
    "Today's enquiry: Senior Electrical Engineer (2 headcount), urgent.",
    chathuta.id,
  );
  const leadCloudId = await ensureLead(
    "Ceylon Cloud Logistics",
    "Dilani Silva",
    "talent@ceyloncloud.example.test",
    "referral",
    "Logistics & Supply Chain",
    "Today's enquiry: Operations Manager — salary band pending from client.",
    chathuta.id,
  );
  await ensureLead(
    "Serendib FinTech Holdings",
    "Kasun Fernando",
    "people@serendibfintech.example.test",
    "direct",
    "Financial Services",
    "Today's enquiry: Head of Compliance (banking/finance check).",
    ownerA.id,
    true,
  );

  const bp = buildDemoBlueprint(now, today, {
    chathutaId: chathuta.id,
    ownerAId: ownerA.id,
    ownerBId: ownerB.id,
    leadId: lead.id,
    leadSolarId,
    leadCloudId,
  });

  const existingTitles = new Set(snap.tasks.map((t) => `${t.assigneeId}::${t.title}`));
  const ensureTasks = async (list) => {
    const out = [];
    for (const t of list) {
      const key = `${t.assigneeId}::${t.title}`;
      const found = snap.tasks.find((x) => `${x.assigneeId}::${x.title}` === key);
      if (found) {
        out.push(found);
      } else {
        const created = await convexCall("mutation", "ops/data:addManagedTask", { task: { ...t, createdAt: now }, by: t.createdBy || lead.id }, adminKey);
        existingTitles.add(key);
        out.push(created);
      }
    }
    return out;
  };

  const chTasks = await ensureTasks(bp.chathutaTasks);
  const oaTasks = await ensureTasks(bp.ownerATasks);
  const obTasks = await ensureTasks(bp.ownerBTasks);

  // 1. Chathuta's Daily Plan: draft with 3 starter items (ready to add more & submit!)
  const chPlan = await convexCall(
    "mutation",
    "ops/data:upsertDayPlan",
    {
      memberId: chathuta.id,
      date: today,
      patch: {
        state: "draft",
        revision: 1,
        items: chTasks.slice(0, 3).map((t, i) => ({
          taskId: t.id,
          planned: true,
          order: i + 1,
          estimatedMinutes: t.estimatedMinutes ?? 25,
          expectedFinishAt: null,
          remarks: i === 0 ? "Priority morning call" : "",
        })),
      },
      by: chathuta.id,
      action: "dayPlan.seeded",
      reason: "Local demo seed",
    },
    adminKey,
  );

  // 2. Sample Ops owner's Daily Plan: SUBMITTED (waiting in Ops Lead's approval queue!)
  const oaPlan = await convexCall(
    "mutation",
    "ops/data:upsertDayPlan",
    {
      memberId: ownerA.id,
      date: today,
      patch: {
        state: "submitted",
        revision: 1,
        submittedAt: now - 45 * 60_000,
        items: oaTasks.map((t, i) => ({
          taskId: t.id,
          planned: true,
          order: i + 1,
          estimatedMinutes: t.estimatedMinutes ?? 30,
          expectedFinishAt: null,
          remarks: i === 0 ? "Client requested call before noon" : "",
        })),
      },
      by: ownerA.id,
      action: "dayPlan.submitted",
      reason: "Local demo seed",
    },
    adminKey,
  );

  // 3. Sample Ops Person B's Daily Plan: APPROVED with mid-day addition + EOD summary
  await convexCall(
    "mutation",
    "ops/data:upsertDayPlan",
    {
      memberId: ownerB.id,
      date: today,
      patch: {
        state: "approved",
        revision: 1,
        submittedAt: now - 4 * HOUR,
        reviewedBy: lead.id,
        reviewedAt: now - 3 * HOUR,
        reviewComment: "Good order — focus on joining confirmation first.",
        items: [
          { taskId: obTasks[0].id, planned: true, order: 1, estimatedMinutes: 20, expectedFinishAt: null, remarks: "Confirmed" },
          { taskId: obTasks[1].id, planned: true, order: 2, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" },
          { taskId: obTasks[2].id, planned: false, order: 3, estimatedMinutes: 15, expectedFinishAt: null, remarks: "Urgent mid-day client request" },
        ],
        eod: {
          submittedAt: now - 20 * 60_000,
          completedIds: [obTasks[0].id],
          pendingIds: [obTasks[1].id, obTasks[2].id],
          carriedForwardIds: [obTasks[1].id, obTasks[2].id],
          followUpsCompleted: 3,
          blockers: "Waiting on hiring manager's alternate Stage 2 time slot.",
          remarks: "Candidate joining confirmed for tomorrow 9 AM.",
        },
      },
      by: lead.id,
      action: "dayPlan.approved",
      reason: "Local demo seed",
    },
    adminKey,
  );

  // Pending approval record for Sample Ops owner's submitted plan + Chathuta's gated task
  const existingApprovals = await convexCall("query", "ops/data:approvalsPending", { reviewerId: null }, adminKey);
  if (!existingApprovals.some((a) => a.subjectId === oaPlan.id)) {
    await convexCall(
      "mutation",
      "ops/data:createApproval",
      {
        approval: {
          kind: "day_plan",
          subjectType: "dayPlan",
          subjectId: oaPlan.id,
          version: 1,
          requesterId: ownerA.id,
          reviewerId: lead.id,
          state: "pending",
          reason: null,
          note: null,
          createdAt: now - 45 * 60_000,
          decidedAt: null,
        },
        by: ownerA.id,
      },
      adminKey,
    );
  }

  const gatedTask = chTasks.find((t) => t.requiresApproval);
  const blockedTask = chTasks.find((t) => t.blockerNote);
  const extTask = chTasks.find((t) => t.extensionRequestedDueAt);

  // Notifications for Chathuta & Ops Lead (idempotent check by title)
  const ensureNotif = async (recipientId, payload) => {
    const existing = await convexCall("query", "ops/data:notificationsForRecipient", { recipientId, limit: 50 }, adminKey);
    if (existing.some((n) => n.title === payload.title)) return;
    await convexCall(
      "mutation",
      "ops/data:addNotification",
      { notification: { ...payload, recipientId, createdAt: now, readAt: null, dismissedAt: null } },
      adminKey,
    );
  };

  await ensureNotif(chathuta.id, {
    type: "task.assigned",
    title: "New task assigned: Review Set 2 CVs before sending to Sample Client A",
    body: `${lead.name} assigned you a P1 task due today.`,
    subjectType: "task",
    subjectId: chTasks[7]?.id ?? null,
    link: chTasks[7]?.id ? `/tasks/${chTasks[7].id}` : "/",
    priority: "urgent",
  });
  await ensureNotif(chathuta.id, {
    type: "task.assigned",
    title: "New task assigned: Verify shortlist rejection wording before sending to candidate",
    body: `${lead.name} assigned you a P1 task (requires lead approval).`,
    subjectType: "task",
    subjectId: gatedTask?.id ?? null,
    link: gatedTask?.id ? `/tasks/${gatedTask.id}` : "/",
    priority: "high",
  });
  await ensureNotif(lead.id, {
    type: "dayPlan.submitted",
    title: `Daily plan submitted by ${ownerA.name}`,
    body: `${oaTasks.length} tasks planned for ${today} (rev 1) — awaiting your approval.`,
    subjectType: "dayPlan",
    subjectId: oaPlan.id,
    link: `/?view=plans&panel=review-plan&on=${ownerA.id}`,
    priority: "high",
  });
  if (gatedTask) {
    await ensureNotif(lead.id, {
      type: "task.approval_requested",
      title: `Approval requested: ${gatedTask.title}`,
      body: `Chathuta requested your approval before releasing candidate rejection.`,
      subjectType: "task",
      subjectId: gatedTask.id,
      link: `/tasks/${gatedTask.id}`,
      priority: "high",
    });
  }
  if (blockedTask) {
    await ensureNotif(lead.id, {
      type: "task.blocker",
      title: `Blocker reported: ${blockedTask.title}`,
      body: `Chathuta: ${blockedTask.blockerNote}`,
      subjectType: "task",
      subjectId: blockedTask.id,
      link: `/tasks/${blockedTask.id}`,
      priority: "urgent",
    });
  }
  if (extTask) {
    await ensureNotif(lead.id, {
      type: "task.extension_requested",
      title: `Deadline extension requested: ${extTask.title}`,
      body: `Chathuta asked to move deadline (${extTask.extensionReason}).`,
      subjectType: "task",
      subjectId: extTask.id,
      link: `/tasks/${extTask.id}`,
      priority: "high",
    });
  }

  console.log(
    `Local Convex (${LOCAL_CONVEX_URL}) seeded for ${today}: Chathuta (${chTasks.length} tasks, draft plan ${chPlan.id}), ${ownerA.name} (submitted plan), ${ownerB.name} (approved + EOD), 3 today's enquiries, and notifications.`,
  );
}

seedConvex().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});

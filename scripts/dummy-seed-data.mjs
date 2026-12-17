/**
 * The invented data for the live demo seed (17 Dec 2026). Pure: no network, no clock, so
 * tests/dummySeed.test.ts can check every rule that keeps it harmless.
 *
 * What keeps it harmless (AGENTS.md rules 1 and 6):
 *   - Names look real (fictional companies and people) so the screens read properly; what marks them is hidden: DUMMY_MARK in a client's notes and a task's instructions, "dummy-seed:" in a position's sourceRef. Every contact is @example.test.
 *   - Positions have openingTaId null, so the app keys their sets by "ops:position:<id>" and never
 *     calls the TA System for them.
 *   - No timer, outbox row, notification, placement or invoice is written, no set is "sent", and
 *     every task is due in the future: nothing is chased, mailed or counted in money.
 *   - Every task points at a dummy client, position or set, so deleting the dummy clients
 *     (deleteClient cascades) removes the tasks too.
 */

export const DUMMY_MARK = "[demo-seed]"; // hidden marker: clients carry it in notes, tasks in instructions
export const DUMMY_REF_PREFIX = "dummy-seed:";
const OPS_OPENING = "ops:position:";
const OPS_ROUND = "ops:";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The only backend this may talk to: the SSH tunnel to Ops production (deploy-production.yml). */
export function problemWithTarget(url, key) {
  if (url !== "http://127.0.0.1:3330") return "Refusing: the backend must be the tunnel http://127.0.0.1:3330, got " + url;
  if (!String(key || "").startsWith("ops-prod|")) return "Refusing: the admin key must start with 'ops-prod|'.";
  return null;
}

export const isDummyClient = (c) => typeof c?.notes === "string" && c.notes.includes(DUMMY_MARK);
export const isDummyTask = (t) => t?.instructions === DUMMY_MARK;

/** What `remove` deletes: the dummy clients (their positions, sets, interviews and tasks go with them). */
export function removalTargets(snapshot) {
  return { clientIds: (snapshot.clients ?? []).filter(isDummyClient).map((c) => c.id) };
}

const CLIENTS = [
  { key: "hotels", name: "Ceylon Heritage Hotels", industry: "Hospitality", contact: "Nilmini Abeysekera", email: "hr@ceylonheritage.example.test" },
  { key: "logistics", name: "Lanka Freight Solutions", industry: "Logistics", contact: "Chamara Dissanayake", email: "talent@lankafreight.example.test" },
];

// stage is the position's own stage (src/lib/requirements.ts PositionStage).
const POSITIONS = [
  { key: "p1", client: "hotels", title: "Head of Finance", stage: "searching", priority: "P1", salary: 650000 },
  { key: "p2", client: "hotels", title: "Front Office Manager", stage: "searching", priority: "P2", salary: 280000 },
  { key: "p3", client: "logistics", title: "Operations Manager", stage: "searching", priority: "P2", salary: 450000 },
  { key: "p4", client: "logistics", title: "Fleet Supervisor", stage: "on_hold", priority: "P4", salary: 220000 },
];

const NAMES = ["Anika Perera", "Ruwan Silva", "Nadeesha Fernando", "Kavindu Jayasinghe", "Ishara Wickrama", "Dilshan Rathnayake", "Sachini Gunawardena", "Tharindu Bandara", "Menaka Herath", "Pasan Liyanage"];

const candidate = (n, i, internal) => ({
  applicationTaId: "dummy_app_" + n,
  name: NAMES[i % NAMES.length],
  fileId: null,
  problem: "No CV kept yet.",
  ...(internal ? { internalInterview: internal } : {}),
});

/**
 * members: the live snapshot's members. owners = active ops_owner; leads = active ops_lead.
 * Everyone active in either role gets tasks; positions rotate across the owners.
 * Returns plain data with symbolic keys; the runner turns keys into ids.
 */
export function buildPlan(members, now) {
  const active = (r) => members.filter((m) => m.active && m.role === r);
  const leads = active("ops_lead");
  const owners = active("ops_owner");
  const doers = owners.length ? owners : leads;
  if (!doers.length) throw new Error("No active ops_owner or ops_lead member to own the dummy data.");
  const boss = leads[0] ?? doers[0];

  const clients = CLIENTS.map((c) => ({
    key: c.key,
    args: {
      leadId: null,
      taClientId: null,
      name: c.name,
      nameKey: c.name.toLowerCase(),
      stage: "active",
      billingName: c.name + " (Pvt) Ltd",
      billingEmail: "accounts@" + c.key + ".example.test",
      billingAddress: "1 Example Street, Colombo",
      groupName: "",
      industry: c.industry,
      contacts: [{ name: c.contact, email: c.email, phone: "+94 77 000 0000", role: "hr" }],
      notes: DUMMY_MARK + " Invented client, added so the team can see how the screens look.",
      reason: null,
      ownerId: doers[0].id,
    },
  }));

  const positions = POSITIONS.map((p, i) => ({
    key: p.key,
    client: p.client,
    args: {
      requirementId: null,
      clientTaId: "dummy_" + p.client,
      openingTaId: null,
      title: p.title,
      stage: p.stage,
      primaryTaId: null,
      hundredPercentDay: null,
      taStatus: null,
      jdApprovedAt: null,
      linkedInUrl: null,
      linkedInPostedAt: null,
      depthStage: null,
      shortlistedTotal: null,
      pendingCount: null,
      depthCheckedAt: null,
      handedOverAt: now - (10 + i * 3) * DAY,
      closedAt: null,
      ownerId: doers[i % doers.length].id,
      backupOwnerId: doers[(i + 1) % doers.length].id,
      priority: p.priority,
      salaryMonthly: p.salary,
      salaryCurrency: "LKR",
      sourceRef: DUMMY_REF_PREFIX + p.key,
      importNote: "Invented position.",
    },
  }));

  const pass = { by: boss.id, at: now - 2 * DAY, outcome: "pass", notes: "Good communication, solid technical depth." };
  const hold = { by: boss.id, at: now - DAY, outcome: "hold", notes: "Strong profile; waiting on a reference check." };
  // [position, setNumber, state, candidates]
  const SETS = [
    ["p1", 1, "reviewing", [candidate(1, 0, pass), candidate(2, 1, pass), candidate(3, 2, hold), candidate(4, 3)]],
    ["p1", 2, "ready", [candidate(5, 4), candidate(6, 5)]],
    ["p2", 1, "ready", [candidate(7, 6), candidate(8, 7, pass), candidate(9, 8)]],
    ["p3", 1, "reviewing", [candidate(10, 9, pass), candidate(11, 0, pass), candidate(12, 1, pass)]],
    ["p4", 1, "withdrawn", [candidate(13, 2)]],
  ];
  const sets = SETS.map(([position, setNumber, state, candidates]) => ({ position, setNumber, state, candidates }));

  const slot = (d, h) => now + d * DAY + h * HOUR;
  // [position, application, name, round, state, at, decision]
  const INTERVIEWS = [
    ["p1", "dummy_app_1", NAMES[0], 1, "booked", slot(2, 4), null],
    ["p1", "dummy_app_2", NAMES[1], 1, "attended", now - 3 * DAY, "advance"],
    ["p1", "dummy_app_2", NAMES[1], 2, "slots", null, null],
    ["p3", "dummy_app_10", NAMES[9], 1, "booked", slot(3, 5), null],
  ];
  const interviews = INTERVIEWS.map(([position, app, name, round, state, at, decision], i) => ({
    position,
    args: {
      applicationTaId: app,
      openingTaId: null, // filled by the runner from the position's key
      positionId: null,
      clientId: null,
      candidateName: name,
      scheduler: "ops",
      state,
      round,
      slots: state === "slots" ? [slot(4, 4), slot(4, 6), slot(5, 4)] : [],
      slotLoops: 0,
      at,
      format: "teams",
      interviewers: ["panel" + (i + 1) + "@ceylonheritage.example.test"],
      whereOrLink: "https://example.test/meeting",
      interviewTaId: null,
      inviteMessageId: null,
      attendedAt: state === "attended" ? at : null,
      decision,
      decisionReason: decision ? "Moves to the next round." : null,
      decidedAt: decision ? at + HOUR : null,
      candidateFeedback: null,
      reason: null,
      ownerId: doers[i % doers.length].id,
    },
  }));

  // One block per person: what an ops person (or lead) would find on their day.
  const task = (who, kind, title, body, subject, dueIn, extra = {}) => ({
    subject, // "p1".. or "client:hotels"
    args: {
      kind,
      title: title,
      body,
      assigneeId: who.id,
      dueAt: now + dueIn * HOUR,
      state: "open",
      subjectType: null,
      subjectId: null,
      link: null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdAt: now,
      createdBy: boss.id,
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
      instructions: DUMMY_MARK,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
      ...extra,
    },
  });
  const tasks = [];
  [...new Map([...owners, ...leads].map((m) => [m.id, m])).values()].forEach((who, i) => {
    const a = POSITIONS[i % POSITIONS.length].key;
    const b = POSITIONS[(i + 1) % POSITIONS.length].key;
    const lead = who.role === "ops_lead";
    tasks.push(
      task(who, "call", "Call the client about the shortlist", "confirm the client has seen the set.", a, 5 + i, { priority: "P1" }),
      task(who, "record", "Record the interview feedback", "write down what the panel said.", b, 28 + i, { workState: "in_progress" }),
      task(who, "remind", "Check the CVs in the ready set", "read each CV before it goes.", a, 52 + i, { priority: "P2" }),
      lead
        ? task(who, "approve", "Approve the set before it is sent", "a lead approves; nothing is sent.", a, 8 + i, { requiresApproval: true, approvalState: "pending", priority: "P1" })
        : task(who, "check", "Update the position tracker", "keep the dates current.", b, 76 + i, { scope: "personal", createdBy: who.id }),
    );
  });

  return { clients, positions, sets, interviews, tasks };
}

export { OPS_OPENING, OPS_ROUND };

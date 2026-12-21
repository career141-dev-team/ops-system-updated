import { loadOpeningsSample } from "@/data/desk";
import { repo } from "@/data/store";
import { colomboDate } from "@/lib/calendar";
import { demoDay, type DemoPlace } from "@/lib/demoDay";
import { dayBounds } from "@/lib/myWorkView";

/** Fills an empty demo store with the staged desk once; a store that already has it is left alone (deploy/demo). */
export async function loadDemoDesk(): Promise<void> {
  const members = repo.all().members;
  const owner = members.find((m) => m.role === "ops_owner") ?? members[0];
  if (!owner) return console.error("[demo] no people in the store, so the demo desk was not loaded");
  const done = await loadOpeningsSample(owner.id);
  console.log("[demo] " + (done.ok ? "demo desk loaded" : done.why));
  loadDemoDay();
  // The site stays up for days; each new Colombo day gets its own plans and tasks (checked hourly).
  setInterval(loadDemoDay, 3_600_000).unref?.();
}

/** Two more invented Ops people, so the Team plans cards show a real team (21 Dec). */
const EXTRA_PEOPLE = [
  { name: "Sample Ops owner 2", email: "owner2@example.test" },
  { name: "Sample Ops owner 3", email: "owner3@example.test" },
];

/** Today's plans and Lead-assigned work (src/lib/demoDay.ts), once per day: a day that already has a plan is left alone. */
export function loadDemoDay(now = Date.now()): void {
  if (repo.dayPlansByDate(colomboDate(now)).length) return;
  let db = repo.all();
  const lead = db.members.find((m) => m.role === "ops_lead" && m.active);
  if (!lead) return console.error("[demo] no Ops lead, so today's demo day was not loaded");
  for (const p of EXTRA_PEOPLE) {
    if (!db.members.some((m) => m.email === p.email)) repo.addMember({ ...p, role: "ops_owner", active: true, taUserId: null }, lead.id);
  }
  db = repo.all();
  const owners = db.members.filter((m) => m.role === "ops_owner" && m.active).map((m) => m.id);
  const places: DemoPlace[] = db.positions
    .filter((p) => p.clientId)
    .map((p) => ({ role: p.title, client: db.clients.find((c) => c.id === p.clientId)?.name ?? "the client", positionId: p.id, clientId: p.clientId }));
  const { tasks, plans } = demoDay(now, lead.id, owners, places);

  const idOf = new Map<string, string>();
  for (const { key, ...t } of tasks) idOf.set(key, repo.addManagedTask(t, t.createdBy ?? lead.id).id);
  for (const p of plans) {
    const items = p.keys.flatMap((k, i) => (idOf.has(k) ? [{ taskId: idOf.get(k)!, planned: true, order: i + 1, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" }] : []));
    const sent = p.state !== "draft";
    const eod = p.eod ? { submittedAt: now, completedIds: [], pendingIds: [], carriedForwardIds: items.map((i) => i.taskId), followUpsCompleted: 2, blockers: "", remarks: "Reference check moved to tomorrow." } : null;
    repo.upsertDayPlan(
      p.memberId,
      p.date,
      {
        state: p.state,
        items,
        submittedAt: sent ? now : null,
        reviewedBy: p.state === "approved" || p.state === "revision_required" ? lead.id : null,
        reviewedAt: p.state === "approved" || p.state === "revision_required" ? now : null,
        approvedAt: p.state === "approved" ? now : null,
        reviewComment: p.reviewComment,
        eod,
      },
      p.memberId,
      "dayPlan.demo",
      null,
    );
  }

  // Two interviews moved onto today, so "Today's interviews" is not empty.
  const { start } = dayBounds(now);
  db.interviews
    .filter((i) => (i.state === "booked" || i.state === "reconfirmed") && i.at !== null && i.at > now)
    .slice(0, 2)
    .forEach((i, n) => repo.patchInterview(i.id, { at: start + (n ? 16 : 14.5) * 3_600_000 }, lead.id, "interview.demo_today"));
  console.log(`[demo] demo day loaded: ${tasks.length} tasks, ${plans.length} plans`);
}

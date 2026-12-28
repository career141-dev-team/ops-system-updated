import type { DayPlanState, OpsTask } from "@/data/types";
import { colomboDate } from "@/lib/calendar";
import { dayBounds } from "@/lib/myWorkView";

/**
 * One invented working day for the preview site (21 Dec): every part of the Lead and Ops person Overviews
 * and the Team plans cards has something in it - plans in each state, Lead-assigned work that is due,
 * overdue, waiting, done, cancelled and transferred, a blocker, an extension ask, and work carried from
 * yesterday. Pure, so the shape is tested; src/data/demoDesk.ts writes it. Invented data only.
 */

export type DemoTask = Omit<OpsTask, "id" | "createdAt"> & { key: string; createdAt: number };
export interface DemoPlan {
  memberId: string;
  date: string;
  state: DayPlanState;
  keys: string[];
  reviewComment: string | null;
  eod: boolean;
}
export interface DemoPlace {
  role: string;
  client: string;
  positionId: string | null;
  clientId: string | null;
}

const HOUR = 3_600_000;

export function demoDay(now: number, leadId: string, owners: string[], places: DemoPlace[]): { tasks: DemoTask[]; plans: DemoPlan[] } {
  const { start, end } = dayBounds(now);
  const today = colomboDate(now);
  const yesterday = colomboDate(start - HOUR);
  // Due times count from now and stay inside today, so "today" is still today whatever hour the site starts.
  const ahead = (min: number) => Math.min(end - 60_000, now + min * 60_000);
  const earlier = (h: number) => Math.min(now, start + h * HOUR);
  const tasks: DemoTask[] = [];
  const plans: DemoPlan[] = [];
  const place = (i: number) => places[i % Math.max(1, places.length)] ?? { role: "Operations Lead", client: "Sample client", positionId: null, clientId: null };

  owners.forEach((who, n) => {
    const p = place(n * 3);
    const q = place(n * 3 + 1);
    const r = place(n * 3 + 2);
    const other = owners[(n + 1) % owners.length];
    const base = (key: string, t: Partial<DemoTask> & Pick<DemoTask, "title" | "dueAt">, about = p): DemoTask => ({
      key: who + ":" + key,
      kind: "remind",
      body: t.title,
      assigneeId: who,
      state: "open",
      subjectType: about.positionId ? "position" : about.clientId ? "client" : null,
      subjectId: about.positionId ?? about.clientId,
      link: about.positionId ? "/positions/" + about.positionId : about.clientId ? "/clients/" + about.clientId : null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdAt: start + 8 * HOUR,
      createdBy: leadId,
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
      ...t,
    });
    const own = [
      base("call", { kind: "call", title: `Call ${p.client} for feedback on the ${p.role} set`, dueAt: ahead(60), priority: "P1", estimatedMinutes: 20, instructions: "Ask which CVs they want to meet and by when." }),
      base("confirm", { title: `Confirm the candidate's interview time for ${q.role}`, dueAt: ahead(120), priority: "P2", workState: "in_progress" }, q),
      base("chase", { kind: "call", title: `Chase ${r.client} for the payment advice`, dueAt: start - 3 * HOUR, priority: "P2" }, r),
      base("offer", { title: `Collect the signed offer letter for ${p.role}`, dueAt: earlier(10), state: "done", doneAt: earlier(10), doneBy: who, outcome: "Signed letter received and filed." }),
      base("shortlist", { title: `Send ${q.client} the updated shortlist`, dueAt: start + 30 * HOUR, followUp: true, priority: "P3" }, q),
      base("jd", { title: `Get the final job description from ${r.client}`, dueAt: ahead(200), workState: "waiting", waitingOn: "Client to send the JD" }, r),
      base("blocked", { title: `Book the second interview for ${p.role}`, dueAt: ahead(90), priority: "P2", blockerNote: "The hiring manager is on leave until Wednesday.", extensionRequestedDueAt: start + 50 * HOUR, extensionReason: "Waiting for the manager to come back." }),
      base("dropped", { title: `Arrange a site visit at ${q.client}`, dueAt: ahead(45), state: "dismissed", doneAt: earlier(9), doneBy: leadId, outcome: "Client cancelled the visit." }, q),
      base("moved", { title: `Update ${r.client} on the ${r.role} search`, dueAt: ahead(150), transferredFromId: other !== who ? other : null, transferredAt: other !== who ? earlier(9) : null }, r),
      base("carried", { title: `Send the reference check summary for ${q.role}`, dueAt: ahead(100), carriedFromDate: yesterday, createdBy: who }, q),
      base("self", { title: `Prepare the weekly client update for ${p.client}`, dueAt: ahead(180), createdBy: who, priority: "P4", estimatedMinutes: 45 }),
    ];
    tasks.push(...own);
    const planKeys = own.filter((t) => t.state !== "dismissed" && !t.key.endsWith(":shortlist")).map((t) => t.key);
    // First person waits for approval, second is approved, the rest were sent back.
    const state: DayPlanState = n === 0 ? "submitted" : n === 1 ? "approved" : "revision_required";
    plans.push({
      memberId: who,
      date: today,
      state,
      keys: planKeys,
      reviewComment: state === "revision_required" ? "Put the client call first and add time for the shortlist." : null,
      eod: false,
    });
    plans.push({ memberId: who, date: yesterday, state: "approved", keys: [who + ":carried"], reviewComment: null, eod: true });
  });
  return { tasks, plans };
}

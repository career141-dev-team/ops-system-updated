import Link from "next/link";
import type { ReactNode } from "react";

import { reviewDayPlanAction } from "@/app/actions/dailyPlans";
import { decideWithdrawalApprovalAction } from "@/app/actions/interviews";
import { createTaskAction, decideDeadlineExtensionAction, decideTaskApprovalAction } from "@/app/actions/tasks";
import TaskPlacementFields from "@/app/ui/TaskPlacementFields";
import { Card, panelInput, pillGhost, pillPrimary } from "@/app/ui/figma";
import type { OpsClient, OpsMember, OpsPosition, OpsTask } from "@/data/types";
import { PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import type { ApprovalRow, FollowRow, MailRow, MailTone, Performance } from "@/lib/leadOverview";
import { clockOf, dayShort, dueLabel, type LeadView } from "@/lib/myWorkView";
import type { ScheduleItem, ScheduleSummary } from "@/lib/scheduleSummary";
import { STATUS_LABEL, statusOf } from "@/lib/taskPlacement";

/** How many rows a section shows before "Load more" (A15). */
const FIRST = 5;
const BACK = "/";

const PLAN_BADGE: Record<string, string> = {
  draft: "bg-sunk text-ink-2",
  submitted: "bg-warn/15 text-warn",
  approved: "bg-brand/15 text-brand",
  revision_required: "bg-danger/12 text-danger",
};
const MAIL_TONE: Record<MailTone, string> = { red: "bg-danger/12 text-danger", amber: "bg-warn/15 text-warn", green: "bg-brand/15 text-brand" };
const MAIL_WORD: Record<MailTone, string> = { red: "Overdue", amber: "Pending", green: "Completed" };
const small = "rounded-full px-3 py-1.5 text-[12px] font-medium";

/**
 * The Lead's Overview tab (21 Dec, the Ops lead's M2 mockup): "Decisions Awaiting Me". One page that scrolls, six
 * sections in her order, each with its count and a View into the full tab. Short decisions are made here; anything
 * long (a whole email) only opens. The numbers come from lib/leadOverview, so a count is always its list's length.
 */
export function LeadOverview({
  date,
  lead,
  view,
  approvals,
  follow,
  schedule,
  mail,
  sources,
  perf,
  members,
  clients,
  positions,
  planHref,
}: {
  date: string;
  lead: OpsMember;
  view: LeadView;
  approvals: ApprovalRow[];
  follow: FollowRow[];
  schedule: ScheduleSummary;
  mail: MailRow[];
  /** Which sources the Email & WhatsApp ticks show (A29). */
  sources: { outlook: boolean; whatsapp: boolean };
  perf: { people: { member: OpsMember; p: Performance }[]; team: Performance };
  members: OpsMember[];
  clients: OpsClient[];
  positions: OpsPosition[];
  planHref: (memberId: string) => string;
}) {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Unknown";
  const opsMembers = members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const followTotal = follow.filter((r) => r.key !== "internal" && r.key !== "deadlines").reduce((n, r) => n + r.tasks.length, 0);
  const alerts = mail.filter((m) => m.tone !== "green");
  const shownMail = mail.filter((m) => (m.source === "Outlook" ? sources.outlook : sources.whatsapp));

  const cards: { label: string; line: string; n: number; href: string; tone: string }[] = [
    { label: "Plans Pending Approval", line: "Team day plans awaiting approval", n: view.counts.plansAwaitingApproval, href: "#approvals", tone: "text-warn" },
    { label: "Pending Tasks", line: "Tasks that are incomplete or overdue", n: view.counts.teamOverdueTasks, href: "#tasks", tone: "text-danger" },
    { label: "Pending Follow-ups", line: "Candidate, client and internal follow-ups due", n: followTotal, href: "#followups", tone: "text-info" },
    { label: "Upcoming Interviews", line: "Interviews scheduled for the day", n: schedule.todayInterviews, href: "#calendar", tone: "text-brand" },
    { label: "Unresolved Alerts", line: "Outstanding email, WhatsApp or task-related alerts", n: alerts.length, href: "#mail", tone: "text-danger" },
    { label: "Pending Approvals", line: "Items requiring Lead's decision or approval", n: approvals.length, href: "#approvals", tone: "text-warn" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <h2 className="t-h2 px-1">Decisions Awaiting Me</h2>

      {/* Top number cards (A6-A11): each jumps to its section. */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className="flex flex-col gap-1 rounded-[22px] bg-surface px-5 py-4 shadow-card transition-colors hover:bg-sunk">
            <p className="t-micro text-ink-3">{c.label}</p>
            <p className={"t-num " + (c.n ? c.tone : "text-ink")}>{c.n}</p>
            <p className="t-small text-ink-3">{c.line}</p>
          </a>
        ))}
      </div>

      {/* 1 · Pending Approvals: first, so she never scrolls to approve (T1). */}
      <Section id="approvals" n={1} title="Pending Approvals" count={approvals.length} href="/?view=approvals">
        {approvals.length === 0 ? (
          <Empty>Nothing waiting for your decision.</Empty>
        ) : (
          <More rows={approvals} render={(r) => <ApprovalLine key={r.key} r={r} date={date} />} />
        )}
      </Section>

      {/* 2 · Task & Assignments: every field from M2 (T1 "every detailed field"). */}
      <Section id="tasks" n={2} title="Task & Assignments" count={view.counts.teamOpenTasks} href="/?view=team">
        <h3 className="t-body-m text-ink">Team Day Plans · {date}</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead className="t-micro text-ink-3">
              <tr className="border-b border-rule">
                <th className="py-2 pr-3 font-medium">Team Member</th>
                <th className="py-2 pr-3 font-medium">Planned Tasks</th>
                <th className="py-2 pr-3 font-medium">Additional Tasks</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="t-small text-ink">
              {view.teamPlans.map((row) => {
                const st = row.plan?.state ?? "draft";
                return (
                  <tr key={row.member.id} className="border-b border-rule last:border-0 align-top">
                    <td className="py-3 pr-3 t-body-m">{row.member.name}</td>
                    <td className="py-3 pr-3">{row.plan ? row.plannedCount : "–"}</td>
                    <td className="py-3 pr-3">{row.plan ? row.addedCount : "–"}</td>
                    <td className="py-3 pr-3">
                      <span className={"rounded-full px-3 py-1 text-[12px] font-medium " + PLAN_BADGE[st]}>{row.plan ? PLAN_STATE_LABEL[st] : "No plan yet"}</span>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Link href={planHref(row.member.id)} scroll={false} className={small + " bg-sunk text-ink hover:bg-rule"}>
                          View · Edit
                        </Link>
                        <Link href={planHref(row.member.id)} scroll={false} className={small + " bg-sunk text-ink hover:bg-rule"}>
                          Add tasks or instructions
                        </Link>
                        {st === "submitted" && <PlanDecision memberId={row.member.id} date={date} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <a href="#assign" className={pillPrimary}>+ Assign new task</a>
          <Link href="/?view=team" className={pillGhost}>Reassign task</Link>
          <Link href="/?view=team" className={pillGhost}>Update deadline</Link>
          <Link href="/?view=team" className={pillGhost}>Track task completion</Link>
          <Link href="/?view=team" className={pillGhost}>View overdue tasks ({view.counts.teamOverdueTasks})</Link>
        </div>

        {/* The assignment form on the page (A19): no pop-up. */}
        <form id="assign" action={createTaskAction} className="flex scroll-mt-24 flex-col gap-3 rounded-[20px] border border-rule p-4">
          <input type="hidden" name="back" value="/" />
          <p className="t-body-m text-ink">Assign a task</p>
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Task description *</span>
            <input name="title" required minLength={2} placeholder="Follow up on the client's shortlist feedback" className={panelInput} />
          </label>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Assigned team member *</span>
              <select name="assigneeId" required className={panelInput}>
                {opsMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Related position / client</span>
              <select name="subject" defaultValue="" className={panelInput}>
                <option value="">None</option>
                {positions.map((p) => (
                  <option key={"p_" + p.id} value={"position:" + p.id}>Position · {p.title}</option>
                ))}
                {clients.map((c) => (
                  <option key={"c_" + c.id} value={"client:" + c.id}>Client · {c.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Priority *</span>
              <select name="priority" defaultValue="P2" required className={panelInput}>
                <option value="P1">P1 · Urgent</option>
                <option value="P2">P2 · High</option>
                <option value="P3">P3 · Normal</option>
                <option value="P4">P4 · Low</option>
                <option value="P5">P5 · Later</option>
              </select>
            </label>
          </div>
          {/* "Task status *" and "Due date and time *" are the same fields every task form uses. */}
          <TaskPlacementFields inputClass={panelInput} />
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Instructions / remarks</span>
            <textarea name="instructions" rows={2} placeholder="What done looks like, who to call…" className={panelInput} />
          </label>
          <button type="submit" className={pillPrimary + " self-start"}>Assign task</button>
        </form>

        <h3 className="t-body-m pt-2 text-ink">Tasks assigned by me</h3>
        {view.assignedByMe.length === 0 ? (
          <Empty>You have not assigned a task yet.</Empty>
        ) : (
          <More rows={view.assignedByMe.filter((t) => t.state === "open").concat(view.assignedByMe.filter((t) => t.state !== "open"))} render={(t) => <AssignedLine key={t.id} t={t} nameOf={nameOf} />} />
        )}
      </Section>

      {/* 3 · Follow-ups & Reminders */}
      <Section id="followups" n={3} title="Follow-ups & Reminders" count={followTotal} href="/?view=team">
        <div className="flex flex-col divide-y divide-rule">
          {follow.map((r) => (
            <Drop
              key={r.key}
              label={r.label}
              n={r.tasks.length}
              red={r.key === "deadlines" ? r.tasks.length > 0 : r.late > 0}
              line={r.late ? r.late + " overdue" : r.tasks.length ? "First due " + dueLabel(r.tasks[0].dueAt) : "Nothing open"}
            >
              {r.tasks.slice(0, 20).map((t) => (
                <ItemLink key={t.id} href={"/tasks/" + t.id} left={t.title} right={nameOf(t.assigneeId) + " · " + dueLabel(t.dueAt)} red={t.dueAt < Date.now()} />
              ))}
            </Drop>
          ))}
        </div>
      </Section>

      {/* 4 · Calendar & Upcoming Schedules: a ▾ beside each count opens it in place (A25). */}
      <Section id="calendar" n={4} title="Calendar & Upcoming Schedules" count={schedule.todayInterviews + schedule.upcomingInterviews} href="/calendar">
        <div className="flex flex-col divide-y divide-rule">
          <Sched label="Today's interviews" items={schedule.lists.today} none="None today" />
          <Sched label="Upcoming interviews" items={schedule.lists.upcoming} none="None in the next two weeks" />
          <Sched label="Client meetings" items={schedule.lists.client} none="None booked" />
          <Sched label="Internal meetings" items={schedule.lists.internal} none="None booked" />
          <Sched label="Important deadlines" items={schedule.lists.deadlines} none="Nothing due this week" />
          <Drop label="Schedule conflicts" n={schedule.conflicts} red={schedule.conflicts > 0} line={schedule.conflicts ? "A candidate is booked twice at one time" : "No clashes"}>
            <ItemLink href="/calendar" left="Open the calendar to see the clash" right="" />
          </Drop>
          <Sched label="Pending interview confirmations" items={schedule.lists.confirmations} none="All confirmed" />
        </div>
      </Section>

      {/* 5 · Email & WhatsApp */}
      <Section
        id="mail"
        n={5}
        title="Email & WhatsApp"
        count={alerts.length}
        href="/mail"
        chip="Outlook & WhatsApp Integration"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="t-small flex flex-wrap gap-3 text-ink-3">
            <Legend tone="red" text="RED ALERT · Overdue / Unresolved" />
            <Legend tone="amber" text="AMBER · Pending" />
            <Legend tone="green" text="GREEN · Completed" />
          </p>
          {/* Source ticks (A29): a plain GET form, so it works without scripts and the choice is in the address. */}
          <form method="get" action="/#mail" className="t-small flex items-center gap-3 text-ink-2">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="src" value="outlook" defaultChecked={sources.outlook} className="size-4 accent-ink" /> Outlook
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="src" value="whatsapp" defaultChecked={sources.whatsapp} className="size-4 accent-ink" /> WhatsApp
            </label>
            <button type="submit" className={small + " bg-sunk text-ink hover:bg-rule"}>Show</button>
          </form>
        </div>
        {shownMail.length === 0 ? (
          <Empty>No email or WhatsApp message waits for an answer.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="t-micro text-ink-3">
                <tr className="border-b border-rule">
                  {["Source", "Received", "From", "Query", "Assigned to", "Required action", "Deadline", "Status"].map((h) => (
                    <th key={h} className="py-2 pr-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="t-small text-ink">
                {shownMail.slice(0, 30).map((m) => (
                  <tr key={m.id} className="border-b border-rule last:border-0 align-top">
                    <td className="py-2.5 pr-3">{m.source}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{dayShort(m.receivedAt)}, {clockOf(m.receivedAt)}</td>
                    <td className="py-2.5 pr-3">{m.from}</td>
                    <td className="py-2.5 pr-3">
                      <p className="line-clamp-2">{m.query}</p>
                      <Link href={m.threadHref} className="text-brand hover:underline">
                        View original {m.source === "WhatsApp" ? "message" : "email"}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3">{m.assignedTo}</td>
                    <td className="py-2.5 pr-3">{m.action}</td>
                    <td className={"py-2.5 pr-3 whitespace-nowrap " + (m.tone === "red" ? "text-danger" : "")}>{dayShort(m.deadline)}, {clockOf(m.deadline)}</td>
                    <td className="py-2.5">
                      <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + MAIL_TONE[m.tone]}>{MAIL_WORD[m.tone]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shownMail.length > 30 && <p className="t-small pt-2 text-ink-3">{shownMail.length - 30} more in the <Link href="/mail" className="text-brand hover:underline">Inbox</Link>.</p>}
          </div>
        )}
      </Section>

      {/* 6 · Team Performance: totals (A33-A38), then a small card per person (A32). */}
      <Section id="performance" n={6} title="Team Performance" count={perf.people.length} href="/?view=plans">
        <Measures p={perf.team} />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {perf.people.map(({ member, p }) => (
            <div key={member.id} className="flex flex-col gap-3 rounded-[20px] border border-rule p-4">
              <p className="t-body-m text-ink">{member.name}{member.id === lead.id ? " (you)" : ""}</p>
              <Measures p={p} compact />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function Section({ id, n, title, count, href, chip, children }: { id: string; n: number; title: string; count: number; href: string; chip?: string; children: ReactNode }) {
  return (
    <Card
      id={id}
      className="scroll-mt-24"
      title={`${n} · ${title}`}
      right={
        <div className="flex items-center gap-2">
          {chip && <span className="rounded-full bg-info/15 px-3 py-1 text-[12px] font-medium text-info">{chip}</span>}
          <span className="rounded-full bg-sunk px-3 py-1 text-[13px] font-medium text-ink">{count}</span>
          <Link href={href} className={pillGhost}>View</Link>
        </div>
      }
    >
      {children}
    </Card>
  );
}

/** The first five, then "Load more" on the same page (A15): a details, so nothing reloads. */
function More<T>({ rows, render }: { rows: T[]; render: (row: T) => ReactNode }) {
  return (
    <div className="flex flex-col divide-y divide-rule">
      {rows.slice(0, FIRST).map(render)}
      {rows.length > FIRST && (
        <details className="group">
          <summary className="t-small cursor-pointer list-none py-3 text-brand hover:underline group-open:hidden">Load more ({rows.length - FIRST})</summary>
          <div className="flex flex-col divide-y divide-rule">{rows.slice(FIRST).map(render)}</div>
        </details>
      )}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="t-small text-ink-3">{children}</p>;
}

function ApprovalLine({ r, date }: { r: ApprovalRow; date: string }) {
  return (
    <div className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0 flex-1">
        <p className="t-small font-medium text-warn">{r.kind}</p>
        <p className="t-body-m text-ink">{r.title}</p>
        <p className="t-small text-ink-3">{r.sub}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={r.href} scroll={false} className={small + " bg-sunk text-ink hover:bg-rule"}>View</Link>
        {r.act === "plan" && r.memberId && <PlanDecision memberId={r.memberId} date={date} />}
        {r.act === "task" && r.taskId && (
          <>
            <Decide action={decideTaskApprovalAction} fields={{ taskId: r.taskId }} name="decision" value="approved" label="Approve" />
            <Reject action={decideTaskApprovalAction} fields={{ taskId: r.taskId, decision: "revision_required" }} reasonName="note" />
          </>
        )}
        {r.act === "extension" && r.taskId && (
          <>
            <Decide action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId }} name="decision" value="approved" label="Approve" />
            <Decide action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId }} name="decision" value="rejected" label="Reject" ghost />
          </>
        )}
        {r.act === "removal" && r.approvalId && r.interviewId && (
          <>
            <Decide action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId }} name="decision" value="approved" label="Approve removal" />
            <Decide action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId }} name="decision" value="rejected" label="Reject" ghost />
          </>
        )}
      </div>
    </div>
  );
}

/** Approve in place; Request revisions needs the reason first (the plan review rule), so it opens a box. */
function PlanDecision({ memberId, date }: { memberId: string; date: string }) {
  return (
    <>
      <Decide action={reviewDayPlanAction} fields={{ memberId, date }} name="decision" value="approved" label="Approve" />
      <Reject action={reviewDayPlanAction} fields={{ memberId, date, decision: "revision_required" }} reasonName="comment" label="Request revisions" />
    </>
  );
}

function Decide({ action, fields, name, value, label, ghost }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; name: string; value: string; label: string; ghost?: boolean }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="back" value={BACK} />
      <button type="submit" name={name} value={value} className={small + (ghost ? " bg-sunk text-ink hover:bg-rule" : " bg-ink text-surface hover:opacity-90")}>
        {label}
      </button>
    </form>
  );
}

function Reject({ action, fields, reasonName, label = "Reject" }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; reasonName: string; label?: string }) {
  return (
    <details className="relative">
      <summary className={small + " cursor-pointer list-none bg-sunk text-ink hover:bg-rule"}>{label}</summary>
      <form action={action} className="absolute right-0 z-10 mt-1 flex w-[280px] flex-col gap-2 rounded-[16px] bg-surface p-3 shadow-card">
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <input type="hidden" name="back" value={BACK} />
        <textarea name={reasonName} required rows={2} placeholder="What needs to change?" className={panelInput} />
        <button type="submit" className={pillGhost + " self-start"}>{label}</button>
      </form>
    </details>
  );
}

function AssignedLine({ t, nameOf }: { t: OpsTask; nameOf: (id: string) => string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <Link href={"/tasks/" + t.id} className="t-body-m text-ink hover:underline">{t.title}</Link>
        <p className="t-small text-ink-3">
          {nameOf(t.assigneeId)} · {t.priority ?? "P3"} · Due {dueLabel(t.dueAt)} · {t.state === "done" ? "Done" + (t.outcome ? ": " + t.outcome : "") : STATUS_LABEL[statusOf(t)]}
        </p>
      </div>
    </div>
  );
}

/** A row with its count and a ▾ that opens the list in place. */
function Drop({ label, n, line, red, children }: { label: string; n: number; line: string; red?: boolean; children: ReactNode }) {
  const head = (
    <>
      <div className="min-w-0 flex-1">
        <p className="t-body-m text-ink">{label}</p>
        <p className={"t-small truncate " + (red ? "text-danger" : "text-ink-3")}>{line}</p>
      </div>
      <span className={"shrink-0 rounded-full px-3 py-1 text-[12px] font-medium " + (red ? "bg-danger/12 text-danger" : "bg-sunk text-ink")}>{n}</span>
    </>
  );
  if (n === 0) return <div className="flex items-center gap-3 py-3 pr-7">{head}</div>;
  return (
    <details className="group">
      <summary className="-mx-2 flex cursor-pointer list-none items-center gap-3 rounded-[12px] px-2 py-3 hover:bg-sunk">
        {head}
        <span aria-hidden="true" className="w-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="mb-2 flex flex-col rounded-[14px] bg-sunk/60 px-3 py-1">{children}</div>
    </details>
  );
}

function Sched({ label, items, none }: { label: string; items: ScheduleItem[]; none: string }) {
  return (
    <Drop label={label} n={items.length} line={items[0] ? "Next " + dayShort(items[0].at) + ", " + clockOf(items[0].at) : none}>
      {items.slice(0, 20).map((i, k) => (
        <ItemLink key={k} href={i.href} left={i.label} right={dayShort(i.at) + ", " + clockOf(i.at)} />
      ))}
    </Drop>
  );
}

function ItemLink({ href, left, right, red }: { href: string; left: string; right: string; red?: boolean }) {
  return (
    <Link href={href} className="t-small flex items-center justify-between gap-3 py-2 hover:underline">
      <span className="truncate text-ink">{left}</span>
      <span className={"shrink-0 " + (red ? "text-danger" : "text-ink-3")}>{right}</span>
    </Link>
  );
}

function Legend({ tone, text }: { tone: MailTone; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={"size-2 rounded-full " + (tone === "red" ? "bg-danger" : tone === "amber" ? "bg-warn" : "bg-brand")} />
      {text}
    </span>
  );
}

function Measures({ p, compact }: { p: Performance; compact?: boolean }) {
  const items: [string, string, boolean][] = [
    ["Tasks assigned vs completed", `${p.completed} / ${p.assigned}`, false],
    ["Overdue tasks", String(p.overdue), p.overdue > 0],
    ["Daily plan completion", p.planPct === null ? "No plan" : p.planPct + "%", false],
    ["Pending follow-ups", String(p.followUps), false],
    ["Outstanding queries", String(p.queries), p.queries > 0],
    ["Tasks carried forward", String(p.carried), false],
  ];
  return (
    <div className={"grid gap-3 " + (compact ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3 xl:grid-cols-6")}>
      {items.map(([k, v, red]) => (
        <div key={k} className={compact ? "flex flex-col" : "flex flex-col rounded-[16px] bg-sunk/60 px-4 py-3"}>
          <span className="t-micro text-ink-3">{k}</span>
          <span className={(compact ? "t-body-m " : "t-num ") + (red ? "text-danger" : "text-ink")}>{v}</span>
        </div>
      ))}
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import { finishTask, markMailDone } from "@/app/actions";
import { reviewDayPlanAction } from "@/app/actions/dailyPlans";
import { decideWithdrawalApprovalAction } from "@/app/actions/interviews";
import { createTaskAction, decideDeadlineExtensionAction, decideTaskApprovalAction, reassignTaskAction, setTaskDeadlineAction } from "@/app/actions/tasks";
import { panelInput, pillBrand, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { OpsClient, OpsMember, OpsPosition, OpsTask } from "@/data/types";
import { PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import { TASK_TABS, type ApprovalAct, type ApprovalRow, type FollowRow, type MailRow, type MailTone, type Performance, type TaskTab } from "@/lib/leadOverview";
import { clockOf, dayShort, dueLabel, type LeadView } from "@/lib/myWorkView";
import type { ScheduleItem, ScheduleSummary } from "@/lib/scheduleSummary";
import { PLACEMENTS } from "@/lib/taskPlacement";

type IconName = Parameters<typeof Icon>[0]["name"];

const BACK = "/";
/** How many rows a long list shows before "Load more" (A15). */
const FIRST = 5;
/** The small action button used inside a list row across My work (the removals, 18 Dec). */
const rowBtn = "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium transition-colors";
export const rowView = rowBtn + " bg-sunk text-ink hover:bg-rule";
export const rowOk = rowBtn + " bg-bg-brand text-brand hover:brightness-95";
export const rowNo = rowBtn + " bg-danger-soft text-danger hover:brightness-95";
export const badge = "shrink-0 rounded-full px-3 py-1 text-[12px] font-medium";
const PLAN_BADGE: Record<string, string> = {
  draft: "bg-sunk text-ink-2",
  submitted: "bg-warn-soft text-warn",
  approved: "bg-bg-brand text-brand",
  revision_required: "bg-danger-soft text-danger",
};
export const MAIL_TONE: Record<MailTone, string> = { red: "bg-danger-soft text-danger", amber: "bg-warn-soft text-warn", green: "bg-bg-brand text-brand" };
export const MAIL_WORD: Record<MailTone, string> = { red: "Red alert", amber: "Amber", green: "Green" };
const ACT_ICON: Record<ApprovalAct, IconName> = { plan: "calendar", rejection: "mail", removal: "user", task: "file", extension: "clock" };

/**
 * The Lead's Overview tab (21 Dec, the Ops lead's M2 mockup), in her grid: six number cards; Team Day Plans
 * beside Task Assignment; Pending Approvals beside Email & WhatsApp; then Follow-ups, Calendar and Team
 * Performance side by side. Drawn with the v6 card, type scale, fields and buttons, with their own spacing -
 * the page scrolls rather than squeeze (owner, 21 Dec). Every number comes from lib/leadOverview.
 */
export function LeadOverview({
  date,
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
  tasks,
}: {
  date: string;
  view: LeadView;
  approvals: ApprovalRow[];
  follow: FollowRow[];
  schedule: ScheduleSummary;
  mail: MailRow[];
  sources: { outlook: boolean; whatsapp: boolean };
  perf: { people: { member: OpsMember; p: Performance }[]; team: Performance };
  members: OpsMember[];
  clients: OpsClient[];
  positions: OpsPosition[];
  planHref: (memberId: string) => string;
  tasks: { tab: TaskTab; rows: OpsTask[]; counts: Record<TaskTab, number>; note?: string };
}) {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Unknown";
  const opsMembers = members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const followTotal = follow.filter((r) => r.key !== "internal" && r.key !== "deadlines").reduce((n, r) => n + r.tasks.length, 0);
  const alerts = mail.filter((m) => m.tone !== "green");
  const shownMail = mail.filter((m) => (m.source === "Outlook" ? sources.outlook : sources.whatsapp));
  const firstSubmitted = view.teamPlans.find((r) => r.plan?.state === "submitted") ?? view.teamPlans[0];
  const pad = (n: number) => String(n).padStart(2, "0");

  const cards: { label: string; line: string; n: number; icon: IconName; tint: string; ink: string; href: string }[] = [
    { label: "Plans Pending Approval", line: "Team day plans awaiting approval", n: view.counts.plansAwaitingApproval, icon: "calendar", tint: "bg-brand-tint", ink: "text-brand", href: "#plans" },
    { label: "Pending Tasks", line: "Tasks that are incomplete or overdue", n: view.counts.teamOverdueTasks, icon: "list", tint: "bg-sunk", ink: "text-ink", href: "/?view=team" },
    { label: "Pending Follow-ups", line: "Candidate, client and internal follow-ups due", n: followTotal, icon: "clients", tint: "bg-warn-soft", ink: "text-warn", href: "#followups" },
    { label: "Upcoming Interviews", line: "Interviews scheduled for the day", n: schedule.todayInterviews, icon: "calendar", tint: "bg-meet-soft", ink: "text-meet", href: "#calendar" },
    { label: "Unresolved Alerts", line: "Outstanding email, WhatsApp or task-related alerts", n: alerts.length, icon: "alert", tint: "bg-danger-soft", ink: "text-danger", href: "#mail" },
    { label: "Pending Approvals", line: "Items requiring Lead's decision or approval", n: approvals.length, icon: "shield", tint: "bg-violet-soft", ink: "text-violet", href: "#approvals" },
  ];

  return (
    <div className="flex flex-col gap-[22px]">
      {/* The six number cards, one tint each so they read apart. */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className={"flex flex-col gap-2 rounded-[24px] px-6 py-5 ring-1 ring-card-line transition hover:brightness-[0.98] " + c.tint}>
            <span className="flex items-center gap-3">
              <Icon name={c.icon} size={24} className={c.ink} />
              <span className={"t-num " + c.ink}>{pad(c.n)}</span>
            </span>
            <span className="t-body-m text-ink">{c.label}</span>
            <span className="t-small text-ink-2">{c.line}</span>
          </a>
        ))}
      </div>

      {/* Team Day Plans | Task Assignment & Management. */}
      <div className="grid gap-[22px] xl:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]">
        <Box id="plans" icon="clients" title="Team Day Plans" sub={`Colombo date ${date}. Pick a team member, then act.`} href="/?view=plans">
          {/* View, Add tasks and Request revisions open that person's plan, Edit opens the edit screen; Approve saves at once. */}
          <form method="get" action="/" className="flex flex-col gap-4">
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="back" value={BACK} />
            {/* A button that posts to a server action cannot carry its own name/value (React takes the name), so the
                decision rides here; the buttons that only open the plan ignore it. */}
            <input type="hidden" name="decision" value="approved" />
            <div className="overflow-x-auto rounded-[16px] ring-1 ring-rule">
              <table className="w-full text-left">
                <thead className="bg-sunk">
                  <tr className="t-micro text-ink-3">
                    <th className="py-3 pl-4 pr-3 font-medium">Team Member</th>
                    <th className="px-3 py-3 text-center font-medium">Planned Tasks</th>
                    <th className="px-3 py-3 text-center font-medium">Additional Tasks</th>
                    <th className="py-3 pl-3 pr-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="t-body text-ink">
                  {view.teamPlans.map((row) => {
                    const st = row.plan?.state ?? "draft";
                    return (
                      <tr key={row.member.id} className="border-t border-rule hover:bg-sunk/60">
                        <td className="py-3 pl-4 pr-3">
                          <label className="flex cursor-pointer items-center gap-3">
                            <input type="radio" name="on" value={row.member.id} defaultChecked={row === firstSubmitted} className="size-4 accent-ink" />
                            {row.member.name}
                          </label>
                        </td>
                        <td className="px-3 py-3 text-center">{row.plan ? row.plannedCount : "–"}</td>
                        <td className="px-3 py-3 text-center">{row.plan ? row.addedCount : "–"}</td>
                        <td className="py-3 pl-3 pr-4">
                          <span className={badge + " " + PLAN_BADGE[st]}>{row.plan ? PLAN_STATE_LABEL[st] : "No plan yet"}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button type="submit" name="panel" value="review-plan" className={pillSecondary}><Icon name="eye" />View</button>
              <button type="submit" name="panel" value="edit-plan" className={pillSecondary}><Icon name="pen" />Edit</button>
              <button type="submit" name="panel" value="review-plan" className={pillSecondary}><Icon name="plus" />Add tasks or instructions</button>
              <button type="submit" formAction={reviewDayPlanAction} className={pillBrand}>
                <Icon name="check" />Approve
              </button>
              <button type="submit" name="panel" value="review-plan" className={pillSecondary}><Icon name="refresh" />Request revisions</button>
            </div>
          </form>
        </Box>

        <Box id="assign" icon="plus" title="Task Assignment & Management" sub="Assign work to the team without leaving the page." href="/?view=team">
          <form action={createTaskAction} className="flex flex-col gap-4">
            <input type="hidden" name="back" value="/?tasks=recent#assign" />
            <div className="grid gap-x-4 gap-y-3.5 md:grid-cols-3">
              <Field label="Task description" req>
                <input name="title" required minLength={2} placeholder="Enter task description" className={panelInput} />
              </Field>
              <Field label="Assigned team member" req>
                <select name="assigneeId" required defaultValue="" className={panelInput}>
                  <option value="" disabled>Select team member</option>
                  {opsMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Related position / client">
                <select name="subject" defaultValue="" className={panelInput}>
                  <option value="">Select position / client</option>
                  {positions.map((p) => (
                    <option key={"p_" + p.id} value={"position:" + p.id}>Position · {p.title}</option>
                  ))}
                  {clients.map((c) => (
                    <option key={"c_" + c.id} value={"client:" + c.id}>Client · {c.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Priority" req>
                <select name="priority" required defaultValue="" className={panelInput}>
                  <option value="" disabled>Select</option>
                  <option value="P1">P1 · Urgent</option>
                  <option value="P2">P2 · High</option>
                  <option value="P3">P3 · Normal</option>
                  <option value="P4">P4 · Low</option>
                  <option value="P5">P5 · Later</option>
                </select>
              </Field>
              <Field label="Due date and time" req>
                <input type="datetime-local" name="dueAt" required className={panelInput} />
              </Field>
              <Field label="Task status" req>
                <select name="placement" required defaultValue="today" className={panelInput}>
                  {PLACEMENTS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Instructions / remarks">
              <textarea name="instructions" rows={2} placeholder="Add instructions or remarks…" className={panelInput + " resize-none"} />
            </Field>
            <div className="flex flex-wrap gap-2.5">
              <button type="submit" className={pillBrand}><Icon name="plus" />Assign new task</button>
              {TASK_TABS.filter((t) => t.key !== "recent").map((t) => (
                <Link key={t.key} href={"/?tasks=" + t.key + "#assign"} scroll={false} className={tasks.tab === t.key ? pillPrimary : pillSecondary}>
                  <Icon name={TAB_ICON[t.key]} />
                  {t.label}
                  {t.key === "overdue" && ` (${tasks.counts.overdue})`}
                </Link>
              ))}
            </div>
          </form>
          <TaskList tab={tasks.tab} rows={tasks.rows} counts={tasks.counts} note={tasks.note} nameOf={nameOf} members={opsMembers} />
        </Box>
      </div>

      {/* Pending Approvals | Email & WhatsApp Monitoring. */}
      <div className="grid gap-[22px] xl:grid-cols-[minmax(0,6fr)_minmax(0,13fr)]">
        <Box id="approvals" icon="shield" title="Pending Approvals" sub="Decide the short ones here; View opens the full item." count={approvals.length} href="/?view=approvals">
          {approvals.length === 0 ? (
            <p className="t-small text-ink-3">Nothing waiting for your decision.</p>
          ) : (
            <More rows={approvals} render={(r) => <ApprovalLine key={r.key} r={r} planHref={planHref} />} />
          )}
        </Box>

        <Box
          id="mail"
          icon="mail"
          title="Email & WhatsApp Monitoring"
          sub="What came in and still wants an answer, from the mail and WhatsApp the desk logged."
          count={alerts.length}
          href="/mail"
          extra={<span className={badge + " hidden bg-bg-brand text-brand md:inline"}>Outlook &amp; WhatsApp Integration</span>}
        >
          <form method="get" action="/#mail" className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <span className="t-body-m text-ink">Source:</span>
            <label className="t-body flex items-center gap-2 text-ink"><input type="checkbox" name="src" value="outlook" defaultChecked={sources.outlook} className="size-4 accent-brand" />Outlook</label>
            <label className="t-body flex items-center gap-2 text-ink"><input type="checkbox" name="src" value="whatsapp" defaultChecked={sources.whatsapp} className="size-4 accent-brand" />WhatsApp</label>
            <button type="submit" className="t-small font-medium text-brand hover:underline">Apply</button>
            <span className="t-small ml-auto flex flex-wrap items-center gap-4 text-ink-2">
              <Legend tone="red" word="Overdue / Unresolved" />
              <Legend tone="amber" word="Pending" />
              <Legend tone="green" word="Completed" />
            </span>
          </form>
          {shownMail.length === 0 ? (
            <p className="t-small text-ink-3">No email or WhatsApp message waits for an answer.</p>
          ) : (
            <More rows={shownMail} first={6} render={(m) => <MailLine key={m.id} m={m} />} />
          )}
        </Box>
      </div>

      {/* Follow-ups | Calendar | Team Performance. Each count opens its list in place (▾). */}
      <div className="grid gap-[22px] lg:grid-cols-3">
        <Box id="followups" icon="bell" title="Follow-ups & Reminders" count={followTotal} href="/?view=team">
          <Rows>
            {follow.map((r) => (
              <Row key={r.key} icon={FOLLOW_ICON[r.key]} label={r.label} n={r.tasks.length} red={r.key === "deadlines" && r.tasks.length > 0}>
                <More
                  rows={r.tasks}
                  render={(t) => <TaskLine key={t.id} id={t.id} title={t.title} meta={nameOf(t.assigneeId) + " · " + dueLabel(t.dueAt)} red={t.dueAt < Date.now()} />}
                />
              </Row>
            ))}
          </Rows>
        </Box>

        <Box id="calendar" icon="calendar" title="Calendar & Upcoming Schedule" count={schedule.todayInterviews + schedule.upcomingInterviews} href="/calendar">
          <Rows>
            <Sched icon="calendar" label="Today's interviews" items={schedule.lists.today} />
            <Sched icon="calendar" label="Upcoming interviews" items={schedule.lists.upcoming} />
            <Sched icon="clients" label="Client meetings" items={schedule.lists.client} />
            <Sched icon="clients" label="Internal meetings" items={schedule.lists.internal} />
            <Sched icon="flag" label="Important deadlines" items={schedule.lists.deadlines} />
            <Row icon="alert" label="Schedule conflicts" n={schedule.conflicts} red={schedule.conflicts > 0}>
              <Item href="/calendar" left="A candidate is booked twice at one time - open the calendar" right="" />
            </Row>
            <Sched icon="check" label="Pending interview confirmations" items={schedule.lists.confirmations} />
          </Rows>
        </Box>

        <Box id="performance" icon="reports" title="Team Performance & Task Tracking" href="/?view=plans">
          <Rows>
            {PERF.map(([key, label, icon]) => (
              <Row key={key} icon={icon} label={label} value={measure(perf.team, key)} red={(key === "overdue" || key === "queries") && perf.team[key] > 0}>
                {perf.people.map(({ member, p }) => (
                  <Item key={member.id} href="/?view=plans" left={member.name} right={measure(p, key)} />
                ))}
              </Row>
            ))}
          </Rows>
        </Box>
      </div>
    </div>
  );
}

const FOLLOW_ICON: Record<FollowRow["key"], IconName> = {
  candidate: "user",
  client: "building",
  feedback: "chat",
  offer: "briefcase",
  internal: "list",
  deadlines: "calendar",
};
/** Team totals in her order; each opens the same measure per person. */
const PERF: ["completed" | "overdue" | "planPct" | "followUps" | "queries" | "carried", string, IconName][] = [
  ["completed", "Tasks assigned vs completed", "check"],
  ["overdue", "Overdue tasks", "alert"],
  ["planPct", "Daily plan completion", "calendar"],
  ["followUps", "Pending follow-ups", "refresh"],
  ["queries", "Outstanding queries", "chat"],
  ["carried", "Tasks carried forward", "arrow-right"],
];
function measure(p: Performance, key: (typeof PERF)[number][0]): string {
  if (key === "completed") return `${p.assigned} / ${p.completed}`;
  if (key === "planPct") return p.planPct === null ? "–" : p.planPct + "%";
  return String(p[key]).padStart(2, "0");
}

/** The v6 card (28px corners, 28px padding, the h2 and its small line) with the section's icon, count and View. */
export function Box({ id, icon, title, sub, count, href, extra, children }: { id: string; icon: IconName; title: string; sub?: string; count?: number; href: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="flex min-w-0 scroll-mt-24 flex-col gap-[18px] rounded-[28px] bg-surface px-7 py-[26px] shadow-card">
      <div className="flex items-start gap-3">
        <Icon name={icon} size={24} className="mt-1 text-brand" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-3">
            <h2 className="t-h2">{title}</h2>
            {extra}
          </span>
          {sub && <p className="t-small text-ink-3">{sub}</p>}
        </div>
        {count !== undefined && <span className={badge + " mt-1 bg-sunk text-ink"}>{count}</span>}
        <Link href={href} className="t-small mt-1 font-medium text-brand hover:underline">View</Link>
      </div>
      {children}
    </section>
  );
}

export function Field({ label, req, children }: { label: string; req?: boolean; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="t-small text-ink-2">
        {label}
        {req && <span className="text-danger"> *</span>}
      </span>
      {children}
    </label>
  );
}

/** The first five, then "Load more" on the same page (A15). */
export function More<T>({ rows, render, first = FIRST }: { rows: T[]; render: (row: T) => ReactNode; first?: number }) {
  return (
    <div className="flex flex-col divide-y divide-rule">
      {rows.slice(0, first).map(render)}
      {rows.length > first && (
        <details className="group/more">
          <summary className="t-small cursor-pointer list-none py-3 font-medium text-brand hover:underline group-open/more:hidden">Load more ({rows.length - first})</summary>
          <div className="flex flex-col divide-y divide-rule">{rows.slice(first).map(render)}</div>
        </details>
      )}
    </div>
  );
}

function ApprovalLine({ r, planHref }: { r: ApprovalRow; planHref: (id: string) => string }) {
  return (
    <div className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-3">
        <Icon name={ACT_ICON[r.act]} size={20} className="mt-0.5 text-brand" />
        <div className="min-w-0 flex-1">
          <p className="t-body-m text-ink">{r.title}</p>
          <p className="t-small text-ink-3">{r.kind} · {r.sub}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-8">
        <Link href={r.href} scroll={false} className={rowView}><Icon name="eye" size={14} />View</Link>
        {r.act === "plan" && r.memberId && (
          <>
            <Post action={reviewDayPlanAction} fields={{ memberId: r.memberId, decision: "approved" }} cls={rowOk} icon="check" label="Approve" />
            {/* Sending a plan back needs the reason: its drawer asks for it. */}
            <Link href={planHref(r.memberId)} scroll={false} className={rowNo}><Icon name="x" size={14} />Reject</Link>
          </>
        )}
        {r.act === "task" && r.taskId && (
          <>
            <Post action={decideTaskApprovalAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={rowOk} icon="check" label="Approve" />
            {/* Returning a task needs a comment: the Approvals tab has the box. */}
            <Link href="/?view=approvals" className={rowNo}><Icon name="x" size={14} />Reject</Link>
          </>
        )}
        {r.act === "extension" && r.taskId && (
          <>
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={rowOk} icon="check" label="Approve" />
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "rejected" }} cls={rowNo} icon="x" label="Reject" />
          </>
        )}
        {r.act === "removal" && r.approvalId && r.interviewId && (
          <>
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "approved" }} cls={rowOk} icon="check" label="Approve" />
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "rejected" }} cls={rowNo} icon="x" label="Reject" />
          </>
        )}
      </div>
    </div>
  );
}

function Post({ action, fields, cls, icon, label }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; cls: string; icon: IconName; label: string }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="back" value={BACK} />
      <button type="submit" className={cls}><Icon name={icon} size={14} />{label}</button>
    </form>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-rule">{children}</div>;
}

/** A line with its count pill; the count opens its list in place, under the line. */
export function Row({ icon, label, n, value, red, children }: { icon: IconName; label: string; n?: number; value?: string; red?: boolean; children: ReactNode }) {
  const line = (
    <>
      <Icon name={icon} size={18} className="text-ink-2" />
      <span className="t-body min-w-0 flex-1 text-ink">{label}</span>
      <span className={badge + " min-w-[52px] text-center font-semibold " + (red ? "bg-danger-soft text-danger" : "bg-bg-brand text-brand")}>
        {value ?? String(n ?? 0).padStart(2, "0")}
      </span>
    </>
  );
  if (n === 0) return <div className="flex items-center gap-3 py-3 pr-7">{line}</div>;
  return (
    <details className="group/row">
      <summary className="-mx-2 flex cursor-pointer list-none items-center gap-3 rounded-[12px] px-2 py-3 hover:bg-sunk">
        {line}
        <Icon name="chevron-down" size={16} className="text-ink-3 transition-transform group-open/row:rotate-180" />
      </summary>
      <div className="mb-3 flex flex-col divide-y divide-rule rounded-[16px] bg-sunk/70 px-4 py-1">{children}</div>
    </details>
  );
}

function Sched({ icon, label, items }: { icon: IconName; label: string; items: ScheduleItem[] }) {
  return (
    <Row icon={icon} label={label} n={items.length}>
      <More rows={items} render={(i) => <Item key={i.href + i.at} href={i.href} left={i.label} right={dayShort(i.at) + ", " + clockOf(i.at)} />} />
    </Row>
  );
}

const TAB_ICON: Record<TaskTab, IconName> = { recent: "plus", reassign: "refresh", deadline: "calendar", done: "reports", overdue: "alert" };
const TAB_LINE: Record<TaskTab, string> = {
  recent: "Tasks you assigned that are still open, newest first. A task you add above lands here.",
  reassign: "Every open team task. Pick a person and press Reassign; they get a bell.",
  deadline: "Every open team task, soonest first. Set a new date and time and press Save; the owner gets a bell.",
  done: "Team tasks finished in the last 7 days: who closed each one, when, and what they wrote.",
  overdue: "Open team tasks past their deadline, oldest first. Reassign or move the deadline here.",
};
/** Colombo wall time for a datetime-local box. */
const localInput = (at: number) => new Date(at + 5.5 * 3600_000).toISOString().slice(0, 16);

/**
 * The list under Task Assignment (21 Dec): her four buttons filter it, and each row carries the action that
 * button is for, so she reassigns, moves a deadline or checks who finished what without leaving the Overview.
 */
function TaskList({ tab, rows, counts, note, nameOf, members }: { tab: TaskTab; rows: OpsTask[]; counts: Record<TaskTab, number>; note?: string; nameOf: (id: string) => string; members: OpsMember[] }) {
  const back = "/?tasks=" + tab + "#assign";
  const now = Date.now();
  return (
    <div className="flex flex-col gap-3 border-t border-rule pt-5">
      {/* What the last button did, said where she pressed it rather than only at the top of the page. */}
      {note && (
        <p role="status" className="t-small flex items-center gap-2 rounded-[14px] bg-bg-brand px-4 py-2.5 font-medium text-brand">
          <Icon name="check" size={16} />
          {note}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="t-h3 text-ink">{TASK_TABS.find((t) => t.key === tab)?.label} · {counts[tab]}</h3>
        {tab !== "recent" && (
          <Link href="/?tasks=recent#assign" scroll={false} className="t-small font-medium text-brand hover:underline">
            Back to just assigned ({counts.recent})
          </Link>
        )}
      </div>
      <p className="t-small text-ink-3">{TAB_LINE[tab]}</p>
      {rows.length === 0 ? (
        <p className="t-small rounded-[16px] bg-sunk px-4 py-3 text-ink-2">
          {tab === "recent" ? "You have no open task you assigned. Assign one above." : tab === "overdue" ? "Nothing is overdue." : tab === "done" ? "No team task was finished in the last 7 days." : "No open team task."}
        </p>
      ) : (
        <More
          rows={rows}
          render={(t) => {
            const late = t.state === "open" && t.dueAt < now;
            return (
              <div key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3.5">
                <div className="min-w-0 flex-1 basis-60">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={"/tasks/" + t.id} className="t-body-m text-ink hover:underline">{t.title}</Link>
                    <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-2">{t.priority ?? "P3"}</span>
                  </div>
                  <p className={"t-small " + (late ? "text-danger" : "text-ink-3")}>
                    {t.state === "done"
                      ? `Done by ${nameOf(t.doneBy ?? t.assigneeId)} · ${dayShort(t.doneAt ?? now)}, ${clockOf(t.doneAt ?? now)}${t.outcome ? " · " + t.outcome : ""}`
                      : `${nameOf(t.assigneeId)} · due ${dueLabel(t.dueAt)}${late ? " · overdue" : ""}${t.createdBy ? " · assigned by " + nameOf(t.createdBy) : ""}`}
                  </p>
                </div>
                {t.state === "open" && (tab === "reassign" || tab === "overdue" || tab === "recent") && (
                  <form action={reassignTaskAction} className="flex items-center gap-2">
                    <input type="hidden" name="taskId" value={t.id} />
                    <input type="hidden" name="back" value={back} />
                    <select name="assigneeId" defaultValue={t.assigneeId} aria-label="Reassign to" className={panelInput + " !w-[170px]"}>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <button type="submit" className={rowView}><Icon name="refresh" size={14} />Reassign</button>
                  </form>
                )}
                {t.state === "open" && (tab === "deadline" || tab === "overdue") && (
                  <form action={setTaskDeadlineAction} className="flex items-center gap-2">
                    <input type="hidden" name="taskId" value={t.id} />
                    <input type="hidden" name="back" value={back} />
                    <input type="datetime-local" name="dueAt" required defaultValue={localInput(t.dueAt)} aria-label="New deadline" className={panelInput + " !w-[200px]"} />
                    <button type="submit" className={rowOk}><Icon name="check" size={14} />Save</button>
                  </form>
                )}
              </div>
            );
          }}
        />
      )}
    </div>
  );
}

/** One email or WhatsApp message: who, what, by when, and what she can do with it right here. */
export function MailLine({ m }: { m: MailRow }) {
  const wa = m.source === "WhatsApp";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-1 last:pb-1">
      <span className={"grid size-10 shrink-0 place-items-center rounded-full " + (wa ? "bg-bg-brand text-success" : "bg-info-soft text-info")} title={m.source}>
        <Icon name={wa ? "chat" : "mail"} size={18} />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="t-body-m truncate text-ink" title={m.query}>{m.query}</p>
        <p className="t-small truncate text-ink-3">
          {m.from} · to {m.assignedTo} · came in {dayShort(m.receivedAt)}, {clockOf(m.receivedAt)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={badge + " " + MAIL_TONE[m.tone]}>{m.tone === "green" ? "Done today" : MAIL_WORD[m.tone] + " · " + m.action}</span>
        {m.tone !== "green" && (
          <span className={"text-[12px] " + (m.tone === "red" ? "text-danger" : "text-ink-3")}>
            Answer by {dayShort(m.deadline)}, {clockOf(m.deadline)}
          </span>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href={m.threadHref} className={rowView}><Icon name="eye" size={14} />Open</Link>
        {m.tone !== "green" && (
          <form action={markMailDone}>
            <input type="hidden" name="inboundId" value={m.id} />
            <input type="hidden" name="back" value={BACK} />
            <button type="submit" className={rowOk}><Icon name="check" size={14} />Dealt with</button>
          </form>
        )}
      </div>
    </div>
  );
}

/** A follow-up task: open it, or close it here with the one line of what happened (the owner's rule). */
export function TaskLine({ id, title, meta, red }: { id: string; title: string; meta: string; red: boolean }) {
  return (
    <div className="flex flex-col gap-2 py-2.5">
      <div className="t-small flex flex-col gap-0.5">
        <Link href={"/tasks/" + id} className="font-medium text-ink hover:underline">{title}</Link>
        <span className={red ? "text-danger" : "text-ink-3"}>{meta}</span>
      </div>
      <details className="group/done">
        <summary className="w-fit cursor-pointer text-[12px] list-none font-medium text-brand hover:underline group-open/done:hidden">Mark done</summary>
        <form action={finishTask} className="flex gap-2">
          <input type="hidden" name="taskId" value={id} />
          <input type="hidden" name="back" value={BACK} />
          <input name="outcome" required placeholder="What happened?" className={panelInput + " flex-1"} />
          <button type="submit" className={rowOk}><Icon name="check" size={14} />Done</button>
        </form>
      </details>
    </div>
  );
}

export function Item({ href, left, right, red }: { href: string; left: string; right: string; red?: boolean }) {
  return (
    <Link href={href} className="t-small flex items-center justify-between gap-3 py-2.5 hover:underline">
      <span className="min-w-0 truncate text-ink">{left}</span>
      <span className={"shrink-0 " + (red ? "text-danger" : "text-ink-3")}>{right}</span>
    </Link>
  );
}

export function Legend({ tone, word }: { tone: MailTone; word: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={"size-2 rounded-full " + (tone === "red" ? "bg-danger" : tone === "amber" ? "bg-warn" : "bg-brand")} />
      <b className={"font-medium " + (tone === "red" ? "text-danger" : tone === "amber" ? "text-warn" : "text-brand")}>{MAIL_WORD[tone]}</b> {word}
    </span>
  );
}

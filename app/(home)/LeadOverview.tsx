import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import { reviewDayPlanAction } from "@/app/actions/dailyPlans";
import { decideWithdrawalApprovalAction } from "@/app/actions/interviews";
import { createTaskAction, decideDeadlineExtensionAction, decideTaskApprovalAction } from "@/app/actions/tasks";
import type { OpsClient, OpsMember, OpsPosition } from "@/data/types";
import { PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import type { ApprovalAct, ApprovalRow, FollowRow, MailRow, MailTone, Performance } from "@/lib/leadOverview";
import { clockOf, dayShort, dueLabel, type LeadView } from "@/lib/myWorkView";
import type { ScheduleItem, ScheduleSummary } from "@/lib/scheduleSummary";
import { PLACEMENTS } from "@/lib/taskPlacement";

type IconName = Parameters<typeof Icon>[0]["name"];

const BACK = "/";
const input = "h-7 w-full rounded-[10px] border border-rule bg-surface px-2.5 text-[12.5px] text-ink outline-none focus:border-ink-3";
const btn = "inline-flex h-7 items-center gap-1.5 rounded-full border border-rule bg-surface px-3 text-[12px] font-medium text-ink hover:bg-sunk";
const PLAN_BADGE: Record<string, string> = {
  draft: "bg-sunk text-ink-2",
  submitted: "bg-warn-soft text-warn",
  approved: "bg-bg-brand text-brand",
  revision_required: "bg-danger-soft text-danger",
};
const MAIL_TONE: Record<MailTone, string> = { red: "bg-danger-soft text-danger", amber: "bg-warn-soft text-warn", green: "bg-bg-brand text-brand" };
const MAIL_WORD: Record<MailTone, string> = { red: "RED ALERT", amber: "AMBER", green: "GREEN" };
const ACT_ICON: Record<ApprovalAct, IconName> = { plan: "calendar", rejection: "mail", removal: "user", task: "file", extension: "clock" };

/**
 * The Lead's Overview tab (21 Dec, the Ops lead's M2 mockup): everything at one glance, in her grid -
 * six number cards; Team Day Plans beside Task Assignment; Pending Approvals beside Email & WhatsApp; then
 * Follow-ups, Calendar and Team Performance side by side. Our colours, one tint per card so they read apart.
 * Long lists scroll inside their own box, so the page itself fits one screen. Numbers come from lib/leadOverview.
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
}) {
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Unknown";
  const opsMembers = members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const followTotal = follow.filter((r) => r.key !== "internal" && r.key !== "deadlines").reduce((n, r) => n + r.tasks.length, 0);
  const alerts = mail.filter((m) => m.tone !== "green");
  const shownMail = mail.filter((m) => (m.source === "Outlook" ? sources.outlook : sources.whatsapp));
  const firstSubmitted = view.teamPlans.find((r) => r.plan?.state === "submitted") ?? view.teamPlans[0];
  const pad = (n: number) => String(n).padStart(2, "0");
  const short = (at: number) => dayShort(at).replace(/^\w+ /, "") + ", " + clockOf(at);

  const cards: { label: string; line: string; n: number; icon: IconName; tint: string; ink: string; href: string }[] = [
    { label: "Plans Pending Approval", line: "Team day plans awaiting approval", n: view.counts.plansAwaitingApproval, icon: "calendar", tint: "bg-brand-tint", ink: "text-brand", href: "#plans" },
    { label: "Pending Tasks", line: "Tasks that are incomplete or overdue", n: view.counts.teamOverdueTasks, icon: "list", tint: "bg-sunk", ink: "text-ink", href: "/?view=team" },
    { label: "Pending Follow-ups", line: "Candidate, client and internal follow-ups due", n: followTotal, icon: "clients", tint: "bg-warn-soft", ink: "text-warn", href: "#followups" },
    { label: "Upcoming Interviews", line: "Interviews scheduled for the day", n: schedule.todayInterviews, icon: "calendar", tint: "bg-meet-soft", ink: "text-meet", href: "#calendar" },
    { label: "Unresolved Alerts", line: "Outstanding email, WhatsApp or task-related alerts", n: alerts.length, icon: "alert", tint: "bg-danger-soft", ink: "text-danger", href: "#mail" },
    { label: "Pending Approvals", line: "Items requiring Lead's decision or approval", n: approvals.length, icon: "shield", tint: "bg-violet-soft", ink: "text-violet", href: "#approvals" },
  ];

  return (
    <div className="flex flex-col gap-3 xl:grid xl:h-[calc(100dvh-360px)] xl:min-h-[660px] xl:grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]">
      {/* Row 1: the six number cards, one tint each. */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className={"flex flex-col gap-0.5 rounded-[16px] px-3.5 py-2.5 ring-1 ring-card-line transition hover:brightness-[0.98] " + c.tint}>
            <span className="flex items-center gap-2.5">
              <Icon name={c.icon} size={20} className={c.ink} />
              <span className={"text-[26px] font-semibold leading-none " + c.ink}>{pad(c.n)}</span>
            </span>
            <span className="text-[13.5px] font-semibold text-ink">{c.label}</span>
            <span className="truncate text-[11px] text-ink-2" title={c.line}>{c.line}</span>
          </a>
        ))}
      </div>

      {/* Row 2: Team Day Plans | Task Assignment & Management. */}
      <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]">
        <Box id="plans" icon="clients" title="Team Day Plans" href="/?view=plans">
          {/* Pick a person, then act: View, Edit, Add tasks and Request revisions open their plan; Approve saves. */}
          <form method="get" action="/" className="flex min-h-0 flex-1 flex-col gap-2.5">
            <input type="hidden" name="panel" value="review-plan" />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="back" value={BACK} />
            <div className="min-h-0 flex-1 overflow-y-auto rounded-[12px] ring-1 ring-rule">
              <table className="w-full text-left text-[12.5px]">
                <thead className="sticky top-0 bg-sunk text-[11.5px] font-semibold text-ink-2">
                  <tr>
                    <th className="py-2 pl-3 pr-2">Team Member</th>
                    <th className="px-2 py-2 text-center">Planned Tasks</th>
                    <th className="px-2 py-2 text-center">Additional Tasks</th>
                    <th className="py-2 pl-2 pr-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {view.teamPlans.map((row) => {
                    const st = row.plan?.state ?? "draft";
                    return (
                      <tr key={row.member.id} className="border-t border-rule hover:bg-sunk/60">
                        <td className="py-1.5 pl-3 pr-2">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="radio" name="on" value={row.member.id} defaultChecked={row === firstSubmitted} className="size-3.5 accent-ink" />
                            {row.member.name}
                          </label>
                        </td>
                        <td className="px-2 py-1.5 text-center">{row.plan ? row.plannedCount : "–"}</td>
                        <td className="px-2 py-1.5 text-center">{row.plan ? row.addedCount : "–"}</td>
                        <td className="py-1.5 pl-2 pr-3">
                          <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + PLAN_BADGE[st]}>{row.plan ? PLAN_STATE_LABEL[st] : "No plan yet"}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="submit" className={btn}><Icon name="eye" size={14} />View</button>
              <button type="submit" className={btn}><Icon name="pen" size={14} />Edit</button>
              <button type="submit" className={btn}><Icon name="plus" size={14} />Add tasks or instructions</button>
              <button type="submit" formAction={reviewDayPlanAction} name="decision" value="approved" className="inline-flex h-7 items-center gap-1.5 rounded-full border border-brand/30 bg-bg-brand px-3 text-[12px] font-medium text-brand hover:brightness-95">
                <Icon name="check" size={14} />Approve
              </button>
              <button type="submit" className={btn}><Icon name="refresh" size={14} />Request revisions</button>
            </div>
          </form>
        </Box>

        <Box id="assign" icon="plus" title="Task Assignment & Management" href="/?view=team">
          <form action={createTaskAction} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            <input type="hidden" name="back" value={BACK} />
            <div className="grid gap-x-3 gap-y-1 md:grid-cols-4">
              <Field label="Task description" req wide>
                <input name="title" required minLength={2} placeholder="Enter task description" className={input} />
              </Field>
              <Field label="Assigned team member" req>
                <select name="assigneeId" required defaultValue="" className={input}>
                  <option value="" disabled>Select team member</option>
                  {opsMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Related position / client">
                <select name="subject" defaultValue="" className={input}>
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
                <select name="priority" required defaultValue="" className={input}>
                  <option value="" disabled>Select</option>
                  <option value="P1">P1 · Urgent</option>
                  <option value="P2">P2 · High</option>
                  <option value="P3">P3 · Normal</option>
                  <option value="P4">P4 · Low</option>
                  <option value="P5">P5 · Later</option>
                </select>
              </Field>
              <Field label="Due date and time" req>
                <input type="datetime-local" name="dueAt" required className={input} />
              </Field>
              <Field label="Task status" req>
                <select name="placement" required defaultValue="today" className={input}>
                  {PLACEMENTS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Instructions / remarks">
                <input name="instructions" placeholder="Add instructions or remarks…" className={input} />
              </Field>
            </div>
            <div className="mt-auto flex flex-wrap gap-1.5">
              <button type="submit" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-brand px-3.5 text-[12px] font-medium text-surface hover:bg-brand-strong">
                <Icon name="plus" size={14} />Assign new task
              </button>
              <Link href="/?view=team" className={btn}><Icon name="refresh" size={14} />Reassign</Link>
              <Link href="/?view=team" className={btn}><Icon name="calendar" size={14} />Update deadline</Link>
              <Link href="/?view=team" className={btn}><Icon name="reports" size={14} />Track completion</Link>
              <Link href="/?view=team" className={btn}><Icon name="alert" size={14} />View overdue ({view.counts.teamOverdueTasks})</Link>
            </div>
          </form>
        </Box>
      </div>

      {/* Row 3: Pending Approvals | Email & WhatsApp Monitoring. */}
      <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(0,7fr)_minmax(0,12fr)]">
        <Box id="approvals" icon="shield" title="Pending Approvals" count={approvals.length} href="/?view=approvals">
          <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
            {approvals.length === 0 ? (
              <p className="text-[12.5px] text-ink-3">Nothing waiting for your decision.</p>
            ) : (
              approvals.map((r) => <ApprovalLine key={r.key} r={r} planHref={planHref} />)
            )}
          </div>
        </Box>

        <Box
          id="mail"
          icon="mail"
          title="Email & WhatsApp Monitoring"
          count={alerts.length}
          href="/mail"
          extra={<span className="hidden shrink-0 rounded-full bg-bg-brand px-2.5 py-0.5 text-[11px] font-medium text-brand md:inline">Outlook &amp; WhatsApp Integration</span>}
        >
          <form method="get" action="/#mail" className="flex items-center gap-3 text-[12px] text-ink-2">
            <span className="font-medium text-ink">Source:</span>
            <label className="flex items-center gap-1.5"><input type="checkbox" name="src" value="outlook" defaultChecked={sources.outlook} className="size-3.5 accent-brand" />Outlook</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" name="src" value="whatsapp" defaultChecked={sources.whatsapp} className="size-3.5 accent-brand" />WhatsApp</label>
            <button type="submit" className="text-[11.5px] font-medium text-brand hover:underline">Apply</button>
            <span className="ml-auto hidden items-center gap-2.5 text-[10.5px] text-ink-2 lg:flex">
              <Legend tone="red" word="Overdue / Unresolved" />
              <Legend tone="amber" word="Pending" />
              <Legend tone="green" word="Completed" />
            </span>
          </form>
          <div className="min-h-0 flex-1 overflow-auto rounded-[12px] ring-1 ring-rule">
            {shownMail.length === 0 ? (
              <p className="p-3 text-[12.5px] text-ink-3">No email or WhatsApp message waits for an answer.</p>
            ) : (
              <table className="w-full table-fixed text-left text-[11.5px]">
                <colgroup>
                  {[7, 11, 15, 21, 14, 12, 11, 9].map((w, i) => (
                    <col key={i} style={{ width: w + "%" }} />
                  ))}
                </colgroup>
                <thead className="sticky top-0 bg-sunk text-[11px] font-semibold text-ink-2">
                  <tr>
                    {["Source", "Received", "From", "Query", "Assigned to", "Required action", "Deadline", "Status"].map((h) => (
                      <th key={h} className="truncate px-2 py-1.5 first:pl-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="[&_td]:overflow-hidden [&_td]:text-ellipsis [&_td]:whitespace-nowrap [&_td]:py-1">
                  {shownMail.map((m) => (
                    <tr key={m.id} className="border-t border-rule">
                      <td className="py-1.5 pl-3 pr-2" title={m.source}><Icon name={m.source === "WhatsApp" ? "chat" : "mail"} size={15} className={m.source === "WhatsApp" ? "text-success" : "text-info"} /></td>
                      <td className="whitespace-nowrap px-2 py-1.5">{short(m.receivedAt)}</td>
                      <td className="max-w-[140px] truncate px-2 py-1.5" title={m.from}>{m.from}</td>
                      <td className="max-w-[200px] px-2 py-1.5">
                        {/* One line per message, so more of them show; the query itself opens the original. */}
                        <Link href={m.threadHref} className="block truncate font-medium text-ink hover:text-info hover:underline" title={"View original " + (m.source === "WhatsApp" ? "message" : "email") + ": " + m.query}>
                          {m.query}
                        </Link>
                      </td>
                      <td className="px-2 py-1.5">{m.assignedTo}</td>
                      <td className="px-2 py-1.5">{m.action}</td>
                      <td className={"whitespace-nowrap px-2 py-1.5 " + (m.tone === "red" ? "text-danger" : "")}>{short(m.deadline)}</td>
                      <td className="px-2 py-1.5"><span className={"whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold " + MAIL_TONE[m.tone]}>{MAIL_WORD[m.tone]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Box>
      </div>

      {/* Row 4: Follow-ups | Calendar | Team Performance. A count opens its list over the page, so nothing moves. */}
      <div className="grid gap-3 md:grid-cols-3">
        <Box id="followups" icon="bell" title="Follow-ups & Reminders" count={followTotal} href="/?view=team" open>
          <div>
            {follow.map((r) => (
              <Row key={r.key} icon={FOLLOW_ICON[r.key]} label={r.label} n={r.tasks.length} red={r.key === "deadlines" && r.tasks.length > 0}>
                {r.tasks.slice(0, 25).map((t) => (
                  <Item key={t.id} href={"/tasks/" + t.id} left={t.title} right={nameOf(t.assigneeId) + " · " + dueLabel(t.dueAt)} red={r.key === "deadlines"} />
                ))}
              </Row>
            ))}
          </div>
        </Box>

        <Box id="calendar" icon="calendar" title="Calendar & Upcoming Schedule" count={schedule.todayInterviews + schedule.upcomingInterviews} href="/calendar" open>
          <div>
            <Sched icon="calendar" label="Today's interviews" items={schedule.lists.today} />
            <Sched icon="calendar" label="Upcoming interviews" items={schedule.lists.upcoming} />
            <Sched icon="clients" label="Client meetings" items={schedule.lists.client} />
            <Sched icon="clients" label="Internal meetings" items={schedule.lists.internal} />
            <Sched icon="flag" label="Important deadlines" items={schedule.lists.deadlines} />
            <Row icon="alert" label="Schedule conflicts" n={schedule.conflicts} red={schedule.conflicts > 0}>
              <Item href="/calendar" left="A candidate is booked twice at one time - open the calendar" right="" />
            </Row>
            <Sched icon="check" label="Pending interview confirmations" items={schedule.lists.confirmations} />
          </div>
        </Box>

        <Box id="performance" icon="reports" title="Team Performance & Task Tracking" href="/?view=plans" open>
          <div>
            {PERF.map(([key, label, icon]) => (
              <Row key={key} icon={icon} label={label} value={measure(perf.team, key)} red={(key === "overdue" || key === "queries") && perf.team[key] > 0}>
                {perf.people.map(({ member, p }) => (
                  <Item key={member.id} href="/?view=plans" left={member.name} right={measure(p, key)} />
                ))}
              </Row>
            ))}
          </div>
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

function Box({ id, icon, title, count, href, extra, open, children }: { id: string; icon: IconName; title: string; count?: number; href: string; extra?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={"flex min-h-0 scroll-mt-24 flex-col gap-2 rounded-[18px] bg-surface px-4 py-3 shadow-card " + (open ? "" : "overflow-hidden")}>
      <div className="flex items-center gap-2.5">
        <Icon name={icon} size={18} className="text-brand" />
        <h2 className="truncate text-[15px] font-semibold text-ink">{title}</h2>
        {extra}
        <span className="flex-1" />
        {count !== undefined && <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] font-medium text-ink">{count}</span>}
        <Link href={href} className="text-[12px] font-medium text-brand hover:underline">View</Link>
      </div>
      {children}
    </section>
  );
}

function Field({ label, req, wide, children }: { label: string; req?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <label className={"flex flex-col gap-0.5 " + (wide ? "md:col-span-2" : "")}>
      <span className="text-[11px] font-medium text-ink-2">
        {label}
        {req && <span className="text-danger"> *</span>}
      </span>
      {children}
    </label>
  );
}

function ApprovalLine({ r, planHref }: { r: ApprovalRow; planHref: (id: string) => string }) {
  const ok = "inline-flex h-6 items-center gap-1 rounded-full bg-bg-brand px-2.5 text-[11px] font-medium text-brand hover:brightness-95";
  const no = "inline-flex h-6 items-center gap-1 rounded-full bg-danger-soft px-2.5 text-[11px] font-medium text-danger hover:brightness-95";
  const view = "inline-flex h-6 items-center gap-1 rounded-full border border-rule px-2.5 text-[11px] font-medium text-ink hover:bg-sunk";
  return (
    <div className="flex items-center gap-2.5 border-b border-rule py-1.5 last:border-0">
      <Icon name={ACT_ICON[r.act]} size={16} className="text-brand" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] text-ink" title={r.title}>{r.title}</p>
        <p className="truncate text-[11px] text-ink-3" title={r.sub}>{r.kind} · {r.sub}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Link href={r.href} scroll={false} className={view}><Icon name="eye" size={12} />View</Link>
        {r.act === "plan" && r.memberId && (
          <>
            <Post action={reviewDayPlanAction} fields={{ memberId: r.memberId, decision: "approved" }} cls={ok} icon="check" label="Approve" />
            {/* Sending a plan back needs the reason: its drawer asks for it. */}
            <Link href={planHref(r.memberId)} scroll={false} className={no}><Icon name="x" size={12} />Reject</Link>
          </>
        )}
        {r.act === "task" && r.taskId && (
          <>
            <Post action={decideTaskApprovalAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={ok} icon="check" label="Approve" />
            {/* Returning a task needs a comment: the Approvals tab has the box. */}
            <Link href="/?view=approvals" className={no}><Icon name="x" size={12} />Reject</Link>
          </>
        )}
        {r.act === "extension" && r.taskId && (
          <>
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={ok} icon="check" label="Approve" />
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "rejected" }} cls={no} icon="x" label="Reject" />
          </>
        )}
        {r.act === "removal" && r.approvalId && r.interviewId && (
          <>
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "approved" }} cls={ok} icon="check" label="Approve" />
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "rejected" }} cls={no} icon="x" label="Reject" />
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
      <button type="submit" className={cls}><Icon name={icon} size={12} />{label}</button>
    </form>
  );
}

/** A line with its count pill; the count opens the list over the page (a details), so the grid never moves. */
function Row({ icon, label, n, value, red, children }: { icon: IconName; label: string; n?: number; value?: string; red?: boolean; children: ReactNode }) {
  const pill = (
    <span className={"min-w-[42px] rounded-full px-2.5 py-px text-center text-[11.5px] font-semibold " + (red ? "bg-danger-soft text-danger" : "bg-bg-brand text-brand")}>
      {value ?? String(n ?? 0).padStart(2, "0")}
    </span>
  );
  const line = (
    <>
      <Icon name={icon} size={16} className="text-ink-2" />
      <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{label}</span>
      {pill}
    </>
  );
  if (n === 0) return <div className="flex items-center gap-2.5 border-b border-rule py-[2px] last:border-0">{line}</div>;
  return (
    <details className="group relative border-b border-rule last:border-0">
      <summary className="-mx-1.5 flex cursor-pointer list-none items-center gap-2.5 rounded-[8px] px-1.5 py-[2px] hover:bg-sunk">{line}</summary>
      <div className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-[300px] overflow-y-auto rounded-[14px] bg-surface px-3 py-1.5 shadow-card">{children}</div>
    </details>
  );
}

function Sched({ icon, label, items }: { icon: IconName; label: string; items: ScheduleItem[] }) {
  return (
    <Row icon={icon} label={label} n={items.length}>
      {items.slice(0, 25).map((i, k) => (
        <Item key={k} href={i.href} left={i.label} right={dayShort(i.at) + ", " + clockOf(i.at)} />
      ))}
    </Row>
  );
}

function Item({ href, left, right, red }: { href: string; left: string; right: string; red?: boolean }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 border-b border-rule py-1.5 text-[12px] last:border-0 hover:underline">
      <span className="truncate text-ink">{left}</span>
      <span className={"shrink-0 " + (red ? "text-danger" : "text-ink-3")}>{right}</span>
    </Link>
  );
}

function Legend({ tone, word }: { tone: MailTone; word: string }) {
  return (
    <span className="flex items-center gap-1">
      <span aria-hidden="true" className={"size-1.5 rounded-full " + (tone === "red" ? "bg-danger" : tone === "amber" ? "bg-warn" : "bg-brand")} />
      <b className={tone === "red" ? "text-danger" : tone === "amber" ? "text-warn" : "text-brand"}>{MAIL_WORD[tone]}</b> {word}
    </span>
  );
}

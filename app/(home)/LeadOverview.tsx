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
import { personColorFor } from "@/lib/personColors";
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
const PLAN_DOT: Record<string, string> = {
  draft: "bg-ink-3",
  submitted: "bg-warn",
  approved: "bg-success",
  revision_required: "bg-danger",
};
const AVATAR_TONES = [
  "bg-info-soft text-info",
  "bg-bg-brand text-brand",
  "bg-violet-soft text-violet",
  "bg-warn-soft text-warn",
  "bg-followup-soft text-followup",
] as const;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";
const compactBtn = "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium leading-4 transition-colors";
const compactView = compactBtn + " bg-sunk text-ink hover:bg-rule";
const compactOk = compactBtn + " bg-bg-brand text-brand hover:brightness-95";
const compactNo = compactBtn + " bg-danger-soft text-danger hover:brightness-95";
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
  const pendingPlanCount = view.teamPlans.filter((r) => r.plan?.state === "submitted").length;
  const revisionPlanCount = view.teamPlans.filter((r) => r.plan?.state === "revision_required").length;
  const planRecency = (row: (typeof view.teamPlans)[number]) =>
    row.plan ? Math.max(row.plan.submittedAt ?? 0, row.plan.updatedAt ?? 0, row.plan.createdAt ?? 0) : -1;
  const sortedTeamPlans = [...view.teamPlans].sort(
    (a, b) => planRecency(b) - planRecency(a) || a.member.name.localeCompare(b.member.name),
  );
  const visibleTeamPlans = sortedTeamPlans.slice(0, 3);
  const hiddenTeamPlans = Math.max(0, sortedTeamPlans.length - visibleTeamPlans.length);
  const pad = (n: number) => String(n).padStart(2, "0");

  const cards: { label: string; line: string; n: number; icon: IconName; tint: string; ink: string; href: string }[] = [
    { label: "Plans Pending Approval", line: "Team day plans awaiting approval", n: view.counts.plansAwaitingApproval, icon: "calendar", tint: "bg-followup-soft", ink: "text-followup", href: "#plans" },
    { label: "Pending Tasks", line: "Incomplete · overdue tracked", n: view.counts.teamOpenTasks, icon: "list", tint: "bg-sunk", ink: "text-ink", href: "/?view=team" },
    { label: "Pending Follow-ups", line: "Candidate, client & internal due", n: followTotal, icon: "clients", tint: "bg-warn-soft", ink: "text-warn", href: "#followups" },
    { label: "Upcoming Interviews", line: "Interviews scheduled for the day", n: schedule.todayInterviews, icon: "calendar", tint: "bg-info-soft", ink: "text-info", href: "#calendar" },
    { label: "Unresolved Alerts", line: "Mail, WA upload & task alerts", n: alerts.length, icon: "alert", tint: "bg-danger-soft", ink: "text-danger", href: "#mail" },
    { label: "Pending Approvals", line: "Items requiring Lead's decision", n: approvals.length, icon: "shield", tint: "bg-violet-soft", ink: "text-violet", href: "#approvals" },
  ];

  return (
    <div className="flex flex-col gap-[24px]">
      {/* 6-Color Architectural Metric Dock (Figma LEAD 01) */}
      <div className="grid grid-cols-2 divide-y divide-card-line rounded-[20px] border border-card-line bg-surface shadow-card sm:grid-cols-3 sm:divide-x pg-xl:grid-cols-6 pg-xl:divide-y-0">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className="flex flex-col gap-[6px] px-[18px] py-[18px] transition-colors first:rounded-tl-[20px] last:rounded-br-[20px] hover:bg-sunk/60">
            <span className="flex items-center gap-3">
              <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] " + c.tint}>
                <Icon name={c.icon} size={16} className={c.ink} />
              </span>
              <span className={"text-[30px] font-light leading-[34px] tabular-nums " + c.ink}>{pad(c.n)}</span>
              {c.label === "Pending Tasks" && view.counts.teamOverdueTasks > 0 && (
                <span className="ml-auto rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger">
                  {pad(view.counts.teamOverdueTasks)} Overdue
                </span>
              )}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-medium leading-[18px] text-ink">{c.label}</span>
              <span className="text-[11px] font-normal leading-[15px] text-ink-2">{c.line}</span>
            </span>
          </a>
        ))}
      </div>

      {/* Team Day Plans — 3-column member cards matching Figma LEAD 01 (14:1551) */}
      <section id="plans" className="flex scroll-mt-24 flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[18px] font-medium leading-[26px] text-ink">Team Day Plans</h2>
          <span className="t-small text-ink-3">Colombo date {date} · Individual member plans</span>
          {pendingPlanCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1 text-[11.5px] font-medium text-warn">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-warn" />
              {pendingPlanCount} Pending Approval
            </span>
          )}
          {revisionPlanCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-[11.5px] font-medium text-danger">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-danger" />
              {revisionPlanCount} Revision Required
            </span>
          )}
          <Link href="/?view=plans" className="ml-auto text-[12.5px] font-medium text-followup hover:underline">
            {hiddenTeamPlans > 0 ? `View all ${sortedTeamPlans.length} Team plans ›` : "View Team plans ›"}
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 pg-xl:grid-cols-3">
          {visibleTeamPlans.map((row, idx) => {
            const st = row.plan?.state ?? "draft";
            const statusLabel = row.plan ? PLAN_STATE_LABEL[st] : "No plan yet";
            const memberTasks = view.teamTasks.filter((t) => t.assigneeId === row.member.id);
            const todays = row.plannedCount + row.addedCount;
            const pendings = memberTasks.filter((t) => t.state === "open").length;
            const overdues = row.overdueCount;
            const completed = row.completedCount;
            const transferred = memberTasks.filter((t) => Boolean(t.carriedFromDate)).length;
            const cancelled = memberTasks.filter((t) => t.state === "dismissed").length;
            const reviewUrl = `/?panel=review-plan&on=${encodeURIComponent(row.member.id)}&date=${encodeURIComponent(date)}`;
            const editUrl = `/?panel=edit-plan&on=${encodeURIComponent(row.member.id)}&date=${encodeURIComponent(date)}`;

            return (
              <article
                key={row.member.id}
                className="flex flex-col justify-between gap-3.5 rounded-[20px] border border-card-line bg-surface p-5 shadow-card"
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={"flex size-[34px] shrink-0 items-center justify-center rounded-full text-[12px] font-medium " + personColorFor(row.member.name, row.member.color).badge}
                  >
                    {initials(row.member.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{row.member.name}</span>
                  <span className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium " + PLAN_BADGE[st]}>
                    <span aria-hidden="true" className={"size-1.5 rounded-full " + PLAN_DOT[st]} />
                    {statusLabel}
                  </span>
                </div>

                <div className="grid grid-cols-6 gap-1 rounded-[12px] bg-sunk px-2 py-2.5 text-center">
                  {(
                    [
                      ["Today's", todays, "text-ink"],
                      ["Pendings", pendings, pendings > 0 ? "text-warn" : "text-ink-3"],
                      ["Overdues", overdues, overdues > 0 ? "text-danger" : "text-ink-3"],
                      ["Completed", completed, completed > 0 ? "text-success" : "text-ink-3"],
                      ["Transferred", transferred, transferred > 0 ? "text-violet" : "text-ink-3"],
                      ["Cancelled", cancelled, "text-ink-3"],
                    ] as const
                  ).map(([lbl, val, cls]) => (
                    <div key={lbl} className="flex flex-col items-center">
                      <span className={"text-[15px] font-medium leading-[21px] tabular-nums " + cls}>{pad(val)}</span>
                      <span className="truncate text-[10px] leading-[14px] text-ink-3">{lbl}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
                    <Link href={reviewUrl} scroll={false} className="hover:text-brand hover:underline">View</Link>
                    <span className="text-ink-3">·</span>
                    <Link href={editUrl} scroll={false} className="hover:text-brand hover:underline">Edit</Link>
                    <span className="text-ink-3">·</span>
                    <Link href={reviewUrl} scroll={false} className="text-followup hover:underline">+ Add tasks</Link>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    {st === "submitted" && (
                      <>
                        <Link
                          href={reviewUrl}
                          scroll={false}
                          className="inline-flex items-center rounded-full bg-warn-soft px-2.5 py-1 text-[11.5px] font-medium text-warn hover:brightness-95"
                        >
                          Revision
                        </Link>
                        <form action={reviewDayPlanAction}>
                          <input type="hidden" name="on" value={row.member.id} />
                          <input type="hidden" name="memberId" value={row.member.id} />
                          <input type="hidden" name="date" value={date} />
                          <input type="hidden" name="decision" value="approved" />
                          <input type="hidden" name="back" value={BACK} />
                          <button
                            type="submit"
                            className="inline-flex cursor-pointer items-center rounded-full bg-brand px-3 py-1 text-[11.5px] font-medium text-white hover:bg-brand-strong"
                          >
                            Approve
                          </button>
                        </form>
                      </>
                    )}
                    {st === "approved" && (
                      <span className="inline-flex items-center rounded-full bg-bg-brand px-2.5 py-1 text-[11.5px] font-medium text-success">
                        Approved
                      </span>
                    )}
                    {st === "revision_required" && (
                      <Link
                        href={reviewUrl}
                        scroll={false}
                        className="inline-flex items-center rounded-full bg-danger-soft px-2.5 py-1 text-[11.5px] font-medium text-danger hover:brightness-95"
                      >
                        Request revisions
                      </Link>
                    )}
                    {st === "draft" && (
                      <Link
                        href={editUrl}
                        scroll={false}
                        className="inline-flex items-center rounded-full bg-info-soft px-2.5 py-1 text-[11.5px] font-medium text-info hover:brightness-95"
                      >
                        Add plan
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {hiddenTeamPlans > 0 && (
          <div className="flex justify-end">
            <Link
              href="/?view=plans"
              className="inline-flex items-center gap-1.5 rounded-full bg-sunk px-4 py-1.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-rule hover:text-ink"
            >
              +{hiddenTeamPlans} more team {hiddenTeamPlans === 1 ? "member" : "members"} · View Team plans ›
            </Link>
          </div>
        )}
      </section>

      <div className="grid items-stretch gap-[20px] pg-xl:grid-cols-[minmax(0,620fr)_minmax(0,798fr)]">
        <Box id="approvals" icon="shield" tone="violet" title="Pending Approvals" sub="Decide short items here; View opens full details." count={approvals.length} href="/?view=approvals" linkLabel="View ›">
          {approvals.length === 0 ? (
            <p className="t-small text-ink-3">Nothing waiting for your decision.</p>
          ) : (
            <More rows={approvals} render={(r) => <ApprovalLine key={r.key} r={r} planHref={planHref} />} />
          )}
          <p className="mt-auto border-t border-rule pt-3 text-right text-[11.5px] text-ink-3">
            Outbound emails stay separate from internal sign-offs
          </p>
        </Box>
        <Box id="assign" icon="plus" tone="indigo" title="Task Assignment & Management" sub="Filter by team member or assign work without leaving the page." href="/?view=team" linkLabel="View Team tasks ›">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/?view=team" className="rounded-full bg-brand px-3 py-1 text-[11.5px] font-medium text-white">
              All ({view.counts.teamOpenTasks})
            </Link>
            {opsMembers.map((m) => (
              <Link
                key={m.id}
                href={`/?view=team&member=${encodeURIComponent(m.id)}`}
                className="rounded-full bg-sunk px-3 py-1 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-rule hover:text-ink"
              >
                {m.name.split(" ")[0]}
              </Link>
            ))}
          </div>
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
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className={pillBrand}><Icon name="plus" />Assign new task</button>
              {TASK_TABS.filter((t) => t.key !== "recent").map((t) => (
                <Link key={t.key} href={tasks.tab === t.key ? "/#assign" : "/?tasks=" + t.key + "#assign"} scroll={false} className={tasks.tab === t.key ? pillPrimary : pillSecondary}>
                  <Icon name={TAB_ICON[t.key]} />
                  {t.label}
                  {t.key === "overdue" && ` (${tasks.counts.overdue})`}
                </Link>
              ))}
            </div>
          </form>
          {tasks.tab === "recent" && tasks.note && (
            <p role="status" className="t-small flex items-center gap-2 rounded-[14px] bg-bg-brand px-4 py-2.5 font-medium text-brand">
              <Icon name="check" size={16} />
              {tasks.note}
            </p>
          )}
          {tasks.tab !== "recent" && (
            <TaskList tab={tasks.tab} rows={tasks.rows} counts={tasks.counts} note={tasks.note} nameOf={nameOf} members={opsMembers} />
          )}
        </Box>
      </div>
        <Box
          id="mail"
          icon="mail"
          tone="violet"
          title="Email & WhatsApp Monitoring"
          sub="Outlook & uploaded WhatsApp extractions awaiting action."
          count={alerts.length}
          href="/mail"
          linkLabel="View ›"
          extra={<span className={badge + " hidden bg-sunk text-ink-2 md:inline"}>Upload-only · Inbox / WhatsApp</span>}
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

      {/* Follow-ups | Calendar | Team Performance (Figma LEAD 01 bottom row with per-card & per-row semantic colors). */}
      <div className="grid gap-[20px] pg-xl:grid-cols-3">
        <Box id="followups" icon="bell" tone="amber" title="Follow-ups & Reminders" count={followTotal} countLabel="due" href="/?view=team" linkLabel="View ›">
          <Rows>
            {follow.map((r) => (
              <Row key={r.key} icon={FOLLOW_ICON[r.key]} tone={FOLLOW_TONE[r.key]} label={r.label} n={r.tasks.length} red={r.key === "deadlines" && r.tasks.length > 0}>
                <More
                  rows={r.tasks}
                  render={(t) => <TaskLine key={t.id} id={t.id} title={t.title} meta={nameOf(t.assigneeId) + " · " + dueLabel(t.dueAt)} red={t.dueAt < Date.now()} />}
                />
              </Row>
            ))}
          </Rows>
        </Box>

        <Box id="calendar" icon="calendar" tone="indigo" title="Calendar & Schedule" count={schedule.todayInterviews + schedule.upcomingInterviews} href="/calendar" linkLabel="Calendar">
          <Rows>
            <Sched icon="calendar" tone="indigo" label="Today's interviews" items={schedule.lists.today} />
            <Sched icon="calendar" tone="indigo" label="Upcoming interviews" items={schedule.lists.upcoming} />
            <Sched icon="clients" tone="emerald" label="Client meetings" items={schedule.lists.client} />
            <Sched icon="clients" tone="neutral" label="Internal meetings" items={schedule.lists.internal} />
            <Sched icon="flag" tone="amber" label="Important deadlines" items={schedule.lists.deadlines} />
            <Row icon="alert" tone="rose" label="Schedule conflicts" n={schedule.conflicts} red={schedule.conflicts > 0}>
              <Item href="/calendar" left="A candidate is booked twice at one time - open the calendar" right="" />
            </Row>
            <Sched icon="check" tone="amber" label="Pending interview confirmations" items={schedule.lists.confirmations} />
          </Rows>
        </Box>

        <Box
          id="performance"
          icon="reports"
          tone="emerald"
          title="Team Performance"
          countText={perf.team.planPct !== null ? `${perf.team.planPct}%` : undefined}
          href="/?view=plans"
          linkLabel="View ›"
        >
          <Rows>
            {PERF.map(([key, label, icon]) => (
              <Row key={key} icon={icon} tone={PERF_TONE[key]} label={label} value={measure(perf.team, key)} red={(key === "overdue" || key === "queries") && perf.team[key] > 0}>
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

export type BoxTone = "teal" | "emerald" | "indigo" | "amber" | "rose" | "violet" | "neutral";

export const TONE_STYLE: Record<BoxTone, { tile: string; pill: string; dot: string; text: string }> = {
  teal: { tile: "bg-followup-soft text-followup", pill: "bg-followup-soft text-followup", dot: "bg-followup", text: "text-followup" },
  emerald: { tile: "bg-bg-brand text-success", pill: "bg-bg-brand text-success", dot: "bg-success", text: "text-success" },
  indigo: { tile: "bg-info-soft text-info", pill: "bg-info-soft text-info", dot: "bg-info", text: "text-info" },
  amber: { tile: "bg-warn-soft text-warn", pill: "bg-warn-soft text-warn", dot: "bg-warn", text: "text-warn" },
  rose: { tile: "bg-danger-soft text-danger", pill: "bg-danger-soft text-danger", dot: "bg-danger", text: "text-danger" },
  violet: { tile: "bg-violet-soft text-violet", pill: "bg-violet-soft text-violet", dot: "bg-violet", text: "text-violet" },
  neutral: { tile: "bg-sunk text-ink-2", pill: "bg-sunk text-ink-2", dot: "bg-ink-3", text: "text-ink-2" },
};

const ACT_TONE: Record<ApprovalAct, BoxTone> = {
  plan: "amber",
  rejection: "rose",
  removal: "rose",
  task: "violet",
  extension: "amber",
};

const FOLLOW_TONE: Record<FollowRow["key"], BoxTone> = {
  candidate: "teal",
  client: "indigo",
  feedback: "violet",
  offer: "emerald",
  internal: "amber",
  deadlines: "rose",
};

const PERF_TONE: Record<"completed" | "overdue" | "planPct" | "followUps" | "queries" | "carried", BoxTone> = {
  completed: "teal",
  overdue: "rose",
  planPct: "indigo",
  followUps: "amber",
  queries: "rose",
  carried: "violet",
};

/** The v6 card (20px-28px corners, subtle border, colored 32x32 IconTile, tinted count pill, and action link). */
export function Box({
  id,
  icon,
  tone = "teal",
  title,
  sub,
  count,
  countLabel,
  countText,
  href,
  linkLabel = "View ›",
  extra,
  children,
}: {
  id: string;
  icon: IconName;
  tone?: BoxTone;
  title: string;
  sub?: string;
  count?: number;
  countLabel?: string;
  countText?: string;
  href: string;
  linkLabel?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const st = TONE_STYLE[tone];
  const badgeText = countText ?? (count !== undefined ? (countLabel ? `${count} ${countLabel}` : String(count)) : null);
  return (
    <section id={id} className="flex min-w-0 scroll-mt-24 flex-col gap-[16px] rounded-[22px] border border-card-line bg-surface px-6 py-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className={"flex size-8 shrink-0 items-center justify-center rounded-[10px] " + st.tile}>
          <Icon name={icon} size={16} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[15.5px] font-medium leading-[21px] text-ink">{title}</h2>
            {extra}
          </span>
          {sub && <p className="text-[11.5px] leading-[16px] text-ink-2">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
          {badgeText !== null && (
            <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums " + st.pill}>
              {badgeText}
            </span>
          )}
          <Link href={href} className={"text-[12px] font-medium hover:underline " + (tone === "indigo" ? "text-info" : "text-followup")}>
            {linkLabel}
          </Link>
        </div>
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
  const st = TONE_STYLE[ACT_TONE[r.act]];
  return (
    <div className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
      <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] " + st.tile}>
        <Icon name={ACT_ICON[r.act]} size={15} />
      </span>
      <div className="min-w-0 flex-1 basis-[200px]">
        <p className={"text-[11px] font-medium " + st.text}>{r.kind}</p>
        <p className="truncate text-[13.5px] font-medium leading-[19px] text-ink">{r.title}</p>
        <p className="truncate text-[12px] leading-[17px] text-ink-3">{r.sub}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <Link href={r.href} scroll={false} className={compactView}>
          {r.act === "rejection" ? "View draft" : "View"}
        </Link>
        {r.act === "plan" && r.memberId && (
          <>
            <Post action={reviewDayPlanAction} fields={{ memberId: r.memberId, decision: "approved" }} cls={compactOk} label="Approve" />
            {/* Sending a plan back needs the reason: its drawer asks for it. */}
            <Link href={planHref(r.memberId)} scroll={false} className={compactNo}>Reject</Link>
          </>
        )}
        {r.act === "task" && r.taskId && (
          <>
            <Post action={decideTaskApprovalAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={compactOk} label="Approve" />
            {/* Returning a task needs a comment: the Approvals tab has the box. */}
            <Link href="/?view=approvals" className={compactNo}>Reject</Link>
          </>
        )}
        {r.act === "extension" && r.taskId && (
          <>
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "approved" }} cls={compactOk} label="Approve" />
            <Post action={decideDeadlineExtensionAction} fields={{ taskId: r.taskId, decision: "rejected" }} cls={compactNo} label="Reject" />
          </>
        )}
        {r.act === "removal" && r.approvalId && r.interviewId && (
          <>
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "approved" }} cls={compactOk} label="Approve" />
            <Post action={decideWithdrawalApprovalAction} fields={{ approvalId: r.approvalId, interviewId: r.interviewId, decision: "rejected" }} cls={compactNo} label="Reject" />
          </>
        )}
      </div>
    </div>
  );
}

function Post({ action, fields, cls, icon, label }: { action: (f: FormData) => Promise<void>; fields: Record<string, string>; cls: string; icon?: IconName; label: string }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="back" value={BACK} />
      <button type="submit" className={cls}>{icon && <Icon name={icon} size={14} />}{label}</button>
    </form>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-rule">{children}</div>;
}

/** A line with its colored dot & tinted count pill (Figma OPS 01 / LEAD 01); clicking opens its list in place. */
export function Row({
  icon,
  tone = "teal",
  label,
  n,
  value,
  red,
  children,
}: {
  icon: IconName;
  tone?: BoxTone;
  label: string;
  n?: number;
  value?: string;
  red?: boolean;
  children: ReactNode;
}) {
  const st = TONE_STYLE[red ? "rose" : tone];
  const line = (
    <>
      <span aria-hidden="true" className={"size-[7px] shrink-0 rounded-full " + st.dot} />
      <span className="min-w-0 flex-1 text-[13px] font-normal text-ink">{label}</span>
      <span className={"min-w-[34px] shrink-0 rounded-full px-2.5 py-0.5 text-center text-[11px] font-medium tabular-nums " + st.pill}>
        {value ?? String(n ?? 0).padStart(2, "0")}
      </span>
    </>
  );
  if (n === 0) return <div className="flex items-center gap-2.5 py-2.5 pr-6" data-icon={icon}>{line}</div>;
  return (
    <details className="group/row">
      <summary className="-mx-2 flex cursor-pointer list-none items-center gap-2.5 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-sunk">
        {line}
        <Icon name="chevron-down" size={14} className="text-ink-3 transition-transform group-open/row:rotate-180" />
      </summary>
      <div className="mb-3 flex flex-col divide-y divide-rule rounded-[14px] bg-sunk/70 px-3.5 py-1">{children}</div>
    </details>
  );
}

function Sched({ icon, tone = "indigo", label, items }: { icon: IconName; tone?: BoxTone; label: string; items: ScheduleItem[] }) {
  return (
    <Row icon={icon} tone={tone} label={label} n={items.length}>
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
        <Link href="/#assign" scroll={false} className="t-small font-medium text-brand hover:underline">
          Hide list
        </Link>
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

import Link from "next/link";

import { leadAddTaskToPlanAction, leadEditPlanAction, reviewDayPlanAction } from "@/app/actions/dailyPlans";
import TaskPlacementFields from "@/app/ui/TaskPlacementFields";
import { decideWithdrawalApprovalAction } from "@/app/actions/interviews";
import { createTaskAction, decideDeadlineExtensionAction, decideTaskApprovalAction } from "@/app/actions/tasks";
import Icon from "@/app/Icon";
import { StatStrip } from "@/app/(home)/parts";
import { TaskFiles } from "@/app/(home)/TaskFiles";
import { TaskBoard, TeamChips } from "@/app/(home)/TaskBoard";
import { Avatar, Card, EmptyState, panelInput, pillBrand, pillGhost, pillPrimary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import type { OpsClient, OpsDayPlan, OpsMember, OpsPosition, OpsTask } from "@/data/types";
import type { LeadView } from "@/lib/myWorkView";
import { clockOf, dayShort, dueLabel } from "@/lib/myWorkView";
import { personColorFor } from "@/lib/personColors";
import { STATUS_LABEL, statusOf } from "@/lib/taskPlacement";
import { teamHref, type TeamBoard, type TeamGroup } from "@/lib/teamTasks";

const PLAN_BADGE: Record<OpsDayPlan["state"], string> = {
  draft: "bg-sunk text-ink-2",
  submitted: "bg-warn/15 text-warn",
  approved: "bg-brand/15 text-brand",
  revision_required: "bg-danger/12 text-danger",
};

/** Plan status in the Ops lead's words on the Team plans cards (OPS-02). A draft is not a plan yet. */
const CARD_PLAN_LABEL: Record<OpsDayPlan["state"], string> = {
  draft: "No plan yet",
  submitted: "Pending Approval",
  approved: "Approved",
  revision_required: "Revision Required",
};
const PLAN_TAG_TONE: Record<OpsDayPlan["state"], "info" | "warn" | "brand" | "danger"> = {
  draft: "info",
  submitted: "warn",
  approved: "brand",
  revision_required: "danger",
};
const cardBtn = "t-small rounded-full border border-rule bg-surface px-4 py-2 font-medium text-ink hover:bg-sunk";
const CARD_COUNTS: { key: TeamGroup; label: string }[] = [
  { key: "today", label: "Today's" },
  { key: "pending", label: "Pendings" },
  { key: "overdue", label: "Overdues" },
  { key: "completed", label: "Completed" },
  { key: "transferred", label: "Transferred" },
  { key: "cancelled", label: "Cancelled" },
];

/**
 * Ops Lead supervision workspace (14 Dec, P3):
 * Priorities (decisions first), Team Day Plans, Task Assignment & Tracking, Approval Queue, Team Performance.
 */
export function LeadWorkspace({
  tab,
  date,
  lead,
  view,
  members,
  clients,
  positions,
  panelHref,
  closeHref,
  openPanel,
  onId,
  overview,
  removals,
  rejections,
  team = null,
  tasks = [],
  counts,
}: {
  tab: "overview" | "plans" | "team" | "approvals";
  date: string;
  lead: OpsMember;
  view: LeadView;
  /** The Overview tab's page (LeadOverview), drawn here so its drawers (review a plan) still open. */
  overview: React.ReactNode;
  /** Withdrawal requests the Ops person already sent (18 Dec): fetched before, never shown on the work day. */
  removals: { approvalId: string; interviewId: string; candidate: string; stage: string; where: string; reason: string; by: string }[];
  /** Rejection emails drafted by the team; only a Lead may send them (18 Dec). */
  rejections: { messageId: string; candidate: string; where: string; by: string; createdAt: number }[];
  /** Team tasks (OPS-01): the filtered board, built by teamBoard() in src/lib/teamTasks.ts. */
  team?: TeamBoard | null;
  tasks?: OpsTask[];
  /** Each person's task counts by group, for the Team plans cards (teamCounts, OPS-02). */
  counts?: Map<string, Record<TeamGroup, number>>;
  members: OpsMember[];
  clients: OpsClient[];
  positions: OpsPosition[];
  panelHref: (name: string, id?: string) => string;
  closeHref: string;
  openPanel: string | null;
  onId: string | null;
}) {
  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? "Unknown";
  const opsMembers = members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const editRow = openPanel === "edit-plan" && onId ? view.teamPlans.find((r) => r.member.id === onId) ?? null : null;
  const reviewRow = openPanel === "review-plan" && onId ? view.teamPlans.find((r) => r.member.id === onId) ?? null : null;

  const decisionsTotal =
    view.counts.plansAwaitingApproval + view.counts.taskApprovalsPending + view.counts.extensionRequestsPending + removals.length + rejections.length;

  return (
    <div className="flex flex-col gap-5">
      {tab === "plans" && (
        <StatStrip
          stats={[
            {
              label: "Decisions awaiting me",
              href: "/#decisions",
              value: decisionsTotal,
              caption: `${view.counts.plansAwaitingApproval} plans · ${view.counts.taskApprovalsPending} tasks · ${view.counts.extensionRequestsPending} ext${removals.length ? ` · ${removals.length} removal` + (removals.length > 1 ? "s" : "") : ""}${rejections.length ? ` · ${rejections.length} rejection email` + (rejections.length > 1 ? "s" : "") : ""}`,
              tone: decisionsTotal ? "warn" : "ink",
            },
            {
              label: "Team overdue",
              href: "/?view=team",
              value: view.counts.teamOverdueTasks,
              caption: `${view.counts.teamBlockedTasks} blocked`,
              tone: view.counts.teamOverdueTasks ? "danger" : "ink",
            },
            {
              label: "Plan completion",
              href: "/?view=plans",
              value: view.teamPerformance.planCompletionPct !== null ? view.teamPerformance.planCompletionPct : 0,
              caption:
                view.teamPerformance.plannedTotal > 0
                  ? `${view.teamPerformance.plannedCompleted}/${view.teamPerformance.plannedTotal} planned (%)`
                  : "no approved plans yet",
              tone: "info",
            },
            {
              label: "Completed today",
              href: "/?view=plans",
              value: view.teamPerformance.completedToday,
              caption: `${view.teamPerformance.carriedForwardTotal} carried forward`,
            },
            {
              label: "Drafts to review",
              href: "/?view=approve",
              value: view.counts.draftsPending,
              caption: "to read and send",
              tone: view.counts.draftsPending ? "warn" : "ink",
            },
          ]}
        />
      )}

      {/* The Overview tab is its own page (21 Dec, LeadOverview); the drawers below still serve it. */}
      {tab === "overview" && overview}

      {/* Team Plans Tab: one card per person (Figma LEAD 02) */}
      {tab === "plans" && (
        <div className="grid gap-[18px] pg-lg:grid-cols-2">
          {view.teamPlans.map((row) => {
            const st = row.plan?.state ?? "draft";
            const n = counts?.get(row.member.id);
            const review = (at: string) => panelHref("review-plan", row.member.id) + "#" + at;
            return (
              <article key={row.member.id} className="flex flex-col gap-3.5 rounded-[20px] border border-rule bg-surface p-5 shadow-card">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={row.member.name} color={row.member.color} size="36" />
                    <div className="min-w-0">
                      <p className="t-body-m truncate text-ink">{row.member.name}</p>
                      <p className="t-small truncate text-ink-3">
                        {row.plan ? `Rev ${row.plan.revision} · ${row.plannedCount} planned` : "Draft not submitted yet"}
                      </p>
                    </div>
                  </div>
                  <span className={"shrink-0 rounded-full px-3 py-1 text-[12px] font-medium " + (row.plan && st !== "draft" ? PLAN_BADGE[st] : PLAN_BADGE.draft)}>
                    • {row.plan ? CARD_PLAN_LABEL[st] : "No plan yet"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-[14px] bg-sunk/70 p-2.5 sm:grid-cols-6">
                  {CARD_COUNTS.map((c) => {
                    const v = n?.[c.key] ?? 0;
                    const tone =
                      c.key === "overdue" && v
                        ? "text-danger"
                        : c.key === "pending" && v
                          ? "text-warn"
                          : c.key === "completed" && v
                            ? "text-brand"
                            : "text-ink";
                    return (
                      <Link
                        key={c.key}
                        href={teamHref({ member: row.member.id, status: c.key })}
                        className="flex flex-col items-center gap-0.5 rounded-[10px] px-1.5 py-1.5 text-center transition-colors hover:bg-surface"
                      >
                        <span className={"text-[20px] font-light leading-6 tabular-nums " + tone}>{String(v).padStart(2, "0")}</span>
                        <span className="text-[11px] text-ink-3">{c.label}</span>
                      </Link>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link href={panelHref("review-plan", row.member.id)} scroll={false} className={cardBtn}>
                    View
                  </Link>
                  <Link href={panelHref("edit-plan", row.member.id)} scroll={false} className={cardBtn}>
                    Edit
                  </Link>
                  <Link href={review("plan-add-task")} scroll={false} className="t-small rounded-full bg-info-soft px-3.5 py-2 font-medium text-info hover:brightness-95">
                    + Add tasks or instructions
                  </Link>
                  <div className="ml-auto flex flex-wrap gap-2">
                    {row.plan?.state === "submitted" && (
                      <>
                        <Link href={review("plan-decision")} scroll={false} className="t-small rounded-full bg-danger-soft px-3.5 py-2 font-medium text-danger hover:brightness-95">
                          Request revisions
                        </Link>
                        <form action={reviewDayPlanAction}>
                          <input type="hidden" name="memberId" value={row.member.id} />
                          <input type="hidden" name="date" value={date} />
                          <input type="hidden" name="back" value="/?view=plans" />
                          <button type="submit" name="decision" value="approved" className={pillBrand + " !py-2 !text-[13px] !leading-5"}>
                            Approve
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Team Tasks Tab: a board of cards with a team-member filter (OPS-01, the Ops lead's review 17-18 Dec) */}
      {tab === "team" && team && (
        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <nav className="flex flex-wrap gap-2" aria-label="Team member">
                  {[{ id: null as string | null, name: "All", color: null as string | null, open: team.allOpen }, ...team.members].map((m) => {
                    const on = team.member === m.id;
                    const color = m.id ? personColorFor(m.name, m.color) : null;
                    return (
                      <Link
                        key={m.id ?? "all"}
                        href={teamHref({ ...team, member: m.id })}
                        aria-current={on ? "page" : undefined}
                        className={
                          "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-medium transition-colors " +
                          (on
                            ? (color ? color.solid : "bg-info text-white")
                            : "bg-sunk text-ink-2 hover:bg-info-soft")
                        }
                      >
                        {color && !on && <span aria-hidden="true" className={"size-2 rounded-full " + color.dot} />}
                        {m.name}
                        <span className={on ? "text-white/80" : "text-ink-3"}>{m.open}</span>
                      </Link>
                    );
                  })}
                </nav>
                <form action="/" role="search" className="relative ml-auto w-full max-w-[290px]">
                  <input type="hidden" name="view" value="team" />
                  {team.member && <input type="hidden" name="member" value={team.member} />}
                  {team.status && <input type="hidden" name="status" value={team.status} />}
                  <Icon name="search" size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                  <input
                    type="search"
                    name="q"
                    defaultValue={team.q}
                    placeholder="Search task title, client or position"
                    aria-label="Search task title, client or position"
                    className={panelInput + " !h-9 !w-full !pl-10"}
                  />
                </form>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7" aria-label="Status">
                {team.groups.map((g) => {
                  const on = team.status === g.key;
                  const tone =
                    g.key === "today"
                      ? { dot: "bg-info", tile: "border-info/25 bg-info-soft/60", label: "text-info", count: "text-info" }
                      : g.key === "pending"
                        ? { dot: "bg-warn", tile: "border-card-line bg-surface", label: "text-ink-2", count: "text-warn" }
                        : g.key === "overdue"
                          ? { dot: "bg-danger", tile: "border-card-line bg-surface", label: "text-ink-2", count: "text-danger" }
                          : g.key === "waiting"
                            ? { dot: "bg-violet", tile: "border-card-line bg-surface", label: "text-ink-2", count: "text-violet" }
                            : g.key === "completed"
                              ? { dot: "bg-brand", tile: "border-card-line bg-surface", label: "text-ink-2", count: "text-brand" }
                              : { dot: "bg-ink-3", tile: "border-card-line bg-surface", label: "text-ink-2", count: "text-ink-2" };
                  return (
                    <Link
                      key={g.key}
                      href={teamHref({ ...team, status: on ? null : g.key })}
                      aria-current={on ? "page" : undefined}
                      className={"flex flex-col gap-1 rounded-[14px] border px-3.5 py-5 transition-colors " + tone.tile + (on ? " ring-1 ring-current" : " hover:brightness-[0.98]")}
                    >
                      <span className={"t-small flex items-center gap-1.5 " + tone.label + (on ? " font-medium" : "")}>
                        <span aria-hidden="true" className={"size-1.5 rounded-full " + tone.dot} />
                        {g.label}
                      </span>
                      <span className={"text-[24px] font-light leading-7 tabular-nums " + tone.count}>{String(g.count).padStart(2, "0")}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </Card>
          {team.status === "transferred" || team.status === "cancelled" ? (
            <Card title={team.status === "transferred" ? "Transferred today" : "Cancelled today"}>
              {team.list.length === 0 ? (
                <EmptyState icon="check" title="Nothing here." />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {team.list.map((c) => (
                    <article key={c.key} className="flex flex-col gap-1 rounded-[14px] border border-rule bg-surface p-3.5">
                      <Link scroll={false} href={panelHref("task-detail", c.key)} className="t-body-m hover:text-brand hover:underline">
                        {c.title}
                      </Link>
                      <p className="t-small text-ink-3">{c.sub}</p>
                      <p className="t-small text-ink-3">{c.due}</p>
                      <TeamChips team={c.team} />
                    </article>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <TaskBoard
              board={team.board}
              tasks={tasks}
              member={lead}
              back={teamHref(team)}
              panel={panelHref}
              sub="Drag a card to another column to move it. Click a card to read it, reassign it or change its deadline."
            />
          )}
        </div>
      )}

      {/* Approvals Tab (Figma LEAD 04: physically separated Lead-only rejection banner + 2-column queues) */}
      {tab === "approvals" && (
        <div className="flex flex-col gap-5">
          {rejections.length > 0 && (
            <div className="flex flex-col gap-3 rounded-[20px] border border-danger/25 bg-danger-soft/60 p-5">
              {rejections.map((rej) => (
                <div key={rej.messageId} className="flex flex-wrap items-center justify-between gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-danger">
                    <Icon name="mail" size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-danger">
                      • Outbound Rejection Email · Lead Only
                    </span>
                    <p className="t-body-m mt-1.5 text-ink">
                      {rej.candidate}
                      {rej.where ? ` — ${rej.where}` : ""}
                    </p>
                    <p className="t-small text-ink-2">
                      Physically separated from internal task approvals — review the full email before sending.
                    </p>
                    <p className="t-small mt-1 text-ink-3">
                      Drafted by {memberName(rej.by)} · {dayShort(rej.createdAt)} {clockOf(rej.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={"/messages/" + rej.messageId} className="rounded-full border border-rule bg-surface px-4 py-2 text-[13px] font-medium text-ink hover:bg-sunk">
                      Review Full Draft
                    </Link>
                    <Link href={"/?view=approve&d=" + rej.messageId} className="rounded-full bg-danger px-4 py-2 text-[13px] font-medium text-white hover:brightness-95">
                      Approve &amp; Send
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid items-start gap-[20px] pg-lg:grid-cols-2">
            <Card
              title="Task sign-offs awaiting approval"
              sub="Explicitly gated tasks submitted by Ops team members."
              right={
                <span className="rounded-full bg-violet-soft px-3 py-1 text-[12px] font-medium text-violet">
                  {view.pendingTaskApprovals.length} pending
                </span>
              }
            >
              {view.pendingTaskApprovals.length === 0 ? (
                <p className="t-small text-ink-3">No task sign-offs waiting.</p>
              ) : (
                <div className="flex flex-col divide-y divide-rule">
                  {view.pendingTaskApprovals.map((t) => (
                    <div key={t.id} className="flex flex-col gap-3 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-bg-brand px-2.5 py-0.5 text-[11px] font-medium text-brand">• Gated Task Sign-off</span>
                          <p className="mt-1">
                            <Link href={"/tasks/" + t.id} className="t-body-m text-ink hover:underline">
                              {t.title}
                            </Link>
                          </p>
                          <p className="t-small text-ink-3">
                            {memberName(t.assigneeId)} · Due {dueLabel(t.dueAt)}
                            {t.approvalNote ? ` · Note: ${t.approvalNote}` : ""}
                          </p>
                        </div>
                        <Link href={"/tasks/" + t.id} className="t-small shrink-0 font-medium text-info hover:underline">
                          View task
                        </Link>
                      </div>
                      <form action={decideTaskApprovalAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="taskId" value={t.id} />
                        <input type="hidden" name="back" value="/?view=approvals" />
                        <input name="note" placeholder="Comment (required if returning)" className={panelInput + " min-w-[200px] flex-1"} />
                        <button type="submit" name="decision" value="approved" className={pillBrand + " !py-2 !text-[13px] !leading-5"}>
                          Approve
                        </button>
                        <button type="submit" name="decision" value="revision_required" className="t-small cursor-pointer rounded-full bg-danger-soft px-4 py-2 font-medium text-danger hover:brightness-95">
                          Request changes
                        </button>
                      </form>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Extensions & Candidate Withdrawals"
              sub="Deadline extension requests and interview withdrawal sign-offs."
              right={
                <span className="rounded-full bg-warn-soft px-3 py-1 text-[12px] font-medium text-warn">
                  {view.pendingExtensions.length + removals.length} pending
                </span>
              }
            >
              {view.pendingExtensions.length === 0 && removals.length === 0 ? (
                <p className="t-small text-ink-3">No extensions or candidate withdrawals waiting.</p>
              ) : (
                <div className="flex flex-col divide-y divide-rule">
                  {view.pendingExtensions.map((t) => (
                    <div key={t.id} className="flex flex-col gap-2.5 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-medium text-warn">• Deadline Extension</span>
                          <p className="t-body-m mt-1 text-ink">{t.title}</p>
                          <p className="t-small text-ink-3">
                            {memberName(t.assigneeId)} · Current due {dueLabel(t.dueAt)}
                            {t.extensionRequestedDueAt ? ` → ${dayShort(t.extensionRequestedDueAt)}` : ""}
                            {t.extensionReason ? ` · ${t.extensionReason}` : ""}
                          </p>
                        </div>
                        <Link href={"/tasks/" + t.id} className="t-small shrink-0 font-medium text-info hover:underline">
                          View details
                        </Link>
                      </div>
                      <form action={decideDeadlineExtensionAction} className="flex flex-wrap gap-2">
                        <input type="hidden" name="taskId" value={t.id} />
                        <input type="hidden" name="back" value="/?view=approvals" />
                        <button type="submit" name="decision" value="approved" className={pillBrand + " !py-2 !text-[13px] !leading-5"}>
                          Approve
                        </button>
                        <button type="submit" name="decision" value="rejected" className="t-small cursor-pointer rounded-full bg-danger-soft px-4 py-2 font-medium text-danger hover:brightness-95">
                          Reject
                        </button>
                      </form>
                    </div>
                  ))}
                  {removals.map((rm) => (
                    <div key={rm.approvalId} className="flex flex-col gap-2.5 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-medium text-danger">• Candidate Withdrawal</span>
                          <p className="t-body-m mt-1 text-ink">
                            {rm.candidate} · {rm.stage}
                            {rm.where ? ` — ${rm.where}` : ""}
                          </p>
                          <p className="t-small text-ink-3">
                            {memberName(rm.by)} · Reason: {rm.reason || "Not provided"}
                          </p>
                        </div>
                        <Link href={"/interviews/" + rm.interviewId} className="t-small shrink-0 font-medium text-info hover:underline">
                          View details
                        </Link>
                      </div>
                      <form action={decideWithdrawalApprovalAction} className="flex flex-wrap gap-2">
                        <input type="hidden" name="approvalId" value={rm.approvalId} />
                        <input type="hidden" name="back" value="/?view=approvals" />
                        <button type="submit" name="decision" value="approved" className={pillBrand}>
                          Approve
                        </button>
                        <button type="submit" name="decision" value="rejected" className="t-small cursor-pointer rounded-full bg-danger-soft px-4 py-2 font-medium text-danger hover:brightness-95">
                          Reject
                        </button>
                      </form>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* 680px Drawer: Review Member Day Plan (Figma 14:3376) */}
      {reviewRow && (
        <Panel
          kicker="Slide-over Drawer · ?panel=review-plan"
          title={`${reviewRow.member.name} · Daily Plan (${date})`}
          tag={reviewRow.plan ? CARD_PLAN_LABEL[reviewRow.plan.state] : "No plan yet"}
          tagTone={reviewRow.plan ? PLAN_TAG_TONE[reviewRow.plan.state] : "info"}
          sub={reviewRow.plan ? `Rev ${reviewRow.plan.revision}` : "No plan submitted yet"}
          closeHref={closeHref}
          boxed
        >
          <PanelSection title="Planned & added tasks">
            {!reviewRow.plan || reviewRow.plan.items.length === 0 ? (
              <p className="t-small text-ink-3">No tasks added to this member&apos;s plan yet.</p>
            ) : (
              <div className="flex flex-col divide-y divide-rule">
                {reviewRow.plan.items.map((item) => {
                  const task = view.teamTasks.find((t) => t.id === item.taskId);
                  return (
                    <div key={item.taskId} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="t-body-m text-ink">
                          {item.order}. {task ? <Link href={"/tasks/" + task.id} className="hover:underline">{task.title}</Link> : item.taskId}
                        </p>
                        {task && (task.instructions || (task.body !== task.title && task.body)) && (
                          <p className="t-small mt-0.5 whitespace-pre-wrap text-ink-2">{task.instructions || task.body}</p>
                        )}
                        {task && <TaskFiles taskId={task.id} />}
                        <p className="t-small text-ink-3">
                          {item.planned ? "Planned" : "Added mid-day"}
                          {item.estimatedMinutes ? ` · ${item.estimatedMinutes} min` : ""}
                          {task ? ` · ${task.priority ?? "P3"} · Due ${dueLabel(task.dueAt)}` : ""}
                          {item.expectedFinishAt ? ` · Expected finish ${clockOf(item.expectedFinishAt)}` : ""}
                          {item.remarks ? ` · ${item.remarks}` : ""}
                        </p>
                      </div>
                      {task && (
                        <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
                          {STATUS_LABEL[statusOf(task)]}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </PanelSection>

          {reviewRow.plan?.eod && (
            <PanelSection title="End-of-Day report">
              <p className="t-small text-ink">
                Completed: {reviewRow.plan.eod.completedIds.length} · Carried forward: {reviewRow.plan.eod.carriedForwardIds.length} · Follow-ups: {reviewRow.plan.eod.followUpsCompleted}
              </p>
              {reviewRow.plan.eod.blockers && <p className="t-small text-danger">Blockers: {reviewRow.plan.eod.blockers}</p>}
              {reviewRow.plan.eod.remarks && <p className="t-small text-ink-2">Remarks: {reviewRow.plan.eod.remarks}</p>}
            </PanelSection>
          )}

          <PanelSection title="Add a task directly to this plan">
            <PanelMsg />
            <form action={leadAddTaskToPlanAction} className="flex flex-col gap-2.5">
              <PanelBack id="lead-add-task" />
              <input type="hidden" name="memberId" value={reviewRow.member.id} />
              <input type="hidden" name="date" value={date} />
              <input id="plan-add-task" name="title" required placeholder="New task title for today's plan" className={panelInput} />
              <input name="instructions" placeholder="Optional instructions (audited)" className={panelInput} />
              <div className="grid gap-2.5 md:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Due date and time</span>
                  <input type="datetime-local" name="dueAt" className={panelInput} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Expected Mins</span>
                  <input type="number" name="estimatedMinutes" min={5} max={480} placeholder="30" className={panelInput} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Priority</span>
                  <select name="priority" defaultValue="P2" className={panelInput}>
                    <option value="P1">P1 · Urgent</option>
                    <option value="P2">P2 · High</option>
                    <option value="P3">P3 · Normal</option>
                    <option value="P4">P4 · Low</option>
                    <option value="P5">P5 · Later</option>
                  </select>
                </label>
              </div>
              <button type="submit" className={pillGhost + " self-start"}>
                + Add task to plan
              </button>
            </form>
          </PanelSection>

          {reviewRow.plan && (
            <PanelSection title="Lead decision">
              <form action={reviewDayPlanAction} className="flex flex-col gap-3">
                <input type="hidden" name="memberId" value={reviewRow.member.id} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="back" value={closeHref} />
                {/* Required for a revision only: the browser refuses an empty one here, so the drawer stays open. */}
                <textarea
                  id="plan-decision"
                  name="comment"
                  required
                  minLength={3}
                  rows={2}
                  defaultValue={reviewRow.plan.reviewComment ?? ""}
                  placeholder="Optional note on approval, or required feedback when requesting revision..."
                  className={panelInput}
                />
                <div className="flex flex-wrap gap-2">
                  <button type="submit" name="decision" value="approved" formNoValidate className={pillBrand}>
                    Approve Plan
                  </button>
                  <button type="submit" name="decision" value="revision_required" className="t-small cursor-pointer rounded-full bg-danger-soft px-4 py-2 font-medium text-danger hover:brightness-95">
                    Request Revision
                  </button>
                  <Link href={panelHref("edit-plan", reviewRow.member.id)} scroll={false} className={pillGhost}>
                    Edit Order
                  </Link>
                </div>
              </form>
            </PanelSection>
          )}
        </Panel>
      )}

      {/* 680px Drawer: the Lead edits a member's plan (OPS-02) */}
      {editRow && (
        <Panel
          title={`${editRow.member.name} · Edit plan (${date})`}
          tag={editRow.plan ? CARD_PLAN_LABEL[editRow.plan.state] : "No plan yet"}
          tagTone={editRow.plan ? PLAN_TAG_TONE[editRow.plan.state] : "info"}
          sub="Change the order, minutes or remarks, or take a task off the plan."
          closeHref={closeHref}
          boxed
        >
          <PanelSection title="Planned & added tasks">
            <PanelMsg />
            {!editRow.plan || editRow.plan.items.length === 0 ? (
              <p className="t-small text-ink-3">No tasks on this member&apos;s plan yet.</p>
            ) : (
              <form action={leadEditPlanAction} className="flex flex-col gap-3">
                <input type="hidden" name="memberId" value={editRow.member.id} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="back" value={closeHref} />
                <div className="flex flex-col divide-y divide-rule">
                  {editRow.plan.items.map((item) => {
                    const task = view.teamTasks.find((t) => t.id === item.taskId);
                    return (
                      <div key={item.taskId} className="flex flex-col gap-2 py-3">
                        <p className="t-body-m text-ink">{task ? task.title : item.taskId}</p>
                        <div className="grid grid-cols-[80px_100px_1fr] gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="t-small text-ink-3">Order</span>
                            <input type="number" name={"order_" + item.taskId} min={1} defaultValue={item.order} className={panelInput} />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="t-small text-ink-3">Mins</span>
                            <input type="number" name={"mins_" + item.taskId} min={5} max={480} defaultValue={item.estimatedMinutes ?? ""} className={panelInput} />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="t-small text-ink-3">Remarks</span>
                            <input name={"remarks_" + item.taskId} defaultValue={item.remarks} className={panelInput} />
                          </label>
                        </div>
                        <label className="flex cursor-pointer items-center gap-2.5">
                          <input type="checkbox" name={"remove_" + item.taskId} className="size-4 accent-ink" />
                          <span className="t-small text-ink-2">Take off the plan (the task stays)</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
                <button type="submit" className={pillPrimary + " self-start"}>
                  Save plan
                </button>
              </form>
            )}
          </PanelSection>
        </Panel>
      )}

      {/* 680px Drawer: Assign Task to Ops Person */}
      {openPanel === "assign-task" && (
        <Panel title="Assign task to Ops team" sub={`Assigned by ${lead.name}`} closeHref={closeHref} boxed>
          <PanelSection title="Task details">
            <PanelMsg />
            <form action={createTaskAction} className="flex flex-col gap-3">
              <PanelBack id="assign-task" done={closeHref} />
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Task title *</span>
                <input name="title" required placeholder="Follow up on client shortlist feedback" className={panelInput} />
              </label>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Assign to *</span>
                  <select name="assigneeId" required className={panelInput}>
                    {opsMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role === "ops_lead" ? "Ops lead" : "Ops person"})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Priority</span>
                  <select name="priority" defaultValue="P2" className={panelInput}>
                    <option value="P1">P1 · Urgent</option>
                    <option value="P2">P2 · High</option>
                    <option value="P3">P3 · Normal</option>
                    <option value="P4">P4 · Low</option>
                    <option value="P5">P5 · Later</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Expected Mins</span>
                  <input type="number" name="estimatedMinutes" min={5} max={480} placeholder="30" className={panelInput} />
                </label>
              </div>
              <TaskPlacementFields inputClass={panelInput} />
              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Link to (optional)</span>
                  <select name="subjectType" defaultValue="" className={panelInput}>
                    <option value="">None</option>
                    <option value="client">Client</option>
                    <option value="position">Position</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Record</span>
                  <select name="subjectId" defaultValue="" className={panelInput}>
                    <option value="">Select client or position...</option>
                    {clients.slice(0, 40).map((c) => (
                      <option key={"c_" + c.id} value={c.id}>
                        Client · {c.name}
                      </option>
                    ))}
                    {positions.slice(0, 40).map((p) => (
                      <option key={"p_" + p.id} value={p.id}>
                        Position · {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Instructions / context</span>
                <textarea name="instructions" rows={3} placeholder="Specific instructions for the assignee..." className={panelInput} />
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 pt-1">
                <input type="checkbox" name="requiresApproval" className="size-4 accent-ink" />
                <span className="t-body text-ink">Requires my approval before completion</span>
              </label>
              <div className="pt-2">
                <button type="submit" className={pillPrimary}>
                  Assign task
                </button>
              </div>
            </form>
          </PanelSection>
        </Panel>
      )}
    </div>
  );
}

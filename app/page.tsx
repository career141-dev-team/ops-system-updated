import Link from "next/link";
import { redirect } from "next/navigation";
import { scheduleSummary } from "@/lib/scheduleSummary";

import Icon from "@/app/Icon";
import { approveAllRoutine, approveAndSend, runClocksNow, startTestClock } from "@/app/actions";
import CallPanel from "@/app/(home)/CallPanel";
import { CategoryListDrawer } from "@/app/(home)/CategoryListDrawer";
import TaskDetailPanel from "@/app/(home)/TaskDetailPanel";
import { TaskBoard } from "@/app/(home)/TaskBoard";
import CopyButton from "@/app/(home)/CopyButton";
import { StatusSelect } from "@/app/(home)/StatusSelect";
import { DayPlanView } from "@/app/(home)/DayPlanView";
import { LeadWorkspace } from "@/app/(home)/LeadWorkspace";
import { LeadOverview } from "@/app/(home)/LeadOverview";
import { OpsOverview } from "@/app/(home)/OpsOverview";
import { assignedToMe, interviewLists, opsCounts, pendingRows, reminderRows } from "@/lib/opsOverview";
import { approvalRows, followUpRows, mailRows, openTeamTasks, performanceOf, taskTabCounts, taskTabOf, taskTabRows } from "@/lib/leadOverview";
import { AttentionRow, ByLeadBadge, RailCard, StatStrip } from "@/app/(home)/parts";
import { Card, EmptyState, PageTitle } from "@/app/ui/figma";
import PhoneToday from "@/app/ui/phone/PhoneToday";
import { dayItems, desk, draftsWaiting, runClocks } from "@/data/desk";
import { stageLabel } from "@/lib/interviewRounds";
import { movedByOthers, thanksToSend } from "@/lib/scheduleSummary";
import { acknowledgeRescheduleAction } from "@/app/actions/interviews";
import { listPendingApprovals } from "@/data/domains/approvals";
import { getAuditBySubject } from "@/data/domains/files";
import { getDayPlan, listDayPlansForDate } from "@/data/domains/dailyPlans";
import type { OpsTask } from "@/data/types";
import { testToolsShown } from "@/lib/clockPass";
import { computeEodSummary, nextPlanDateKey, pinnedToday, planDateKey, PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import { ACTIVITY, DRAFT_ACTIVITY } from "@/lib/activityKinds";
import { draftKind, DRAFT_KINDS } from "@/lib/messages";
import { firstName, greetingFor } from "@/lib/myWork";
import { canViewTask } from "@/lib/taskAccess";
import { actionCategoriesFor, buildLeadView, clockOf, dayBounds, dayShort, draftCounts, draftLine, workView } from "@/lib/myWorkView";
import { hrefForSubject } from "@/lib/notificationLink";
import { closeHref, panelHref } from "@/lib/panel";
import { isLeadRole } from "@/lib/roles";
import { teamBoard, teamCounts, teamHref } from "@/lib/teamTasks";
import { currentMember } from "@/lib/session";

/**
 * My work (v6 frames W1 to W4, 19 Nov): Today, To approve, Calls and Tasks at one address, as `?view=`.
 * The numbers, rows and rails come from `workView` (src/lib/myWorkView.ts), computed from the desk. Panels
 * (`?panel=call-client|write-result&on=<taskId>`) are drawers on this page.
 */
type SP = { msg?: string; view?: string; panel?: string; on?: string; d?: string; import?: string; kind?: string; src?: string | string[]; tasks?: string; iv?: string; member?: string; status?: string; q?: string };

const pill = "rounded-full px-3.5 py-2 text-[12px] font-medium leading-4 ";
const ghost = pill + "border border-rule bg-surface text-ink hover:bg-sunk";
const solid = pill + "bg-ink text-ink-inverse";

export default async function MyWorkPage({ searchParams }: { searchParams: Promise<SP> }) {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const sp = await searchParams;
  // Chat uploads live in the Inbox now (owner, 15 Dec); old links follow.
  if (sp.view === "whatsapp") redirect("/mail?view=whatsapp" + (sp.import ? "&import=" + encodeURIComponent(sp.import) : ""));
  if (sp.view === "messages") redirect("/mail");

  // The clocks run on every visit, so a deadline never waits for someone to press something.
  await runClocks();
  const now = Date.now();
  const db = await desk();
  const path = "/";
  const todayDate = planDateKey(now);
  const nextDate = nextPlanDateKey(todayDate, db.holidays.map((h) => h.date));
  const leadMode = isLeadRole(member);

  const panel = (name: string, id?: string) => panelHref(path, sp as Record<string, string | undefined>, name, id);
  const mail = dayItems(db, member.id, now).find((i) => i.kind === "mail") ?? null;

  // Two-level role routing: Ops Lead / Admin open on Lead View; Ops Person opens on Team View.
  const leadViews = new Set(["overview", "plans", "team", "approvals"]);
  const view = leadMode
    ? sp.view === "plans" || sp.view === "team" || sp.view === "approvals" || sp.view === "plan" || sp.view === "approve" || sp.view === "calls" || sp.view === "tasks"
      ? sp.view
      : "overview"
    : sp.view === "plan" || sp.view === "approve" || sp.view === "calls" || sp.view === "tasks" || sp.view === "today"
      ? sp.view
      : "overview"; // The Ops person opens on their Overview too (21 Dec, B21).
  const here = view === "overview" || (view === "today" && leadMode) ? "/" : "/?view=" + view;

  const [myPlan, myNextPlan, todayPlans, pendingApprovals] = await Promise.all([
    getDayPlan(member.id, todayDate),
    getDayPlan(member.id, nextDate),
    leadMode ? listDayPlansForDate(todayDate) : Promise.resolve([]),
    leadMode ? listPendingApprovals(null) : Promise.resolve([]),
    
  ]);

  // Only a plan the Lead approved puts its tasks on the board (a Lead's own plan is approved when they start).
  const plannedToday = pinnedToday(myPlan, db.tasks);
  const finishes = new Map((myPlan?.items ?? []).map((i) => [i.taskId, i.expectedFinishAt]));
  const finishOf = (taskId: string) => {
    const at = finishes.get(taskId);
    return at ? <span className="t-small shrink-0 text-ink-2">Expected finish {clockOf(at)}</span> : null;
  };
  const w = workView(db, member.id, now, (n, id) => panel(n, id), mail, plannedToday);

  const leadView = leadMode ? buildLeadView(db, member, todayPlans, pendingApprovals, now) : null;
  // Team tasks: filter, group and search ride in the address, so a link can be sent (OPS-01).
  const team = leadMode && view === "team" ? teamBoard(db, member, todayPlans, now, { member: sp.member, status: sp.status, q: sp.q }) : null;
  const teamBack = team ? teamHref(team) : null;
  const categories = actionCategoriesFor(db, member, now, false);
  const moved = movedByOthers(db, member.id);
  const thanks = thanksToSend(db, member.id, now);
  const openCategory = sp.panel === "category" && sp.on ? categories.find((c) => c.key === sp.on) ?? null : null;
  const myTasksAll = db.tasks.filter((t) => t.assigneeId === member.id);
  // Always compute live EOD metrics from today's tasks & calls so completing tasks updates counts immediately.
  const eodSummary = computeEodSummary(
    member.id,
    myPlan,
    db.tasks,
    db.calls,
    todayDate,
    myPlan?.eod?.blockers ?? "",
    myPlan?.eod?.remarks ?? "",
    now,
  );

  // Removal (withdrawal) requests the Ops person already sent - shown on the Lead's work day (18 Dec).
  const removals = !leadView ? [] : leadView.pendingApprovals.filter((a) => a.kind === "withdrawal" && a.subjectType === "interview").flatMap((a) => {
              const iv = db.interviews.find((i) => i.id === a.subjectId);
              if (!iv) return [];
              const pos = db.positions.find((p) => p.id === iv.positionId);
              const client = pos ? db.clients.find((c) => c.id === pos.clientId) : undefined;
              return [{ approvalId: a.id, interviewId: iv.id, candidate: iv.candidateName, stage: stageLabel(iv.round), where: [pos?.title, client?.name].filter(Boolean).join(" · "), reason: a.reason ?? "", by: a.requesterId }];
            });
  // Rejection (M5) emails only a Lead may send (18 Dec, the Ops lead's document): already drafted, now shown here.
  const rejections = !leadView
    ? []
    : draftsWaiting(db)
        .filter((m) => m.templateKey === "candidate.non_selection")
        .map((m) => {
          const iv = m.subjectType === "interview" ? db.interviews.find((i) => i.id === m.subjectId) : undefined;
          const pos = iv ? db.positions.find((p) => p.id === iv.positionId) : undefined;
          const client = pos ? db.clients.find((c) => c.id === pos.clientId) : undefined;
          return {
            messageId: m.id,
            candidate: iv?.candidateName ?? m.subject,
            where: [pos?.title, client?.name ? `(${client.name})` : ""].filter(Boolean).join(" "),
            by: m.createdBy ?? "",
            createdAt: m.createdAt,
          };
        });
  const approvalQueueCount = leadView
    ? leadView.pendingTaskApprovals.length + leadView.pendingExtensions.length + removals.length + rejections.length
    : 0;
  const leadDecisions = leadView
    ? leadView.counts.plansAwaitingApproval + leadView.counts.taskApprovalsPending + leadView.counts.extensionRequestsPending + removals.length + rejections.length
    : 0;
  const rejectionDraftCount = w.drafts.filter((m) => m.templateKey === "candidate.non_selection").length;
  const groupDraftCount = w.drafts.filter((m) => m.channel === "group_post").length;
  const chaseDrafts = w.drafts.filter(
    (m) => m.channel !== "group_post" && m.templateKey !== "candidate.non_selection" && draftKind(m) === "chases",
  );
  const interviewDrafts = w.drafts.filter(
    (m) =>
      m.channel !== "group_post" &&
      m.templateKey !== "candidate.non_selection" &&
      m.subjectType === "interview" &&
      draftKind(m) !== "chases",
  );
  const classifiedDraftIds = new Set([
    ...w.drafts.filter((m) => m.templateKey === "candidate.non_selection").map((m) => m.id),
    ...chaseDrafts.map((m) => m.id),
    ...interviewDrafts.map((m) => m.id),
    ...w.drafts.filter((m) => m.channel === "group_post").map((m) => m.id),
  ]);
  const otherDraftCount = w.drafts.filter((m) => !classifiedDraftIds.has(m.id)).length;
  const draftHighlights = [
    { label: "Rejection", count: rejectionDraftCount, tone: "bg-danger-soft text-danger" },
    { label: "Chase", count: chaseDrafts.length, tone: "bg-warn-soft text-warn" },
    { label: "Interview", count: interviewDrafts.length, tone: "bg-info-soft text-info" },
    { label: "Group", count: groupDraftCount, tone: "bg-bg-brand text-brand" },
    ...(otherDraftCount > 0 ? [{ label: "Other", count: otherDraftCount, tone: "bg-sunk text-ink-2" }] : []),
  ];
  const countText = (count: number, singular: string, plural = singular + "s") => `${count} ${count === 1 ? singular : plural}`;
  const draftSummaryLine =
    w.drafts.length === 0
      ? "No drafts are waiting for review."
      : `${countText(rejectionDraftCount, "lead-gated rejection draft")}, ${countText(chaseDrafts.length, "chase draft")}, ${countText(interviewDrafts.length, "interview draft")}, ${countText(groupDraftCount, "copy-only group post")}${otherDraftCount > 0 ? ` and ${countText(otherDraftCount, "other draft")}` : ""} · Nothing reaches a client until you click Send.`;

  const tabs = leadMode
    ? [
        { key: "overview", label: "Overview", href: "/", count: leadDecisions },
        { key: "plans", label: "Team plans", href: "/?view=plans", count: leadView?.counts.plansAwaitingApproval ?? 0 },
        { key: "team", label: "Team tasks", href: "/?view=team", count: leadView?.counts.teamOpenTasks ?? 0 },
        { key: "approvals", label: "Approvals", href: "/?view=approvals", count: approvalQueueCount },
        { key: "plan", label: "My plan", href: "/?view=plan", count: myPlan?.items.length ?? 0 },
        { key: "approve", label: "Drafts", href: "/?view=approve", count: w.counts.approve },
      ]
    : [
        { key: "overview", label: "Overview", href: "/", count: w.late },
        { key: "today", label: "Today", href: "/?view=today", count: w.counts.today },
        { key: "tasks", label: "Tasks", href: "/?view=tasks", count: w.counts.tasks },
        { key: "plan", label: "My plan", href: "/?view=plan", count: myPlan?.items.length ?? 0 },
        { key: "approve", label: "Drafts", href: "/?view=approve", count: w.counts.approve },
        { key: "calls", label: "Calls", href: "/?view=calls", count: w.counts.calls },
      ];
  const titles: Record<string, string> = {
    overview: greetingFor(now) + ", " + firstName(member.name),
    plans: "Team Day Plans",
    team: "Team tasks & assignments",
    approvals: "Approval queue",
    today: greetingFor(now) + ", " + firstName(member.name),
    plan: leadMode ? "Plan the Day" : "Plan the Day · " + todayDate,
    approve: leadMode ? "Drafts to send" : "My Drafts to Send",
    calls: "Calls to Make",
    tasks: "My Tasks",
  };
  const subs: Record<string, string> = {
    overview: leadMode ? `Team overview · Daily management · ${dayShort(now)}` : `Your daily workspace · ${dayShort(now)}`,
    plans: `${leadView?.counts.plansAwaitingApproval ?? 0} awaiting approval · ${todayDate}`,
    team: `${leadView?.counts.teamOpenTasks ?? 0} open team tasks · ${leadView?.counts.teamOverdueTasks ?? 0} overdue · Private personal notes are never shown here`,
    approvals: `${countText(approvalQueueCount, "item")} awaiting your decision · Outbound rejection emails kept strictly separate from internal sign-offs`,
    today: `${w.counts.today} ${w.counts.today === 1 ? "thing" : "things"} today · ${w.late} pending · ${dayShort(now)}`,
    plan: leadMode
      ? `Colombo date ${todayDate} · Select and order your tasks for today, then start.`
      : "Select and order your tasks, add estimated mins & finish times, and submit to your Ops Lead for approval",
    approve: leadMode ? draftSummaryLine : `${w.counts.approve} ${w.counts.approve === 1 ? "draft waits" : "drafts wait"} for you · ${dayShort(now)}`,
    calls: `${w.counts.calls} to make · Log outcome directly after hanging up`,
    tasks: `${w.counts.tasks} ${w.counts.tasks === 1 ? "task" : "tasks"} · ${w.board.late.length} to follow up · Today holds tasks approved in your daily plan (private personal tasks stay private)`,
  };


  // ── The board: the ops person's Tasks tab (the Lead's My own work was dropped, OPS-02) ──
  const boardBack = leadMode ? "/?view=" + view : "/?view=tasks";
  const board = (
    <TaskBoard
      board={w.board}
      tasks={db.tasks}
      member={member}
      back={boardBack}
      panel={panel}
      finishOf={finishOf}
      sub={"Drag a card to another column to move it. Today holds " + (leadMode ? "what is in the plan you started." : "what your Lead approved in your plan.")}
    />
  );

  // ── Today ──
  const todayChip: Record<string, string> = {
    danger: "bg-danger-soft text-danger",
    warn: "bg-warn-soft text-warn",
    info: "bg-info-soft text-info",
    ink: "bg-bg-brand text-brand",
  };
  const today = (
    <>
      <StatStrip
        pad
        stats={[
          { label: "Pending", href: "/?view=tasks#col-late", value: w.late, caption: w.oldestLate ? "Oldest " + w.oldestLate : "Nothing overdue", tone: w.late ? "danger" : "ink" },
          { label: "Drafts", href: "/?view=approve", value: w.counts.approve, caption: "To read and send", tone: w.counts.approve ? "warn" : "ink" },
          { label: "Calls", href: "/?view=calls", value: w.counts.calls, caption: w.calls[0] ? (w.calls[0].tone === "danger" ? w.calls[0].tag : "Next " + w.calls[0].tag) : "None to make" },
          { label: "Meetings today", href: "/calendar", value: w.meetings.length, caption: w.meetings[0] ? clockOf(w.meetings[0].at) : "None today", tone: w.meetings.length ? "info" : "ink" },
          { label: "Waiting on others", href: "/?view=tasks#col-waits", value: w.waitsCount, caption: "Explicit dependencies", tone: w.waitsCount ? "violet" : "ink" },
        ]}
      />
      <div className="grid items-start gap-[20px] pg-lg:grid-cols-2">
        <Card title="Do First Today">
          {w.doFirst.length === 0 ? (
            <EmptyState icon="check" title="Nothing is waiting on you.">
              A new task, a draft or an email will appear here first.
            </EmptyState>
          ) : (
            <div className="flex flex-col divide-y divide-rule">
              {w.doFirst.map((r) => (
                <div key={r.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1 max-md:flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="t-body-m truncate text-ink">{r.title}</p>
                    <p className="t-small mt-0.5 truncate text-ink-3">{r.line}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {r.byLead && <ByLeadBadge />}
                    <span className={"rounded-full px-2.5 py-1 text-[11.5px] font-medium " + (todayChip[r.tone] ?? "bg-sunk text-ink-2")}>
                      {r.tone === "danger" ? "Overdue" : r.tone === "warn" ? "Pending" : "Today"}
                    </span>
                    {r.button && (
                      <Link
                        href={r.button.href}
                        scroll={false}
                        className="rounded-full bg-sunk px-3.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:bg-rule"
                      >
                        {r.button.label}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {w.waitsCount > 0 && (
            <p className="t-small text-ink-3">
              {w.waitsCount} more {w.waitsCount === 1 ? "thing waits" : "things wait"} on somebody else or {w.waitsCount === 1 ? "is" : "are"} not due today.
            </p>
          )}
        </Card>
        <Card title="Thank-You Emails & Moved Interviews">
          {!thanks.length && !moved.length ? (
            <EmptyState icon="check" title="All caught up">No thank-you emails or interview changes need your attention.</EmptyState>
          ) : (
            <div className="flex flex-col divide-y divide-rule">
              {thanks.map((t) => (
                <div key={t.interviewId} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1 max-md:flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="t-body-m truncate text-ink">Thank {t.candidateName} for attending</p>
                    <p className="t-small mt-0.5 truncate text-ink-3">
                      {stageLabel(t.round)} · {db.positions.find((p) => p.id === t.positionId)?.title ?? "Position"} · Attended {dayShort(t.attendedAt)}
                    </p>
                  </div>
                  <Link
                    href={"/positions/" + t.positionId + "?view=interviews&panel=email-thank-you&on=" + t.interviewId}
                    className="shrink-0 whitespace-nowrap rounded-full bg-bg-brand px-4 py-1.5 text-[12px] font-medium text-brand transition-colors hover:brightness-95"
                  >
                    Write thank-you
                  </Link>
                </div>
              ))}
              {moved.map((m) => (
                <div key={m.interviewId} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1 max-md:flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="t-body-m truncate text-ink">Interview moved by {db.members.find((x) => x.id === m.by)?.name ?? "someone"}</p>
                    <p className="t-small mt-0.5 truncate text-ink-3">
                      {m.candidateName} moved to {dayShort(m.to)} {clockOf(m.to)} · {m.reason}
                    </p>
                  </div>
                  <form action={acknowledgeRescheduleAction} className="shrink-0">
                    <input type="hidden" name="interviewId" value={m.interviewId} />
                    <input type="hidden" name="back" value={view === "today" ? "/?view=today" : "/"} />
                    <button type="submit" className="cursor-pointer whitespace-nowrap rounded-full bg-warn-soft px-4 py-1.5 text-[12px] font-medium text-warn transition-colors hover:brightness-95">Acknowledge</button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );

  // ── Drafts ──
  const counts = draftCounts(w.drafts);
  // A draft-kind number shows only that kind (18 Dec); "Show all" puts the list back.
  const kindNow = counts.find((k) => k.key === sp.kind) ?? null;
  const shown = kindNow ? w.drafts.filter((m) => draftKind(m) === kindNow.key) : w.drafts;
  const picked = shown.find((m) => m.id === sp.d) ?? shown[0];
  const routineDraftIds = new Set(w.routine.map((m) => m.id));
  const kindWord = (m: (typeof w.drafts)[number]) => {
    if (m.channel === "group_post") return "Group Post · Copy Only";
    if (m.templateKey === "candidate.non_selection") return "Rejection · Lead Only";
    if (m.subjectType === "interview") return "Interview";
    if (draftKind(m) === "chases") return "Client Chase";
    return DRAFT_KINDS.find((k) => k.key === draftKind(m))?.tag ?? "Message";
  };
  const kindTone = (m: (typeof w.drafts)[number]) =>
    m.channel === "group_post"
      ? "bg-bg-brand text-brand"
      : m.templateKey === "candidate.non_selection"
        ? "bg-danger-soft text-danger"
        : m.subjectType === "interview"
          ? "bg-info-soft text-info"
          : ACTIVITY[DRAFT_ACTIVITY[draftKind(m)]].chip;
  const approve = (
    <>
      {leadMode ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-brand/20 bg-bg-brand px-5 py-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-surface text-brand">
            <Icon name="check" size={17} />
          </span>
          <div className="min-w-[220px] flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-brand">Where it stands · Static summary</p>
            <p className="t-small text-ink">{draftSummaryLine}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {draftHighlights.map((item) => (
              <span key={item.label} className={"rounded-full px-2.5 py-1 text-[11px] font-medium " + item.tone}>
                {String(item.count).padStart(2, "0")} {item.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-danger/20 bg-danger-soft/70 px-[20px] py-[14px] text-danger">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface/80 text-danger">
            <Icon name="lock" size={14} />
          </span>
          <p className="t-small flex-1">Rejection emails require Lead approval before sending. Group posts are copy-only.</p>
          <span className="rounded-full border border-danger/20 bg-surface/70 px-3 py-1 text-[11.5px] font-medium">Locked · Lead Only</span>
        </div>
      )}
      <div className="grid items-start gap-[20px] pg-lg:grid-cols-[minmax(320px,1fr)_2fr] pg-2xl:grid-cols-[440px_minmax(0,1fr)]">
        <Card
          id="drafts"
          title={kindNow ? kindNow.what + " waiting for you" : "Waiting for you (" + shown.length + ")"}
          right={
            <Link href="/templates" className="shrink-0 text-[12px] font-medium text-brand hover:underline">
              Templates ›
            </Link>
          }
        >
          {kindNow && (
            <Link href="/?view=approve#drafts" scroll={false} className="t-small w-fit text-brand hover:underline">
              Show all drafts
            </Link>
          )}
          {shown.length === 0 ? (
            <EmptyState icon="check" title="No drafts waiting.">
              A draft appears here when a message is ready for a person to read and send.
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-3">
              {shown.map((m) => {
                const l = draftLine(m);
                const isSelected = m.id === picked?.id;
                const selectedTone =
                  m.templateKey === "candidate.non_selection"
                    ? "border-danger/30 bg-danger-soft/60"
                    : m.channel === "group_post"
                      ? "border-brand/30 bg-bg-brand/60"
                      : "border-warn/35 bg-warn-soft/60";
                return (
                  <div
                    key={m.id}
                    className={
                      "flex items-center gap-3 rounded-[16px] border px-4 py-3.5 transition-colors " +
                      (isSelected ? selectedTone : "border-card-line bg-sunk/50 hover:bg-sunk")
                    }
                  >
                    <Link href={"/?view=approve&d=" + m.id + (kindNow ? "&kind=" + kindNow.key : "")} scroll={false} className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className={"w-fit rounded-full px-2.5 py-0.5 text-[11px] font-medium " + kindTone(m)}>{kindWord(m)}</span>
                      <span className="t-body-m truncate text-ink">{l.title}</span>
                      <span className="t-small truncate text-ink-3">{l.line}</span>
                    </Link>
                    {m.channel === "group_post" ? (
                      <CopyButton text={m.body} label="Copy" className={ghost} />
                    ) : (
                      <form action={approveAndSend} className="shrink-0">
                        <input type="hidden" name="messageId" value={m.id} />
                        <input type="hidden" name="back" value={here} />
                        <button className={isSelected ? "cursor-pointer rounded-full bg-brand px-4 py-1.5 text-[12px] font-medium text-white hover:bg-brand-strong" : ghost}>Send</button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <div className="flex flex-col gap-5">
          {picked && (
            <section className="flex flex-col gap-4 rounded-[22px] bg-surface px-7 py-6 shadow-[0_2px_10px_rgb(15_23_42/0.05)]">
              <span
                className={
                  "inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium " +
                  (picked.channel === "group_post"
                    ? "bg-bg-brand text-brand"
                    : picked.templateKey === "candidate.non_selection"
                      ? "bg-danger-soft text-danger"
                      : routineDraftIds.has(picked.id)
                        ? "bg-warn-soft text-warn"
                        : "bg-info-soft text-info")
                }
              >
                <span
                  aria-hidden="true"
                  className={
                    "size-1.5 rounded-full " +
                    (picked.channel === "group_post"
                      ? "bg-brand"
                      : picked.templateKey === "candidate.non_selection"
                        ? "bg-danger"
                        : routineDraftIds.has(picked.id)
                          ? "bg-warn"
                          : "bg-info")
                  }
                />
                {picked.channel === "group_post"
                  ? "Group Post · Copy Only"
                  : picked.templateKey === "candidate.non_selection"
                    ? "Draft Preview · Lead-Only Gate"
                    : routineDraftIds.has(picked.id)
                      ? "Routine Email Preview · Ready to Send"
                      : "Draft Preview · Review Before Sending"}
              </span>
              <div className="flex flex-col gap-1 border-b border-rule pb-4">
                <h3 className="text-[20px] font-medium leading-7 text-ink">{draftLine(picked).title}</h3>
                <p className="t-small text-ink-3">{draftLine(picked).line}</p>
              </div>
              {picked.channel !== "group_post" && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[12px] border border-card-line bg-sunk/50 px-3.5 py-2.5 text-[11.5px] text-ink-2">
                  <span className="min-w-0 break-all">
                    To: {picked.to.length > 0 ? picked.to.join(", ") : "Recipient not set"}
                  </span>
                  <span className="shrink-0 rounded-full bg-info-soft px-2.5 py-0.5 font-medium text-info">
                    {picked.channel === "email" ? "Email" : "WhatsApp"}
                  </span>
                </div>
              )}
              <div className="flex flex-col gap-3">
                {picked.body
                  .trim()
                  .split(/\n\s*\n/)
                  .map((para, i) => (
                    <p key={i} className="t-body whitespace-pre-wrap text-ink-2">
                      {para}
                    </p>
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {picked.channel === "group_post" ? (
                  <>
                    <CopyButton text={picked.body} label="Copy the message" className="cursor-pointer rounded-full bg-brand px-5 py-2 text-[13px] font-medium text-white hover:bg-brand-strong" />
                    <p className="t-small basis-full text-ink-3">Nothing can send this: copy it, then post it yourself.</p>
                  </>
                ) : (
                  <form action={approveAndSend}>
                    <input type="hidden" name="messageId" value={picked.id} />
                    <input type="hidden" name="back" value={here} />
                    <button className="cursor-pointer rounded-full bg-brand px-5 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                      {routineDraftIds.has(picked.id) ? "Send Routine Email" : picked.channel === "email" ? "Approve & Send Email" : "Send"}
                    </button>
                  </form>
                )}
                <Link href={"/messages/" + picked.id} className="rounded-full bg-sunk px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-rule">
                  Edit Draft
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );

  // ── Calls ──
  const callIconTones = [
    "bg-danger-soft text-danger",
    "bg-info-soft text-info",
    "bg-warn-soft text-warn",
    "bg-bg-brand text-brand",
  ];
  const callPillTones: Record<string, { wrap: string; dot: string }> = {
    danger: { wrap: "bg-danger-soft text-danger", dot: "bg-danger" },
    warn: { wrap: "bg-warn-soft text-warn", dot: "bg-warn" },
    info: { wrap: "bg-info-soft text-info", dot: "bg-info" },
    ink: { wrap: "bg-bg-brand text-brand", dot: "bg-brand" },
  };
  const calls = (
    <Card id="to-call">
      {w.calls.length === 0 ? (
        <EmptyState icon="phone" title="No calls pending">
          A call task appears here when the desk sets one.
        </EmptyState>
      ) : (
        <div className="flex flex-col divide-y divide-rule">
          {w.calls.map((r, idx) => {
            const pTone = callPillTones[r.tone] ?? callPillTones.info;
            const iconCls = r.tone === "danger" ? callIconTones[0] : callIconTones[(idx + 1) % callIconTones.length];
            return (
              <div key={r.key} className="flex items-center gap-4 py-4 first:pt-1 last:pb-1 max-md:flex-wrap">
                <span className={"flex size-10 shrink-0 items-center justify-center rounded-[12px] " + iconCls}>
                  <Icon name="phone" size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="t-body-m truncate text-ink">{r.title}</p>
                  <p className="t-small mt-0.5 truncate text-ink-3">{r.line}</p>
                </div>
                <span className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium " + pTone.wrap}>
                  <span aria-hidden="true" className={"size-1.5 rounded-full " + pTone.dot} />
                  {r.tag}
                </span>
                {r.taskId && (
                  <Link href={panel("write-result", r.taskId)} scroll={false} className="t-small shrink-0 rounded-full bg-brand px-4 py-2 font-medium text-white transition-colors hover:bg-brand-strong">
                    Log Call Outcome
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );

  // ── Tasks ──
  const tasks = board;

  // The drawer, only if its task still exists and is open.
  // Positions links "Call Anjali" with the role's id, not a task's: there may be no call task yet, so the
  // drawer is made for the role and writes the call down with no task to finish (recordCall allows that).
  const asRole = sp.panel === "call-client" && db.positions.some((p) => p.id === sp.on);
  const onTask: OpsTask | undefined =
    db.tasks.find((t) => t.id === sp.on && t.state === "open" && canViewTask(member, t)) ??
    (asRole
      ? { id: "", kind: "call", title: "Call the client", body: "", assigneeId: member.id, dueAt: now, state: "open", subjectType: "position", subjectId: sp.on!, link: null, outcome: null, doneBy: null, doneAt: null, createdAt: now }
      : undefined);
  const detailTask: OpsTask | undefined =
    sp.panel === "task-detail" && sp.on
      ? db.tasks.find((t) => t.id === sp.on && canViewTask(member, t))
      : undefined;
  const open = (sp.panel === "call-client" || sp.panel === "write-result") && onTask ? sp.panel : null;
  const remarks = detailTask && teamBack ? (await getAuditBySubject("task", detailTask.id)).filter((a) => a.action === "task.remark") : [];

  return (
    <div className="flex flex-col gap-[24px]">
      {sp.msg && <p className="rounded-[16px] bg-sunk px-4 py-3 text-[14px] text-ink">{sp.msg}</p>}
      {/* Phone (PH1): Today is "Do first" and three cards; the other views keep the desktop's own page. */}
      {view === "today" && (
        <div className="flex flex-col gap-2.5 md:hidden">
          <div className="px-1 pt-1">
            <h1 className="text-[32px] font-normal leading-10 text-ink">Do first</h1>
            <p className="t-small text-ink-3">{subs.today}</p>
          </div>
          <PhoneToday
            rows={w.doFirst}
            counts={{ approve: w.counts.approve, calls: w.counts.calls, tasks: w.counts.tasks }}
            roleHref={(r) => {
              const t = r.taskId ? db.tasks.find((x) => x.id === r.taskId) : null;
              return t?.subjectType && t.subjectId ? hrefForSubject(db, t.subjectType, t.subjectId) : null;
            }}
          />
        </div>
      )}
      <div className={"flex flex-col gap-[24px] " + (view === "today" ? "max-md:hidden" : "")}>
        <PageTitle
          title={titles[view]}
          sub={subs[view]}
          tabs={tabs}
          active={view}
          right={
            view === "overview" || view === "today" || view === "plans" || view === "approvals" ? (
              <span
                className={
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium " +
                  (leadMode
                    ? "border-brand/20 bg-bg-brand text-brand"
                    : "border-info/20 bg-info-soft text-info")
                }
              >
                <span aria-hidden="true" className={"size-1.5 rounded-full " + (leadMode ? "bg-brand" : "bg-info")} />
                {leadMode ? "Lead View" : "Team View · Ops Person"}
              </span>
            ) : view === "tasks" ? (
              <Link href={panel("add-task")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                <Icon name="plus" size={14} />
                Add personal task
              </Link>
            ) : view === "team" ? (
              <Link href={panel("assign-task")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                <Icon name="plus" size={14} />
                Assign task
              </Link>
            ) : view === "calls" ? (
              <Link href={panel("add-call")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                <Icon name="plus" size={14} />
                Log manual call
              </Link>
            ) : view === "plan" ? (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium " +
                    ((myPlan?.state ?? "draft") === "approved"
                      ? "bg-bg-brand text-brand"
                      : (myPlan?.state ?? "draft") === "submitted"
                        ? "bg-warn-soft text-warn"
                        : (myPlan?.state ?? "draft") === "revision_required"
                          ? "bg-danger-soft text-danger"
                          : "bg-sunk text-ink-2")
                  }
                >
                  <span
                    aria-hidden="true"
                    className={
                      "size-1.5 rounded-full " +
                      ((myPlan?.state ?? "draft") === "approved"
                        ? "bg-brand"
                        : (myPlan?.state ?? "draft") === "submitted"
                          ? "bg-warn"
                          : (myPlan?.state ?? "draft") === "revision_required"
                            ? "bg-danger"
                            : "bg-ink-3")
                    }
                  />
                  {leadMode ? ((myPlan?.state ?? "draft") === "approved" ? "Started" : "Not started") : PLAN_STATE_LABEL[myPlan?.state ?? "draft"]}
                  {myPlan && !leadMode ? ` · Rev ${myPlan.revision}` : ""}
                </span>
                <Link href={panel("plan-task")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                  <Icon name="plus" size={14} />
                  Add a task
                </Link>
              </div>
            ) : view === "approve" && w.routine.length > 0 ? (
              <form action={approveAllRoutine}>
                <input type="hidden" name="back" value={here} />
                <button title="Sends every draft made from a template somebody approved once. Nothing hand-written." className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                  Send routine ({w.routine.length})
                </button>
              </form>
            ) : undefined
          }
        />
        {leadMode && leadView && leadViews.has(view) ? (
          <LeadWorkspace
            tab={view as "overview" | "plans" | "team" | "approvals"}
            date={todayDate}
            lead={member}
            view={leadView}
            members={db.members}
            clients={db.clients}
            positions={db.positions}
            panelHref={panel}
            closeHref={closeHref(path, sp as Record<string, string | undefined>)}
            openPanel={sp.panel ?? null}
            onId={sp.on ?? null}
            removals={removals}
            rejections={rejections}
            team={team}
            tasks={db.tasks}
            counts={view === "plans" ? teamCounts(db, member, todayPlans, now) : undefined}
            overview={
              view === "overview" &&
              (() => {
                const mail = mailRows(db, now);
                const src = ([] as string[]).concat(sp.src ?? []);
                const nameOf = (id: string) => db.members.find((m) => m.id === id)?.name ?? "Unknown";
                const taskTab = taskTabOf(sp.tasks);
                return (
                  <LeadOverview
                    date={todayDate}
                    view={leadView}
                    approvals={approvalRows(leadView, removals, rejections, nameOf, (id) => panel("review-plan", id))}
                    follow={followUpRows(openTeamTasks(db, member), now)}
                    schedule={scheduleSummary(db, now)}
                    mail={mail}
                    sources={src.length ? { outlook: src.includes("outlook"), whatsapp: src.includes("whatsapp") } : { outlook: true, whatsapp: true }}
                    perf={performanceOf(leadView, mail, now)}
                    members={db.members}
                    clients={db.clients}
                    positions={db.positions}
                    planHref={(id) => panel("review-plan", id)}
                    tasks={{
                      tab: taskTab,
                      rows: taskTabRows(taskTab, leadView.teamTasks, member.id, now),
                      counts: taskTabCounts(leadView.teamTasks, member.id, now),
                      note: sp.tasks ? sp.msg : undefined,
                    }}
                  />
                );
              })()
            }
          />
        ) : view === "overview" ? (
          (() => {
            const mine = db.tasks.filter((t) => t.assigneeId === member.id);
            const open = mine.filter((t) => t.state === "open");
            const myIvs = db.interviews.filter((i) => i.ownerId === member.id);
            const ivs = interviewLists(myIvs, now);
            const posOf = (id: string | null) => db.positions.find((p) => p.id === id);
            const clientName = (id: string | null | undefined) => db.clients.find((c) => c.id === id)?.name ?? "";
            const myMail = mailRows(db, now).filter((m) => m.assignedTo === member.name);
            return (
              <OpsOverview
                date={todayDate}
                counts={opsCounts(mine, myIvs, now)}
                plan={myPlan}
                taskOf={(id) => db.tasks.find((t) => t.id === id)}
                relatedOf={(t) => {
                  if (t.subjectType === "position") {
                    const p = posOf(t.subjectId);
                    return p ? [p.title, clientName(p.clientId)].filter(Boolean).join(" · ") : "–";
                  }
                  if (t.subjectType === "client") return clientName(t.subjectId) || "–";
                  return t.subjectType ? t.subjectType.replace(/([A-Z])/g, " $1").toLowerCase() : "–";
                }}
                assigned={assignedToMe(mine, member.id)}
                nameOf={(id) => db.members.find((m) => m.id === id)?.name ?? "the system"}
                reminders={reminderRows(open, now)}
                pending={pendingRows(open, myIvs, now)}
                interviews={{
                  ...ivs,
                  position: (i) => posOf(i.positionId)?.title ?? "Interview",
                  client: (i) => clientName(i.clientId ?? posOf(i.positionId)?.clientId) || "Client",
                }}
                ivTab={sp.iv === "upcoming" ? "upcoming" : "today"}
                mail={myMail}
                eod={{
                  completed: eodSummary.completedIds.length,
                  pending: eodSummary.pendingIds.length,
                  carried: eodSummary.carriedForwardIds.length,
                  followUps: eodSummary.followUpsCompleted,
                  newRequests: myMail.filter((m) => m.receivedAt >= dayBounds(now).start).length,
                  sent: Boolean(myPlan?.eod),
                }}
                note={sp.msg}
              />
            );
          })()
        ) : view === "plan" ? (
          <DayPlanView
            date={todayDate}
            plan={myPlan}
            availableTasks={myTasksAll}
            member={member}
            members={db.members}
            nextDate={nextDate}
            nextPlan={myNextPlan}
            ownDay={leadMode}
            followUpsCount={eodSummary.followUpsCompleted}
            eodCounts={{
              completed: eodSummary.completedIds.length,
              pending: eodSummary.pendingIds.length,
              carried: eodSummary.carriedForwardIds.length,
              followUps: eodSummary.followUpsCompleted,
            }}
            addHref={panel("plan-task")}
            adding={sp.panel === "plan-task"}
          />
        ) : view === "today" ? (
          today
        ) : view === "approve" ? (
          approve
        ) : view === "calls" ? (
          calls
        ) : (
          tasks
        )}
      </div>
      <CategoryListDrawer
        category={openCategory}
        closeHref={closeHref(path, sp as Record<string, string | undefined>)}
        showOwner={leadMode}
      />
      {open && onTask && <CallPanel db={db} task={onTask} mode={open} now={now} back={here} close={closeHref(path, sp as Record<string, string | undefined>)} />}
      {detailTask && (
        <TaskDetailPanel
          db={db}
          task={detailTask}
          member={member}
          closeHref={closeHref(path, sp as Record<string, string | undefined>)}
          backHref={panel("task-detail", detailTask.id)}
          teamBack={teamBack}
          remarks={remarks}
        />
      )}
      {testToolsShown() && (
        <div className="hidden justify-center gap-2 md:flex">
          <form action={runClocksNow}>
            <button className={ghost}>Run the clocks now</button>
          </form>
          <form action={startTestClock}>
            <button className={ghost}>Start a two-hour test clock</button>
          </form>
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { scheduleSummary } from "@/lib/scheduleSummary";

import Icon from "@/app/Icon";
import { approveAllRoutine, approveAndSend, explainFirst, runClocksNow, snoozeTaskAction, startTestClock } from "@/app/actions";
import CallPanel from "@/app/(home)/CallPanel";
import { ActionCategoryCard, CategoryListDrawer } from "@/app/(home)/CategoryListDrawer";
import TaskDetailPanel from "@/app/(home)/TaskDetailPanel";
import TaskDrag from "@/app/(home)/TaskDrag";
import CopyButton from "@/app/(home)/CopyButton";
import { DeleteTaskFields, DeleteTaskForm } from "@/app/(home)/DeleteTask";
import { StatusSelect } from "@/app/(home)/StatusSelect";
import { DayPlanView } from "@/app/(home)/DayPlanView";
import { LeadWorkspace } from "@/app/(home)/LeadWorkspace";
import { LeadOverview } from "@/app/(home)/LeadOverview";
import { OpsOverview } from "@/app/(home)/OpsOverview";
import { assignedToMe, interviewLists, opsCounts, pendingRows, reminderRows } from "@/lib/opsOverview";
import { approvalRows, followUpRows, mailRows, openTeamTasks, performanceOf, taskTabCounts, taskTabOf, taskTabRows } from "@/lib/leadOverview";
import { AttentionRow, ByLeadBadge, RailCard, Slot, StandsCard, StatStrip, TONE_DOT } from "@/app/(home)/parts";
import { Card, EmptyState, PageTitle } from "@/app/ui/figma";
import PhoneToday from "@/app/ui/phone/PhoneToday";
import { aiSwitches, dayItems, desk, draftsWaiting, runClocks, whyFirstKept } from "@/data/desk";
import { aiOffReason, anyKeySet } from "@/lib/ai";
import { colomboDate } from "@/lib/calendar";
import { stageLabel } from "@/lib/interviewRounds";
import { movedByOthers, thanksToSend } from "@/lib/scheduleSummary";
import { acknowledgeRescheduleAction } from "@/app/actions/interviews";
import { whatFirst, whatFirstKey } from "@/lib/whatFirst";
import { listPendingApprovals } from "@/data/domains/approvals";
import { getDayPlan, listDayPlansForDate } from "@/data/domains/dailyPlans";
import type { OpsTask } from "@/data/types";
import { testToolsShown } from "@/lib/clockPass";
import { computeEodSummary, nextPlanDateKey, pinnedToday, PLAN_STATE_LABEL, planDateKey } from "@/lib/dailyPlans";
import { ACTIVITY, DRAFT_ACTIVITY } from "@/lib/activityKinds";
import { draftKind, DRAFT_KINDS } from "@/lib/messages";
import { firstName, greetingFor } from "@/lib/myWork";
import { canViewTask, problemDeletingTask } from "@/lib/taskAccess";
import { stepProgress } from "@/lib/taskSteps";
import { actionCategoriesFor, buildLeadView, clockOf, dayBounds, dayShort, draftCounts, draftLine, standsLine, workView } from "@/lib/myWorkView";
import { hrefForSubject } from "@/lib/notificationLink";
import { closeHref, panelHref } from "@/lib/panel";
import { isLeadRole } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/**
 * My work (v6 frames W1 to W4, 19 Nov): Today, To approve, Calls and Tasks at one address, as `?view=`.
 * The numbers, rows and rails come from `workView` (src/lib/myWorkView.ts), computed from the desk. Panels
 * (`?panel=call-client|write-result&on=<taskId>`) are drawers on this page.
 */
type SP = { msg?: string; view?: string; panel?: string; on?: string; d?: string; import?: string; kind?: string; src?: string | string[]; tasks?: string; iv?: string };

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
    ? sp.view === "plans" || sp.view === "team" || sp.view === "approvals" || sp.view === "today" || sp.view === "plan" || sp.view === "approve" || sp.view === "calls" || sp.view === "tasks"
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
  const categories = actionCategoriesFor(db, member, now, false);
  const reminderCats = categories.filter((c) => c.group === "reminders");
  const pendingCats = categories.filter((c) => c.group === "pending");
  const moved = movedByOthers(db, member.id);
  const thanks = thanksToSend(db, member.id, now);
  const openCategory = sp.panel === "category" && sp.on ? categories.find((c) => c.key === sp.on) ?? null : null;
  const myTasksAll = db.tasks.filter((t) => t.assigneeId === member.id);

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
          return { messageId: m.id, candidate: iv?.candidateName ?? m.subject, where: pos?.title ?? "", by: m.createdBy ?? "" };
        });
  const leadDecisions = leadView
    ? leadView.counts.plansAwaitingApproval + leadView.counts.taskApprovalsPending + leadView.counts.extensionRequestsPending + removals.length + rejections.length
    : 0;

  const tabs = leadMode
    ? [
        { key: "overview", label: "Overview", href: "/", count: leadDecisions },
        { key: "plans", label: "Team plans", href: "/?view=plans", count: leadView?.counts.plansAwaitingApproval ?? 0 },
        { key: "team", label: "Team tasks", href: "/?view=team", count: leadView?.counts.teamOpenTasks ?? 0 },
        { key: "approvals", label: "Approvals", href: "/?view=approvals", count: leadView?.counts.taskApprovalsPending ?? 0 },
        { key: "today", label: "My own work", href: "/?view=today", count: w.counts.today },
        { key: "plan", label: "My plan", href: "/?view=plan", count: myPlan?.items.length ?? 0 },
        { key: "approve", label: "Drafts", href: "/?view=approve", count: w.counts.approve },
      ]
    : [
        { key: "overview", label: "Overview", href: "/", count: w.late },
        { key: "today", label: "Today", href: "/?view=today", count: w.counts.today },
        { key: "tasks", label: "Tasks", href: "/?view=tasks", count: w.counts.tasks },
        { key: "plan", label: "Plan the Day", href: "/?view=plan", count: myPlan?.items.length ?? 0 },
        { key: "approve", label: "Drafts", href: "/?view=approve", count: w.counts.approve },
        { key: "calls", label: "Calls", href: "/?view=calls", count: w.counts.calls },
      ];
  const titles: Record<string, string> = {
    overview: greetingFor(now) + ", " + firstName(member.name),
    plans: "Team Day Plans",
    team: "Team tasks & assignments",
    approvals: "Approval queue",
    today: greetingFor(now) + ", " + firstName(member.name),
    plan: "Plan the Day",
    approve: "Drafts to send",
    calls: "Calls",
    tasks: "Tasks",
  };
  const subs: Record<string, string> = {
    overview: leadMode ? `Team overview · Daily management · ${dayShort(now)}` : `Your daily workspace · ${dayShort(now)}`,
    plans: `${leadView?.counts.plansAwaitingApproval ?? 0} awaiting approval · ${todayDate}`,
    team: `${leadView?.counts.teamOpenTasks ?? 0} open team tasks · ${leadView?.counts.teamOverdueTasks ?? 0} overdue · ${dayShort(now)}`,
    approvals: `${leadView?.counts.taskApprovalsPending ?? 0} task sign-off(s) awaiting your decision · ${dayShort(now)}`,
    today: `${w.counts.today} ${w.counts.today === 1 ? "thing" : "things"} today · ${w.late} pending · ${dayShort(now)}`,
    plan: `Colombo date ${todayDate}${leadMode ? "" : " · Submit to your Ops Lead for approval"}`,
    approve: `${w.counts.approve} ${w.counts.approve === 1 ? "draft waits" : "drafts wait"} for you · ${dayShort(now)}`,
    calls: `${w.counts.calls} to make · ${dayShort(now)}`,
    tasks: `${w.counts.tasks} ${w.counts.tasks === 1 ? "task" : "tasks"} · ${w.board.late.length} to follow up · ${dayShort(now)}`,
  };

  const needs = w.doFirst.filter((r) => r.tone !== "danger").length;
  const first = w.doFirst[0];
  // Where it stands = AURA's suggestion (18 Dec, owner): the rules choose what comes first (lib/whatFirst, so a
  // broken model can never change what is urgent); AURA explains why in one line, only when asked (the 3 Nov rule:
  // never on render), and the answer is kept for the day so the next visit reads it for nothing.
  const dayFirst = whatFirst(dayItems(db, member.id, now));
  const auraWhy = dayFirst ? whyFirstKept(db, whatFirstKey(member.id, colomboDate(now), dayFirst.first)) : null;
  const auraOff = aiOffReason(anyKeySet(), aiSwitches(db).on);
  const auraPart = !dayFirst ? null : auraWhy ? (
    <div className="flex flex-col gap-1">
      <p className="t-micro flex items-center gap-1.5 text-ink-3">
        <Icon name="sparkle" size={14} />
        AURA suggests
      </p>
      <p className="t-small text-ink-inverse">{auraWhy}</p>
    </div>
  ) : auraOff ? (
    <p className="t-small text-ink-3">AURA can explain why this comes first once AI is switched on. {auraOff}</p>
  ) : (
    <form action={explainFirst}>
      <button className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-2 text-[12px] font-medium leading-4 text-ink-inverse hover:bg-white/10">
        <Icon name="sparkle" size={14} />
        Ask AURA why this first
      </button>
    </form>
  );
  const endOfDay = dayBounds(now).end;

  const cols = [
    { key: "late", label: "Follow Up", dot: "bg-danger" },
    { key: "today", label: "Today", dot: "bg-ink-3" },
    { key: "waits", label: "Waiting for", dot: "bg-warn" },
    { key: "later", label: "Later", dot: "bg-ink-3" },
    { key: "done", label: "Completed", dot: "bg-brand" },
  ] as const;
  // ── The board: the ops person's Tasks tab, and the Lead's My own work (16 Dec) ──
  const boardBack = leadMode ? "/?view=" + view : "/?view=tasks";
  const board = (
    <Card title="Board" sub={"Drag a card to another column to move it. Today holds " + (leadMode ? "what is in the plan you started." : "what your Lead approved in your plan.")}>
      <TaskDrag className="flex gap-4 overflow-x-auto pb-2">
        {cols.map((col) => (
          <div key={col.key} id={"col-" + col.key} data-column={col.key} className="flex min-w-[260px] flex-1 flex-col gap-3 rounded-[18px] bg-sunk p-3">
            <p className="t-body-m flex items-center gap-2 px-1">
              <span aria-hidden="true" className={"size-2 rounded-full " + col.dot} />
              <span className="flex-1">{col.label}</span>
              <span className="t-small text-ink-3">{w.board[col.key].length}</span>
            </p>
            {/* Each column scrolls under its own heading (owner, 15 Dec). */}
            <div className="flex max-h-[62vh] min-h-[80px] flex-col gap-3 overflow-y-auto">
            {col.key === "done" &&
              w.board.done.map((t) => {
                const full = db.tasks.find((x) => x.id === t.key);
                const prog = stepProgress(full?.steps);
                return (
                  <article key={t.key} className="flex flex-col gap-1 rounded-[14px] bg-surface p-3.5">
                    <span className={"t-label w-fit rounded-full px-2.5 py-1 " + ACTIVITY[t.activity].chip}>{ACTIVITY[t.activity].label}</span>
                    <Link scroll={false} href={panel("task-detail", t.key)} className="t-body-m text-left hover:text-brand hover:underline">
                      {t.title}
                    </Link>
                    <p className="t-small text-ink-2">{t.sub}</p>
                    <p className="t-small text-ink-3">{t.due}</p>
                    {prog.total > 0 && (
                      <span className="t-small w-fit rounded-full bg-sunk px-2.5 py-0.5 text-ink-2">
                        {prog.done}/{prog.total} steps done
                      </span>
                    )}
                    <div className="pt-2">
                      <Link href={"/tasks/" + t.key} className={ghost}>
                        Open and update
                      </Link>
                    </div>
                  </article>
                );
              })}
            {col.key !== "done" && w.board[col.key].map((t) => {
              const full = db.tasks.find((x) => x.id === t.key);
              const prog = stepProgress(full?.steps);
              return (
              <article key={t.key} data-card={t.key} draggable className="flex cursor-grab flex-col gap-1 rounded-[14px] bg-surface p-3.5 active:cursor-grabbing">
                <span className={"t-label w-fit rounded-full px-2.5 py-1 " + ACTIVITY[t.activity].chip}>{ACTIVITY[t.activity].label}</span>
                <Link scroll={false} href={panel("task-detail", t.key)} className="t-body-m text-left hover:text-brand hover:underline">
                  {t.title}
                </Link>
                <p className="t-small text-ink-3">{t.sub}</p>
                {t.byLead && <ByLeadBadge />}
                {t.status && <StatusSelect taskId={t.key} status={t.status} />}
                <p className={"t-small " + (col.key === "late" ? "text-danger" : col.key === "waits" ? "text-warn" : "text-ink-3")}>{t.due}</p>
                {finishOf(t.key)}
                {prog.total > 0 && (
                  <Link
                    scroll={false}
                    href={panel("task-detail", t.key)}
                    className="t-small mt-0.5 w-fit rounded-full bg-bg-brand px-2.5 py-0.5 font-medium text-brand hover:underline"
                  >
                    {prog.done}/{prog.total} steps · {prog.left} left
                  </Link>
                )}
                <div className="flex flex-wrap items-start gap-2 pt-2">
                  <Link scroll={false} href={panel("task-detail", t.key)} className={ghost}>
                    Details
                  </Link>
                  {/* Done opens the task: nothing closes without a line about what happened. */}
                  {col.key !== "waits" && (
                    <Link href={"/tasks/" + t.key} className={ghost}>
                      Done
                    </Link>
                  )}
                  <details className="w-full">
                    <summary className={ghost + " inline-flex cursor-pointer"}>Move to</summary>
                    <form action={snoozeTaskAction} className="mt-2 flex flex-col gap-2">
                      <input type="hidden" name="taskId" value={t.key} />
                      <input type="hidden" name="back" value={boardBack} />
                      <label className="t-small flex flex-col gap-1 text-ink-3">
                        Move to
                        <select name="to" defaultValue="today" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink">
                          <option value="today">Today</option>
                          <option value="tomorrow">Tomorrow</option>
                        </select>
                      </label>
                      <label className="t-small flex flex-col gap-1 text-ink-3">
                        Or a date (this wins)
                        <input type="date" name="date" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink" />
                      </label>
                      {t.system && (
                        <label className="t-small flex flex-col gap-1 text-ink-3">
                          Reason
                          <input name="reason" placeholder="Why it is moving later than its deadline" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink" />
                        </label>
                      )}
                      <button type="submit" className={ghost}>
                        Move
                      </button>
                    </form>
                  </details>
                  {full && !problemDeletingTask(member, full) && (
                    <>
                      <DeleteTaskForm taskId={t.key} back={boardBack} />
                      <DeleteTaskFields taskId={t.key} />
                    </>
                  )}
                </div>
              </article>
              );
            })}
            </div>
            {w.board[col.key].length === 0 && <p className="t-small px-1 text-ink-3">Nothing here.</p>}
          </div>
        ))}
      </TaskDrag>
    </Card>
  );

  // ── Today ──
  const today = (
    <>
      <StatStrip
        stats={[
          { label: "Pending", href: "/?view=tasks#col-late", value: w.late, caption: w.oldestLate ? "oldest " + w.oldestLate : "nothing overdue", tone: w.late ? "danger" : "ink" },
          { label: "Drafts", href: "/?view=approve", value: w.counts.approve, caption: "to read and send", tone: w.counts.approve ? "warn" : "ink" },
          { label: "Calls", href: "/?view=calls", value: w.counts.calls, caption: w.calls[0] ? (w.calls[0].tone === "danger" ? w.calls[0].tag : "next " + w.calls[0].tag) : "none to make" },
          { label: "Meetings today", href: "/calendar", value: w.meetings.length, caption: w.meetings[0] ? clockOf(w.meetings[0].at) : "none today", tone: w.meetings.length ? "info" : "ink" },
          { label: "Waiting on others", href: "/?view=tasks#col-waits", value: w.waitsCount, caption: "explicit dependencies" },
        ]}
      />
      {leadMode && board}
      {(thanks.length > 0 || moved.length > 0) && (
      <div className="grid items-start gap-5 md:grid-cols-2">
      {thanks.length > 0 && (
        <Card title="Thank-you emails to send" sub="Candidates who attended an interview this week on your positions and have not been thanked yet.">
          <div className="flex flex-col divide-y divide-rule">
            {thanks.map((t) => (
              <div key={t.interviewId} className="-mx-2 flex flex-col gap-3 rounded-[12px] px-2 py-3 hover:bg-sunk">
                <div className="min-w-0">
                  <p className="t-body-m flex items-center gap-2 text-ink">
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-followup" />
                    <span className="truncate">Thank {t.candidateName} for attending</span>
                  </p>
                  <p className="t-small mt-0.5 truncate pl-4 text-ink-3">
                    {stageLabel(t.round)} · {db.positions.find((p) => p.id === t.positionId)?.title ?? "Position"} · attended {dayShort(t.attendedAt)}
                  </p>
                </div>
                <div className="pl-4">
                  <Link
                    href={"/positions/" + t.positionId + "?view=interviews&panel=email-thank-you&on=" + t.interviewId}
                    className="inline-flex rounded-full bg-sunk px-4 py-2 text-[13px] font-medium text-ink hover:bg-rule"
                  >
                    Write thank-you
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {moved.length > 0 && (
        <Card title="Interviews moved by someone else" sub="On your positions. Acknowledge once you have seen the new time.">
          <div className="flex flex-col divide-y divide-rule">
            {moved.map((m) => (
              <div key={m.interviewId} className="-mx-2 flex flex-col gap-3 rounded-[12px] px-2 py-3 hover:bg-sunk">
                <div className="min-w-0">
                  <p className="t-body-m flex items-center gap-2 text-ink">
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-meet" />
                    <span className="truncate">{m.candidateName} · {stageLabel(m.round)} moved</span>
                  </p>
                  <p className="t-small mt-0.5 truncate pl-4 text-ink-3">
                    {dayShort(m.from)}, {clockOf(m.from)} → {dayShort(m.to)}, {clockOf(m.to)} · {m.reason} · moved by {db.members.find((x) => x.id === m.by)?.name ?? "someone"}
                  </p>
                </div>
                <form action={acknowledgeRescheduleAction} className="pl-4">
                  <input type="hidden" name="interviewId" value={m.interviewId} />
                  <input type="hidden" name="back" value={view === "today" ? "/?view=today" : "/"} />
                  <button type="submit" className="rounded-full bg-sunk px-4 py-2 text-[13px] font-medium text-ink hover:bg-rule">Acknowledge</button>
                </form>
              </div>
            ))}
          </div>
        </Card>
      )}
      </div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <ActionCategoryCard
          title="Reminders & Follow-ups"
          sub="Click any row or count to open the exact task or full filtered list."
          categories={reminderCats}
          panelHrefFor={(key) => panel("category", key)}
        />
        <ActionCategoryCard
          title="Pending Actions"
          sub="CV submissions, agreements, lead approvals and approaching deadlines."
          categories={pendingCats}
          panelHrefFor={(key) => panel("category", key)}
        />
      </div>
      <div className="grid items-start gap-[22px] pg-lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Do first" sub="Pending first, then what needs you today. Each has one button.">
          {w.doFirst.length === 0 ? (
            <EmptyState icon="check" title="Nothing is waiting on you.">
              A new task, a draft or an email will appear here first.
            </EmptyState>
          ) : (
            w.doFirst.map((r) => (
              <AttentionRow key={r.key} row={r}>
                {r.taskId && finishOf(r.taskId)}
                {r.byLead && <ByLeadBadge />}
                {r.taskId && r.status && <StatusSelect taskId={r.taskId} status={r.status} />}
              </AttentionRow>
            ))
          )}
          {w.waitsCount > 0 && (
            <p className="t-small text-ink-3">
              {w.waitsCount} more {w.waitsCount === 1 ? "thing waits" : "things wait"} on somebody else or {w.waitsCount === 1 ? "is" : "are"} not due today.
            </p>
          )}
        </Card>
        <div className="flex flex-col gap-5">
          <StandsCard
            line={standsLine(w.late, needs)}
            sub={first ? `Clear ${first.title} first: ${first.line}`.slice(0, 160) : "A new task, a draft or an email will appear here."}
            action={first?.button ? { ...first.button, label: "Start with " + (first.title.split(" · ")[0] ?? first.title) } : null}
            ai={auraPart}
          />
          <RailCard title="Today by time">
            {w.timeline.length === 0 ? (
              <p className="t-small text-ink-3">No meeting or call is booked for a time today.</p>
            ) : (
              w.timeline.map((s) => <Slot key={s.key} time={clockOf(s.at)} title={s.title} sub={s.sub} />)
            )}
          </RailCard>
          <RailCard title="My clients today">
            {w.clientsToday.length === 0 ? (
              <p className="t-small text-ink-3">Nothing is waiting on a client today.</p>
            ) : (
              w.clientsToday.map((c) => (
                <div key={c.name} className="flex gap-3">
                  <span className="flex pt-1.5">
                    <span aria-hidden="true" className={"size-1.5 rounded-full " + TONE_DOT[c.tone]} />
                  </span>
                  <p className="t-small w-[70px] shrink-0 text-ink-3">{c.name}</p>
                  <p className="t-small min-w-0 flex-1 text-ink">{c.line}</p>
                </div>
              ))
            )}
          </RailCard>
          {/* 26 Nov (Nov 25 ops meeting): what I own, and what it is worth. */}
          <Card title="My positions" right={w.myPositionTotals.length ? <span className="t-small text-ink-2">{w.myPositionTotals.map((t) => (t.currency + " " + t.amount.toLocaleString("en-US")).trim()).join(" + ")}</span> : undefined}>
            {w.myPositions.length === 0 ? (
              <p className="t-small text-ink-3">No open positions are yours yet.</p>
            ) : (
              w.myPositions.map((p) => (
                <Link key={p.id} href={p.href} className="flex items-center gap-3">
                  <span className="t-micro w-[52px] shrink-0 rounded-full bg-sunk px-2 py-1 text-center text-ink-2">{p.role}</span>
                  <span className="t-small min-w-0 flex-1 truncate text-ink">
                    {p.title}
                    {p.client && <span className="text-ink-3"> · {p.client}</span>}
                  </span>
                  <span className="t-small shrink-0 text-ink-2">{p.value === null ? "—" : (p.currency + " " + p.value.toLocaleString("en-US")).trim()}</span>
                </Link>
              ))
            )}
          </Card>
          <Card title="Testimonials to ask for">
            {w.testimonialsPending.length === 0 ? (
              <p className="t-small text-ink-3">No testimonials pending right now.</p>
            ) : (
              w.testimonialsPending.map((t) => (
                <Link key={t.id} href={t.href} className="flex items-center gap-3">
                  <span className="t-small min-w-0 flex-1 truncate text-ink">
                    {t.candidate}
                    {t.client && <span className="text-ink-3"> · {t.client}</span>}
                  </span>
                  <span className="t-small shrink-0 text-ink-3">{t.sides.join(" and ")}</span>
                </Link>
              ))
            )}
          </Card>
        </div>
      </div>
    </>
  );

  // ── Drafts ──
  const counts = draftCounts(w.drafts);
  // A draft-kind number shows only that kind (18 Dec); "Show all" puts the list back.
  const kindNow = counts.find((k) => k.key === sp.kind) ?? null;
  const shown = kindNow ? w.drafts.filter((m) => draftKind(m) === kindNow.key) : w.drafts;
  const picked = shown.find((m) => m.id === sp.d) ?? shown[0];
  const kindWord = (m: (typeof w.drafts)[number]) => DRAFT_KINDS.find((k) => k.key === draftKind(m))?.tag ?? "Message";
  const approve = (
    <>
      <StatStrip stats={counts.map((k) => ({ label: k.what, value: k.count, caption: k.caption, href: "/?view=approve&kind=" + k.key + "#drafts", tone: k.key === "chases" && k.count ? ("warn" as const) : ("ink" as const) }))} />
      {myPlan && myPlan.items.length > 0 && (
        <Card
          title={(myPlan.state === "draft" ? "Day plan draft" : "Day plan") + " · " + todayDate}
          sub={myPlan.items.length + (myPlan.items.length === 1 ? " task" : " tasks") + " · " + PLAN_STATE_LABEL[myPlan.state]}
          right={<Link href="/?view=plan" className={ghost}>Edit plan</Link>}
        />
      )}
      <div className="grid items-start gap-[22px] pg-lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          id="drafts"
          title={kindNow ? kindNow.what + " waiting for you" : "Waiting for you"}
          sub={kindNow ? "Showing " + kindNow.what.toLowerCase() + " only." : "Check each draft. Each has one button."}
          right={
            w.routine.length > 0 ? (
              <form action={approveAllRoutine}>
                <input type="hidden" name="back" value={here} />
                <button title="Sends every draft made from a template somebody approved once. Nothing hand-written." className={solid + "flex items-center gap-1.5"}>
                  <Icon name="check" size={14} />
                  Send all routine ({w.routine.length})
                </button>
              </form>
            ) : undefined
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
            shown.map((m) => {
              const l = draftLine(m);
              return (
                <div key={m.id} className={"flex items-center gap-[18px] rounded-[18px] px-5 py-4 max-md:flex-wrap " + "bg-sunk"}>
                  <p className="flex w-[150px] shrink-0 items-center">
                    <span className={"t-label rounded-full px-2.5 py-1 " + ACTIVITY[DRAFT_ACTIVITY[draftKind(m)]].chip}>{kindWord(m)}</span>
                  </p>
                  <Link href={"/?view=approve&d=" + m.id + (kindNow ? "&kind=" + kindNow.key : "")} scroll={false} className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="t-body-m truncate">{l.title}</span>
                    <span className="t-small truncate text-ink-2">{l.line}</span>
                  </Link>
                  {m.channel === "group_post" ? (
                    <CopyButton text={m.body} label="Copy" className={ghost} />
                  ) : (
                    <form action={approveAndSend}>
                      <input type="hidden" name="messageId" value={m.id} />
                      <input type="hidden" name="back" value={here} />
                      <button className={ghost}>Send</button>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </Card>
        <div className="flex flex-col gap-5">
          <StandsCard
            line={w.drafts.length ? `${w.drafts.length} ${w.drafts.length === 1 ? "draft" : "drafts"}, ${w.routine.length} routine.` : "Nothing to send."}
            sub={w.drafts[0] ? `The oldest is ${draftLine(w.drafts[0]).title}.` : "Nothing reaches a client until you send it."}
          />
          {picked && (
            <RailCard title="Draft">
              <h3 className="text-[19px] font-medium leading-[26px]">{draftLine(picked).title}</h3>
              <div className="flex flex-col gap-2.5">
                {picked.body
                  .trim()
                  .split(/\n\s*\n/)
                  .map((para, i) => (
                    <p key={i} className="t-small whitespace-pre-wrap text-ink-2">
                      {para}
                    </p>
                  ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {picked.channel === "group_post" ? (
                  <>
                    <CopyButton text={picked.body} label="Copy the message" className={solid} />
                    <p className="t-small basis-full text-ink-3">Nothing can send this: copy it, then post it yourself.</p>
                  </>
                ) : (
                  <form action={approveAndSend}>
                    <input type="hidden" name="messageId" value={picked.id} />
                    <input type="hidden" name="back" value={here} />
                    <button className={solid}>Send</button>
                  </form>
                )}
                <Link href={"/messages/" + picked.id} className={ghost}>
                  Edit
                </Link>
              </div>
            </RailCard>
          )}
        </div>
      </div>
    </>
  );

  // ── Calls ──
  const late = w.calls.filter((r) => r.tone === "danger");
  const dueToday = w.calls.filter((r) => r.tone !== "danger" && r.at < endOfDay);
  const done = w.doneCalls.length;
  const calls = (
    <>
      <StatStrip
        stats={[
          { label: "To call", href: "#to-call", value: w.calls.length, caption: late.length + " is pending", tone: late.length ? "danger" : "ink" },
          { label: "Due today", href: "#to-call", value: dueToday.length, caption: dueToday.map((r) => r.tag).slice(0, 2).join(" and ") || "none", tone: dueToday.length ? "warn" : "ink" },
          { label: "Done today", href: "#done-today", value: done, caption: done ? "since " + clockOf(w.doneCalls[0].at) : "none yet", tone: done ? "ok" : "ink" },
        ]}
      />
      <div className="grid items-start gap-[22px] pg-lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card id="to-call" title="To call" sub="Pending first, then by time. Each has one button.">
          {w.calls.length === 0 ? (
            <EmptyState icon="phone" title="Nobody is waiting on a call.">
              A call task appears here when the desk sets one.
            </EmptyState>
          ) : (
            w.calls.map((r) => (
              <AttentionRow key={r.key} row={r}>
                {r.taskId && (
                  <Link href={panel("write-result", r.taskId)} scroll={false} className="t-small shrink-0 text-ink-3 underline hover:text-ink">
                    Already called?
                  </Link>
                )}
              </AttentionRow>
            ))
          )}
        </Card>
        <div className="flex flex-col gap-5">
          <StandsCard
            line={w.calls.length ? `${w.calls.length} ${w.calls.length === 1 ? "call" : "calls"}${late.length ? `, ${late.length} pending.` : "."}` : "No calls to make."}
            sub={w.calls[0] ? `${w.calls[0].title} is the oldest: ${w.calls[0].tag}.` : "Calls stay human: a person rings, then writes it down."}
          />
          <RailCard id="done-today" title="Done today">
            {w.doneCalls.length === 0 ? (
              <p className="t-small text-ink-3">No call written down yet today.</p>
            ) : (
              w.doneCalls.map((c) => (
                <div key={c.key} className="flex gap-3">
                  <span className="flex pt-1.5">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                  </span>
                  <p className="t-small w-[44px] shrink-0 text-ink-3">{clockOf(c.at)}</p>
                  <p className="t-small min-w-0 flex-1 text-ink">
                    {c.who} · {c.line}
                  </p>
                </div>
              ))
            )}
          </RailCard>
        </div>
      </div>
    </>
  );

  // ── Tasks ──
  const firstTask = w.board.late[0] ?? w.board.today[0];
  const tasks = (
    <>
      <StatStrip
        stats={[
          { label: "Follow Up", href: "#col-late", value: w.board.late.length, caption: w.oldestLate ? "oldest " + w.oldestLate : w.board.late.length ? "marked Follow Up" : "nothing to follow up", tone: w.board.late.length ? "danger" : "ink" },
          { label: "Today", href: "#col-today", value: w.board.today.length, caption: w.board.today.filter((c) => c.button?.label === "Call").length + " are calls" },
          { label: "Waiting for", href: "#col-waits", value: w.board.waits.length, caption: "you wait on a client, candidate or Lead", tone: w.board.waits.length ? "warn" : "ink" },
          { label: "Later", href: "#col-later", value: w.board.later.length, caption: w.nextLater ? "next one " + w.nextLater : "nothing later" },
          { label: "Completed", href: "#col-done", value: w.board.done.length, caption: "in the last 7 days", tone: w.board.done.length ? "ok" : "ink" },
        ]}
      />
      <div className="grid items-start gap-[22px] pg-lg:grid-cols-[minmax(0,1fr)_360px]">
        {board}
        <div className="flex flex-col gap-5">
          <StandsCard
            line={w.board.late.length || w.board.today.length ? `${w.board.late.length} to follow up, ${w.board.today.length} today.` : "Nothing is due."}
            sub={w.board.waits.length ? `Clear the Follow Up tasks first. ${w.board.waits.length} wait for someone else and need nothing from you today.` : "Clear the Follow Up tasks first."}
          />
          {firstTask && (
            <RailCard title={firstTask.due.startsWith("Pending") ? "Oldest pending" : "Next"}>
              <h3 className="t-h2">{firstTask.title}</h3>
              <p className="t-small whitespace-pre-line text-ink-2">{firstTask.line}</p>
            </RailCard>
          )}
        </div>
      </div>
    </>
  );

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

  return (
    <div className="flex flex-col gap-[22px]">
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
      <div className={"flex flex-col gap-[22px] " + (view === "today" ? "max-md:hidden" : "")}>
        <PageTitle
          title={titles[view]}
          sub={subs[view]}
          tabs={tabs}
          active={view}
          right={view === "overview" ? <span className="rounded-full bg-brand/15 px-3 py-1 text-[12px] font-medium text-brand">{leadMode ? "Lead View" : "Team View"}</span> : undefined}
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
            const eod = myPlan?.eod ?? computeEodSummary(member.id, myPlan, db.tasks, db.calls, todayDate, "", "", now);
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
                  completed: eod.completedIds.length,
                  pending: eod.pendingIds.length,
                  carried: eod.carriedForwardIds.length,
                  followUps: eod.followUpsCompleted,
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

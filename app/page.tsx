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
import { computeEodSummary, nextPlanDateKey, pinnedToday, planDateKey } from "@/lib/dailyPlans";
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
    plan: "Plan the Day",
    approve: leadMode ? "Drafts to send" : "My Drafts to Send",
    calls: "Calls to Make",
    tasks: "My Tasks",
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
      <div className="grid items-start gap-[20px] pg-lg:grid-cols-2">
        <Card title="Do First Today" sub="Pending first, then what needs you today. Each has one button.">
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
        <div className="flex min-w-0 flex-col gap-[18px]">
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
          {!thanks.length && !moved.length && (
            <Card title="Thank-You Emails & Moved Interviews">
              <EmptyState icon="check" title="All caught up">No thank-you emails or interview changes need your attention.</EmptyState>
            </Card>
          )}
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
      <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-danger/15 bg-danger-soft px-[20px] py-[14px] text-danger">
        <Icon name="mail" size={20} />
        <p className="t-small flex-1">Rejection emails require Lead approval before sending. Group posts are copy-only.</p>
        <span className="t-label">{leadMode ? "Lead View" : "Locked · Lead Only"}</span>
      </div>
      <div className="grid items-start gap-[20px] pg-lg:grid-cols-[minmax(320px,1fr)_2fr] pg-2xl:grid-cols-[470px_minmax(0,1fr)]">
        <Card
          id="drafts"
          title={kindNow ? kindNow.what + " waiting for you" : "Your Draft Queue (" + shown.length + ")"}
          sub={kindNow ? "Showing " + kindNow.what.toLowerCase() + " only." : "Check each draft. Each has one button."}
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
          {picked && (
            <RailCard title={draftLine(picked).title}>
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
  const calls = (
    <>
      <Card id="to-call">
          {w.calls.length === 0 ? (
            <EmptyState icon="phone" title="Nobody is waiting on a call.">
              A call task appears here when the desk sets one.
            </EmptyState>
          ) : (
            w.calls.map((r) => (
              <AttentionRow key={r.key} row={r}>
                {r.taskId && (
                  <Link href={panel("write-result", r.taskId)} scroll={false} className="t-small shrink-0 rounded-full bg-brand px-4 py-2 text-white hover:bg-brand-strong">
                    Log Call Outcome
                  </Link>
                )}
              </AttentionRow>
            ))
          )}
        </Card>
    </>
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
              <Link href={panel("add-task")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                <Icon name="plus" size={14} />
                Assign task
              </Link>
            ) : view === "calls" ? (
              <Link href={panel("add-call")} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-strong">
                <Icon name="plus" size={14} />
                Log manual call
              </Link>
          ) : view === "approve" && w.routine.length > 0 ? (
              <form action={approveAllRoutine}>
                <input type="hidden" name="back" value={here} />
                <button title="Sends every draft made from a template somebody approved once. Nothing hand-written." className={solid + "flex items-center gap-1.5"}>
                  <Icon name="check" size={14} />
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

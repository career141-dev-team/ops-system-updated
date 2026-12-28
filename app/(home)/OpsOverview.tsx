import Link from "next/link";

import Icon from "@/app/Icon";
import { finishTask } from "@/app/actions";
import { submitDayPlanAction, submitEodSummaryAction } from "@/app/actions/dailyPlans";
import {
  addTaskRemarkAction,
  attachTaskFilesAction,
  reportTaskBlockerAction,
  requestDeadlineExtensionAction,
  updateTaskProgressAction,
} from "@/app/actions/tasks";
import { badge, Box, Field, Item, Legend, MailLine, More, Row, rowOk, Rows, rowView, TaskLine } from "@/app/(home)/LeadOverview";
import { panelInput, pillBrand, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { OpsDayPlan, OpsInterview, OpsTask } from "@/data/types";
import type { MailRow } from "@/lib/leadOverview";
import { clockOf, dayShort, dueLabel } from "@/lib/myWorkView";
import { priorityChip } from "@/lib/teamTasks";
import { assignedStatus, canSendPlan, interviewMode, planStatus, type ListRow, type OpsCounts, type PlanStatus } from "@/lib/opsOverview";

type IconName = Parameters<typeof Icon>[0]["name"];

const BACK = "/";
const PLAN_STEPS: PlanStatus[] = ["Pending Approval", "Approved", "Revision Required"];
const STEP_TONE: Record<PlanStatus, string> = {
  Draft: "bg-sunk text-ink-2",
  "Pending Approval": "bg-warn-soft text-warn",
  Approved: "bg-bg-brand text-brand",
  "Revision Required": "bg-danger-soft text-danger",
};
const PRIORITY_TONE = { High: "bg-danger-soft text-danger", Medium: "bg-warn-soft text-warn", Low: "bg-sunk text-ink-2" };
const STATUS_TONE = { "In Progress": "bg-info-soft text-info", "Not Started": "bg-sunk text-ink-2", Pending: "bg-warn-soft text-warn" };
const REMINDER_ICON: Record<string, IconName> = { candidate: "user", client: "building", confirm: "check", feedback: "chat", cv: "file", offer: "briefcase", deadline: "clock" };
const PENDING_ICON: Record<string, IconName> = { feedback: "chat", cvs: "file", client: "building", candidate: "user", docs: "file", offer: "briefcase", joining: "calendar" };

/**
 * The Ops person's Overview tab (21 Dec, the Ops lead's M1 mockup): the day on one page, and the work done from
 * it. Every card links into Today, Tasks, Plan the Day, Drafts and Calls, which stay as they are (B21).
 */
export function OpsOverview({
  date,
  counts,
  plan,
  taskOf,
  relatedOf,
  assigned,
  nameOf,
  reminders,
  pending,
  interviews,
  ivTab,
  mail,
  eod,
  note,
}: {
  date: string;
  counts: OpsCounts;
  plan: OpsDayPlan | null;
  taskOf: (id: string) => OpsTask | undefined;
  relatedOf: (t: OpsTask) => string;
  assigned: OpsTask[];
  nameOf: (id: string) => string;
  reminders: ListRow[];
  pending: ListRow[];
  interviews: { today: OpsInterview[]; upcoming: OpsInterview[]; position: (i: OpsInterview) => string; client: (i: OpsInterview) => string };
  ivTab: "today" | "upcoming";
  mail: MailRow[];
  eod: { completed: number; pending: number; carried: number; followUps: number; newRequests: number; sent: boolean };
  note?: string;
}) {
  const status = planStatus(plan);
  const items = [...(plan?.items ?? [])].sort((a, b) => a.order - b.order);
  const ivs = ivTab === "today" ? interviews.today : interviews.upcoming;
  const cards: { label: string; line: string; n: number; icon: IconName; tint: string; ink: string; href: string }[] = [
    { label: "Today's Tasks", line: "Open and due by tonight", n: counts.todayTasks, icon: "list", tint: "bg-brand-tint", ink: "text-brand", href: "/?view=tasks" },
    { label: "Completed", line: "Finished today", n: counts.completed, icon: "check", tint: "bg-sunk", ink: "text-ink", href: "/?view=tasks#col-done" },
    { label: "Pending", line: "Every open task of yours", n: counts.pending, icon: "clock", tint: "bg-warn-soft", ink: "text-warn", href: "/?view=tasks" },
    { label: "Overdue", line: "Past their deadline", n: counts.overdue, icon: "alert", tint: "bg-danger-soft", ink: "text-danger", href: "/?view=tasks#col-late" },
    { label: "Upcoming Interviews", line: "Today and the next 7 days", n: counts.interviews, icon: "calendar", tint: "bg-meet-soft", ink: "text-meet", href: "#interviews" },
    { label: "Follow-ups Due", line: "Candidate and client follow-ups due today", n: counts.followUpsDue, icon: "bell", tint: "bg-violet-soft", ink: "text-violet", href: "#reminders" },
  ];

  return (
    <div className="flex flex-col gap-[22px]">
      {/* What the last button did, kept in sight wherever on the page she pressed it. */}
      {note && (
        <p role="status" className="t-small fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 font-medium text-surface shadow-card">
          <Icon name="check" size={16} />
          {note}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className={"flex flex-col gap-2 rounded-[24px] px-6 py-5 ring-1 ring-card-line transition hover:brightness-[0.98] " + c.tint}>
            <span className="flex items-center gap-3">
              <Icon name={c.icon} size={24} className={c.ink} />
              <span className={"t-num " + c.ink}>{String(c.n).padStart(2, "0")}</span>
            </span>
            <span className="t-body-m text-ink">{c.label}</span>
            <span className="t-small text-ink-2">{c.line}</span>
          </a>
        ))}
      </div>

      {/* Plan the Day | My Assigned Tasks. */}
      <div className="grid gap-[22px] xl:grid-cols-2">
        <Box id="plan" icon="calendar" title="Plan the Day" sub="Create and organise your daily plan. Once you're ready, send it to the Lead for approval." href="/?view=plan">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-small text-ink-2">Plan status:</span>
            {PLAN_STEPS.map((s) => (
              <span key={s} className={badge + " " + (s === status ? STEP_TONE[s] + " ring-1 ring-current" : "bg-sunk text-ink-3")}>{s}</span>
            ))}
            {status === "Draft" && <span className={badge + " " + STEP_TONE.Draft}>Not sent yet</span>}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/?view=plan&panel=plan-task" className={pillSecondary}><Icon name="plus" />Add tasks</Link>
            <Link href="/?view=plan&panel=plan-task" className={pillSecondary}><Icon name="plus" />Add personal tasks</Link>
            <Link href="/?view=plan" className={pillSecondary}><Icon name="list" />Include tasks assigned by the Lead</Link>
            <Link href="/?view=plan" className={pillSecondary}><Icon name="refresh" />Rearrange task priorities</Link>
            <Link href="/?view=plan" className={pillSecondary}><Icon name="pen" />Edit the plan</Link>
          </div>
          {items.length === 0 ? (
            <p className="t-small rounded-[16px] bg-sunk px-4 py-3 text-ink-2">Nothing is in today&apos;s plan yet. Add tasks, then send it to the Lead.</p>
          ) : (
            <div className="overflow-x-auto rounded-[16px] ring-1 ring-rule">
              <table className="w-full min-w-[640px] text-left">
                <thead className="bg-sunk">
                  <tr className="t-micro text-ink-3">
                    {["Task", "Related to", "Priority", "Time", "Expected finish", "Remarks"].map((h) => (
                      <th key={h} className="px-3 py-3 font-medium first:pl-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="t-small text-ink">
                  {items.map((it) => {
                    const t = taskOf(it.taskId);
                    const word = priorityChip(t?.priority);
                    return (
                      <tr key={it.taskId} className="border-t border-rule align-top">
                        <td className="py-3 pl-4 pr-3">
                          {t ? <Link href={"/tasks/" + t.id} className="font-medium hover:underline">{t.title}</Link> : "A task that is gone"}
                          {t?.state === "done" && <span className="ml-2 text-brand">✓ done</span>}
                        </td>
                        <td className="px-3 py-3 text-ink-2">{t ? relatedOf(t) : "–"}</td>
                        <td className="px-3 py-3"><span className={badge + " " + PRIORITY_TONE[word]}>{word}</span></td>
                        <td className="whitespace-nowrap px-3 py-3">{it.estimatedMinutes ? (it.estimatedMinutes >= 60 ? it.estimatedMinutes / 60 + " hr" : it.estimatedMinutes + " min") : "–"}</td>
                        <td className="whitespace-nowrap px-3 py-3">{it.expectedFinishAt ? clockOf(it.expectedFinishAt) : "–"}</td>
                        <td className="px-3 py-3 text-ink-2">{it.remarks || "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {canSendPlan(plan) ? (
            <form action={submitDayPlanAction}>
              <input type="hidden" name="date" value={date} />
              <input type="hidden" name="back" value="/#plan" />
              <button type="submit" className={pillBrand}><Icon name="arrow-right" />Send plan to Lead</button>
            </form>
          ) : (
            <p className="t-small text-ink-2">
              {status === "Pending Approval" ? "The plan is submitted for approval." : status === "Approved" ? "The Lead approved your plan. Work from Today." : "Add tasks to send the plan."}
            </p>
          )}
        </Box>

        <Box id="assigned" icon="briefcase" title="My Assigned Tasks" sub="Tasks assigned by the Lead with deadlines and current status. Use ⋯ to update one." count={assigned.length} href="/?view=tasks">
          {assigned.length === 0 ? (
            <p className="t-small rounded-[16px] bg-sunk px-4 py-3 text-ink-2">Nobody has assigned you a task right now.</p>
          ) : (
            <More rows={assigned} render={(t) => <AssignedLine key={t.id} t={t} nameOf={nameOf} />} />
          )}
        </Box>
      </div>

      {/* Reminders | Pending Actions | Interviews. */}
      <div className="grid gap-[22px] lg:grid-cols-3">
        <Box id="reminders" icon="bell" title="Reminders & Follow-ups" count={reminders.reduce((n, r) => n + r.tasks.length, 0)} href="/?view=tasks">
          <ListRows rows={reminders} icons={REMINDER_ICON} nameOf={nameOf} />
          <Link href="/?view=plan&panel=plan-task" className={pillSecondary + " w-fit"}><Icon name="plus" />Add manual reminder</Link>
        </Box>
        <Box id="pending" icon="list" title="Pending Actions" count={pending.reduce((n, r) => n + r.tasks.length, 0)} href="/?view=tasks">
          <ListRows rows={pending} icons={PENDING_ICON} nameOf={nameOf} />
        </Box>
        <Box id="interviews" icon="calendar" title="Upcoming Interviews & Schedule" count={interviews.today.length + interviews.upcoming.length} href="/calendar">
          <div className="flex gap-2">
            {(["today", "upcoming"] as const).map((k) => (
              <Link key={k} href={"/?iv=" + k + "#interviews"} scroll={false} className={"rounded-full px-3.5 py-1.5 text-[13px] font-medium " + (ivTab === k ? "bg-ink text-surface" : "bg-sunk text-ink-2 hover:bg-rule")}>
                {k === "today" ? "Today's interviews" : "Upcoming interviews"} ({interviews[k].length})
              </Link>
            ))}
          </div>
          {ivs.length === 0 ? (
            <p className="t-small text-ink-3">{ivTab === "today" ? "No interview today." : "No interview in the next 7 days."}</p>
          ) : (
            <More rows={ivs} render={(i) => <InterviewLine key={i.id} i={i} position={interviews.position(i)} client={interviews.client(i)} />} />
          )}
          <p className="t-small text-ink-3">Includes interview time and venue, mode and meeting link, candidate and client details, and interview confirmation status.</p>
        </Box>
      </div>

      {/* Email & WhatsApp | End-of-Day Summary. */}
      <div className="grid gap-[22px] xl:grid-cols-[minmax(0,13fr)_minmax(0,7fr)]">
        <Box id="mail" icon="mail" title="Email & WhatsApp Action Tracker" sub="Track and manage actionable queries from Outlook and WhatsApp." count={mail.filter((m) => m.tone !== "green").length} href="/mail">
          <div className="t-small flex flex-wrap items-center gap-4 text-ink-2">
            <Legend tone="red" word="Overdue" />
            <Legend tone="amber" word="Pending" />
            <Legend tone="green" word="Completed" />
          </div>
          {mail.length === 0 ? (
            <p className="t-small text-ink-3">No email or WhatsApp message of yours waits for an answer.</p>
          ) : (
            <More rows={mail} first={6} render={(m) => <MailLine key={m.id} m={m} />} />
          )}
          <p className="t-small text-ink-3">Linked to original email or WhatsApp conversation.</p>
        </Box>

        <Box id="eod" icon="reports" title="End-of-Day Summary" sub="Filled by the system from your day; add the blockers and a note for the Lead." href="/?view=plan">
          <Rows>
            {(
              [
                ["Tasks completed", eod.completed],
                ["Tasks pending", eod.pending],
                ["Tasks carried forward", eod.carried],
                ["Follow-ups completed", eod.followUps],
                ["New requests received", eod.newRequests],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <span className="t-body text-ink">{label}</span>
                <span className={badge + " min-w-[52px] bg-bg-brand text-center font-semibold text-brand"}>{String(n).padStart(2, "0")}</span>
              </div>
            ))}
          </Rows>
          {eod.sent ? (
            <p className="t-small rounded-[14px] bg-bg-brand px-4 py-3 font-medium text-brand">Today&apos;s summary went to the Lead.</p>
          ) : (
            <form action={submitEodSummaryAction} className="flex flex-col gap-3">
              <input type="hidden" name="date" value={date} />
              <input type="hidden" name="back" value="/#eod" />
              <Field label="Issues / blockers">
                <textarea name="blockers" rows={2} placeholder="Anything that stopped you today" className={panelInput + " resize-none"} />
              </Field>
              <Field label="Remarks for the Lead">
                <textarea name="remarks" rows={2} placeholder="A note for the Lead" className={panelInput + " resize-none"} />
              </Field>
              <button type="submit" className={pillPrimary + " w-fit"}><Icon name="check" />Send summary to Lead</button>
            </form>
          )}
        </Box>
      </div>
    </div>
  );
}

function ListRows({ rows, icons, nameOf }: { rows: ListRow[]; icons: Record<string, IconName>; nameOf: (id: string) => string }) {
  return (
    <Rows>
      {rows.map((r) => (
        <Row key={r.key} icon={icons[r.key] ?? "list"} label={r.label} n={r.tasks.length} red={Boolean(r.red && r.tasks.length)}>
          {r.key === "feedback" && r.tasks[0]?.id.startsWith("iv:") ? (
            <More rows={r.tasks} render={(t) => <Item key={t.id} href={t.link ?? "/interviews"} left={t.title} right={dueLabel(t.dueAt)} />} />
          ) : (
            <More rows={r.tasks} render={(t) => <TaskLine key={t.id} id={t.id} title={t.title} meta={nameOf(t.assigneeId) + " · " + dueLabel(t.dueAt)} red={t.dueAt < Date.now()} />} />
          )}
        </Row>
      ))}
    </Rows>
  );
}

function InterviewLine({ i, position, client }: { i: OpsInterview; position: string; client: string }) {
  const at = i.at ?? 0;
  const mode = interviewMode(i);
  const confirmed = i.state === "reconfirmed";
  return (
    <div className="flex flex-col gap-1.5 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="t-body-m text-ink">
          {dayShort(at)}, {clockOf(at)} – {clockOf(at + (i.calendarLengthMin ?? 60) * 60_000)}
        </span>
        <span className={badge + " " + (confirmed ? "bg-bg-brand text-brand" : "bg-warn-soft text-warn")}>{confirmed ? "Confirmed" : "Pending Confirmation"}</span>
      </div>
      <p className="t-small text-ink">{position} · {i.candidateName} | {client}</p>
      <p className="t-small text-ink-3">
        {mode}
        {i.whereOrLink && (
          <>
            {" · "}
            {mode === "Online" && /^https?:\/\//i.test(i.whereOrLink) ? (
              <a href={i.whereOrLink} target="_blank" rel="noreferrer" className="text-info hover:underline">Meeting link</a>
            ) : (
              i.whereOrLink
            )}
          </>
        )}
      </p>
      <Link href={i.positionId ? "/positions/" + i.positionId + "?view=interviews" : "/interviews"} className="t-small w-fit font-medium text-brand hover:underline">Open the interview</Link>
    </div>
  );
}

/** One task the Lead gave her, with every action from the mockup under its ⋯ (each saves through the task's own rule). */
function AssignedLine({ t, nameOf }: { t: OpsTask; nameOf: (id: string) => string }) {
  const word = priorityChip(t.priority);
  const st = assignedStatus(t);
  const late = t.dueAt < Date.now();
  const back = "/#assigned";
  const hidden = (
    <>
      <input type="hidden" name="taskId" value={t.id} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <details className="group/task py-3.5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="t-body-m text-ink">{t.title}</p>
          <p className={"t-small " + (late ? "text-danger" : "text-ink-3")}>
            Assigned by {nameOf(t.createdBy ?? "")} · {dueLabel(t.dueAt)}{late ? " · overdue" : ""}
            {t.blockerNote ? " · blocker told" : ""}
            {t.extensionRequestedDueAt ? " · more time asked" : ""}
          </p>
        </div>
        <span className={badge + " " + PRIORITY_TONE[word]}>{word}</span>
        <span className={badge + " " + STATUS_TONE[st]}>{st}</span>
        <span className={rowView + " group-open/task:bg-ink group-open/task:text-surface"} aria-label="Actions">⋯</span>
      </summary>
      <div className="mt-3 grid gap-4 rounded-[16px] bg-sunk/70 p-4 md:grid-cols-2">
        <form action={updateTaskProgressAction} className="flex flex-col gap-2">
          {hidden}
          <Field label="Update task progress">
            <select name="workState" defaultValue={t.workState === "in_progress" || t.workState === "waiting" ? t.workState : "open"} className={panelInput}>
              <option value="open">Not started</option>
              <option value="in_progress">In progress</option>
              <option value="waiting">Pending (waiting on someone)</option>
            </select>
          </Field>
          <input name="waitingOn" placeholder="Waiting on whom? (for Pending)" defaultValue={t.waitingOn ?? ""} className={panelInput} />
          <button type="submit" className={rowView + " w-fit"}><Icon name="refresh" size={14} />Save progress</button>
        </form>
        <form action={finishTask} className="flex flex-col gap-2">
          {hidden}
          <Field label="Mark as completed">
            <input name="outcome" required placeholder="What happened?" className={panelInput} />
          </Field>
          <button type="submit" className={rowOk + " w-fit"}><Icon name="check" size={14} />Mark as completed</button>
        </form>
        <form action={addTaskRemarkAction} className="flex flex-col gap-2">
          {hidden}
          <Field label="Add remarks">
            <input name="remark" required placeholder="A remark for the Lead" className={panelInput} />
          </Field>
          <button type="submit" className={rowView + " w-fit"}><Icon name="chat" size={14} />Add remark</button>
        </form>
        <form action={attachTaskFilesAction} className="flex flex-col gap-2">
          {hidden}
          <Field label="Attach relevant files">
            <input type="file" name="files" multiple required className={panelInput} />
          </Field>
          <button type="submit" className={rowView + " w-fit"}><Icon name="file" size={14} />Attach</button>
        </form>
        <form action={requestDeadlineExtensionAction} className="flex flex-col gap-2">
          {hidden}
          <Field label="Request deadline extension">
            <input type="datetime-local" name="newDueAt" required className={panelInput} />
          </Field>
          <input name="reason" required minLength={3} placeholder="Why more time?" className={panelInput} />
          <button type="submit" className={rowView + " w-fit"}><Icon name="clock" size={14} />Ask the Lead</button>
        </form>
        <form action={reportTaskBlockerAction} className="flex flex-col gap-2">
          {hidden}
          <Field label="Notify the Lead of a blocker">
            <input name="blockerNote" required minLength={3} placeholder="What is blocking it?" className={panelInput} />
          </Field>
          <button type="submit" className={rowView + " w-fit text-danger"}><Icon name="alert" size={14} />Tell the Lead</button>
        </form>
        <Link href={"/tasks/" + t.id} className="t-small font-medium text-brand hover:underline md:col-span-2">Open the full task</Link>
      </div>
    </details>
  );
}

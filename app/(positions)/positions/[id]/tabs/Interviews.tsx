import Link from "next/link";

import { decideWithdrawalApprovalAction } from "@/app/actions/interviews";
import DragBoard from "@/app/ui/DragBoard";
import { Avatar, Card, EmptyState, pillGhost, pillPrimary } from "@/app/ui/figma";
import { listPendingApprovals } from "@/data/domains/approvals";
import { buildClientInterviewSchedule } from "@/lib/candidateTemplates";
import { ROUND_DECISIONS, slotAnswerFor } from "@/lib/interviews";
import { panelHref } from "@/lib/panel";
import { isLeadRole } from "@/lib/roles";
import { sendHref } from "@/lib/sendModal";
import {
  COLUMN_TITLES,
  type BoardColumn,
  columnOf,
  dragMoves,
  dayWords,
  ordinalRound,
  reconfirmNote,
  slotWords,
  timesThatFit,
} from "@/lib/roleInterviews";

import ComingUp from "./ComingUp";
import type { TabProps } from "./ctx";
import InterviewPanel, { INTERVIEW_PANELS } from "./interviews/panels";

const DOT: Record<BoardColumn, string> = { needs: "bg-warn", booked: "bg-info", waiting: "bg-brand", done: "bg-ink-3" };
const small = "inline-flex items-center rounded-full px-3 py-[7px] t-label";
const solid = small + " bg-ink text-ink-inverse";
const line = small + " border border-rule bg-surface text-ink hover:bg-sunk";

/** The role page's Interviews tab (v6 R1): the board, the rail, and the six panels that open over it. */
export default async function Interviews({ c, sp }: TabProps) {
  const { itsInterviews, position, now, me } = c;
  const path = `/positions/${position.id}`;
  const open = (panel: string, on?: string) => panelHref(path, sp, panel, on);
  const send = (kind: string, on: string) => sendHref(path, sp, kind, on);
  const columns: Record<BoardColumn, typeof itsInterviews> = { needs: [], booked: [], waiting: [], done: [] };
  for (const iv of itsInterviews) columns[columnOf(iv)].push(iv);

  const moved = itsInterviews.flatMap((iv) => (iv.reschedules ?? []).map((m) => ({ iv, m }))).sort((a, b) => b.m.at - a.m.at)[0] ?? null;
  const needing = columns.needs.length;

  // Phase 6: Client-safe screenshot schedule + Lead-approved withdrawal requests
  const scheduleMode = sp.schedule === "client";
  const roundFilter = sp.round ? Number(sp.round) : null;
  const dateFilter = sp.date?.trim() || null;
  const clientSchedule = scheduleMode
    ? buildClientInterviewSchedule(itsInterviews, position.title, {
        round: Number.isFinite(roundFilter) && roundFilter ? roundFilter : null,
        date: dateFilter,
      })
    : [];
  const roundsAvailable = [...new Set(itsInterviews.map((iv) => iv.round))].sort((a, b) => a - b);

  const allPending = await listPendingApprovals(null);
  const interviewMap = new Map(itsInterviews.map((iv) => [iv.id, iv]));
  const pendingWithdrawals = allPending
    .filter((a) => a.kind === "withdrawal" && a.subjectType === "interview" && interviewMap.has(a.subjectId))
    .map((a) => ({ approval: a, interview: interviewMap.get(a.subjectId)! }));

  return (
    <>
      {pendingWithdrawals.length > 0 && (
        <div className="mb-4 flex flex-col gap-2 rounded-[20px] border border-warn/30 bg-warn/10 px-5 py-4">
          <span className="t-micro text-warn">PENDING WITHDRAWAL APPROVALS ({pendingWithdrawals.length})</span>
          {pendingWithdrawals.map(({ approval, interview }) => (
            <div key={approval.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="t-body-m text-ink">
                  {interview.candidateName} — Round {interview.round}
                </p>
                <p className="t-small text-ink-2">
                  Reason: {approval.reason ?? "No reason recorded"} (outreach paused until Ops Lead decides)
                </p>
              </div>
              {isLeadRole(me) ? (
                <div className="flex items-center gap-2">
                  <form action={decideWithdrawalApprovalAction}>
                    <input type="hidden" name="approvalId" value={approval.id} />
                    <input type="hidden" name="interviewId" value={interview.id} />
                    <input type="hidden" name="decision" value="approved" />
                    <input type="hidden" name="back" value={`${path}?view=interviews`} />
                    <button type="submit" className={pillPrimary + " !py-1.5 !text-[12px]"}>
                      Approve withdrawal
                    </button>
                  </form>
                  <form action={decideWithdrawalApprovalAction}>
                    <input type="hidden" name="approvalId" value={approval.id} />
                    <input type="hidden" name="interviewId" value={interview.id} />
                    <input type="hidden" name="decision" value="rejected" />
                    <input type="hidden" name="back" value={`${path}?view=interviews`} />
                    <button type="submit" className={pillGhost + " !py-1.5 !text-[12px]"}>
                      Reject
                    </button>
                  </form>
                </div>
              ) : (
                <span className="t-small text-ink-3">Waiting for Ops Lead approval</span>
              )}
            </div>
          ))}
        </div>
      )}

      {scheduleMode ? (
        <section className="flex flex-col gap-4 rounded-[28px] bg-surface p-7 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="t-h2 text-ink">Interview Schedule — {position.title}</h2>
              <p className="t-small text-ink-3">
                Client-safe screenshot view · Asia/Colombo (IST) · Internal remarks, fees, and private contacts hidden
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${path}?view=interviews`} className={line}>
                Back to board
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${path}?view=interviews&schedule=client`}
              className={!roundFilter && !dateFilter ? solid : line}
            >
              All rounds
            </Link>
            {roundsAvailable.map((r) => (
              <Link
                key={r}
                href={`${path}?view=interviews&schedule=client&round=${r}`}
                className={roundFilter === r ? solid : line}
              >
                Round {r}
              </Link>
            ))}
          </div>
          {clientSchedule.length === 0 ? (
            <EmptyState icon="calendar" title="No scheduled interviews match this filter">
              Confirmed and pending interviews will appear here cleanly for client sharing.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule t-micro text-ink-3">
                    <th className="py-2.5 pr-4">Candidate</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Round</th>
                    <th className="py-2.5 pr-4">Date &amp; Time (IST)</th>
                    <th className="py-2.5 pr-4">Format</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule t-small">
                  {clientSchedule.map((row) => (
                    <tr key={row.interviewId}>
                      <td className="py-3 pr-4 t-body-m text-ink">{row.candidateName}</td>
                      <td className="py-3 pr-4 text-ink-2">{row.roleTitle}</td>
                      <td className="py-3 pr-4 text-ink-2">{row.roundLabel}</td>
                      <td className="py-3 pr-4 text-ink">{row.dateTimeColombo}</td>
                      <td className="py-3 pr-4 text-ink-2">{row.modeLabel}</td>
                      <td className="py-3">
                        <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] font-medium text-ink">
                          {row.confirmationStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
      <div className="flex items-start gap-[22px] max-pg-lg:flex-col">
        <div className="flex min-w-0 flex-1 flex-col gap-[22px] max-pg-lg:w-full">
          <Card
            title="Interviews"
            sub="You agree a time with the client and the candidate, then book it here."
            right={
              <Link href={`${path}?view=interviews&schedule=client`} className={line}>
                Client schedule
              </Link>
            }
          >
            {itsInterviews.length === 0 ? (
              <EmptyState icon="calendar" title="Nobody has been interviewed yet">
                An interview appears here when the client shortlists somebody from a CV set.
              </EmptyState>
            ) : (
              <DragBoard className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5" refusal="That card cannot move there. It goes one column forward, and a booked one only after its time.">
                {(Object.keys(columns) as BoardColumn[]).map((col) => {
                  const rows = columns[col];
                  const shown = col === "done" ? rows.slice(0, 4) : rows;
                  return (
                    <div key={col} data-column={col} className="flex flex-col gap-2.5 rounded-[20px] bg-sunk px-3 py-3.5">
                      <div className="flex items-center gap-2 px-1 pb-0.5">
                        <span className={"size-2 rounded-[4px] " + DOT[col]} />
                        <span className="t-body-m flex-1">{COLUMN_TITLES[col]}</span>
                        <span className="t-small text-ink-3">{rows.length}</span>
                      </div>
                      {rows.length === 0 && <p className="t-small rounded-[14px] border border-rule p-3.5 text-ink-3">None now</p>}
                      {shown.map((iv) => {
                        const moves = c.mayManage ? Object.fromEntries(Object.entries(dragMoves(iv, now)).map(([to, panel]) => [to, open(panel, iv.id)])) : {};
                        return (
                          <div key={iv.id} draggable={c.mayManage} data-moves={JSON.stringify(moves)} className={c.mayManage ? "cursor-grab active:cursor-grabbing" : undefined}>
                            <BoardCard iv={iv} col={col} now={now} open={open} send={send} />
                          </div>
                        );
                      })}
                      {rows.length > shown.length && <p className="t-small px-1 text-ink-3">{rows.length - shown.length} more</p>}
                    </div>
                  );
                })}
              </DragBoard>
            )}
            {moved && (
              <p className="t-small text-ink-3">
                Moved once: {moved.iv.candidateName.split(" ")[0]}, {slotWords(moved.m.from)} to {slotWords(moved.m.to)} ({moved.m.reason}).
              </p>
            )}
          </Card>
        </div>

        <div className="flex w-[360px] shrink-0 flex-col gap-5 max-pg-lg:w-full">
          <section className="flex flex-col gap-3 rounded-[28px] bg-ink p-6 text-ink-inverse">
            <p className="t-micro text-ink-3">WHERE IT STANDS</p>
            <p className="t-h2">{needing ? `${needing} ${needing === 1 ? "interview needs" : "interviews need"} a time.` : c.step.where + "."}</p>
            <p className="t-small text-ink-3">{c.step.waiting}</p>
          </section>

          <ComingUp c={c} />
        </div>
      </div>
      )}

      {INTERVIEW_PANELS.includes(sp.panel as (typeof INTERVIEW_PANELS)[number]) && !(sp.panel === "candidate-feedback" && !sp.on) && <InterviewPanel c={c} sp={sp} />}
    </>
  );
}

function BoardCard({ iv, col, now, open, send }: { iv: TabProps["c"]["itsInterviews"][number]; col: BoardColumn; now: number; open: (panel: string, on?: string) => string; send: (kind: string, on: string) => string }) {
  const first = iv.candidateName.split(" ")[0];
  const fit = timesThatFit(iv);
  const sub =
    col === "booked" && iv.at ? `${ordinalRound(iv.round)} · ${slotWords(iv.at)}` : col === "done" && iv.at ? `${ordinalRound(iv.round)} · ${dayWords(iv.at)}` : ordinalRound(iv.round);
  const note =
    col === "needs"
      ? fit.length
        ? `${fit.length} ${fit.length === 1 ? "time fits" : "times fit"} both`
        : iv.slots.length
          ? `${iv.slots.filter((at) => slotAnswerFor(iv, at) === null).length} of ${iv.slots.length} times not asked yet`
          : iv.scheduler === "client"
            ? "The client books this one"
            : "No times from the client yet"
      : col === "booked"
        ? (reconfirmNote(iv, now) ?? (iv.state === "reconfirmed" ? "Reconfirmed" : ""))
        : col === "waiting"
          ? "Held, the client has not decided"
          : iv.decision
            ? (ROUND_DECISIONS[iv.decision] ?? iv.decision)
            : iv.state === "withdrew"
              ? "The candidate withdrew"
              : iv.state === "cancelled"
              ? "Cancelled"
              : iv.state === "no_show"
                ? "Nobody came"
                : "";
  const noteTone = col === "needs" && fit.length ? "text-brand" : note.startsWith("Reconfirm ") ? "text-warn" : "text-ink-3";
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-surface p-3.5">
      <div className="flex items-center gap-2.5">
        <Avatar name={iv.candidateName} size="32" tone={col === "needs" ? "warn" : col === "booked" ? "info" : "neutral"} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-body-m truncate">{iv.candidateName}</span>
          <span className="t-small truncate text-ink-3">{sub}</span>
        </span>
      </div>
      {note && <p className={"t-small " + noteTone}>{note}</p>}
      <div className="flex flex-wrap gap-2">
        {col === "needs" && (
          <Link scroll={false} href={open(iv.scheduler === "client" ? "client-books-directly" : "find-a-time", iv.id)} className={solid}>
            {iv.scheduler === "client" ? "Record their date" : "Find a time"}
          </Link>
        )}
        {col === "needs" && fit.length > 0 && (
          <Link scroll={false} href={send("book-interview", iv.id)} className={line}>
            Preview &amp; book
          </Link>
        )}
        {col === "booked" && (
          <>
            <Link scroll={false} href={open("reconfirm", iv.id)} className={line}>
              Reconfirm
            </Link>
            <Link scroll={false} href={send("reconfirm", iv.id)} className={line}>
              Preview
            </Link>
            {iv.at !== null && iv.at < now && (
              <Link scroll={false} href={open("add-result", iv.id)} className={solid}>
                Add the result
              </Link>
            )}
          </>
        )}
        {col === "waiting" && (
          <Link scroll={false} href={open("add-result", iv.id)} className={solid}>
            Add the result
          </Link>
        )}
        {col === "done" && !iv.candidateFeedback && iv.state === "attended" && (
          <Link scroll={false} href={open("candidate-feedback", iv.id)} className={line}>
            {first}&apos;s feedback
          </Link>
        )}
        {col === "done" && iv.candidateFeedback && iv.state === "attended" && (
          <Link scroll={false} href={send("candidate-feedback", iv.id)} className={line}>
            Preview
          </Link>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";

import { decideWithdrawalApprovalAction, requestCandidateWithdrawalAction } from "@/app/actions/interviews";
import { updateCandidateCallStatusAction, updateCandidateDayOfStatusAction } from "@/app/actions/setWorkflow";
import CopyButton from "@/app/(home)/CopyButton";
import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import { Card, EmptyState, pillGhost, pillPrimary, pillSecondary, figmaField } from "@/app/ui/figma";
import { listPendingApprovals } from "@/data/domains/approvals";
import { buildClientInterviewSchedule } from "@/lib/candidateTemplates";
import {
  buildClientGroupScheduleText,
  buildFeedbackGroupShortlistText,
  buildInterviewGroupPostText,
} from "@/lib/interviewComms";
import { interviewRounds } from "@/lib/interviewRounds";
import { closeHref, panelHref } from "@/lib/panel";
import { isLeadRole } from "@/lib/roles";
import { slotWords } from "@/lib/roleInterviews";
import { isCandidateExternallyShortlisted } from "@/lib/setSubmissions";
import { shortlistCounts } from "@/lib/shortlistCounts";

import type { TabProps } from "./ctx";
import InterviewPanel, { INTERVIEW_PANELS } from "./interviews/panels";
import { RoundSection } from "./interviews/RoundTables";

const small = "inline-flex items-center rounded-full px-3 py-[7px] t-label";
const solid = small + " bg-ink text-ink-inverse";
const line = small + " border border-rule bg-surface text-ink hover:bg-sunk";

/**
 * The role page's Interviews tab (Pic 05, 15 Dec): the progress strip, what needs a look (a moved interview, withdrawals
 * waiting on the Lead), then a row of tables for each round and the finals. What a row can do is in its "..." menu.
 */
export default async function Interviews({ c, sp }: TabProps) {
  const { itsInterviews, itsSets, allCandidates, itsPlacements, position, me } = c;
  const path = `/positions/${position.id}`;

  const moved = itsInterviews.flatMap((iv) => (iv.reschedules ?? []).map((m) => ({ iv, m }))).sort((a, b) => b.m.at - a.m.at)[0] ?? null;
  const ackKey = moved ? moved.iv.id + "-" + moved.m.at : "";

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

  const rounds = interviewRounds(
    itsInterviews,
    pendingWithdrawals.map((p) => ({ interviewId: p.interview.id, requestedAt: p.approval.createdAt, reason: p.approval.reason })),
  );
  const sl = shortlistCounts({ candidates: allCandidates, sets: itsSets, interviews: itsInterviews });
  const joined = itsPlacements.filter((p) => p.state === "joined" || p.joinedAt).length;

  // 16 Dec Ops rule: Interviews tab shows ONLY externally shortlisted candidates.
  const externalShortlisted = itsSets
    .filter((s) => s.state !== "withdrawn")
    .flatMap((s) =>
      s.candidates
        .filter((x) => isCandidateExternallyShortlisted(x))
        .map((x) => ({
          setId: s.id,
          setNumber: s.setNumber,
          taName: x.taName ?? s.sentByTa ?? "",
          candidate: x,
          hasInterview: itsInterviews.some((iv) => iv.applicationTaId === x.applicationTaId),
        })),
    );
  const taOwnerName = position.primaryTaId
    ? c.db.members.find((m) => m.taUserId === position.primaryTaId || m.id === position.primaryTaId)?.name ?? null
    : externalShortlisted[0]?.taName || null;
  const scheduleRows = itsInterviews
    .filter((iv) => !["withdrew", "cancelled", "no_show"].includes(iv.state))
    .map((iv) => ({
      candidateName: iv.candidateName,
      round: iv.round,
      at: iv.at,
      format: iv.format,
      whereOrLink: iv.whereOrLink,
    }));
  const clientGroupText = buildClientGroupScheduleText({
    clientName: c.clientName,
    positionTitle: position.title,
    rows: scheduleRows,
  });
  const interviewGroupText = buildInterviewGroupPostText({
    clientName: c.clientName,
    positionTitle: position.title,
    taName: taOwnerName,
    rows: scheduleRows,
  });
  const feedbackGroupText = buildFeedbackGroupShortlistText({
    clientName: c.clientName,
    positionTitle: position.title,
    round: 1,
    candidateNames: externalShortlisted.map((x) => x.candidate.name),
  });
  const strip: [number, string, string?][] = [
    [sl.internal, "Internal shortlist"],
    [sl.external, "External shortlist", `${sl.externalSets} ${sl.externalSets === 1 ? "set" : "sets"}`],
    [rounds[1].interviews.length, "1st interviews"],
    [rounds[1].reschedules.length, "Reschedules"],
    [rounds[1].withdrawals.length, "Withdrawals"],
    [rounds[2].interviews.length, "2nd interviews"],
    [rounds[2].reschedules.length, "Reschedules"],
    [rounds[2].withdrawals.length, "Withdrawals"],
    [rounds[3].interviews.length, "Finals"],
    [joined, "Joined"],
  ];
  const shut = closeHref(path, sp);

  return (
    <>
      {scheduleMode ? (
        <section className="flex flex-col gap-4 rounded-[28px] bg-surface p-7 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="t-h2 text-ink">Interview Schedule — {position.title}</h2>
              <p className="t-small text-ink-3">
                Client-safe screenshot view · Sri Lanka time · Internal remarks, fees, and private contacts hidden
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
                    <th className="py-2.5 pr-4">Date &amp; Time (Sri Lanka time)</th>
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
        <>
          <Card title="Recruitment progress">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-5 pg-xl:grid-cols-10">
              {strip.map(([value, label, sub], i) => (
                <div key={i} className="flex flex-col">
                  <span className="text-[28px] font-light leading-[34px]">{value}</span>
                  <span className="t-small text-ink-2">{label}</span>
                  {sub && <span className="t-small text-ink-3">{sub}</span>}
                </div>
              ))}
            </div>
          </Card>

          {(moved && sp.ack !== ackKey) || pendingWithdrawals.length > 0 ? (
            <div className="grid gap-[22px] pg-lg:grid-cols-2">
              {moved && sp.ack !== ackKey && (
                <section className="flex flex-col gap-3 rounded-[28px] bg-warn-soft px-6 py-5">
                  <p className="t-h3">Rescheduled interview – reminder</p>
                  <p className="t-small text-ink-2">{moved.iv.candidateName} has been rescheduled ({moved.m.reason}).</p>
                  <p className="t-small flex flex-wrap items-center gap-2">
                    <span className="text-ink-2">Previous: {slotWords(moved.m.from)}</span>
                    <Icon name="arrow-right" size={13} />
                    <span className="rounded-full bg-bg-brand px-2.5 py-1 font-medium text-brand">New: {slotWords(moved.m.to)}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {/* shortcut: this only hides the banner for this view; remembering who acknowledged needs a field on the interview. */}
                    <Link scroll={false} href={`${path}?view=interviews&ack=${ackKey}`} className={solid}>
                      Acknowledge
                    </Link>
                    <Link href={`${path}/candidates/${encodeURIComponent(moved.iv.applicationTaId)}`} className={line}>
                      View candidate
                    </Link>
                  </div>
                </section>
              )}
              {pendingWithdrawals.length > 0 && (
                <section className="flex items-center gap-4 rounded-[28px] bg-bg-brand px-6 py-5">
                  <span className="min-w-0 flex-1">
                    <p className="t-h3">Withdrawal approval required</p>
                    <p className="t-small text-ink-2">Withdrawal requests need the Lead&apos;s approval. Candidates cannot be removed from the process directly.</p>
                  </span>
                  <Link scroll={false} href={panelHref(path, sp, "withdrawals")} className={pillSecondary + " shrink-0"}>
                    View pending ({pendingWithdrawals.length})
                  </Link>
                </section>
              )}
            </div>
          ) : null}

          {/* Ready to schedule: ONLY externally shortlisted candidates (16 Dec Ops meeting) */}
          <Card
            title={`External Shortlist · Ready for Interviews (${externalShortlisted.length})`}
            sub="Only externally shortlisted candidates appear here. Confirm by call, copy WhatsApp group texts, and book Teams meetings."
            right={
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton text={feedbackGroupText} label="Copy Feedback group" className={line} />
                <CopyButton text={clientGroupText} label="Copy Client group" className={line} />
                <CopyButton text={interviewGroupText} label="Copy Interview group" className={line} />
                <Link href={`${path}?view=interviews&schedule=client`} className={line}>
                  Client schedule view
                </Link>
              </div>
            }
          >
            {externalShortlisted.length === 0 ? (
              <EmptyState icon="calendar" title="No externally shortlisted candidates yet">
                Mark a candidate as External Shortlist on the Sets tab to schedule their interview here.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto rounded-[16px] border border-rule">
                <table className="t-small w-full min-w-[780px] text-left">
                  <thead className="bg-sunk text-ink-2">
                    <tr>
                      <th className="px-3 py-2 font-medium">Candidate</th>
                      <th className="px-3 py-2 font-medium">Set / TA</th>
                      <th className="px-3 py-2 font-medium">CV</th>
                      <th className="px-3 py-2 font-medium">Call confirmation</th>
                      <th className="px-3 py-2 font-medium">Day-of</th>
                      <th className="px-3 py-2 font-medium">Teams &amp; invite</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {externalShortlisted.map(({ setId, setNumber, taName, candidate: x, hasInterview }) => (
                      <tr key={setId + x.applicationTaId}>
                        <td className="px-3 py-2.5 font-medium text-ink">
                          <Link href={`${path}/candidates/${encodeURIComponent(x.applicationTaId)}`} className="hover:underline">
                            {x.name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-ink-2">
                          Set {setNumber}
                          {taName ? ` · ${taName}` : ""}
                        </td>
                        <td className="px-3 py-2.5">
                          {x.fileId ? (
                            <span className="inline-flex items-center gap-2">
                              <a href={`/api/files/${x.fileId}/view`} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                                View CV
                              </a>
                            </span>
                          ) : (
                            <span className="text-ink-3">No CV</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {c.mayManage ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  ["confirmed", "Confirmed"],
                                  ["no_answer", "No answer"],
                                  ["declined", "Declined"],
                                ] as const
                              ).map(([val, lbl]) => (
                                <form key={val} action={updateCandidateCallStatusAction}>
                                  <input type="hidden" name="positionId" value={position.id} />
                                  <input type="hidden" name="setId" value={setId} />
                                  <input type="hidden" name="applicationTaId" value={x.applicationTaId} />
                                  <input type="hidden" name="callStatus" value={val} />
                                  <input type="hidden" name="back" value={`${path}?view=interviews`} />
                                  <button
                                    type="submit"
                                    className={
                                      "rounded-full px-2.5 py-1 text-[11px] font-medium " +
                                      (x.callStatus === val
                                        ? "bg-ink text-ink-inverse"
                                        : "border border-rule bg-surface text-ink-2 hover:bg-sunk")
                                    }
                                  >
                                    {lbl}
                                  </button>
                                </form>
                              ))}
                            </div>
                          ) : (
                            <span className="text-ink-2">{x.callStatus ?? "pending"}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {c.mayManage ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  ["attending", "Attending"],
                                  ["not_reachable", "Not reachable"],
                                  ["withdrew", "Withdrew"],
                                ] as const
                              ).map(([val, lbl]) => (
                                <form key={val} action={updateCandidateDayOfStatusAction}>
                                  <input type="hidden" name="positionId" value={position.id} />
                                  <input type="hidden" name="setId" value={setId} />
                                  <input type="hidden" name="applicationTaId" value={x.applicationTaId} />
                                  <input type="hidden" name="dayOfStatus" value={val} />
                                  <input type="hidden" name="back" value={`${path}?view=interviews`} />
                                  <button
                                    type="submit"
                                    className={
                                      "rounded-full px-2.5 py-1 text-[11px] font-medium " +
                                      (x.dayOfStatus === val
                                        ? "bg-brand text-ink-inverse"
                                        : "border border-rule bg-surface text-ink-2 hover:bg-sunk")
                                    }
                                  >
                                    {lbl}
                                  </button>
                                </form>
                              ))}
                            </div>
                          ) : (
                            <span className="text-ink-2">{x.dayOfStatus ?? "pending"}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <Link
                            scroll={false}
                            href={panelHref(path, sp, "book") + "&meet=candidate&by=teams"}
                            className={hasInterview ? line : solid}
                          >
                            {hasInterview ? "Manage Teams" : "Schedule Teams"}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {itsInterviews.length === 0 ? null : (
            <>
              <RoundSection title="1st Interviews" bucket={rounds[1]} c={c} sp={sp} />
              {(rounds[2].interviews.length > 0 || sp.all === "2nd Interviews") && <RoundSection title="2nd Interviews" bucket={rounds[2]} c={c} sp={sp} />}
              {rounds[3].interviews.length > 0 && <RoundSection title="Finals" bucket={rounds[3]} c={c} sp={sp} final />}
            </>
          )}
        </>
      )}

      {sp.panel === "withdrawals" && (
        <PopupBox title="Withdrawals waiting for the Lead" sub={position.title} closeHref={shut} wide>
          {pendingWithdrawals.map(({ approval, interview }) => (
            <div key={approval.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3 last:border-0">
              <div className="min-w-0">
                <p className="t-body-m text-ink">
                  {interview.candidateName} — Round {interview.round}
                </p>
                <p className="t-small text-ink-2">Reason: {approval.reason ?? "No reason recorded"} (outreach paused until the Ops Lead decides)</p>
              </div>
              {isLeadRole(me) ? (
                <div className="flex items-center gap-2">
                  {(["approved", "rejected"] as const).map((decision) => (
                    <form key={decision} action={decideWithdrawalApprovalAction}>
                      <input type="hidden" name="approvalId" value={approval.id} />
                      <input type="hidden" name="interviewId" value={interview.id} />
                      <input type="hidden" name="decision" value={decision} />
                      <input type="hidden" name="back" value={`${path}?view=interviews`} />
                      <button type="submit" className={(decision === "approved" ? pillPrimary : pillGhost) + " !py-1.5 !text-[12px]"}>
                        {decision === "approved" ? "Approve withdrawal" : "Reject"}
                      </button>
                    </form>
                  ))}
                </div>
              ) : (
                <span className="t-small text-ink-3">Waiting for Ops Lead approval</span>
              )}
            </div>
          ))}
        </PopupBox>
      )}
      {sp.panel === "request-withdrawal" && c.mayManage && interviewMap.has(sp.on ?? "") && (
        <PopupBox title="Request a withdrawal" sub={interviewMap.get(sp.on!)!.candidateName} closeHref={shut}>
          <form action={requestCandidateWithdrawalAction} className="flex flex-col gap-3">
            <input type="hidden" name="interviewId" value={sp.on} />
            <input type="hidden" name="back" value={`${path}?view=interviews`} />
            <p className="t-small text-ink-3">The Ops Lead decides. Until then nothing more is sent to the candidate about this interview.</p>
            <label className="flex flex-col gap-1.5">
              <span className="t-small text-ink-3">Why the candidate is withdrawing</span>
              <textarea name="reason" required minLength={4} rows={3} className={figmaField} />
            </label>
            <button type="submit" className={pillPrimary + " self-start"}>
              Send for approval
            </button>
          </form>
        </PopupBox>
      )}
      {INTERVIEW_PANELS.includes(sp.panel as (typeof INTERVIEW_PANELS)[number]) && !(sp.panel === "candidate-feedback" && !sp.on) && <InterviewPanel c={c} sp={sp} />}
    </>
  );
}

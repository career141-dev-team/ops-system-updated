import Link from "next/link";

import { acknowledgeRescheduleAction, decideWithdrawalApprovalAction, requestCandidateWithdrawalAction } from "@/app/actions/interviews";
import { syncPositionOutlookAction } from "@/app/actions/interviewBooking";
import { updateCandidateCallStatusAction, updateCandidateDayOfStatusAction } from "@/app/actions/setWorkflow";
import CopyButton from "@/app/(home)/CopyButton";
import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import CopyTableImage from "@/app/calendar/CopyTableImage";
import { Card, DataTable, EmptyState, StatusChip, pillGhost, pillPrimary, pillSecondary, figmaField } from "@/app/ui/figma";
import { listPendingApprovals } from "@/data/domains/approvals";
import { switchedOn, templateFor } from "@/data/desk";
import { contactsFor } from "@/lib/contacts";
import { teamsFake } from "@/lib/graphCalendar";
import {
  buildClientGroupScheduleText,
  buildFeedbackGroupShortlistText,
  buildInterviewGroupPostText,
  roundWord,
} from "@/lib/interviewComms";
import { interviewRounds, nextRoundFor, roundAvailabilityMap, roundKey, waitingForRound } from "@/lib/interviewRounds";
import { FLAG_FILL, FLAG_ROW, FLAG_TONE, SHEET_COLUMNS, flagOfStatus, interviewTa, sheetCells, summaryRows } from "@/lib/interviewSummary";
import { closeHref, panelHref } from "@/lib/panel";
import { isLeadRole, isOperationalOps } from "@/lib/roles";
import { slotWords, localInput } from "@/lib/roleInterviews";
import { movedByOthers } from "@/lib/scheduleSummary";
import { isCandidateExternallyShortlisted } from "@/lib/setSubmissions";
import { shortlistCounts } from "@/lib/shortlistCounts";

import type { TabProps } from "./ctx";
import AssignInterviewModal from "./interviews/AssignInterviewModal";
import InterviewPanel, { INTERVIEW_PANELS } from "./interviews/panels";
import CandidateEmail, { AFTER_INTERVIEW_EMAILS, addressOf } from "./interviews/CandidateEmail";
import { RoundSection } from "./interviews/RoundTables";

const small = "inline-flex items-center rounded-full px-3.5 py-[7px] t-label transition-colors";
const solid = small + " bg-brand text-white hover:bg-brand/90";
const line = small + " bg-sunk text-ink hover:bg-rule/60";

/**
 * The role page's Interviews tab (Pic 05, 15 Dec): the progress strip, what needs a look (a moved interview, withdrawals
 * waiting on the Lead), then a row of tables for each round and the finals. What a row can do is in its "..." menu.
 */
export default async function Interviews({ c, sp }: TabProps) {
  const { itsInterviews, itsSets, allCandidates, itsPlacements, position, me } = c;
  const path = `/positions/${position.id}`;

  // A move somebody other than the position's Ops owner made, not acknowledged yet: My work's "Interviews moved by
  // someone else" (18 Dec), shown on the position too (21 Dec). Acknowledge records it; × only hides it for this view.
  const moved = position.ownerId ? (movedByOthers({ interviews: itsInterviews, positions: [position] }, position.ownerId)[0] ?? null) : null;
  const ackKey = moved ? moved.interviewId + "-" + moved.to : "";
  const mayAck = me.id === position.ownerId || isLeadRole(me);

  // Phase 6: Client-safe screenshot schedule + Lead-approved withdrawal requests
  const roundFilter = sp.round ? Number(sp.round) : null;
  // The emails are read only for the screenshot view (a manual candidate's, else the one on the CV).
  const emails = new Map(await Promise.all(itsInterviews.map(async (iv) => [iv.id, await addressOf(c, iv)] as const)));
  const taNameOf = (id: string) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === id)?.fullName.split(" ")[0] ?? null;
  // The team's 15-column sheet, this position only (21 Dec, Task 5): the Calendar's rows, so the two never disagree.
  const clientSchedule = summaryRows(c.db, c.now, taNameOf)
        .filter((r) => r.kind === "client" && itsInterviews.some((iv) => iv.id === r.id && (!roundFilter || iv.round === roundFilter)))
        .map((r) => ({ ...r, email: r.email || emails.get(r.id) || "" }));
  const scheduleTitle = `Interview Schedule — ${c.clientName} · ${position.title}`;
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
  // Who the client moved on and has no interview in the next round yet, shown at the top of that round (16 Dec).
  const toRound2 = waitingForRound(itsInterviews, 2);
  const inviteWords = Object.fromEntries(
    (["candidate.stage1_invite", "candidate.stage2_invite", "candidate.final_invite"] as const).flatMap((k) => {
      const t = templateFor(c.db, k);
      return t ? [[k, { subject: t.subject, body: t.body }]] : [];
    }),
  );
  const toFinal = waitingForRound(itsInterviews, 3);
  const sl = shortlistCounts({ candidates: allCandidates, sets: itsSets, interviews: itsInterviews, submissionRows: c.allSubmissions });
  const joined = itsPlacements.filter((p) => p.state === "joined" || p.joinedAt).length;

  // Show External Shortlist by default, with toggle to also view & assign interviews for Internal Shortlist candidates.
  // Includes ungrouped Director-shortlisted TA candidates so Internal/External counts match Header & Sets 100% (1 Jan 2027).
  const shortlistTab = sp.sl === "internal" ? "internal" : "external";
  const overrideById = new Map((position.candidateOverrides ?? []).map((o) => [o.applicationTaId, o]));
  const allSetCandidates = itsSets
    .filter((s) => s.state !== "withdrawn")
    .flatMap((s) =>
      s.candidates
        .filter((x) => x.decision !== "rejected")
        .map((x) => {
          const isExt = isCandidateExternallyShortlisted(x);
          const manualId = x.applicationTaId.startsWith("manual:") ? x.applicationTaId.slice("manual:".length) : x.applicationTaId;
          const manualRec = (position.manualCandidates ?? []).find((m) => m.id === manualId) ?? null;
          const ov = overrideById.get(x.applicationTaId);
          return {
            setId: s.id,
            setNumber: s.setNumber,
            taName: interviewTa({}, x.taName || s.sentByTa, position.primaryTaId, taNameOf),
            candidate: x,
            isExternal: isExt,
            email: x.email || ov?.email || manualRec?.email || "",
            phone: x.phone || ov?.phone || manualRec?.phone || "",
            hasInterview: itsInterviews.some((iv) => iv.applicationTaId === x.applicationTaId && !["cancelled", "withdrew", "no_show"].includes(iv.state)),
          };
        }),
    );
  const ungroupedInternal = c.allSubmissions
    .filter((r) => r.setId === null && r.status !== "Rejected")
    .map((r) => ({
      setId: "",
      setNumber: 0,
      taName: r.taName || interviewTa({}, undefined, position.primaryTaId, taNameOf),
      candidate: {
        applicationTaId: r.applicationTaId,
        name: r.name,
        fileId: r.fileId,
        problem: null,
        currentDesignation: r.currentDesignation,
        currentCompany: r.currentCompany,
        age: r.age,
        notice: r.notice,
        callStatus: r.callStatus,
        dayOfStatus: undefined as "pending" | "attending" | "not_reachable" | "withdrew" | undefined,
      },
      isExternal: false,
      email: r.email,
      phone: r.phone,
      hasInterview: itsInterviews.some((iv) => iv.applicationTaId === r.applicationTaId && !["cancelled", "withdrew", "no_show"].includes(iv.state)),
    }));
  const allShortlistRows = [...allSetCandidates, ...ungroupedInternal];
  const externalShortlisted = allShortlistRows.filter((x) => x.isExternal);
  const internalShortlisted = allShortlistRows.filter((x) => !x.isExternal);
  const shownShortlisted = shortlistTab === "internal" ? internalShortlisted : externalShortlisted;

  const assignTarget =
    sp.panel === "assign-interview" && sp.on
      ? allShortlistRows.find((x) => x.candidate.applicationTaId === sp.on) ?? null
      : null;
  const editInterview =
    sp.panel === "edit-interview" && c.mayManage && sp.on
      ? interviewMap.get(sp.on) ?? null
      : null;
  const editCandidateRow = editInterview
    ? allShortlistRows.find((x) => x.candidate.applicationTaId === editInterview.applicationTaId) ?? null
    : null;
  const editSavedInvite =
    editInterview?.inviteMessageId
      ? c.db.messages.find((m) => m.id === editInterview.inviteMessageId) ?? null
      : null;
  const editInterviewerSet = new Set((editInterview?.interviewers ?? []).map((e) => e.trim().toLowerCase()));
  const editSavedCandidateEmail =
    editCandidateRow?.email ||
    overrideById.get(editInterview?.applicationTaId ?? "")?.email ||
    editSavedInvite?.to.find((e) => !editInterviewerSet.has(e.trim().toLowerCase())) ||
    "";
  const clientContacts = contactsFor({ position: position.contacts, client: c.client?.contacts })
    .filter((ct) => ct.email)
    .map((ct) => ({ name: ct.name, email: ct.email, role: ct.role }));
  const organisers = c.db.members
    .filter(isOperationalOps)
    .map((m) => ({ id: m.id, name: m.name, email: m.email }));
  const defaultAtLocal = new Date(Date.now() + 86_400_000 + 5.5 * 3_600_000)
    .toISOString()
    .slice(0, 10) + "T10:00";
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
      <>
          <Card title="Recruitment progress">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-5 pg-xl:grid-cols-10">
              {strip.map(([value, label, sub], i) => {
                const isResched = label === "Reschedules";
                const isWithd = label === "Withdrawals";
                const numCls = isResched ? "text-warn" : isWithd ? "text-danger" : label === "Joined" ? "text-brand" : label === "Finals" ? "text-violet" : "text-ink";
                return (
                  <div key={i} className="flex flex-col">
                    <span className={"text-[28px] font-light leading-[34px] tabular-nums " + numCls}>{value}</span>
                    <span className="t-small text-ink-2">{label}</span>
                    {sub && <span className="t-small text-ink-3">{sub}</span>}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* The withdrawal banner always shows, as in her picture (Pic 05); with none waiting it is calm grey. */}
          {
            <div className="grid gap-[22px] pg-lg:grid-cols-2">
              {moved && sp.ack !== ackKey && (
                <section className="relative flex flex-col gap-3 rounded-[28px] bg-warn-soft px-6 py-5">
                  <Link scroll={false} href={`${path}?view=interviews&ack=${ackKey}`} aria-label="Hide this reminder" className="absolute right-4 top-3 t-h3 text-ink-3 hover:text-ink">
                    ×
                  </Link>
                  <p className="t-h3">Rescheduled Interview – Reminder</p>
                  <p className="t-small text-ink-2">
                    {moved.candidateName} ({roundWord(moved.round)}) has been rescheduled.
                  </p>
                  <p className="t-small flex flex-wrap items-center gap-2">
                    <span className="text-ink-2">
                      <span className="font-medium text-ink">Previous:</span> {slotWords(moved.from)}
                    </span>
                    <Icon name="arrow-right" size={13} />
                    <span className="rounded-full bg-bg-brand px-2.5 py-1 font-medium text-brand">New: {slotWords(moved.to)}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {mayAck && (
                      <form action={acknowledgeRescheduleAction}>
                        <input type="hidden" name="interviewId" value={moved.interviewId} />
                        <input type="hidden" name="back" value={`${path}?view=interviews`} />
                        <button type="submit" className={solid}>
                          Acknowledge
                        </button>
                      </form>
                    )}
                    <Link href={`${path}/candidates/${encodeURIComponent(interviewMap.get(moved.interviewId)?.applicationTaId ?? "")}`} className={line}>
                      View Candidate
                    </Link>
                  </div>
                </section>
              )}
              {(
                <section className={"flex items-center gap-4 rounded-[28px] px-6 py-5 " + (pendingWithdrawals.length > 0 ? "bg-bg-danger" : "bg-sunk")}>
                  <span className="min-w-0 flex-1">
                    <p className="t-h3">Withdrawal Approval Required</p>
                    <p className="t-small text-ink-2">Withdrawal requests require Lead approval. Candidates cannot be directly removed from the process.</p>
                  </span>
                  <Link scroll={false} href={panelHref(path, sp, "withdrawals")} className={pillSecondary + " shrink-0"}>
                    View Pending ({pendingWithdrawals.length})
                  </Link>
                </section>
              )}
            </div>
          }

          {/* Shortlisted candidates ready to assign interviews (External default | Internal toggle) */}
          <Card
            title={`${shortlistTab === "internal" ? "Internal Shortlist" : "External Shortlist"} · Assign Interviews (${shownShortlisted.length})`}
            sub="Assign a Teams meeting, update Outlook calendar, and preview & send both client and candidate interview emails in one step."
            right={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-full bg-sunk p-1">
                  <Link
                    scroll={false}
                    href={`${path}?view=interviews`}
                    className={"rounded-full px-3 py-1 t-small font-medium " + (shortlistTab === "external" ? "bg-brand text-white" : "text-ink-2 hover:text-ink")}
                  >
                    External ({externalShortlisted.length})
                  </Link>
                  <Link
                    scroll={false}
                    href={`${path}?view=interviews&sl=internal`}
                    className={"rounded-full px-3 py-1 t-small font-medium " + (shortlistTab === "internal" ? "bg-brand text-white" : "text-ink-2 hover:text-ink")}
                  >
                    Internal ({internalShortlisted.length})
                  </Link>
                </div>
                <CopyButton text={feedbackGroupText} label="Copy shortlist for the Feedback group" className={line} />
                <CopyButton text={clientGroupText} label="Copy Client group" className={line} />
                <CopyButton text={interviewGroupText} label="Copy Interview group" className={line} />
                {c.mayManage && (
                  <form action={syncPositionOutlookAction}>
                    <input type="hidden" name="positionId" value={position.id} />
                    <input type="hidden" name="back" value={`${path}?view=interviews`} />
                    <button type="submit" className={line}>
                      Sync Outlook
                    </button>
                  </form>
                )}
                <Link href={`${path}?view=interviews#sheet`} className={line}>
                  Interview sheet
                </Link>
              </div>
            }
          >
            {/* What each Copy puts on the clipboard (21 Dec: "Copy Feedback group" did not say which feedback). */}
            <p className="t-small -mt-2 text-ink-3">
              Each Copy puts a WhatsApp message on the clipboard: the client&apos;s shortlist for our Feedback group, the confirmed schedule for the Client group, the schedule tagging the TA for our Interview group.
            </p>
            {shownShortlisted.length === 0 ? (
              <EmptyState icon="calendar" title={shortlistTab === "internal" ? "No internal shortlist candidates waiting" : "No externally shortlisted candidates yet"}>
                {shortlistTab === "internal"
                  ? "Candidates from approved sets appear here until moved to External Shortlist."
                  : "Mark a candidate as External Shortlist on the Sets tab, or switch to Internal above to assign an interview directly."}
              </EmptyState>
            ) : (
              <div className="overflow-x-auto rounded-[16px] border border-rule">
                <table className="t-small w-full min-w-[780px] text-left">
                  <thead className="bg-sunk text-ink-2">
                    <tr>
                      <th className="px-3 py-2 font-medium">Candidate</th>
                      <th className="px-3 py-2 font-medium">Set</th>
                      <th className="px-3 py-2 font-medium">TA</th>
                      <th className="px-3 py-2 font-medium">CV</th>
                      <th className="px-3 py-2 font-medium">Call confirmation</th>
                      <th className="px-3 py-2 font-medium">Day-of</th>
                      <th className="px-3 py-2 font-medium">Teams &amp; invite</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {shownShortlisted.map(({ setId, setNumber, taName, candidate: x, hasInterview }) => (
                      <tr key={setId + x.applicationTaId}>
                        <td className="px-3 py-2.5 font-medium text-ink">
                          <Link href={`${path}/candidates/${encodeURIComponent(x.applicationTaId)}`} className="hover:underline">
                            {x.name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-ink-2">{setNumber > 0 ? `Set ${setNumber}` : "Not in a set"}</td>
                        <td className="px-3 py-2.5 text-ink-2">{taName || "—"}</td>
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
                          {c.mayManage && setId ? (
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
                                        ? "bg-brand text-white"
                                        : "bg-sunk text-ink-2 hover:bg-rule/60")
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
                          {c.mayManage && setId ? (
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
                            href={panelHref(path, sp, "assign-interview", x.applicationTaId)}
                            className={hasInterview ? line : solid}
                          >
                            {hasInterview ? "Assign / Re-book" : "Assign Interview"}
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
              <RoundSection title="2nd Interviews" bucket={rounds[2]} c={c} sp={sp} waiting={toRound2} />
              <RoundSection title="Finals" bucket={rounds[3]} c={c} sp={sp} final waiting={toFinal} />
            </>
          )}

          {/* The team's interview sheet, under the rounds at a glance (21 Dec, Asma: "under the position", moved off the Calendar). */}
        <section id="sheet" className="flex flex-col gap-4 rounded-[24px] bg-surface p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="t-h2 text-ink">{scheduleTitle}</h2>
              <p className="t-small text-ink-3">
                Every interview for this position, one row each · Sri Lanka time · Copy it as a picture for the client&apos;s WhatsApp group
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {clientSchedule.length > 0 && (
                <CopyTableImage
                  title={scheduleTitle}
                  fileName={"interviews-" + position.id}
                  columns={SHEET_COLUMNS}
                  rows={clientSchedule.map(sheetCells)}
                  fills={clientSchedule.map((r) => {
                    const flag = flagOfStatus(r.status);
                    return flag ? FLAG_FILL[flag] : null;
                  })}
                />
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`${path}?view=interviews#sheet`}
              className={!roundFilter ? solid : line}
            >
              All rounds
            </Link>
            {roundsAvailable.map((r) => (
              <Link
                key={r}
                href={`${path}?view=interviews&round=${r}#sheet`}
                className={roundFilter === r ? solid : line}
              >
                Round {r}
              </Link>
            ))}
          </div>
          {clientSchedule.length === 0 ? (
            <EmptyState icon="calendar" title="No scheduled interviews match this filter">
              Confirmed and pending interviews appear here, one row each, ready to screenshot.
            </EmptyState>
          ) : (
            <DataTable
              columns={SHEET_COLUMNS.map((label) => ({ label, className: "whitespace-nowrap !text-[13px]" }))}
              rows={clientSchedule.map((r) => {
                // Rescheduled amber, Withdrew red, as on the Calendar (21 Dec).
                const flag = flagOfStatus(r.status);
                return {
                  key: r.id,
                  className: flag ? FLAG_ROW[flag] : "",
                  cells: sheetCells(r).map((v, i) => (i === 8 && flag ? <StatusChip key="s" label={v} tone={FLAG_TONE[flag]} /> : v || "—")),
                };
              })}
            />
          )}
        </section>
        </>

      {assignTarget && (() => {
        const assignRound = nextRoundFor(itsInterviews, assignTarget.candidate.applicationTaId);
        const assignAvailability = roundAvailabilityMap(itsInterviews, assignTarget.candidate.applicationTaId);
        const assignAfterAt = assignAvailability[roundKey(assignRound)].afterAt;
        const baseAtMs = Date.parse(defaultAtLocal + ":00+05:30");
        const initialAtLocal =
          assignAfterAt !== null && (!Number.isFinite(baseAtMs) || baseAtMs <= assignAfterAt)
            ? localInput(assignAfterAt + 86_400_000)
            : defaultAtLocal;
        return (
        <AssignInterviewModal
          isRebooking={assignTarget.hasInterview}
          positionId={position.id}
          positionTitle={position.title}
          clientName={c.clientName}
          candidate={{
            applicationTaId: assignTarget.candidate.applicationTaId,
            setId: assignTarget.setId,
            setNumber: assignTarget.setNumber,
            name: assignTarget.candidate.name,
            email: assignTarget.email,
            phone: assignTarget.phone,
            currentDesignation: assignTarget.candidate.currentDesignation ?? "",
            currentCompany: assignTarget.candidate.currentCompany ?? "",
            age: assignTarget.candidate.age ?? "",
            notice: assignTarget.candidate.notice ?? "",
            fileId: assignTarget.candidate.fileId ?? null,
            shortlistStage: assignTarget.isExternal ? "external" : "internal",
          }}
          clientContacts={clientContacts}
          organisers={organisers}
          defaultOrganiserId={me.id}
          opsPersonName={me.name}
          teamsAvailable={teamsFake() || switchedOn(c.db, "switch.teamsEnabled")}
          defaultRound={assignRound}
          roundAvailability={assignAvailability}
          templateWords={inviteWords}
          defaultWebsite={c.client?.leadId ? (c.db.leads.find((l) => l.id === c.client?.leadId)?.website ?? "") : ""}
          defaultAtLocal={initialAtLocal}
          closeHref={shut}
          backHref={`${path}?view=interviews${shortlistTab === "internal" ? "&sl=internal" : ""}`}
        />
        );
      })()}

      {editInterview && (
        <AssignInterviewModal
          mode="edit"
          editInitial={{
            interviewId: editInterview.id,
            round: editInterview.round,
            atLocal: editInterview.at
              ? new Date(editInterview.at + 5.5 * 3_600_000).toISOString().slice(0, 16)
              : defaultAtLocal,
            durationMin: editInterview.calendarLengthMin ?? 60,
            format: (editInterview.format === "onsite" || editInterview.format === "phone" ? editInterview.format : "online"),
            whereOrLink: editInterview.whereOrLink ?? "",
            interviewers: editInterview.interviewers ?? [],
            organiserId:
              organisers.find((o) => o.email.toLowerCase() === (editInterview.calendarOrganiser ?? "").toLowerCase())?.id ??
              me.id,
            savedSubject: editSavedInvite?.subject ?? undefined,
            savedBody: editSavedInvite?.body ?? undefined,
            savedCandidateEmail: editSavedCandidateEmail || undefined,
          }}
          positionId={position.id}
          positionTitle={position.title}
          clientName={c.clientName}
          candidate={{
            applicationTaId: editInterview.applicationTaId,
            setId: editCandidateRow?.setId ?? "",
            setNumber: editCandidateRow?.setNumber ?? 0,
            name: editInterview.candidateName,
            email: editSavedCandidateEmail,
            phone: editCandidateRow?.phone ?? "",
            currentDesignation: editCandidateRow?.candidate.currentDesignation ?? "",
            currentCompany: editCandidateRow?.candidate.currentCompany ?? "",
            age: editCandidateRow?.candidate.age ?? "",
            notice: editCandidateRow?.candidate.notice ?? "",
            fileId: editCandidateRow?.candidate.fileId ?? null,
            shortlistStage: "external",
          }}
          clientContacts={clientContacts}
          organisers={organisers}
          defaultOrganiserId={me.id}
          opsPersonName={me.name}
          teamsAvailable={teamsFake() || switchedOn(c.db, "switch.teamsEnabled")}
          defaultRound={editInterview.round}
          roundAvailability={roundAvailabilityMap(itsInterviews, editInterview.applicationTaId, editInterview.id)}
          templateWords={inviteWords}
          defaultWebsite={c.client?.leadId ? (c.db.leads.find((l) => l.id === c.client?.leadId)?.website ?? "") : ""}
          defaultAtLocal={defaultAtLocal}
          closeHref={shut}
          backHref={`${path}?view=interviews`}
        />
      )}

      {sp.panel && sp.panel in AFTER_INTERVIEW_EMAILS && c.mayManage && <CandidateEmail c={c} sp={sp} />}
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

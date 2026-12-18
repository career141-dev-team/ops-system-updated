import Link from "next/link";

import { decideWithdrawalApprovalAction, requestCandidateWithdrawalAction } from "@/app/actions/interviews";
import { updateCandidateCallStatusAction, updateCandidateDayOfStatusAction } from "@/app/actions/setWorkflow";
import CopyButton from "@/app/(home)/CopyButton";
import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import { Card, EmptyState, pillGhost, pillPrimary, pillSecondary, figmaField } from "@/app/ui/figma";
import { listPendingApprovals } from "@/data/domains/approvals";
import { switchedOn, templateFor } from "@/data/desk";
import { buildClientInterviewSchedule } from "@/lib/candidateTemplates";
import { contactsFor } from "@/lib/contacts";
import { teamsFake } from "@/lib/graphCalendar";
import {
  buildClientGroupScheduleText,
  buildFeedbackGroupShortlistText,
  buildInterviewGroupPostText,
} from "@/lib/interviewComms";
import { interviewRounds, nextRoundFor, waitingForRound } from "@/lib/interviewRounds";
import { closeHref, panelHref } from "@/lib/panel";
import { isLeadRole } from "@/lib/roles";
import { slotWords } from "@/lib/roleInterviews";
import { isCandidateExternallyShortlisted } from "@/lib/setSubmissions";
import { shortlistCounts } from "@/lib/shortlistCounts";

import type { TabProps } from "./ctx";
import AssignInterviewModal from "./interviews/AssignInterviewModal";
import InterviewPanel, { INTERVIEW_PANELS } from "./interviews/panels";
import CandidateEmail, { AFTER_INTERVIEW_EMAILS, addressOf } from "./interviews/CandidateEmail";
import { RoundSection } from "./interviews/RoundTables";

const small = "inline-flex items-center rounded-full px-3 py-[7px] t-label";
const solid = small + " bg-ink text-ink-inverse";
const line = small + " border border-rule bg-surface text-ink hover:bg-sunk";

/**
 * The role page's Interviews tab (Pic 05, 15 Dec): the progress strip, what needs a look (a moved interview, withdrawals
 * waiting on the Lead), then a row of tables for each round and the finals. What a row can do is in its "..." menu.
 */
/** The columns of the screenshot table, in one place so the Ops lead's final table is a one-line change (17 Dec). */
const SCHEDULE_COLUMNS: { head: string; cell: (r: ReturnType<typeof buildClientInterviewSchedule>[number]) => string }[] = [
  { head: "Client name", cell: (r) => r.clientName },
  { head: "Position", cell: (r) => r.roleTitle },
  { head: "Candidate", cell: (r) => r.candidateName },
  { head: "Contact email", cell: (r) => r.contactEmail || "—" },
  { head: "Interview date", cell: (r) => r.date },
  { head: "Interview time", cell: (r) => r.time },
  { head: "Physical or online", cell: (r) => r.modeShort },
  { head: "Confirm", cell: (r) => r.confirmationStatus },
];

export default async function Interviews({ c, sp }: TabProps) {
  const { itsInterviews, itsSets, allCandidates, itsPlacements, position, me } = c;
  const path = `/positions/${position.id}`;

  const moved = itsInterviews.flatMap((iv) => (iv.reschedules ?? []).map((m) => ({ iv, m }))).sort((a, b) => b.m.at - a.m.at)[0] ?? null;
  const ackKey = moved ? moved.iv.id + "-" + moved.m.at : "";

  // Phase 6: Client-safe screenshot schedule + Lead-approved withdrawal requests
  const scheduleMode = sp.schedule === "client";
  const roundFilter = sp.round ? Number(sp.round) : null;
  const dateFilter = sp.date?.trim() || null;
  // The emails are read only for the screenshot view (a manual candidate's, else the one on the CV).
  const emails = scheduleMode ? new Map(await Promise.all(itsInterviews.map(async (iv) => [iv.id, await addressOf(c, iv)] as const))) : new Map<string, string>();
  const clientSchedule = scheduleMode
    ? buildClientInterviewSchedule(
        itsInterviews.map((iv) => ({ ...iv, email: emails.get(iv.id) ?? "" })),
        position.title,
        c.clientName,
        {
          round: Number.isFinite(roundFilter) && roundFilter ? roundFilter : null,
          date: dateFilter,
        },
      )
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
  // Who the client moved on and has no interview in the next round yet, shown at the top of that round (16 Dec).
  const toRound2 = waitingForRound(itsInterviews, 2);
  const inviteWords = Object.fromEntries(
    (["candidate.stage1_invite", "candidate.stage2_invite", "candidate.final_invite"] as const).flatMap((k) => {
      const t = templateFor(c.db, k);
      return t ? [[k, { subject: t.subject, body: t.body }]] : [];
    }),
  );
  const toFinal = waitingForRound(itsInterviews, 3);
  const sl = shortlistCounts({ candidates: allCandidates, sets: itsSets, interviews: itsInterviews });
  const joined = itsPlacements.filter((p) => p.state === "joined" || p.joinedAt).length;

  // Show External Shortlist by default, with toggle to also view & assign interviews for Internal Shortlist candidates.
  const shortlistTab = sp.sl === "internal" ? "internal" : "external";
  const allSetCandidates = itsSets
    .filter((s) => s.state !== "withdrawn")
    .flatMap((s) =>
      s.candidates
        .filter((x) => x.decision !== "rejected")
        .map((x) => {
          const isExt = isCandidateExternallyShortlisted(x);
          const manualId = x.applicationTaId.startsWith("manual:") ? x.applicationTaId.slice("manual:".length) : x.applicationTaId;
          const manualRec = (position.manualCandidates ?? []).find((m) => m.id === manualId) ?? null;
          return {
            setId: s.id,
            setNumber: s.setNumber,
            taName: x.taName ?? s.sentByTa ?? "",
            candidate: x,
            isExternal: isExt,
            email: manualRec?.email ?? "",
            phone: manualRec?.phone ?? "",
            hasInterview: itsInterviews.some((iv) => iv.applicationTaId === x.applicationTaId),
          };
        }),
    );
  const externalShortlisted = allSetCandidates.filter((x) => x.isExternal);
  const internalShortlisted = allSetCandidates.filter((x) => !x.isExternal);
  const shownShortlisted = shortlistTab === "internal" ? internalShortlisted : externalShortlisted;

  const assignTarget =
    sp.panel === "assign-interview" && sp.on
      ? allSetCandidates.find((x) => x.candidate.applicationTaId === sp.on) ?? null
      : null;
  const clientContacts = contactsFor({ position: position.contacts, client: c.client?.contacts })
    .filter((ct) => ct.email)
    .map((ct) => ({ name: ct.name, email: ct.email, role: ct.role }));
  const organisers = c.db.members
    .filter((m) => m.active)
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
    [rounds[3].interviews.length, "3rd interviews"],
    [rounds[3].reschedules.length, "Reschedules"],
    [rounds[3].withdrawals.length, "Withdrawals"],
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
                Screenshot view for the plan group · Sri Lanka time · One row for each interview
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
              Confirmed and pending interviews appear here, one row each, ready to screenshot.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule t-micro text-ink-3">
                    {SCHEDULE_COLUMNS.map((col) => (
                      <th key={col.head} className="py-2.5 pr-4">
                        {col.head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule t-small">
                  {clientSchedule.map((row) => (
                    <tr key={row.interviewId}>
                      {SCHEDULE_COLUMNS.map((col) => (
                        <td key={col.head} className="py-3 pr-4 text-ink">
                          {col.cell(row)}
                        </td>
                      ))}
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
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-6 pg-xl:grid-cols-12">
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
                    className={"rounded-full px-3 py-1 t-small font-medium " + (shortlistTab === "external" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")}
                  >
                    External ({externalShortlisted.length})
                  </Link>
                  <Link
                    scroll={false}
                    href={`${path}?view=interviews&sl=internal`}
                    className={"rounded-full px-3 py-1 t-small font-medium " + (shortlistTab === "internal" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")}
                  >
                    Internal ({internalShortlisted.length})
                  </Link>
                </div>
                <CopyButton text={feedbackGroupText} label="Copy Feedback group" className={line} />
                <CopyButton text={clientGroupText} label="Copy Client group" className={line} />
                <CopyButton text={interviewGroupText} label="Copy Interview group" className={line} />
                <Link href={`${path}?view=interviews&schedule=client`} className={line}>
                  Client schedule view
                </Link>
              </div>
            }
          >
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
                      <th className="px-3 py-2 font-medium">Set / TA</th>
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
              <RoundSection title="3rd Interviews" bucket={rounds[3]} c={c} sp={sp} final waiting={toFinal} />
            </>
          )}
        </>
      )}

      {assignTarget && (
        <AssignInterviewModal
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
          defaultRound={nextRoundFor(itsInterviews, assignTarget.candidate.applicationTaId)}
          templateWords={inviteWords}
          defaultWebsite={c.client?.leadId ? (c.db.leads.find((l) => l.id === c.client?.leadId)?.website ?? "") : ""}
          defaultAtLocal={defaultAtLocal}
          closeHref={shut}
          backHref={`${path}?view=interviews${shortlistTab === "internal" ? "&sl=internal" : ""}`}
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

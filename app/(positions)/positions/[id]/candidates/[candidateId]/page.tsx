import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import Icon from "@/app/Icon";
import {
  BackBar,
  FoldRow,
  NextStepCard,

  StatTile,
  StatusChip,
  ViewPills,
  figmaField,
  figmaLabel,
  pillPrimary,
  pillSecondary,
} from "@/app/ui/figma";
import { recordCandidateFeedbackByHand, recordInternalInterview } from "@/app/actions";
import { extractSetCandidateCvAction, updateSetCandidateDetailsAction } from "@/app/actions/setWorkflow";
import {
  clientIn,
  desk,
  member as memberIn,
  positionIn,
  referenceForApplication,
} from "@/data/desk";
import { getFileById } from "@/data/domains/files";
import { viewHref } from "@/lib/files";
import { mergeCandidateDetails } from "@/lib/candidateDetails";
import { INTERNAL_MEANINGS, INTERNAL_OUTCOMES } from "@/lib/clientSets";
import { LEVEL_LABELS, candidatesForPosition, taApplicationsFor, taShortlistFor } from "@/lib/positionCandidates";
import { can } from "@/lib/roles";
import { feedbackLog } from "@/lib/timeline";
import { currentMember } from "@/lib/session";
import { openingKey } from "@/lib/setMembers";

/**
 * Frame 1:2433 — OP · Application — [Candidate] for [Position].
 *
 * Read-only view of a candidate's application on this opening from the TA System,
 * with links to the CV set, interviews, and reference checks in Ops.
 */
export default async function PositionCandidatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; candidateId: string }>;
  searchParams: Promise<{ tab?: string; msg?: string }>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const { id, candidateId } = await params;
  const { tab = "summary", msg } = await searchParams;

  const db = await desk();
  const position = positionIn(db, id);
  if (!position) notFound();

  const client = position.clientId ? clientIn(db, position.clientId) : null;
  const clientName = client?.name ?? (position.clientTaId || "Client");

  const itsSets = db.clientSets
    .filter((row) => row.openingTaId === openingKey(position))
    .sort((a, b) => a.setNumber - b.setNumber);

  const [taApps, taSl] = await Promise.all([taApplicationsFor(position.openingTaId), taShortlistFor(position.openingTaId)]);
  const candidates = candidatesForPosition(db, position, itsSets, taApps, taSl.people);
  const decodedId = decodeURIComponent(candidateId);
  // An id nobody has is a missing page, not the first candidate (18 Nov).
  const candidate = candidates.find((c) => c.id === decodedId || c.applicationTaId === decodedId);
  if (!candidate) notFound();
  const taPerson = taSl.people.find((p) => p.id === candidate.applicationTaId) ?? null;
  const candidateOverride = (position.candidateOverrides ?? []).find((o) => o.applicationTaId === candidate.applicationTaId) ?? null;

  const candInterviews = db.interviews.filter(
    (iv) =>
      iv.openingTaId === position.openingTaId &&
      (iv.applicationTaId === candidate.applicationTaId ||
        iv.candidateName.toLowerCase() === candidate.name.toLowerCase()),
  );
  const reference = referenceForApplication(db, candidate.applicationTaId);
  const feedback = feedbackLog(
    db,
    { applicationTaId: candidate.applicationTaId, name: candidate.name, openingTaId: openingKey(position) },
    (actorId) => (actorId ? memberIn(db, actorId)?.name ?? null : null),
  );
  const mayManage = can(me, "client.manage");
  // The set that really holds them (the demo pipeline names a set for people who are not in it).
  const inSetRow = candidate.setId ? itsSets.find((s) => s.id === candidate.setId) ?? null : null;
  const inSet = inSetRow?.candidates.find((c) => c.applicationTaId === candidate.applicationTaId) ?? null;
  const manualId = candidate.applicationTaId.startsWith("manual:") ? candidate.applicationTaId.slice("manual:".length) : candidate.applicationTaId;
  const manualRec = (position.manualCandidates ?? []).find((m) => m.id === manualId) ?? null;
  const mergedDetails = mergeCandidateDetails({ inSet, override: candidateOverride, manual: manualRec, ta: taPerson });
  // By id, not from the capped snapshot: a CV outside it hid both buttons.
  const cvFile = candidate.fileId ? await getFileById(candidate.fileId) : null;
  const firstName = candidate.name.split(" ")[0] || candidate.name;
  const baseHref = `/positions/${position.id}/candidates/${encodeURIComponent(candidate.id)}`;

  // What is next for them, from the facts (18 Nov: it used to say "Day 3 of 7" and "is deciding" for everybody).
  const sentDays = inSetRow?.receivedAt ? Math.max(0, Math.floor((Date.now() - inSetRow.receivedAt) / 86_400_000)) : null;
  const next =
    candidate.level === "out"
      ? { eyebrow: "OUT", title: `${firstName} is out of this opening`, body: candidate.decisionReason ? "“" + candidate.decisionReason + "”" : candidate.statusLabel, clock: null }
      : candidate.decision === "shortlisted"
        ? { eyebrow: "WHOSE MOVE · OURS", title: `${clientName} shortlisted ${firstName}`, body: "Agree an interview time with the client.", clock: null }
        : inSetRow?.state === "sent"
          ? { eyebrow: "WHOSE MOVE · THE CLIENT’S", title: `${clientName} is deciding on ${firstName}`, body: `In ${inSetRow.name}, waiting for the client to shortlist or pass.`, clock: sentDays !== null ? (sentDays === 0 ? "Sent today" : "Sent " + sentDays + (sentDays === 1 ? " day ago" : " days ago")) : null }
          : inSetRow
            ? { eyebrow: "WHOSE MOVE · OURS", title: `Interview ${firstName} before the set goes`, body: `In ${inSetRow.name}, not sent yet. Our own interview is on the screening tab and the set's page.`, clock: null }
            : { eyebrow: "WHOSE MOVE · THE TA’S", title: `${firstName} is in the TA's search`, body: candidate.statusLabel, clock: null };

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 rounded-[28px] bg-surface px-7 py-8 shadow-card">
      <BackBar
        href={`/positions/${position.id}?view=candidates`}
        label={`${position.title} · Candidates`}
        right={
          <div className="flex items-center gap-1.5 rounded-full bg-sunk px-3.5 py-1.5 text-[12px] font-medium tracking-[0.4px] text-ink-faint">
            <Icon name="lock" size={14} />
            <span>Read from the TA System</span>
          </div>
        }
      />

      {msg && (
        <div className="rounded-[16px] border border-rule bg-sunk px-4 py-3 text-[14px] text-ink">
          {msg}
        </div>
      )}

      {/* Header + 6 Sub-View Pills (1:2447) */}
      <div className="flex flex-col gap-3.5 border-b border-rule pb-[18px]">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] leading-[22px] text-ink-faint">
            Application · {position.title} · {clientName}
          </span>
          <h1 className="t-display text-ink">
            {candidate.name}
          </h1>
        </div>

        <ViewPills
          items={[
            { key: "summary", label: "Summary", href: `${baseHref}?tab=summary` },
            { key: "screening", label: "Screening & contacts", href: `${baseHref}?tab=screening` },
            { key: "submissions", label: "Submissions", href: `${baseHref}?tab=submissions` },
            { key: "interviews", label: "Interviews & feedback", href: `${baseHref}?tab=interviews` },
            { key: "feedback", label: "Feedback", href: `${baseHref}?tab=feedback` },
            { key: "references", label: "References", href: `${baseHref}?tab=references` },
            { key: "activity", label: "Activity", href: `${baseHref}?tab=activity` },
          ]}
          active={tab}
        />
      </div>

      {tab === "summary" && (
        <div className="flex flex-col gap-6">
          <NextStepCard
            eyebrow={next.eyebrow}
            clock={next.clock ?? undefined}
            clockTone="warn"
            title={next.title}
            body={next.body}
            actions={
              candidate.setId ? (
                <Link href={`/sets/${candidate.setId}`} className={pillPrimary}>
                  Open {candidate.setName || "CV set"}
                  <Icon name="arrow-right" size={16} />
                </Link>
              ) : (
                <Link href={`/positions/${position.id}?view=sets`} className={pillPrimary}>
                  View CV sets
                  <Icon name="arrow-right" size={16} />
                </Link>
              )
            }
          />

          {/* What Ops knows (18 Nov: the fit score, notice and salary were invented; TA keeps those). */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <StatTile value={LEVEL_LABELS[candidate.level]} caption="where they are" />
            <StatTile value={inSetRow ? "Set " + inSetRow.setNumber : "Not in a set"} caption={inSetRow ? (inSetRow.state === "sent" ? "with the client" : "not sent yet") : "the TA is still searching"} />
            <StatTile value={candidate.decision === "shortlisted" ? "Shortlisted" : candidate.decision === "rejected" ? "Passed" : "Not yet"} caption="the client's answer" />
          </div>

          {candidate.contactSummary && (
            <FoldRow title="Contact details" summary={candidate.contactSummary}>
              <p className="text-[14px] text-ink-soft">{candidate.contactSummary}</p>
            </FoldRow>
          )}

          {/* Candidate details from set email / CV extraction / TA connection / manual editing (16 Dec; updated 1 Jan 2027) */}
          {(inSet || taPerson || manualRec || candidateOverride) && (
            <section className="flex flex-col gap-4 rounded-[24px] bg-sunk p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className={figmaLabel}>CANDIDATE DETAILS</p>
                  <p className="text-[13px] text-ink-faint">
                    {inSetRow
                      ? inSetRow.sourceMailId
                        ? `Mapped from Set ${inSetRow.setNumber} email${inSetRow.sentByTa ? ` (TA: ${inSetRow.sentByTa})` : ""}`
                        : `Set ${inSetRow.setNumber} · Ops record`
                      : "Director shortlist · Not in a set yet"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {cvFile ? (
                    <>
                      <a
                        href={viewHref(cvFile)}
                        target="_blank"
                        rel="noreferrer"
                        className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
                      >
                        View CV
                      </a>
                      <a
                        href={`/api/files/${cvFile.id}`}
                        className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
                      >
                        Download CV
                      </a>
                    </>
                  ) : candidate.cvHref ? (
                    <a
                      href={candidate.cvHref}
                      target="_blank"
                      rel="noreferrer"
                      className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
                    >
                      View CV
                    </a>
                  ) : null}
                  {mayManage && cvFile && inSet && inSetRow && (
                    <form action={extractSetCandidateCvAction}>
                      <input type="hidden" name="positionId" value={position.id} />
                      <input type="hidden" name="setId" value={inSetRow.id} />
                      <input type="hidden" name="applicationTaId" value={inSet.applicationTaId} />
                      <input type="hidden" name="back" value={`${baseHref}?tab=summary`} />
                      <button type="submit" className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}>
                        Extract from CV
                      </button>
                    </form>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Age", mergedDetails.age],
                  ["Notice Period", mergedDetails.notice],
                  ["Current Company", mergedDetails.currentCompany],
                  ["Current Designation", mergedDetails.currentDesignation],
                  ["Current Remuneration", mergedDetails.currentRemuneration],
                  ["Expected Remuneration", mergedDetails.expectedRemuneration],
                  ["Nationality", mergedDetails.nationality],
                  ["Phone", mergedDetails.phone],
                  ["Email", mergedDetails.email],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-[16px] bg-surface px-4 py-3">
                    <dt className="text-[11px] font-medium uppercase tracking-[0.5px] text-ink-faint">{label}</dt>
                    <dd className="mt-1 text-[14px] text-ink">{val?.trim() || "—"}</dd>
                  </div>
                ))}
                <div className="rounded-[16px] bg-surface px-4 py-3 sm:col-span-2 lg:col-span-3">
                  <dt className="text-[11px] font-medium uppercase tracking-[0.5px] text-ink-faint">LinkedIn Profile</dt>
                  <dd className="mt-1 text-[14px] text-ink">
                    {mergedDetails.linkedinUrl ? (
                      <a href={mergedDetails.linkedinUrl} target="_blank" rel="noreferrer" className="break-all font-medium text-brand hover:underline">
                        {mergedDetails.linkedinUrl}
                      </a>
                    ) : (
                      <span className="text-ink-faint">Not provided — add manually below</span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="rounded-[16px] bg-surface px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.5px] text-ink-faint">Notes &amp; Highlights</p>
                {mergedDetails.notes ? (
                  <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{mergedDetails.notes}</p>
                ) : (
                  <p className="mt-1 text-[13px] text-ink-faint">No notes recorded yet.</p>
                )}
                {mergedDetails.linkedinUrl && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-rule pt-2.5 text-[13px]">
                    <span className="font-medium text-ink-soft">LinkedIn:</span>
                    <a href={mergedDetails.linkedinUrl} target="_blank" rel="noreferrer" className="break-all font-medium text-brand hover:underline">
                      {mergedDetails.linkedinUrl}
                    </a>
                  </div>
                )}
              </div>

              {mayManage && (
                <details className="rounded-[16px] border border-rule bg-surface px-4 py-3">
                  <summary className="cursor-pointer text-[14px] font-medium text-ink">
                    Edit candidate details
                  </summary>
                  <form action={updateSetCandidateDetailsAction} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input type="hidden" name="positionId" value={position.id} />
                    <input type="hidden" name="setId" value={inSetRow?.id ?? ""} />
                    <input type="hidden" name="applicationTaId" value={candidate.applicationTaId} />
                    <input type="hidden" name="candidateName" value={candidate.name} />
                    <input type="hidden" name="back" value={`${baseHref}?tab=summary`} />
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Email
                      <input name="email" type="email" defaultValue={mergedDetails.email} placeholder="candidate@example.com" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Phone
                      <input name="phone" defaultValue={mergedDetails.phone} placeholder="e.g. 077 123 4567" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft sm:col-span-2">
                      LinkedIn Profile URL
                      <input name="linkedinUrl" defaultValue={mergedDetails.linkedinUrl} placeholder="https://www.linkedin.com/in/candidate-name" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Age
                      <input name="age" defaultValue={mergedDetails.age} placeholder="e.g. 42" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Notice Period
                      <input name="notice" defaultValue={mergedDetails.notice} placeholder="e.g. 1 Month / Immediate" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Current Company
                      <input name="currentCompany" defaultValue={mergedDetails.currentCompany} placeholder="Company name" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Current Designation
                      <input name="currentDesignation" defaultValue={mergedDetails.currentDesignation} placeholder="Current role title" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Current Remuneration
                      <input name="currentRemuneration" defaultValue={mergedDetails.currentRemuneration} placeholder="e.g. Roughly 150K Gross" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Expected Remuneration
                      <input name="expectedRemuneration" defaultValue={mergedDetails.expectedRemuneration} placeholder="e.g. Above 150K gross" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Nationality
                      <input name="nationality" defaultValue={mergedDetails.nationality} placeholder="e.g. Sri Lankan" className={figmaField} />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft sm:col-span-2">
                      Notes &amp; Highlights
                      <textarea name="notes" rows={5} defaultValue={mergedDetails.notes} placeholder="Experience summary, industries, location…" className={figmaField} />
                    </label>
                    <div className="sm:col-span-2">
                      <button type="submit" className={pillPrimary}>
                        Save candidate details
                      </button>
                    </div>
                  </form>
                </details>
              )}
            </section>
          )}
        </div>
      )}

      {tab === "screening" && (
        <div className="flex flex-col gap-4 rounded-[24px] bg-sunk p-6">
          <p className={figmaLabel}>SCREENING & CONTACT LOG (TA SYSTEM)</p>
          <p className="text-[14px] text-ink">{candidate.roleSummary}</p>
          {candidate.source && <p className="text-[14px] text-ink-soft">Came from {candidate.source}.</p>}
          {candidate.contactSummary && <p className="text-[14px] text-ink-soft">{candidate.contactSummary}</p>}
          <p className="text-[13px] text-ink-faint">
            The TA System keeps the screening notes, the notice period and the package. Ops is not sent them yet.
          </p>

          {/* Our own interview, before the CV goes to the client (owner, 16 Nov) */}
          <div className="flex flex-col gap-3 border-t border-rule pt-4">
            <p className={figmaLabel}>OUR OWN INTERVIEW</p>
            {!inSet ? (
              <p className="text-[14px] text-ink-soft">
                Not in a CV set yet. The interview is recorded once TA puts {firstName} in a set.
              </p>
            ) : (
              <>
                {inSet.internalInterview ? (
                  <p className="text-[14px] text-ink">
                    <span className="font-medium">{INTERNAL_MEANINGS[inSet.internalInterview.outcome]}</span>
                    {" · "}
                    {memberIn(db, inSet.internalInterview.by)?.name ?? "someone"}
                    {inSet.internalInterview.notes ? ` · “${inSet.internalInterview.notes}”` : ""}
                  </p>
                ) : (
                  <p className="text-[14px] text-ink-soft">Not interviewed by us yet.</p>
                )}
                {mayManage && inSetRow && inSetRow.state !== "sent" && (
                  <form action={recordInternalInterview} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="setId" value={inSetRow.id} />
                    <input type="hidden" name="applicationTaId" value={inSet.applicationTaId} />
                    <input type="hidden" name="back" value={`${baseHref}?tab=screening`} />
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      Outcome
                      <select name="outcome" defaultValue="pass" className={figmaField}>
                        {INTERNAL_OUTCOMES.map((o) => (
                          <option key={o} value={o}>
                            {INTERNAL_MEANINGS[o]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[12px] font-medium text-ink-soft">
                      What you found (needed for a hold or a fail; a fail takes them out of the set)
                      <input name="notes" className={figmaField} />
                    </label>
                    <button type="submit" className={pillPrimary}>
                      Save
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === "submissions" && (
        <div className="flex flex-col gap-4">
          <p className={figmaLabel}>CLIENT SUBMISSIONS</p>
          {candidate.setId ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] bg-sunk px-5 py-4">
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-medium text-ink">
                  {candidate.setName || "CV set"}
                </span>
                <span className="text-[14px] text-ink-soft">
                  Status: {candidate.statusLabel}
                  {candidate.decisionReason ? ` · “${candidate.decisionReason}”` : ""}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                {cvFile && (
                  <Link href={`/api/files/${cvFile.id}`} className={pillSecondary}>
                    Prepared CV ({cvFile.name})
                  </Link>
                )}
                <Link href={`/sets/${candidate.setId}`} className={pillPrimary}>
                  Open {candidate.setName || "CV set"}
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-[24px] bg-sunk px-6 py-8 text-[14px] text-ink-soft">
              Not included in a sent CV set yet.
            </div>
          )}
        </div>
      )}

      {tab === "interviews" && (
        <div className="flex flex-col gap-4">
          <p className={figmaLabel}>INTERVIEWS & FEEDBACK</p>
          {candInterviews.length === 0 ? (
            <div className="rounded-[24px] bg-sunk px-6 py-8 text-[14px] text-ink-soft">
              No interview rounds booked for {candidate.name} yet.
            </div>
          ) : (
            candInterviews.map((iv) => (
              <div key={iv.id} className="flex flex-col gap-3 rounded-[20px] bg-sunk px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/interviews/${iv.id}`} className="text-[16px] font-medium text-ink hover:text-brand">
                    Round {iv.round} · open the interview
                  </Link>
                  <StatusChip label={iv.state} tone="info" />
                </div>
                {/* Both sides, side by side (17 Nov): what the candidate said, and what the client decided */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1 rounded-[16px] bg-surface px-4 py-3">
                    <span className={figmaLabel}>WHAT {firstName.toUpperCase()} TOLD US</span>
                    {iv.candidateFeedback ? (
                      <p className="text-[14px] text-ink">{iv.candidateFeedback}</p>
                    ) : mayManage ? (
                      <form action={recordCandidateFeedbackByHand} className="flex flex-col gap-2">
                        <input type="hidden" name="interviewId" value={iv.id} />
                        <input type="hidden" name="back" value={`${baseHref}?tab=interviews`} />
                        <p className="text-[13px] text-ink-soft">
                          Not in from the TA System. Type it here if you have it: the client&rsquo;s copy is drafted for
                          you to approve.
                        </p>
                        <textarea name="feedback" rows={3} required className={figmaField} />
                        <button type="submit" className={pillSecondary + " self-start"}>
                          Save, and draft it for the client
                        </button>
                      </form>
                    ) : (
                      <p className="text-[14px] text-ink-soft">Not in yet.</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 rounded-[16px] bg-surface px-4 py-3">
                    <span className={figmaLabel}>WHAT THE CLIENT DECIDED</span>
                    <p className="text-[14px] text-ink">
                      {iv.decision
                        ? (iv.decision === "selected" ? "Selected" : iv.decision === "next" ? "Through to the next round" : "Not shortlisted") +
                        (iv.decisionReason ? " · “" + iv.decisionReason + "”" : "")
                        : "Not decided yet."}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "feedback" && (
        <div className="flex flex-col gap-4">
          <p className={figmaLabel}>EVERYTHING SAID ABOUT {candidate.name.toUpperCase()}</p>
          {feedback.length === 0 ? (
            <div className="rounded-[24px] bg-sunk px-6 py-8 text-[14px] text-ink-soft">
              Nothing yet. Our own interview, the client’s decisions, each interview round, what {firstName} told the TA
              and the reference all appear here as they happen.
            </div>
          ) : (
            feedback.map((entry, i) => (
              <div key={`${entry.at}:${i}`} className="flex flex-col gap-0.5 rounded-[20px] bg-sunk px-5 py-4">
                <span className="text-[12px] font-medium tracking-[0.4px] text-ink-faint">
                  {entry.label} · {new Date(entry.at + 5.5 * 3_600_000).toISOString().slice(0, 10)}
                  {entry.by ? ` · ${entry.by}` : ""}
                </span>
                <span className="text-[14px] text-ink">{entry.said}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "references" && (
        <div className="flex flex-col gap-4">
          <p className={figmaLabel}>REFERENCE CHECKS</p>
          {reference ? (
            <div className="rounded-[20px] bg-sunk px-5 py-4 text-[14px] text-ink">
              <p className="font-medium">State: {reference.state}</p>
              <p className="mt-1 text-ink-soft">
                {reference.report || "Managed from the interview screen."}
              </p>
            </div>
          ) : (
            <div className="rounded-[24px] bg-sunk px-6 py-8 text-[14px] text-ink-soft">
              Reference checks start when the final interview round passes.
            </div>
          )}
        </div>
      )}

      {tab === "activity" && (
        <div className="flex flex-col gap-3 rounded-[24px] bg-sunk p-6 text-[14px] text-ink-soft">
          <p className={figmaLabel}>APPLICATION ACTIVITY</p>
          {candidate.manual && <p>• Added by hand in Ops</p>}
          {candidate.setName && <p>• In {candidate.setName}{inSetRow?.state === "sent" ? ", sent to the client" : ""}</p>}
          {candidate.decision && <p>• The client {candidate.decision === "shortlisted" ? "shortlisted them" : "passed"}{candidate.decisionReason ? ": “" + candidate.decisionReason + "”" : ""}</p>}
          {candInterviews.map((iv) => (
            <p key={iv.id}>• Interview round {iv.round}: {iv.state}</p>
          ))}
          {!candidate.manual && !candidate.setName && candInterviews.length === 0 && <p>• In the TA System&rsquo;s search: {candidate.statusLabel}</p>}
        </div>
      )}
    </div>
  );
}

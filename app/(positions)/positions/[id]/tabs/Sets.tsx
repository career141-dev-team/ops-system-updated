import Link from "next/link";

import { addManualCandidate } from "@/app/actions";
import { shareConsolidatedMailAction } from "@/app/actions/submissions";
import Icon from "@/app/Icon";
import { Avatar, Card, EmptyState, PillTabs, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { numberOf } from "@/data/desk";
import { listSubmissionRevisions } from "@/data/domains/submissions";
import { OWNERSHIP_WORKING_DAYS } from "@/lib/clientFeedback";
import { CANDIDATE_LEVELS, LEVEL_LABELS, type CandidateLevel } from "@/lib/positionCandidates";
import { panelHref } from "@/lib/panel";
import { consolidateSetCandidates } from "@/lib/consolidatedMail";
import { trackingForPosition } from "@/lib/setTracking";
import { awaiting, columnOf, dayOfWindow, shortDay } from "@/lib/setsBoard";

import type { TabProps } from "./ctx";
import BuildSet from "./sets/BuildSet";
import ChaseClient from "./sets/ChaseClient";
import ClientHadCv from "./sets/ClientHadCv";
import ExportPanel from "./sets/ExportPanel";
import RemoveCandidate from "./RemoveCandidate";
import RecordAnswer from "./sets/RecordAnswer";
import UnreportedHire from "./sets/UnreportedHire";
import SetTabs from "./sets/SetTabs";
import { chipBtn } from "./sets/shared";

const dot = { warn: "bg-warning", info: "bg-info", brand: "bg-brand" } as const;

/** R2 Role Sets (123:361): a tab for each set (30 Nov), the rail beside it, and the old Candidates tab folded in underneath. */
export default async function Sets({ c, sp }: TabProps) {
  const { db, position, mayManage, itsSets, allCandidates, stage, now } = c;
  const revisions = await listSubmissionRevisions(position.id, 20);
  const path = `/positions/${position.id}`;
  const open = (panel: string, on?: string) => panelHref(path, sp, panel, on);
  const windowDays = numberOf(db, "set.ownershipWorkingDays", OWNERSHIP_WORKING_DAYS);
  const holidays = db.holidays.map((h) => h.date);

  const ready = itsSets.filter((s) => columnOf(s) === "ready");
  const withClient = itsSets.filter((s) => columnOf(s) === "client");
  const waiting = withClient[0] ?? null;
  const lastSent = c.sentSets[c.sentSets.length - 1] ?? null;

  const chases = waiting ? db.messages.filter((m) => m.subjectId === waiting.id && m.templateKey === "feedback.chase") : [];
  const calls = waiting ? db.timers.filter((t) => t.subjectId === waiting.id && t.kind === "feedback.call" && (t.state === "running" || t.state === "warned")) : [];

  const standing = waiting
    ? {
        title: `SET ${waiting.setNumber} needs an answer.`,
        body: `It is on day ${dayOfWindow(waiting, now, holidays, windowDays)} of ${windowDays} with ${awaiting(waiting)} ${awaiting(waiting) === 1 ? "person" : "people"} not answered.`,
        label: "Record the answer",
        href: open("record-answer", waiting.id),
      }
    : ready[0]
      ? { title: `SET ${ready[0].setNumber} is ready to build.`, body: `${ready[0].candidates.length} ${ready[0].candidates.length === 1 ? "person is" : "people are"} in it. Nothing reaches the client until a person has read it.`, label: `Build SET ${ready[0].setNumber}`, href: open("build-set", ready[0].id) }
      : { title: "No set is waiting on anyone.", body: itsSets.length ? "Every set sent has an answer." : "A set appears when the TA System says its CVs are ready.", label: "", href: "" };

  const tracking = trackingForPosition(db, position, allCandidates);
  const internalShortlistIds = new Set(
    itsSets.flatMap((s) =>
      s.candidates
        .filter((cand) => cand.internalInterview?.outcome === "pass")
        .map((cand) => cand.applicationTaId),
    ),
  );
  const externalShortlistIds = new Set(
    c.sentSets.flatMap((s) => s.candidates.map((cand) => cand.applicationTaId)),
  );
  const levelCount = (level: CandidateLevel) => allCandidates.filter((x) => x.level === level).length;
  const internalCount = allCandidates.filter(
    (x) => internalShortlistIds.has(x.id) || x.level === "internal",
  ).length;
  const externalCount = allCandidates.filter(
    (x) => externalShortlistIds.has(x.id) || x.level === "external" || x.level === "interview" || x.level === "joining" || x.level === "guarantee",
  ).length;
  const shown = allCandidates.filter((x) => {
    if (stage === "all") return true;
    if (stage === "internal_shortlist") return internalShortlistIds.has(x.id) || x.level === "internal";
    if (stage === "external_shortlist") {
      return externalShortlistIds.has(x.id) || x.level === "external" || x.level === "interview" || x.level === "joining" || x.level === "guarantee";
    }
    return x.level === stage;
  });
  const levelHref = (key: string) => `${path}?view=sets&stage=${key}`;

  return (
    <>
      <div className="flex flex-col gap-[22px] pg-lg:flex-row pg-lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-[22px]">
          <SetTabs c={c} sp={sp} windowDays={windowDays} summary={tracking.summary} />

          {/* Phase 5: Share Consolidated Mail across multiple sets + immutable submission archive */}
          {(itsSets.length > 0 || revisions.length > 0) && (
            <Card
              title="Share Consolidated Mail"
              sub="Combine multiple internal sets into one deduplicated HTML candidate table & attachment bundle. Every revision is archived immutably."
            >
              {mayManage && itsSets.length > 0 && (
                <form action={shareConsolidatedMailAction} className="flex flex-col gap-3">
                  <input type="hidden" name="positionId" value={position.id} />
                  <div className="flex flex-wrap gap-2">
                    {itsSets.map((s) => (
                      <label
                        key={s.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-sunk px-3.5 py-1.5 t-small text-ink"
                      >
                        <input type="checkbox" name="setIds" value={s.id} defaultChecked className="accent-ink" />
                        <span>
                          SET {s.setNumber} ({s.candidates.length} CVs · {s.state})
                        </span>
                      </label>
                    ))}
                  </div>
                  {/* shortcut: every person in every set is listed, ticked or not; narrow to the ticked sets if that gets long. */}
                  <div className="flex flex-col gap-3">
                    {consolidateSetCandidates(itsSets).candidates.map((p) => (
                      <fieldset key={p.applicationTaId} className="flex flex-col gap-2 rounded-[14px] border border-rule p-3">
                        <legend className="t-body-m px-1 text-ink">{p.name}</legend>
                        <div className="grid gap-2 md:grid-cols-3">
                          {(
                            [
                              ["notice", "Notice period"],
                              ["company", "Current company"],
                              ["designation", "Current designation"],
                              ["currentRem", "Current pay"],
                              ["expectedRem", "Expected pay"],
                              ["notes", "Notes the client will read"],
                            ] as const
                          ).map(([field, words]) => (
                            <input
                              key={field}
                              name={field + "_" + p.applicationTaId}
                              placeholder={words}
                              aria-label={words + " for " + p.name}
                              className={panelInput}
                            />
                          ))}
                        </div>
                      </fieldset>
                    ))}
                  </div>
                  <input
                    name="introText"
                    placeholder="Optional cover note above the candidate summary table…"
                    className={panelInput}
                  />
                  <div>
                    <button type="submit" className={pillPrimary}>
                      Draft Consolidated Mail
                    </button>
                  </div>
                </form>
              )}
              {revisions.length > 0 && (
                <div className="flex flex-col gap-2 pt-2">
                  <span className="t-micro text-ink-3">IMMUTABLE SUBMISSION ARCHIVE</span>
                  <div className="flex flex-col divide-y divide-rule">
                    {revisions.map((rev) => (
                      <div key={rev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 t-small">
                        <div className="min-w-0">
                          <span className="t-body-m text-ink">Revision #{rev.revisionNumber}</span>
                          <span className="text-ink-3">
                            {" "}
                            · {rev.rows.length} candidate{rev.rows.length === 1 ? "" : "s"} · {shortDay(rev.createdAt)}
                          </span>
                          <p className="truncate text-ink-3">{rev.subject}</p>
                        </div>
                        {rev.messageId && (
                          <Link href={`/messages/${rev.messageId}`} className="text-brand hover:underline">
                            Open draft / sent record →
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          <Card title="Candidates" sub="The TA works this list in the TA System. People added here by hand stay in Ops.">
            <PillTabs
              active={stage}
              items={[
                { key: "all", label: "All CVs", count: allCandidates.length, href: levelHref("all") },
                { key: "internal_shortlist", label: "Internal Shortlist", count: internalCount, href: levelHref("internal_shortlist") },
                { key: "external_shortlist", label: "External Shortlist", count: externalCount, href: levelHref("external_shortlist") },
                ...CANDIDATE_LEVELS.map((level) => ({ key: level, label: LEVEL_LABELS[level], count: levelCount(level), href: levelHref(level) })),
              ]}
            />
            {shown.length === 0 ? (
              <EmptyState title="No candidates here yet" icon="user">
                People appear as the TA moves them through this opening, or add one by hand below.
              </EmptyState>
            ) : (
              <div className="flex flex-col divide-y divide-rule">
                {shown.map((cand) => (
                  <Link key={cand.id} href={`${path}/candidates/${encodeURIComponent(cand.id)}`} className="flex items-center gap-3.5 px-1 py-3 transition-colors hover:bg-sunk/50">
                    <Avatar name={cand.name} size="40" tone={cand.statusTone === "ok" ? "ok" : cand.statusTone === "warn" ? "warn" : "neutral"} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body-m truncate">{cand.name}</span>
                      <span className="t-small truncate text-ink-3">
                        {cand.roleSummary}
                        {cand.source ? " · " + cand.source : ""}
                      </span>
                    </div>
                    <span className="t-label shrink-0 rounded-full bg-sunk px-2.5 py-1">
                      {LEVEL_LABELS[cand.level]}
                      {cand.manual ? " · by hand" : ""}
                    </span>
                    <span className={"t-small hidden w-[160px] shrink-0 text-right sm:block " + (cand.statusTone === "ok" ? "text-success" : cand.statusTone === "warn" ? "text-warning" : "text-ink-3")}>
                      {cand.statusLabel}
                    </span>
                    <Icon name="chevron-right" size={18} className="shrink-0 text-ink-faint" />
                  </Link>
                ))}
              </div>
            )}
            {mayManage && (
              <details className="rounded-[18px] bg-sunk px-5 py-3.5">
                <summary className="t-body-m cursor-pointer">Add a candidate by hand (for when the TA link is down)</summary>
                {(position.manualCandidates ?? []).length > 0 && (
                  <ul className="mt-3 flex flex-col divide-y divide-rule">
                    {(position.manualCandidates ?? []).map((m) => (
                      <li key={m.id} className="t-body flex items-center justify-between gap-2 py-2">
                        <span>
                          {m.name} <span className="text-ink-3">· added by hand, not in TA</span>
                        </span>
                        <RemoveCandidate positionId={position.id} candidateId={m.id} name={m.name} />
                      </li>
                    ))}
                  </ul>
                )}
                <form action={addManualCandidate} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input type="hidden" name="positionId" value={position.id} />
                  <input name="name" required placeholder="Full name" className={panelInput} />
                  <input name="email" type="email" placeholder="Email" className={panelInput} />
                  <input name="phone" placeholder="Phone" className={panelInput} />
                  <select name="cvFileId" className={panelInput} defaultValue="">
                    <option value="">No CV yet</option>
                    {db.files.filter((f) => f.kind === "cv").map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <input name="note" placeholder="A line about them: current role, years" className={panelInput + " sm:col-span-2"} />
                  <button type="submit" className={pillSecondary + " self-start"}>
                    Add them
                  </button>
                </form>
              </details>
            )}
          </Card>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-5 pg-lg:w-[360px]">
          <section className="flex flex-col gap-3 rounded-[28px] bg-ink p-6">
            <div className="flex items-center gap-2 text-ink-3">
              <Icon name="sparkle" size={16} />
              <span className="t-micro">WHERE IT STANDS</span>
            </div>
            <p className="t-h2 text-ink-inverse">{standing.title}</p>
            <p className="t-small text-ink-3">{standing.body}</p>
            {standing.label && (
              <div>
                <Link href={standing.href} scroll={false} className="t-label inline-flex rounded-full bg-surface px-3.5 py-2 text-ink">
                  {standing.label}
                </Link>
              </div>
            )}
          </section>
          <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
            <span className="t-micro text-ink-3">{waiting ? `FOLLOW-UP · SET ${waiting.setNumber}` : "FOLLOW-UP"}</span>
            {!waiting ? (
              <p className="t-small text-ink-3">Nothing to follow up: no set is waiting for an answer, and a client who has answered is not followed up.</p>
            ) : (
              <>
                {chases.length === 0 && calls.length === 0 && <p className="t-small text-ink-3">No follow-up has gone yet. One is drafted a day after the set goes, and a person approves it.</p>}
                {chases.map((m, i) => (
                  <div key={m.id} className="flex items-start gap-3">
                    <span className={"mt-1.5 size-1.5 shrink-0 rounded-[3px] " + (m.sentAt ? dot.info : dot.warn)} />
                    <span className="t-small w-[70px] shrink-0 text-ink-3">{m.sentAt ? shortDay(m.sentAt) : "drafted"}</span>
                    <Link href={`/messages/${m.id}`} className="t-small min-w-0 flex-1 hover:underline">
                      Follow-up {i + 1} {m.sentAt ? "sent" : "waits for approval"}
                    </Link>
                  </div>
                ))}
                {calls.map((t) => (
                  <div key={t.id} className="flex items-start gap-3">
                    <span className={"mt-1.5 size-1.5 shrink-0 rounded-[3px] " + dot.warn} />
                    <span className="t-small w-[70px] shrink-0 text-ink-3">{shortDay(t.dueAt)}</span>
                    <span className="t-small min-w-0 flex-1">Call the client</span>
                  </div>
                ))}
                <div>
                  <Link href={open("chase-client", waiting.id)} scroll={false} className={chipBtn}>
                    <Icon name="copy" size={14} /> Follow up with the client
                  </Link>
                </div>
              </>
            )}
          </section>
        </aside>
      </div>

      {sp.panel === "record-answer" && <RecordAnswer c={c} sp={sp} />}
      {sp.panel === "export" && <ExportPanel c={c} sp={sp} />}
      {sp.panel === "build-set" && <BuildSet c={c} sp={sp} />}
      {sp.panel === "chase-client" && <ChaseClient c={c} sp={sp} />}
      {sp.panel === "client-had-cv" && <ClientHadCv c={c} sp={sp} />}
      {sp.panel === "unreported-hire" && <UnreportedHire c={c} sp={sp} />}
    </>
  );
}

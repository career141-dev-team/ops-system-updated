import Link from "next/link";

import { addToSet, attachSetCv, dropFromClientSet, recordSetNationality, renameSetCandidate, startOpsSet, uploadSetCvs } from "@/app/actions";
import Icon from "@/app/Icon";
import { Avatar, Card, EmptyState, PillTabs, StatusChip, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
import { sendHref } from "@/lib/sendModal";
import { SET_UPLOAD_LIMITS, candidateNationality, canChangeSet, isOpsPerson, nationalityWords } from "@/lib/setMembers";
import { setRows } from "@/lib/setTracking";
import { answerLine, awaiting, columnOf, sentLine, shortDay } from "@/lib/setsBoard";

import type { TabProps } from "../ctx";
import { chipBtn, chipInk } from "./shared";

/** One tab for each CV set: who is in it, where each stands, and where they are from (30 Nov, owner). */
export default function SetTabs({ c, sp, windowDays, summary }: TabProps & { windowDays: number; summary: string }) {
  const { db, position, mayManage, itsSets, allCandidates, now } = c;
  const path = `/positions/${position.id}`;
  // The set asked for, else the one with the client, else the one being built, else the newest.
  const set =
    itsSets.find((s) => String(s.setNumber) === sp.set) ??
    itsSets.find((s) => s.state === "sent" && awaiting(s) > 0) ??
    itsSets.find((s) => canChangeSet(s.state)) ??
    itsSets[itsSets.length - 1] ??
    null;
  const here = `${path}?view=sets${set ? "&set=" + set.setNumber : ""}`;
  const open = (panel: string, on?: string) => panelHref(path, { view: "sets", set: set ? String(set.setNumber) : undefined }, panel, on);
  const holidays = db.holidays.map((h) => h.date);
  const rows = set ? setRows(db, position, allCandidates, set.setNumber) : [];
  const editable = !!set && mayManage && canChangeSet(set.state);
  const inASet = new Set(itsSets.filter((s) => s.state !== "withdrawn").flatMap((s) => s.candidates.map((x) => x.applicationTaId)));
  const free = allCandidates.filter((x) => !inASet.has(x.applicationTaId) && x.level !== "out");
  // A second unbuilt set would only split the same people in two.
  const mayStart = mayManage && !!position.openingTaId && !itsSets.some((s) => canChangeSet(s.state));
  const filePicker = (label: string, required: boolean) => (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="t-small text-ink-2">{label}</span>
      <input type="file" name="cvs" multiple required={required} accept=".pdf,.doc,.docx" className="t-small" />
      <span className="t-small text-ink-3">{SET_UPLOAD_LIMITS}</span>
    </label>
  );
  const newSet = mayStart && (
    <details className="rounded-[18px] bg-sunk px-5 py-3.5">
      <summary className="t-body-m cursor-pointer">New set</summary>
      <form action={startOpsSet} className="mt-3 flex flex-col items-start gap-3">
        <input type="hidden" name="positionId" value={position.id} />
        {filePicker("CVs for this set (you can add them later)", false)}
        <button type="submit" className={pillPrimary}>
          Create the set
        </button>
      </form>
    </details>
  );

  const nationalityForm = (applicationTaId: string, nationality: string) => (
    <form action={recordSetNationality} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="setId" value={set?.id} />
      <input type="hidden" name="applicationTaId" value={applicationTaId} />
      <input type="hidden" name="back" value={here} />
      <select name="kind" defaultValue={nationality ? (nationalityWords(nationality) === "Sri Lankan" ? "local" : "expat") : ""} aria-label="Sri Lankan or foreign" className={panelInput + " !w-auto !py-1.5"}>
        <option value="">Not recorded</option>
        <option value="local">Sri Lankan</option>
        <option value="expat">Foreign</option>
      </select>
      <input name="nationality" defaultValue={nationality && nationalityWords(nationality) !== "Sri Lankan" ? nationality : ""} placeholder="If foreign: Indian, Nepali…" aria-label="Which foreign nationality" className={panelInput + " !w-[220px] !py-1.5"} />
      <button type="submit" className={chipBtn}>
        Save
      </button>
    </form>
  );

  return (
    <Card title="Sets" sub={summary}>
      {!set ? (
        <EmptyState title="No CV set yet" icon="file">
          {position.openingTaId
            ? "A set appears when the TA System says its CVs are ready, or make one below."
            : "A set can be made once the TA System has confirmed this opening."}
        </EmptyState>
      ) : (
        <>
          <PillTabs
            active={String(set.setNumber)}
            items={itsSets.map((s) => ({ key: String(s.setNumber), label: "Set " + s.setNumber, count: s.candidates.length, href: `${path}?view=sets&set=${s.setNumber}` }))}
          />

          <div className="flex flex-wrap items-center gap-2 rounded-[18px] bg-sunk px-4 py-3">
            <span className="t-small mr-auto text-ink-2">
              {columnOf(set) === "ready"
                ? `Not sent yet · ${set.candidates.length} in the set`
                : columnOf(set) === "client"
                  ? `${sentLine(set, now, holidays, windowDays)} · ${awaiting(set)} without an answer`
                  : columnOf(set) === "answered"
                    ? `${set.sentAt ? "Sent " + shortDay(set.sentAt) : "Not sent"} · ${answerLine(set)}`
                    : "Pulled back"}
            </span>
            {columnOf(set) === "ready" && (
              <>
                <Link href={open("build-set", set.id)} scroll={false} className={chipInk}>
                  Build SET {set.setNumber}
                </Link>
                <Link href={sendHref(path, { view: "sets", set: String(set.setNumber) }, "send-set", set.id)} scroll={false} className={chipBtn}>
                  Preview and send
                </Link>
              </>
            )}
            {columnOf(set) === "client" && (
              <>
                <Link href={open("record-answer", set.id)} scroll={false} className={chipInk}>
                  Record the answer
                </Link>
                <Link href={open("chase-client", set.id)} scroll={false} className={chipBtn}>
                  Follow up with the client
                </Link>
                <Link href={sendHref(path, { view: "sets", set: String(set.setNumber) }, "chase-set", set.id)} scroll={false} className={chipBtn}>
                  Preview follow-up
                </Link>
              </>
            )}
            {columnOf(set) === "answered" && (
              <Link href={open("record-answer", set.id)} scroll={false} className={chipBtn}>
                See the answers
              </Link>
            )}
          </div>

          {editable && (
            <form action={uploadSetCvs} className="flex flex-wrap items-center gap-3 rounded-[18px] border border-rule px-5 py-3.5">
              <input type="hidden" name="setId" value={set.id} />
              <input type="hidden" name="back" value={here} />
              {filePicker("Upload CVs to set " + set.setNumber, true)}
              <button type="submit" className={pillPrimary + " ml-auto"}>
                Upload
              </button>
            </form>
          )}

          {set.candidates.length === 0 ? (
            <p className="t-small text-ink-3">Nobody is in this set yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-rule">
              {set.candidates.map((x) => {
                const row = rows.find((r) => r.id === x.applicationTaId);
                const from = candidateNationality(db, position, x.applicationTaId);
                const words = nationalityWords(from.nationality);
                return (
                  <li key={x.applicationTaId} className="flex flex-col gap-2.5 py-3.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <Avatar name={x.name} size="40" tone="neutral" />
                      <div className="flex min-w-[160px] flex-1 flex-col">
                        <Link href={`${path}/candidates/${encodeURIComponent(x.applicationTaId)}`} className="t-body-m hover:underline">
                          {x.name}
                        </Link>
                        <span className="t-small text-ink-3">
                          {row?.feedback ?? "—"}
                          {row?.feedbackAt ? " · " + shortDay(row.feedbackAt) : ""}
                          {isOpsPerson(x.applicationTaId) ? " · added in Ops, not in TA" : ""}
                        </span>
                      </div>
                      <span className="t-label rounded-full bg-sunk px-2.5 py-1">{row?.stage ?? "In the set"}</span>
                      <StatusChip label={words} tone={words === "Not recorded" ? "neutral" : words === "Sri Lankan" ? "ok" : "info"} />
                      {x.fileId ? (
                        <a href={`/api/files/${x.fileId}`} className={chipBtn}>
                          <Icon name="file" size={14} /> CV
                        </a>
                      ) : (
                        <span className="t-small text-warn">No CV</span>
                      )}
                    </div>
                    {mayManage && (
                      <details className="pl-[52px]">
                        <summary className="t-small cursor-pointer text-brand hover:underline">Edit</summary>
                        <div className="flex flex-col gap-3 pt-2.5">
                          {editable && isOpsPerson(x.applicationTaId) && (
                            <form action={renameSetCandidate} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="setId" value={set.id} />
                              <input type="hidden" name="applicationTaId" value={x.applicationTaId} />
                              <input type="hidden" name="back" value={here} />
                              <input name="name" required minLength={2} defaultValue={x.name} aria-label="Candidate name" className={panelInput + " !w-[260px] !py-1.5"} />
                              <button type="submit" className={chipBtn}>
                                Save name
                              </button>
                            </form>
                          )}
                          {from.confirmed ? <p className="t-small text-ink-3">Nationality was confirmed on the offer, and is changed there.</p> : nationalityForm(x.applicationTaId, from.nationality)}
                          {editable && !x.fileId && (
                            <form action={attachSetCv} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="setId" value={set.id} />
                              <input type="hidden" name="applicationTaId" value={x.applicationTaId} />
                              <input type="hidden" name="back" value={here} />
                              <input type="file" name="cv" required accept=".pdf,.doc,.docx" aria-label={`CV for ${x.name}`} className="t-small" />
                              <button type="submit" className={chipBtn}>
                                Attach the CV
                              </button>
                            </form>
                          )}
                          {editable && (
                            <form action={dropFromClientSet} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="setId" value={set.id} />
                              <input type="hidden" name="applicationTaId" value={x.applicationTaId} />
                              <input type="hidden" name="back" value={here} />
                              <input name="reason" required minLength={4} placeholder="Why they are coming out of the set" aria-label={`Why ${x.name} comes out`} className={panelInput + " !w-[260px] !py-1.5"} />
                              <button type="submit" className={chipBtn}>
                                Take out of the set
                              </button>
                            </form>
                          )}
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {editable && (
            <details className="rounded-[18px] bg-sunk px-5 py-3.5">
              <summary className="t-body-m cursor-pointer">Add a candidate to set {set.setNumber}</summary>
              <form action={addToSet} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input type="hidden" name="setId" value={set.id} />
                <input type="hidden" name="back" value={here} />
                {free.length > 0 && (
                  <select name="applicationTaId" defaultValue="" aria-label="Somebody already on this position" className={panelInput + " sm:col-span-2"}>
                    <option value="">Somebody new (fill in below)</option>
                    {free.map((x) => (
                      <option key={x.applicationTaId} value={x.applicationTaId}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                )}
                <input name="name" placeholder="New person: full name" aria-label="Full name" className={panelInput} />
                <input name="email" type="email" placeholder="Email" aria-label="Email" className={panelInput} />
                <input name="phone" placeholder="Phone" aria-label="Phone" className={panelInput} />
                <select name="kind" defaultValue="" aria-label="Sri Lankan or foreign" className={panelInput}>
                  <option value="">Nationality not recorded</option>
                  <option value="local">Sri Lankan</option>
                  <option value="expat">Foreign</option>
                </select>
                <input name="nationality" placeholder="If foreign: Indian, Nepali…" aria-label="Which foreign nationality" className={panelInput} />
                <input type="file" name="cv" accept=".pdf,.doc,.docx" aria-label="CV" className="t-small self-center" />
                <button type="submit" className={pillPrimary + " self-start"}>
                  Add to the set
                </button>
              </form>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3.5">
            <a href={`/api/positions/${position.id}/stages?set=${set.setNumber}`} className={chipBtn}>
              <Icon name="file" size={14} /> Export set {set.setNumber}
            </a>
            <a href={`/api/positions/${position.id}/stages?set=all`} className={chipBtn}>
              <Icon name="file" size={14} /> Export all sets
            </a>
            {set.candidates.some((x) => x.fileId) && (
              <a href={`/api/sets/${set.id}/zip`} className={chipBtn}>
                Download CVs
              </a>
            )}
            <Link href={open("export")} scroll={false} className={chipBtn}>
              <Icon name="copy" size={14} /> Copy for the client
            </Link>
          </div>
          <p className="t-small text-ink-3">The {windowDays}-day clock starts when the client gets a set.</p>
        </>
      )}
      {newSet}
    </Card>
  );
}

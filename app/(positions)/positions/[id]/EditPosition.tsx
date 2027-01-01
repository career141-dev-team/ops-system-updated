import Link from "next/link";
import type { ReactNode } from "react";

import { BackupOpsForms } from "@/app/(positions)/positions/PeopleForms";
import {
  approvePositionJd,
  editPosition,
  openCloseByHand,
  recordLinkedInPost,
  savePositionRequirement,
  setOpeningPeople,
  setPositionOwner,
  setPositionTeam,
} from "@/app/actions";
import { linkTaOpeningAction, updateOrderReceivedDateAction } from "@/app/actions/positions";
import Icon from "@/app/Icon";
import { Contacts } from "@/app/ui/Contacts";
import PopupBox from "@/app/ui/PopupBox";
import { Avatar, figmaField, figmaLabel, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { depthInWords } from "@/lib/depth";
import { panelHref } from "@/lib/panel";
import { PRIORITIES } from "@/lib/priority";
import { requirementLocked } from "@/lib/requirements";
import { can, isOperationalOps, refusal } from "@/lib/roles";

import type { RoleCtx } from "./tabs/ctx";

const box = "flex flex-col gap-3.5 rounded-[20px] bg-surface p-5 shadow-[0_0_10px_rgb(15_23_31/0.1),0_2px_8px_rgb(15_23_31/0.07)]";

function Field({ label, name, value, locked, wide, type }: { label: string; name: string; value: string; locked?: boolean; wide?: boolean; type?: string }) {
  return (
    <label className={"flex flex-col gap-1.5" + (wide ? " sm:col-span-2" : "")}>
      <span className="t-small text-ink-3">{label}</span>
      <input name={name} type={type} defaultValue={value} disabled={locked} className={figmaField + (locked ? " cursor-not-allowed !text-ink-3" : "")} />
    </label>
  );
}

/** One group of fields; the one the pressed "..." asked for is open. */
function Section({ id, title, open, children }: { id: string; title: string; open: boolean; children: ReactNode }) {
  return (
    <details id={"edit-" + id} open={open} className="group rounded-[20px] bg-sunk">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="t-h3 flex-1">{title}</span>
        <Icon name="chevron-right" size={16} className="text-ink-3 transition-transform group-open:rotate-90" />
      </summary>
      <div className="flex flex-col gap-4 px-3 pb-3">{children}</div>
    </details>
  );
}

/**
 * The one Edit popup of a position (15 Dec, owner): its terms, requirement and JD, people, contacts, adverts
 * and closing, all in one place. Each group saves with its own button, through the action that always did it,
 * and lands back here. `on` says which group opens first.
 */
export default function EditPosition({ c, sp, tab, closeHref }: { c: RoleCtx; sp: Record<string, string | undefined>; tab: string; closeHref: string }) {
  const { position, requirement, me, db, mayManage, mayAdvert, clientName, taPeopleList, checklist, whenDate } = c;
  const path = `/positions/${position.id}`;
  const fields = requirement?.fields ?? {};
  const locked = requirementLocked(fields);
  const on = sp.on ?? "position";
  const here = (sec: string) => panelHref(path, { view: tab }, "edit-position", sec);
  const back = here(on);
  const peopleBack = here("people");
  const team = position.team ?? [];
  const hidden = (
    <>
      <input type="hidden" name="positionId" value={position.id} />
      <input type="hidden" name="back" value={back} />
    </>
  );

  return (
    <PopupBox title="Edit position" sub={position.title} closeHref={closeHref} wide>
      {!can(me, "client.manage") ? (
        <p className="t-body text-ink-3">{refusal("client.manage")}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {sp.msg && (
            <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
              {sp.msg}
            </p>
          )}

          <Section id="position" title="The position, value and dates" open={on === "position"}>
            <form action={editPosition} className={box}>
              {hidden}
              <input type="hidden" name="after" value={back} />
              <span className={figmaLabel}>THE POSITION{locked ? " · LOCKED" : ""}</span>
              {locked && <p className="t-small text-ink-3">The requirement is complete and locked. It is shown as agreed; a change goes through the client.</p>}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label="Position name" name="title" value={locked ? position.title : (fields.title || position.title)} locked={locked} wide />
                <Field label="Location" name="locations" value={fields.locations ?? ""} locked={locked} />
                <Field label="How many" name="headcount" value={fields.headcount ?? ""} locked={locked} />
                <Field label="Package" name="salary" value={fields.salary ?? ""} locked={locked} wide />
              </div>
              <span className={figmaLabel + " pt-1"}>VALUE AND PRIORITY</span>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Field label="Monthly salary" name="salaryMonthly" value={position.salaryMonthly ? String(position.salaryMonthly) : ""} />
                <Field label="Currency" name="currency" value={position.salaryCurrency || (position.salaryMonthly ? "" : "LKR")} />
                <label className="flex flex-col gap-1.5">
                  <span className="t-small text-ink-3">Priority</span>
                  <select name="priority" defaultValue={position.priority ?? ""} className={figmaField}>
                    <option value="">None</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button type="submit" className={pillPrimary + " self-start"}>
                Save the position
              </button>
            </form>
            <form action={updateOrderReceivedDateAction} className={box}>
              {hidden}
              <Field label="Job order received on" name="receivedAt" type="date" value={position.receivedAt ? new Date(position.receivedAt + 5.5 * 3_600_000).toISOString().slice(0, 10) : ""} />
              <button type="submit" className={pillSecondary + " self-start"}>
                Save the date
              </button>
            </form>
          </Section>

          <Section id="ta" title="Connect to the TA System" open={on === "ta"}>
            {position.openingTaId && (
              <p className={box + " t-small text-ink-2"}>
                Connected to TA opening <span className="font-mono">{position.openingTaId}</span>. The Director&apos;s shortlist shows on the Sets tab. To use a different opening, paste its ID below.
              </p>
            )}
            {(
              <form action={linkTaOpeningAction} className={box}>
                {hidden}
                <p className="t-small text-ink-3">
                  In the TA System, open the job, press the ⋮ beside the Pipeline tab and choose &ldquo;Copy key to connect to Ops&rdquo;. Paste it here.
                </p>
                <Field label="TA Opening ID" name="openingTaId" value="" wide />
                <button type="submit" className={pillPrimary + " self-start"}>
                  {position.openingTaId ? "Change the TA opening" : "Connect"}
                </button>
              </form>
            )}
          </Section>

          <Section id="requirement" title="Requirement and job description" open={on === "requirement"}>
            {locked ? (
              <p className={box + " t-small text-ink-3"}>The requirement is complete and locked. A change goes through the client.</p>
            ) : (
              <form action={savePositionRequirement} className={box}>
                {hidden}
                {(["level", "reportsTo", "jdNotes", "insights", "incumbentNote"] as const).map((key) => (
                  <label key={key} className="flex flex-col gap-1.5">
                    <span className="t-small text-ink-3">{{ level: "Level", reportsTo: "Reports to", jdNotes: "The brief (the job description)", insights: "Anything else said on the call", incumbentNote: "Incumbent or reference profile" }[key]}</span>
                    {key === "jdNotes" || key === "insights" ? (
                      <textarea name={"field." + key} defaultValue={fields[key] ?? ""} rows={key === "jdNotes" ? 6 : 3} className={figmaField} />
                    ) : (
                      <input name={"field." + key} defaultValue={fields[key] ?? ""} className={figmaField} />
                    )}
                  </label>
                ))}
                <button type="submit" className={pillPrimary + " self-start"}>
                  Save the requirement
                </button>
              </form>
            )}
            {requirement && !position.jdApprovedAt && (
              <form action={approvePositionJd} className={box}>
                {hidden}
                <p className="t-small text-ink-3">Advertising opens once the JD is approved.</p>
                <button type="submit" className={pillSecondary + " self-start"}>
                  Approve the JD
                </button>
              </form>
            )}
          </Section>

          <Section id="people" title="People on this opening" open={on === "people"}>
            <div className={box}>
              <ul className="flex flex-col divide-y divide-rule">
                <li className="flex items-center gap-2 py-2">
                  <Avatar name={c.opsOwnerName} color={c.opsOwner?.color} size="28" />
                  <span className="t-body">{c.opsOwnerName}</span>
                  <span className="t-small text-ink-3">Main Ops</span>
                </li>
                {c.backupName && (
                  <li className="flex items-center gap-2 py-2">
                    <Avatar name={c.backupName} color={db.members.find((m) => m.name === c.backupName)?.color} size="28" />
                    <span className="t-body">{c.backupName}</span>
                    <span className="t-small text-ink-3">Parallel Ops</span>
                  </li>
                )}
                <li className="flex items-center gap-2 py-2">
                  <Avatar name={c.primaryTaPerson?.fullName ?? c.taName} size="28" tone="info" />
                  <span className="t-body">{c.primaryTaPerson?.fullName ?? (position.primaryTaId || "Not set")}</span>
                  <span className="t-small text-ink-3">Primary TA</span>
                </li>
                {team.map((t) => {
                  const person = (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === t.taId);
                  return (
                    <li key={t.taId} className="flex items-center gap-2 py-2">
                      <Avatar name={person?.fullName ?? t.taId} size="28" tone="neutral" />
                      <span className="t-body">{person?.fullName ?? t.taId}</span>
                      <form action={setOpeningPeople} className="ml-auto">
                        <input type="hidden" name="positionId" value={position.id} />
                        <input type="hidden" name="back" value={peopleBack} />
                        <input type="hidden" name="op" value="remove" />
                        <input type="hidden" name="taId" value={t.taId} />
                        <button type="submit" className="t-small text-ink-3 hover:text-danger">
                          Remove
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
              <form action={setOpeningPeople} className="flex flex-col gap-2">
                <input type="hidden" name="positionId" value={position.id} />
                <input type="hidden" name="back" value={peopleBack} />
                <input type="hidden" name="op" value="add" />
                <span className="t-small text-ink-3">Add TAs, as many as you like:</span>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {taPeopleList
                    .filter((p) => p.id !== position.primaryTaId && !team.some((t) => t.taId === p.id))
                    .map((p) => (
                      <label key={p.id} className="t-body flex items-center gap-1.5">
                        <input type="checkbox" name="taId" value={p.id} />
                        {p.fullName}
                      </label>
                    ))}
                </div>
                <button type="submit" className={pillSecondary + " self-start"}>
                  Add them to the opening
                </button>
              </form>
              <form action={setPositionTeam} className="flex flex-wrap items-end gap-3 border-t border-rule pt-4">
                <input type="hidden" name="positionId" value={position.id} />
                <input type="hidden" name="back" value={peopleBack} />
                <label className="t-small flex min-w-[200px] flex-1 flex-col gap-1 text-ink-3">
                  Primary TA
                  <select name="primaryTaId" className={figmaField} defaultValue={position.primaryTaId ?? ""}>
                    <option value="">leave as it is</option>
                    {taPeopleList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" className={pillSecondary}>
                  Record it
                </button>
              </form>
            </div>
            {can(me, "task.reassign") && (
              <div className={box}>
                <form action={setPositionOwner} className="flex flex-wrap items-end gap-2.5">
                  {hidden}
                  <label className="t-small flex min-w-[170px] flex-1 flex-col gap-1 text-ink-3">
                    Main Ops
                    <select name="handlerId" defaultValue={position.ownerId} className={figmaField}>
                      {db.members
                        .filter(isOperationalOps)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="t-small flex min-w-[160px] flex-1 flex-col gap-1 text-ink-3">
                    Reason
                    <input name="reason" required placeholder="Why changing Main Ops" className={figmaField} />
                  </label>
                  <button type="submit" className={pillSecondary}>
                    Save Main Ops
                  </button>
                </form>
                <BackupOpsForms position={position} me={me} members={db.members} back={back} />
              </div>
            )}
          </Section>

          <Section id="contacts" title="Client contacts for this position" open={on === "contacts"}>
            <Contacts
              scope="position"
              id={position.id}
              contacts={position.contacts ?? []}
              mayManage={mayManage}
              back={back}
              heading="EXTRA PEOPLE FOR THIS POSITION"
              hint={`Anyone about this role only, such as the team lead who is hiring. They are written to as well as ${clientName}'s standard contacts, who are on the client's page.`}
            />
          </Section>

          <Section id="adverts" title="Adverts" open={on === "adverts"}>
            {mayAdvert ? (
              <form action={recordLinkedInPost} className={box}>
                {hidden}
                <label className="flex flex-col gap-1.5">
                  <span className="t-small text-ink-3">LinkedIn post link</span>
                  <input name="url" defaultValue={position.linkedInUrl ?? ""} placeholder="https://www.linkedin.com/jobs/view/..." className={figmaField} />
                </label>
                <button type="submit" className={pillSecondary + " self-start"}>
                  Save the link
                </button>
              </form>
            ) : (
              <p className={box + " t-small text-ink-3"}>Only the people who manage adverts can change these.</p>
            )}
            <Link href={`${path}?view=requirement`} className="t-small px-2 text-brand hover:underline">
              TopJobs and Talent Pulse are managed on the Requirement and Adverts tab
            </Link>
          </Section>

          <Section id="closing" title="Shortlist depth and closing" open={on === "closing"}>
            <div className={box}>
              <span className="t-micro text-ink-3">SHORTLIST DEPTH</span>
              <p className="t-body text-ink-2">{depthInWords(position)}</p>
              {position.depthStage === "hold_at_five" && (
                <p className="t-small text-warn">No more CVs go to this client until they interview some of the five. Only the Ops Lead can send a set anyway.</p>
              )}
              <span className="t-micro border-t border-rule pt-3 text-ink-3">CLOSING CHECKLIST</span>
              {checklist ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="t-body text-ink-2">
                    {checklist.completedAt ? `Closed ${whenDate(checklist.completedAt)}.` : `Open: ${checklist.items.filter((i) => i.doneAt).length} of ${checklist.items.length} done.`}
                  </p>
                  <Link href={`/closes/${checklist.id}`} className={pillPrimary}>
                    Open the closing checklist
                  </Link>
                </div>
              ) : position.stage !== "closed" && position.openingTaId ? (
                <form action={openCloseByHand} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="positionId" value={position.id} />
                  <label className="t-small flex min-w-[260px] flex-col gap-1 text-ink-3">
                    Why it is closing
                    <select name="trigger" className={figmaField} defaultValue="client_stopped">
                      <option value="client_stopped">The client stopped the search</option>
                      <option value="impractical">The role was not practical at that salary</option>
                    </select>
                  </label>
                  <button type="submit" className={pillSecondary}>
                    Open the close list
                  </button>
                </form>
              ) : (
                <p className="t-body text-ink-2">
                  {position.openingTaId ? "The closing checklist opens by itself when the guarantee completes or a role is stopped." : "Waiting for TA to confirm the opening ID before a closing checklist can be opened."}
                </p>
              )}
            </div>
          </Section>
        </div>
      )}
    </PopupBox>
  );
}

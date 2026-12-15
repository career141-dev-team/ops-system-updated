import CopyButton from "@/app/(clients)/CopyButton";
import Link from "next/link";
import { redirect } from "next/navigation";

import AgreementStep from "@/app/(clients)/AgreementStep";
import EsaDocument from "@/app/(clients)/clients/[id]/EsaDocument";
import RequirementDecisionClient from "@/app/(clients)/leads/[id]/RequirementDecisionClient";
import {
bookRequirementMeeting,
closeLead,
dictateRequirement,
openEarly,
readRequirementFromCall,
saveRequirement
} from "@/app/actions";
import AiOffer from "@/app/AiOffer";
import Dictate from "@/app/Dictate";
import Icon from "@/app/Icon";
import { FieldList } from "@/app/ui/FieldList";
import {
FoldRow,
NextStepCard,
figmaLabel,
pillPrimary,
pillSecondary
} from "@/app/ui/figma";
import { HeardMore } from "@/app/ui/HeardMore";
import { KeepFields } from "@/app/ui/KeepFields";
import Panel from "@/app/ui/Panel";
import PopupBox from "@/app/ui/PopupBox";
import { SubmitButton } from "@/app/ui/SubmitButton";
import {
agreementForLead,
aiSwitches,
desk,
leadIn,
meetingsForLead,
member as memberIn,
positionIn,
requirementForLead,
switchedOn,
taRosterPeople
} from "@/data/desk";
import { aiOffReason,anyKeySet } from "@/lib/ai";
import { type DictatedRequirement } from "@/lib/aiTasks";
import { actionInWords } from "@/lib/auditWords";
import { esaDocument } from "@/lib/esaDocument";
import { teamsFake } from "@/lib/graphCalendar";
import { STATE_MEANINGS,existingClientOf,introSatisfied,type LeadState } from "@/lib/leads";
import {
KIND_MEANINGS,
STATE_MEANINGS as MEETING_STATES,
requirementOrganiser,
type MeetingKind,
type MeetingState
} from "@/lib/meetings";
import { REQUIREMENT_FIELDS,briefText,handoverChecklist,missingFields as requirementBlanksOf,requirementLocked } from "@/lib/requirements";
import { can,refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { CallOutcomeForms } from "./[id]/CallOutcomeForms";
import { MeetingBookingForm } from "./[id]/MeetingBookingForm";

/**
 * Unified Lead Record & Sub-views:
 *   - Frame 1:484  — CL · Lead — Lankaweave Textiles (agreement in progress / default lead)
 *   - Frame 1:3443 — CL · Lead — Sapphire Finance (decline / industry check)
 *   - Frame 1:666  — CL · Agreement — Orion Pharmaceuticals (countersign / agreement view, ?view=agreement)
 *   - Frame 1:2050 — CL · Requirement meeting — Delmege Interiors (open the position, ?view=requirement)
 */
function renderInviteOutcome(inv: { state: string; to: string[]; note: string | null } | undefined) {
  if (!inv) return null;
  if (inv.state === "sent") {
    return (
      <p className="text-[13px] text-ink-soft">
        Invite sent to {inv.to.join(", ")}
        {inv.note ? ` — ${inv.note}` : ""}
      </p>
    );
  }
  if (inv.state === "draft") {
    return (
      <p className="text-[13px] text-ink-soft">
        Invite waiting in Drafts (for {inv.to.join(", ")}).
      </p>
    );
  }
  return (
    <p className="text-[13px] text-warn">
      Invite not sent ({inv.state}): {inv.note ?? "no reason recorded."}
    </p>
  );
}

/**
 * The parts of an enquiry that have no small form of their own on a board: the agreement after it is drafted,
 * the requirement, the opening and the record. It opens as a drawer over the board (15 Dec, owner): the old
 * full page of five tabs is gone.
 */
export default async function LeadStepDrawer({
  id,
  panel,
  sp,
  close,
}: {
  id: string;
  panel: "lead-agreement" | "lead-requirement" | "lead-opening" | "lead-record" | "esa-view";
  sp: { msg?: string; at?: string; proposed?: string; runId?: string; near?: string; position?: string };
  close: string;
}) {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const { msg, at, proposed: proposedJson, position: askedPositionId } = sp;

  const db = await desk();
  const lead = leadIn(db, id);
  if (!lead) return null;

  const mayManage = can(member, "client.manage");
  const dictated: DictatedRequirement | null = proposedJson
    ? (JSON.parse(proposedJson) as DictatedRequirement)
    : null;
  const aiOn = anyKeySet() && aiSwitches(db).on;
  const whyAiOff = aiOffReason(anyKeySet(), aiSwitches(db).on);

  const nameOf = (who: string | null) =>
    who ? (memberIn(db, who)?.name ?? "somebody") : "nobody";
  const closed = lead.state.startsWith("closed") || lead.state === "declined_industry";

  const meetings = meetingsForLead(db, lead.id);
  const asked = askedPositionId ? positionIn(db, askedPositionId) : null;
  const askedPosition = asked && db.requirements.find((r) => r.id === asked.requirementId)?.leadId === lead.id ? asked : null;

  const teamsOn = teamsFake() || switchedOn(db, "switch.teamsEnabled");
  const taSide = await taRosterPeople(db);
  const taPeopleList = taSide.ok ? taSide.data.filter((p) => p.isActive) : [];

  const now = Date.now();
  const whenLocal = (at: number) =>
    new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
  const whenDate = (at: number) =>
    new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 10);

  const esa = agreementForLead(db, lead.id);
  // A Director's lead, or a client we already had, has no intro call (and maybe no agreement) to do.
  const known = existingClientOf(lead, meetings, esa);
  const agreementDone = esa?.state === "signed" || esa?.state === "countersigned" || known.signedOnFile;

  const requirement = requirementForLead(db, lead.id);
  const requirementBlanks = requirement ? requirementBlanksOf(requirement.fields) : [];
  // The opening waits for the client's signed copy and a complete requirement (owner, 17 Nov evening),
  // unless this lead was marked "open it now" for a client we trust.
  // A finished step is shown, not edited (owner, 17 Nov evening).
  const requirementDone = !!requirement && requirementLocked(requirement.fields);
  const openedEarly = !!lead.openEarlyAt;
  // The opening's own gate is the action's: the button shows exactly when handOverToTa would accept (22 Nov).
  const introAccepted = introSatisfied({ meetings, esa, skipsIntro: known.skipsIntro });
  const checklist = handoverChecklist({
    intro: { meetings, esa, skipsIntro: known.skipsIntro },
    esaState: known.signedOnFile ? "signed" : (esa?.state ?? null),
    requirementBlanks: requirementBlanks.map((f) => f.label.toLowerCase()),
    openEarly: openedEarly,
    fields: requirement?.fields ?? {},
  });
  const openingReady = introAccepted && agreementDone && !!requirement && requirementBlanks.length === 0;
  const roleKnown = !!(requirement?.fields.title ?? "").trim() && !!(requirement?.fields.headcount ?? "").trim();
  const position = requirement
    ? (db.positions.find((p) => p.requirementId === requirement.id) ?? null)
    : null;
  // A call asked for from a position's tab (a lead with no client record yet) is that position's call.
  const callPosition = askedPosition ?? position;
  const requirementMeeting = meetings.find((m) => m.kind === "requirement" && (!askedPosition || m.positionId === askedPosition.id)) ?? null;

  const stepHref = (to: string) => `/leads/${lead.id}?step=${to}`;
  const defaultTargetDate = new Date(now + 21 * 86_400_000).toISOString().slice(0, 10);
  const titles = { "lead-agreement": "Agreement", "lead-requirement": "Requirement", "lead-opening": "Opening", "lead-record": "Enquiry record", "esa-view": "Agreement" };

  if (panel === "esa-view") {
    return (
      esa && (
        <PopupBox title="Executive Search Agreement" sub={`${lead.company} · Version ${esa.version}`} closeHref={close} wide>
          <EsaDocument
            doc={esaDocument(esa.fields, { company: lead.company, at: esa.updatedAt, directorName: db.members.find((m) => m.role === "director_ops")?.name ?? "The Director" }, esa.mode ?? "final")}
          />
        </PopupBox>
      )
    );
  }
  const activeView = panel;

  return (
    <Panel title={titles[panel]} sub={lead.company} closeHref={close}>
      <div className="flex flex-col gap-4">
      {msg && !at && <p className="rounded-[16px] bg-sunk px-4 py-3 text-[14px] text-ink">{msg}</p>}
      {activeView === "lead-agreement" && (
        <AgreementStep
          db={db}
          lead={lead}
          mayManage={mayManage}
          now={now}
          viewHref={"/leads/" + lead.id + "?panel=esa-view"}
          requirementHref={stepHref("requirement")}
          introHref={stepHref("intro")}
        />
      )}
      {activeView === "lead-requirement" && (
        <>
          {/* Two-column WHAT WE HEARD + WHAT HAPPENS NEXT (Figma 1:2112) */}
          <div className="grid grid-cols-1 gap-4">
            {/* Left card: WHAT WE HEARD (Figma 1:2113) */}
            <div className="flex flex-col gap-3 rounded-[24px] bg-sunk px-6 py-5">
              <span className={figmaLabel}>WHAT WE HEARD</span>
              <p className="text-[14px] leading-[21px] text-ink">
                {requirement && Object.values(requirement.fields).some(Boolean)
                  ? briefText(requirement.fields)
                  : lead.notes ||
                    "Capture the role title, package, experience, must-have skills, and notice period below before opening the position."}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[12px] font-medium leading-4 tracking-[0.4px] text-ink-faint">
                <Icon name="sparkle" size={14} className="text-brand" />
                <span>Dictated after the call · AURA tidied it</span>
              </p>

              {requirementBlanks.length > 0 && (
                <p className="text-[12.5px] text-warning">
                  Still blank:{" "}
                  {requirementBlanks.map((f) => f.label.toLowerCase()).join(", ")}.
                </p>
              )}

              {requirementDone && requirement && (
                <div className="flex flex-col gap-3 border-t border-rule pt-3">
                  <span className={figmaLabel}>THE REQUIREMENT, AS AGREED</span>
                  <FieldList items={REQUIREMENT_FIELDS.map((f) => ({ label: f.label, value: requirement.fields[f.key] }))} />
                </div>
              )}

              {mayManage && !requirementDone && (
                <details
                  open={!requirement || requirementBlanks.length > 0}
                  className="border-t border-rule pt-3"
                >
                  <summary className="cursor-pointer text-[13px] font-medium text-brand hover:underline">
                    Edit requirement fields or dictate brief
                  </summary>

                  {aiOn &&
                    meetings
                      .filter((m) => m.state === "held" && m.graphEventId)
                      .map((m) => (
                        <form
                          key={m.id}
                          action={readRequirementFromCall}
                          className="mt-3 flex flex-wrap items-center gap-2 rounded-[16px] bg-surface p-3"
                        >
                          <input type="hidden" name="meetingId" value={m.id} />
                          <span className="text-[13px] text-ink-soft">
                            The {KIND_MEANINGS[m.kind as MeetingKind]?.toLowerCase() ?? m.kind} on {whenLocal(m.at)} was on Teams.
                            If somebody started transcription in it:
                          </span>
                          <button type="submit" className={pillSecondary}>
                            Read the call&rsquo;s transcript into the fields
                          </button>
                        </form>
                      ))}

                  {!aiOn && (
                    <div className="mt-2">
                      <AiOffer
                        label="Say the brief instead of typing it"
                        why={whyAiOff ?? ""}
                      />
                    </div>
                  )}

                  {aiOn && (
                    <form
                      action={dictateRequirement}
                      className="mt-3 flex flex-col gap-2 rounded-[16px] bg-surface p-3"
                    >
                      <input type="hidden" name="leadId" value={lead.id} />
                      <label className="flex flex-col gap-1">
                        <span className={figmaLabel}>Say the brief instead of typing it</span>
                        <textarea
                          name="said"
                          rows={2}
                          className="rounded-[10px] bg-sunk px-3 py-2 text-[14px] text-ink outline-none"
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <Dictate into="said" label="Press and speak" />
                        <button type="submit" className={pillSecondary}>
                          Put it into the fields
                        </button>
                      </div>
                    </form>
                  )}

                  <form action={saveRequirement} className="mt-3 flex flex-col gap-3">
                    <KeepFields id="requirement-fields" />
                    <input type="hidden" name="leadId" value={lead.id} />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {REQUIREMENT_FIELDS.map((f) => (
                        <label
                          key={f.key}
                          className={
                            "flex flex-col gap-1 " +
                            (f.key === "jdNotes" || f.key === "insights" || f.key === "incumbentNote"
                              ? "sm:col-span-2"
                              : "")
                          }
                        >
                          <span className={figmaLabel}>
                            {f.label}
                            {f.required ? "" : " (optional)"}
                          </span>
                          {f.key === "jdNotes" || f.key === "insights" || f.key === "incumbentNote" ? (
                            <textarea
                              name={"field." + f.key}
                              rows={2}
                              defaultValue={
                                requirement?.fields[f.key] ??
                                dictated?.[f.key as keyof typeof dictated] ??
                                ""
                              }
                              className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                            />
                          ) : (
                            <input
                              name={"field." + f.key}
                              defaultValue={
                                requirement?.fields[f.key] ??
                                dictated?.[f.key as keyof typeof dictated] ??
                                ""
                              }
                              className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                            />
                          )}
                        </label>
                      ))}
                    </div>
                    <button type="submit" className={pillSecondary + " self-start"}>
                      Save the requirement
                    </button>
                  </form>
                </details>
              )}
            </div>

            {/* Right card: WHAT HAPPENS NEXT (Figma 1:2122) */}
            <div
              id="book-requirement-meeting"
              className="flex flex-col gap-3 rounded-[24px] bg-sunk px-6 py-5"
            >
              <span className={figmaLabel}>WHAT HAPPENS NEXT</span>
              <p className="text-[14px] leading-[21px] text-ink-soft">
                Opening is created in the TA System with this brief.
                <br />
                Primary TA gets the role; the 2-day clock to the first CV set starts.
                <br />
                Talent Pulse report is due within 10 working days if the role needs market intelligence.
              </p>

              {position && (
                <div className="pt-1">
                  <Link
                    href={`/positions/${position.id}`}
                    className="inline-flex items-center gap-1.5 text-[14px] font-medium text-brand hover:underline"
                  >
                    <span>Open position: {position.title}</span>
                    <Icon name="arrow-right" size={14} />
                  </Link>
                </div>
              )}

              {/* One requirement call per position (26 Nov, Nov 25 ops meeting): each is listed, and a booked one is answered here. */}
              {meetings.filter((m) => m.kind === "requirement").map((meeting) => (
                <div key={meeting.id} className="flex flex-col gap-1 border-t border-rule pt-3 text-[13px] text-ink-soft">
                  <p>
                    <span className="font-medium text-ink">
                      Requirement meeting{meeting.positionId ? " for " + (positionIn(db, meeting.positionId)?.title ?? "a position") : ""}:
                    </span>{" "}
                    {whenLocal(meeting.at)} · {MEETING_STATES[meeting.state as MeetingState] ?? meeting.state}
                  </p>
                  {meeting.joinUrl && (
                    <p>
                      Join link:{" "}
                      <a href={meeting.joinUrl} className="text-brand hover:underline">
                        {meeting.joinUrl}
                      </a>{" "}
                      <CopyButton text={meeting.joinUrl} label="Copy link" />
                    </p>
                  )}
                  {meeting.teamsProblem && <p className="text-warn">No Teams link was made: {meeting.teamsProblem}</p>}
                  {renderInviteOutcome(db.messages.find((m) => m.subjectType === "meeting" && m.subjectId === meeting.id))}
                  {meeting.brief && (
                    <p>
                      What they said: <span className="text-ink">{meeting.brief}</span>
                    </p>
                  )}
                  {(meeting.role || meeting.packageSaid) && (
                    <p>
                      {meeting.role || "Position not specified"} · {meeting.packageSaid || "Package not specified"}
                    </p>
                  )}
                  <HeardMore meeting={meeting} />
                  {mayManage && meeting.state === "booked" && <CallOutcomeForms meetingId={meeting.id} onOutlook={Boolean(meeting.graphEventId)} />}
                </div>
              ))}

              {mayManage && (!requirementDone || askedPosition) && (
                <details open={!requirementMeeting} className="border-t border-rule pt-3">
                  <summary className="cursor-pointer text-[13px] font-medium text-brand hover:underline">
                    {requirementMeeting
                      ? "Rebook requirement meeting"
                      : "Book the requirement meeting"}
                    {callPosition ? " for " + callPosition.title : ""}
                  </summary>
                  <MeetingBookingForm
                    action={bookRequirementMeeting}
                    leadId={lead.id}
                    hidden={callPosition ? { positionId: callPosition.id } : {}}
                    contact={{ name: lead.contactName, email: lead.contactEmail }}
                    taPeople={taPeopleList}
                    taLeadId={callPosition?.primaryTaId ?? undefined}
                    members={db.members}
                    organiserId={(callPosition && requirementOrganiser(callPosition, db.members)) || lead.ownerId}
                    teamsOn={teamsOn}
                    submitLabel="Book the requirement meeting"
                  />
                </details>
              )}
            </div>
          </div>
        </>
      )}

          {activeView === "lead-opening" && (
            <>
          {!position && (
            // 22 Nov: staff saved the requirement and saw no role on Positions; the role is made only when all of these hold.
            <div className="flex flex-col gap-2 rounded-[16px] bg-sunk px-4 py-3 text-[14px]">
              <span className={figmaLabel}>BEFORE THIS BECOMES A ROLE ON POSITIONS</span>
              <ul className="flex flex-col gap-1">
                {checklist.items.map((item) => (
                  <li key={item.step} className={item.done ? "text-ink-soft" : "text-ink"}>
                    <span aria-hidden="true">{item.done ? "✓ " : "○ "}</span>
                    <span className="sr-only">{item.done ? "Done: " : "Still needed: "}</span>
                    {item.label}
                    {!item.done && (
                      <>
                        {". "}
                        <Link href={stepHref(item.step)} className="font-medium text-brand underline">
                          Go to it
                        </Link>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {checklist.ready && (
                <p className="text-[13px] text-ink-soft">Then hand it to the TA System with the button below.</p>
              )}
            </div>
          )}
          {!position && !introAccepted && (
            <p className="rounded-[16px] bg-warn-soft px-4 py-3 text-[14px] text-warn">
              The intro call is not held and the agreement has not gone out yet, so the opening cannot be opened.{" "}
              <Link href={stepHref("intro")} className="font-medium underline">
                Go to the intro call
              </Link>
            </p>
          )}
          {!position && introAccepted && !openingReady && !openedEarly && mayManage && (
            <div className="flex flex-col gap-3 rounded-[24px] bg-sunk px-6 py-5">
              <form action={openEarly} className="flex flex-col gap-2">
                <input type="hidden" name="leadId" value={lead.id} />
                <span className={figmaLabel}>A CLIENT WE TRUST? OPEN IT NOW, WITHOUT WAITING</span>
                <input
                  name="reason"
                  placeholder="Why this client can be opened for without waiting, and who agreed (kept with the lead)"
                  className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                />
                <SubmitButton id="open-early" className={pillSecondary + " self-start"}>
                  Open it now, without waiting
                </SubmitButton>
              </form>
            </div>
          )}
          {!position && openedEarly && (
            <div className="flex flex-col gap-2 rounded-[16px] bg-warn-soft px-4 py-3 text-[14px] text-warn">
              <p>
                Trusted: marked to open without waiting, by {nameOf(lead.openEarlyBy ?? null)} on {whenDate(lead.openEarlyAt ?? now)}:{" "}
                {lead.openEarlyReason}
              </p>
              {mayManage && (
                <form action={openEarly}>
                  <input type="hidden" name="leadId" value={lead.id} />
                  <input type="hidden" name="undo" value="1" />
                  <SubmitButton id="undo-open-early" className={pillSecondary + " self-start"}>
                    Take it back
                  </SubmitButton>
                </form>
              )}
            </div>
          )}
          {position ? (
            <div className="flex flex-col gap-3 rounded-[24px] bg-sunk px-6 py-5">
              <span className={figmaLabel}>THE OPENING</span>
              <p className="text-[18px] text-ink">{position.title}</p>
              <p className="text-[14px] text-ink-soft">
                {position.openingTaId
                  ? "Open in the TA System as " + position.openingTaId + "."
                  : "Handed over. It appears here the moment the TA System creates it."}
              </p>
              <Link href={`/positions/${position.id}`} className={pillPrimary + " self-start"}>
                Open the position
              </Link>
            </div>
          ) : !introAccepted || !(openingReady || openedEarly) ? null : (
            <>
              {mayManage && !roleKnown && (
                <form action={saveRequirement} className="flex flex-col gap-3 rounded-[24px] bg-sunk px-6 py-5">
                  <KeepFields id="opening-role" />
                  <input type="hidden" name="leadId" value={lead.id} />
                  <input type="hidden" name="step" value="opening" />
                  <span className={figmaLabel}>THE ROLE: A NAME AND A NUMBER ARE ENOUGH TO OPEN IT</span>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto]">
                    <input
                      name="field.title"
                      required
                      defaultValue={requirement?.fields.title ?? ""}
                      placeholder="Position title"
                      className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                    />
                    <input
                      name="field.headcount"
                      required
                      inputMode="numeric"
                      defaultValue={requirement?.fields.headcount ?? ""}
                      placeholder="How many"
                      className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                    />
                    <SubmitButton id="save-role" className={pillSecondary}>
                      Save the role
                    </SubmitButton>
                  </div>
                </form>
              )}
          <NextStepCard
            eyebrow="DECISION"
            title="Can we fill this role as asked?"
            clock={{ label: "Decide today", tone: "warn", icon: "clock" }}
            body="Check the package and skills against the market before we commit the team. If yes, pick the Primary TA and the 100% target date — the opening is created in the TA System from the role you saved above."
          >
            {mayManage ? (
              <RequirementDecisionClient
                leadId={lead.id}
                taPeople={taPeopleList}
                defaultDate={defaultTargetDate}
                rebookHref={stepHref("requirement") + "#book-requirement-meeting"}
              />
            ) : (
              <p className="text-[14px] text-ink-faint">{refusal("client.manage")}</p>
            )}
          </NextStepCard>

            </>
          )}
            </>
          )}
      {activeView === "lead-record" && (
            <FoldRow
              title="Close this lead"
              summary={
                closed
                  ? `Closed · ${STATE_MEANINGS[lead.state as LeadState] ?? lead.state}`
                  : "Only if it is not going ahead · what happened to it"
              }
            >
              <div className="flex flex-col gap-4">
                {!closed && mayManage && (
                  <form action={closeLead} className="flex flex-col gap-3">
                    <p className="text-[13px] text-ink-soft">
                      This closes the lead. Use it only if it is not going ahead - nothing closes without a reason.
                    </p>
                    <input type="hidden" name="leadId" value={lead.id} />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className={figmaLabel}>Why it is closing</span>
                        <select
                          name="state"
                          defaultValue="closed_other"
                          className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                        >
                          <option value="closed_silent">They stopped answering</option>
                          <option value="closed_other">Something else</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className={figmaLabel}>In your own words</span>
                        <input
                          name="reason"
                          required
                          placeholder="Nothing closes without a reason"
                          className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                        />
                      </label>
                    </div>
                    <button type="submit" className={pillSecondary + " self-start"}>
                      Close it
                    </button>
                  </form>
                )}

                <div className="flex flex-col gap-1.5 border-t border-rule pt-3">
                  <span className={figmaLabel}>What happened to it</span>
                  {db.audit
                    .filter(
                      (entry) =>
                        entry.subjectType === "lead" && entry.subjectId === lead.id,
                    )
                    .sort((a, b) => b.at - a.at)
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 border-t border-rule py-1.5 text-[13px] first:border-t-0"
                      >
                        <span className="font-medium text-ink">{actionInWords(entry.action)}</span>
                        <span className="text-ink-soft">
                          {nameOf(entry.actorId)} · {whenLocal(entry.at)}
                          {entry.reason ? ` · ${entry.reason}` : ""}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </FoldRow>
      )}
      </div>
    </Panel>
  );
}

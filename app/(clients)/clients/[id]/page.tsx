import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import PipelineHistory from "@/app/ui/PipelineHistory";
import { pipelineHistory } from "@/lib/pipelineHistory";
import { bookClientCall, approveTheHold, liftTheHold, moveClientOwner, moveClientStage, saveClientDetails, summariseClient } from "@/app/actions";
import AiOffer from "@/app/AiOffer";
import Icon from "@/app/Icon";
import { MeetingBookingForm } from "@/app/(clients)/leads/[id]/MeetingBookingForm";
import { teamsFake } from "@/lib/graphCalendar";
import { AgreementVersions, DraftDocument } from "@/app/ui/AgreementVersions";
import { Contacts } from "@/app/ui/Contacts";
import { contactFace } from "@/lib/contacts";
import { clientPositionDetailSummary } from "@/lib/clientPositionSummary";
import { esaDocument } from "@/lib/esaDocument";
import EsaDocument from "./EsaDocument";
import AgreementView from "./AgreementView";
import AgreementEdit from "./AgreementEdit";
import { agreementEmail } from "@/lib/agreementEmail";
import AgreementStep from "../../AgreementStep";
import { Avatar, Card, EmptyState, PillTabs, StatusChip, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { meetingsForLead, switchedOn, activeMembers, agreementForLead, aiSwitches, clientIn, desk, leadIn, member as memberIn, taRosterPeople, templateFor } from "@/data/desk";
import { aiOffReason, anyKeySet } from "@/lib/ai";
import { notSaidInWords, type Summary } from "@/lib/aiTasks";
import { STAGE_MEANINGS, type ClientStage, callKindFor, canMoveStage } from "@/lib/clients";
import { requirementOrganiser } from "@/lib/meetings";
import { agreementCards, clientCards, dayWords, talksOf } from "@/lib/clientsView";
import { STATE_MEANINGS as ESA_STATES, agreementVersions, type EsaState } from "@/lib/esa";
import { buildThreads, ownMail, threadInWords } from "@/lib/mailbox";
import PopupBox from "@/app/ui/PopupBox";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref, sendHref } from "@/lib/sendModal";
import { CheckInSendModal, ChaseAgreementSendModal, SendAgreementModal } from "../../ClientSendModals";
import { can, isOperationalOps } from "@/lib/roles";
import { senderMailbox } from "@/lib/senders";
import { currentMember, devSignInAllowed } from "@/lib/session";
import { byDay, subjectsOfClient, timeline } from "@/lib/timeline";
import { everyoneOnce } from "@/lib/teams";
import { ClientLogo, Msg, RailCard, ReachIcons } from "../../parts";
import EditClientDetailsModal from "../../EditClientDetailsModal";

type SP = { msg?: string; tab?: string; view?: string; q?: string; summary?: string; panel?: string; on?: string; send?: string; position?: string; email?: string; locked?: string };
type View = "overview" | "agreement" | "contacts" | "history";

/** Old links (?tab=, ?view=openings and so on) land on the nearest of the four views. */
const VIEW_OF: Record<string, View> = {
  overview: "overview",
  hold: "overview",
  openings: "overview",
  positions: "overview",
  agreement: "agreement",
  agreements: "agreement",
  contacts: "contacts",
  people: "contacts",
  history: "history",
  activity: "history",
  messages: "history",
  money: "history",
};

const label = "t-micro text-ink-3";
const iconFor = { call: "phone", chat: "chat", mail: "mail" } as const;

/** C4 · Client detail (v6 frame 180:695): the agreement, who we write to, the talks, the roles; and the rail. */
export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const { id } = await params;
  const sp = await searchParams;
  const { msg, tab, view: viewParam, q = "", summary: summaryJson } = sp;

  const db = await desk();
  const client = clientIn(db, id);
  if (!client) notFound();

  const now = Date.now();
  const path = "/clients/" + client.id;
  const owner = memberIn(db, client.ownerId);
  const ownerName = owner?.name ?? "Unassigned";
  const lead = client.leadId ? leadIn(db, client.leadId) : null;
  const esa = client.leadId ? agreementForLead(db, client.leadId) : null;
  const mayManage = can(me, "client.manage");
  // The popup on the Agreements board asks for a finished agreement to be read only (owner, 30 Nov).
  const locked = sp.locked === "1" && esa?.state === "countersigned";
  const mayMoveOwner = can(me, "task.reassign");
  const stages = (Object.keys(STAGE_MEANINGS) as ClientStage[]).filter((s) => canMoveStage(client.stage as ClientStage, s));
  const activeHold = db.holds.filter((h) => h.clientId === client.id && h.state !== "lifted")[0] ?? null;
  const view: View = VIEW_OF[viewParam ?? tab ?? ""] ?? "overview";
  const href = (v: View) => path + (v === "overview" ? "" : "?view=" + v);

  const card = clientCards(db, now).find((c) => c.id === client.id)!;
  const contacts = client.contacts ?? [];
  const person = card.person;
  const roles = db.positions.filter((p) => p.clientId === client.id && p.stage !== "closed");
  const taSide = (view === "overview" || sp.panel === "requirement-call") ? await taRosterPeople(db) : null;
  const taById = new Map((taSide?.ok ? taSide.data : []).map((t) => [t.id, t.fullName]));
  const taNameOf = (taId: string) => taById.get(taId) ?? null;

  // Every position, open first and then the closed ones newest first, each with full auto client summary (Workstream 5).
  const allPositions = db.positions
    .filter((p) => p.clientId === client.id)
    .sort((a, b) => Number(a.stage === "closed") - Number(b.stage === "closed") || b.handedOverAt - a.handedOverAt)
    .map((p) => ({
      p,
      sum: clientPositionDetailSummary(db, p, taNameOf),
    }));
  const summary: Summary | null = summaryJson ? (JSON.parse(summaryJson) as Summary) : null;
  const aiOn = anyKeySet() && aiSwitches(db).on;
  const since = new Date(client.createdAt + 5.5 * 3_600_000).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
  const stageChip = activeHold || client.stage === "on_hold" ? { label: "On hold", tone: "warn" as const } : client.stage === "active" ? { label: "Active Client", tone: "brand" as const } : { label: STAGE_MEANINGS[client.stage as ClientStage]?.split(" — ")[0] ?? client.stage, tone: "neutral" as const };
  const fee = esa ? [esa.fields.feeMonths && esa.fields.feeMonths + (esa.fields.feeMonths === "1" ? " month" : " months") + " of salary", esa.fields.feeBasis ? "(" + esa.fields.feeBasis + ")" : ""].filter(Boolean).join(" ") : "";
  const dayOf = (t: number | null) => (t ? dayWords(t).replace(/^\w+ /, "") + " " + new Date(t + 5.5 * 3_600_000).getUTCFullYear() : "—");

  const threads = view === "history" ? buildThreads(db.inbound, db.messages).filter((t) => t.clientId === client.id) : [];
  // The record lists every conversation; only your own opens, in your inbox (1 Dec).
  const own = ownMail(db, senderMailbox(me.email, devSignInAllowed()), me.id);
  const myThreads = new Set(buildThreads(own.inbound, own.messages).map((t) => t.key));
  const search = q.trim().toLowerCase();
  const history =
    view === "history"
      ? byDay(timeline(db, subjectsOfClient(db, client), (who) => (who ? (memberIn(db, who)?.name ?? null) : null)))
          .map((g) => ({ ...g, entries: g.entries.filter((e) => !search || (e.said + " " + e.about + " " + (e.because ?? "")).toLowerCase().includes(search)) }))
          .filter((g) => g.entries.length)
      : [];

  // The one call this client's page offers: intro for a new client, requirement for a new role (23 Nov).
  const calls = client.leadId ? meetingsForLead(db, client.leadId) : [];
  const callKind = callKindFor({ stage: client.stage, hasPosition: db.positions.some((p) => p.clientId === client.id), heldCall: calls.some((m) => m.heldAt !== null) });
  const teamsOn = teamsFake() || switchedOn(db, "switch.teamsEnabled");
  // A requirement call opened from a position's tab is that position's call (26 Nov, Nov 25 ops meeting): its TA's calendar is the default.
  const forPosition = sp.position ? (roles.find((p) => p.id === sp.position) ?? null) : null;
  const whenIn = (at: number) => new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

  const holdForm = (
    <>
      {activeHold && mayManage && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {activeHold.state === "proposed" ? (
            <>
              <form action={approveTheHold}>
                <input type="hidden" name="holdId" value={activeHold.id} />
                <input type="hidden" name="reason" value={activeHold.reason} />
                <button type="submit" className={pillPrimary}>
                  Approve and send the hold notice
                </button>
              </form>
              <form action={liftTheHold}>
                <input type="hidden" name="holdId" value={activeHold.id} />
                <input type="hidden" name="reason" value="Keeping open: calling the client first." />
                <button type="submit" className={pillSecondary}>
                  Keep open: call them first
                </button>
              </form>
              {activeHold.noticeMessageId && (
                <Link href={"/messages/" + activeHold.noticeMessageId} className="t-body-m text-brand hover:underline">
                  Edit the notice
                </Link>
              )}
            </>
          ) : (
            <form action={liftTheHold} className="flex flex-wrap items-center gap-2.5">
              <input type="hidden" name="holdId" value={activeHold.id} />
              <input name="reason" required placeholder="What changed? (for example: the client replied)" className={panelInput + " sm:w-80"} />
              <button type="submit" className={pillPrimary}>
                Lift the hold
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-[24px]">
      {/* Head: back, the name with its chip, and the call button */}
      <div className="flex items-center gap-4 p-1">
        <Link href="/clients" aria-label="Back to Clients" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface shadow-card hover:bg-sunk">
          <Icon name="chevron-left" size={18} />
        </Link>
        <ClientLogo name={client.name} tile={card.tile} tone={card.stageTone} logoFileId={client.logoFileId} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="t-display">{client.name}</h1>
            <StatusChip label={stageChip.label} tone={stageChip.tone} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[client.industry || lead?.industry].filter(Boolean).map((chip) => (
              <span key={chip} className="t-label rounded-full bg-info-soft px-2.5 py-1 text-info">
                {chip}
              </span>
            ))}
            {/* Countries are violet so they read apart from the industry (blue). */}
            {(client.countries ?? []).map((chip) => (
              <span key={chip} className="t-label rounded-full bg-violet-soft px-2.5 py-1 text-violet">
                {chip}
              </span>
            ))}
            <p className="t-small text-ink-3">{["owner " + ownerName.split(" ")[0], "client since " + since].join(" · ")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {esa && mayManage && !locked && (
            <Link href={panelHref(path, sp, "esa-edit")} scroll={false} className={pillSecondary}>
              Edit Agreement
            </Link>
          )}
          <Link href={panelHref(path, sp, "requirement-call")} scroll={false} className={pillPrimary}>
            <Icon name="plus" size={16} />
            Add Position
          </Link>
          {person?.phone && (
            <a href={"tel:" + person.phone.replace(/\s/g, "")} className={pillSecondary + " !gap-2"}>
              <Icon name="phone" size={15} />
              Call {person.name.split(" ")[0]}
            </a>
          )}
        </div>
        <details className="relative">
          <summary aria-label="More about this client" className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full bg-surface shadow-card hover:bg-sunk [&::-webkit-details-marker]:hidden">
            <Icon name="more" size={18} />
          </summary>
          <div className="absolute right-0 top-12 z-20 flex w-56 flex-col gap-1 rounded-[18px] bg-surface p-2 shadow-float">
            {mayManage && (
              <Link href={panelHref(path, sp, "edit-details")} scroll={false} className="t-small rounded-lg px-3 py-1.5 hover:bg-sunk">
                Change client details
              </Link>
            )}
            <Link href={href("contacts")} className="t-small rounded-lg px-3 py-1.5 hover:bg-sunk">
              Details, stage and owner
            </Link>
            <Link href="/clients/owners" className="t-small rounded-lg px-3 py-1.5 text-brand hover:bg-sunk">
              Who owns what
            </Link>
            <Link href={panelHref(path, sp, "requirement-call")} scroll={false} className="t-small rounded-lg px-3 py-1.5 hover:bg-sunk">
              {callKind === "intro" ? "Intro call" : "Requirement call"}
            </Link>
            {lead && (
              <Link href={"/leads/" + lead.id + "?step=enquiry"} className="t-small rounded-lg px-3 py-1.5 hover:bg-sunk">
                The original enquiry
              </Link>
            )}
          </div>
        </details>
      </div>
      <PillTabs
        active={view}
        items={[
          { key: "overview", label: "Overview", href: href("overview") },
          { key: "agreement", label: "Agreement", href: href("agreement") },
          { key: "contacts", label: "Contacts", href: href("contacts") },
          { key: "history", label: "History", href: href("history") },
        ]}
      />
      {sp.panel !== "requirement-call" && <Msg msg={msg} />}

      <div className="flex items-start gap-[20px] max-pg-xl:flex-col">
        <div className="flex min-w-0 flex-1 flex-col gap-[18px] max-pg-xl:w-full">
          {view === "overview" && (
            <>
              {activeHold && (
                <Card title={activeHold.state === "proposed" ? "No feedback for 30 days: put " + client.name + " on hold?" : client.name + " is on hold"} sub={activeHold.reason}>
                  <p className="t-body text-ink-2">A hold pauses TA work and sends the client a polite notice. It never closes a role on its own: a person decides after the 30-day review. Any word from the client reopens them.</p>
                  {holdForm}
                </Card>
              )}
              <Card
                title="Talks with the client"
                sub="The last 5"
                right={
                  <Link href={panelHref(path, sp, "add-call", client.id)} scroll={false} className="t-body-m text-brand hover:underline">
                    Add a call note
                  </Link>
                }
              >
                {talksOf(db, client, 5).length === 0 ? (
                  <EmptyState icon="phone" title="No talk written down yet">
                    Calls, mail and messages with this client show here once they are recorded.
                  </EmptyState>
                ) : (
                  <ul className="flex flex-col">
                    {talksOf(db, client, 5).map((t) => (
                      <li key={t.id} className="flex items-center gap-4 border-t border-rule py-4 first:border-t-0 first:pt-0 last:pb-0">
                        <span className="t-small w-[90px] shrink-0 text-ink-3">{dayWords(t.at).replace(/^\w+ /, "")}</span>
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sunk text-ink-3">
                          <Icon name={iconFor[t.kind]} size={14} />
                        </span>
                        <span className="t-body min-w-0 flex-1">{t.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <div id="positions" className="scroll-mt-6">
                <Card title="Positions" sub={`${allPositions.length} ${allPositions.length === 1 ? "position" : "positions"} given · ${roles.length} open`}>
                  {allPositions.length === 0 ? (
                    <EmptyState icon="briefcase" title="No position yet">
                      A position appears here once a requirement meeting is held and the opening is made.
                    </EmptyState>
                  ) : (
                    <ul className="flex flex-col">
                      {allPositions.map(({ p, sum }) => (
                        <li key={p.id} className="flex flex-col gap-2 border-t border-rule py-4 first:border-t-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <Link href={"/positions/" + p.id} className="t-body-m hover:text-brand">
                              {p.title}
                            </Link>
                            <StatusChip label={p.stage === "closed" ? "Closed" : p.stage.replace(/_/g, " ")} tone={p.stage === "closed" ? "neutral" : "info"} />
                            {p.salaryMonthly ? <span className="t-small text-ink-3">{(p.salaryCurrency ?? "LKR") + " " + p.salaryMonthly.toLocaleString("en-GB") + " a month"}</span> : null}
                            <span className="flex-1" />
                            <Link href={"/positions/" + p.id + "?view=sets&panel=export"} className="t-small text-brand hover:underline">
                              Export
                            </Link>
                          </div>
                          <div className="grid grid-cols-5 gap-2 text-center">
                            {(
                              [
                                ["Sets", sum.setsSent, "bg-info-soft/55 text-info"],
                                ["Shortlisted", sum.shortlisted, "bg-violet-soft/60 text-violet"],
                                ["Interviews", sum.interviews, "bg-warn-soft/60 text-warn"],
                                ["Offered", sum.offered, "bg-followup-soft/60 text-followup"],
                                ["Joined", sum.joined, "bg-brand-soft/65 text-brand"],
                              ] as const
                            ).map(([label, n, tone]) => (
                              <span key={label} className={"flex flex-col rounded-[12px] px-1.5 py-2.5 " + tone}>
                                <span className="font-light text-[20px] leading-tight tabular-nums">{n}</span>
                                <span className="t-micro mt-0.5 text-ink-2">{label}</span>
                              </span>
                            ))}
                          </div>
                          {/* Workstream 5: automatic Client Summary (replaces Excel sheet) */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 t-small text-ink-2">
                            <span>
                              Ratio: <strong className="text-ink">{sum.ratio.label}</strong>
                            </span>
                            {sum.taNames.length > 0 && (
                              <span>
                                TA: <strong className="text-ink">{sum.taNames.join(", ")}</strong>
                              </span>
                            )}
                            {sum.notReviewedLine && (
                              <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-[12px] font-medium text-warn">
                                {sum.notReviewedLine}
                              </span>
                            )}
                          </div>
                          {(sum.sets.length > 0 || sum.externalShortlist.length > 0 || sum.interviewsList.length > 0) && (
                            <details className="rounded-[14px] bg-sunk/70 px-3.5 py-2.5 t-small">
                              <summary className="cursor-pointer font-medium text-ink">
                                Breakdown · {sum.sets.length} set{sum.sets.length === 1 ? "" : "s"} · {sum.internalShortlist.length} internal · {sum.externalShortlist.length} external
                              </summary>
                              <div className="mt-2.5 flex flex-col gap-3">
                                {sum.sets.length > 0 && (
                                  <div>
                                    <p className="t-micro text-ink-3">SETS</p>
                                    <div className="mt-1 flex flex-wrap gap-2">
                                      {sum.sets.map((s) => (
                                        <span
                                          key={s.setId}
                                          className={
                                            "rounded-full px-2.5 py-1 text-[12px] " +
                                            (s.unreviewed ? "bg-warn/15 text-warn font-medium" : "bg-surface text-ink-2")
                                          }
                                        >
                                          Set {s.setNumber} · {s.cvCount} CV{s.cvCount === 1 ? "" : "s"}
                                          {s.sentAt ? ` · ${dayOf(s.sentAt)}` : ""}
                                          {s.unreviewed ? " · Not reviewed" : s.pickedCount > 0 ? ` · ${s.pickedCount} picked` : ""}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {sum.externalShortlist.length > 0 && (
                                  <div>
                                    <p className="t-micro text-ink-3">EXTERNAL SHORTLIST &amp; OUTCOMES</p>
                                    <ul className="mt-1 flex flex-col gap-1">
                                      {sum.externalShortlist.map((c) => (
                                        <li key={c.applicationTaId} className="flex flex-wrap items-center gap-2 text-ink-2">
                                          <strong className="text-ink">{c.name}</strong>
                                          <span>Set {c.setNumber}</span>
                                          {c.taName && <span>· TA: {c.taName}</span>}
                                          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ink">
                                            {c.outcome}
                                            {c.rejectionReason ? ` — ${c.rejectionReason}` : ""}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {sum.interviewsList.length > 0 && (
                                  <div>
                                    <p className="t-micro text-ink-3">INTERVIEWS</p>
                                    <ul className="mt-1 flex flex-col gap-1">
                                      {sum.interviewsList.map((iv) => (
                                        <li key={iv.interviewId} className="flex flex-wrap items-center gap-2 text-ink-2">
                                          <strong className="text-ink">{iv.candidateName}</strong>
                                          <span>Round {iv.round}</span>
                                          <span>{iv.at ? dayOf(iv.at) : "Date TBC"}</span>
                                          <span>· {iv.attended ? "Attended" : iv.state}</span>
                                          {iv.decision && (
                                            <span>
                                              · {iv.decision.replace(/_/g, " ")}
                                              {iv.reason ? ` (${iv.reason})` : ""}
                                            </span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </details>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </>
          )}

          {view === "agreement" &&
            (esa ? (
              (() => {
                const esaFiles = db.files.filter((f) => (f.subjectType === "esa" && f.subjectId === esa.id) || f.id === esa.draftFileId || f.id === esa.signedFileId || f.id === esa.countersignedFileId);
                const newest = agreementVersions(esaFiles)[0] ?? null;
                const activeDoc =
                  (esa.countersignedFileId ? db.files.find((f) => f.id === esa.countersignedFileId) : null) ??
                  (esa.signedFileId ? db.files.find((f) => f.id === esa.signedFileId) : null) ??
                  newest?.file ??
                  null;
                const held = client.leadId ? meetingsForLead(db, client.leadId).filter((m) => m.heldAt !== null).sort((a, b) => (b.heldAt ?? 0) - (a.heldAt ?? 0))[0] : undefined;
                const email = agreementEmail(db, esa, templateFor(db, "esa.cover"), sp.email === "template");
                const heldDay = held?.heldAt ? new Date(held.heldAt + 5.5 * 3_600_000).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : null;
                return (
                  <AgreementView
                    company={client.name}
                    esa={esa}
                    contact={person ? { name: person.name, title: person.role ?? "" } : null}
                    // Read only, the heading drops its advice about saving.
                    email={locked ? { ...email, heading: email.heading.split(" · ")[0] } : email}
                    templateLink={
                      !mayManage || locked || esa.state === "draft" || esa.state === "negotiating"
                        ? null
                        : sp.email === "template"
                          ? { href: href("agreement"), label: "Back to the latest email" }
                          : db.messages.some((m) => m.subjectType === "esa" && m.subjectId === esa.id && m.channel === "email")
                            ? { href: href("agreement") + "&email=template", label: "Use the template email" }
                            : null
                    }
                    callLine={heldDay ? "Enquiry, call held " + dayWords(held!.heldAt!) : null}
                    fileName={activeDoc?.name ?? client.name.replace(/[^A-Za-z0-9]+/g, "_") + "_Agreement_v" + esa.version + ".pdf"}
                    editHref={mayManage && !locked ? panelHref(path, sp, "esa-edit") : null}
                    mayEdit={mayManage && !locked}
                    back={href("agreement")}
                    fileId={activeDoc?.mime === "application/pdf" ? activeDoc.id : undefined}
                    viewHref={panelHref(path, sp, "esa-view")}
                    // In the board's popup of a "Changes wanted" agreement (owner, 30 Nov).
                    bareEmail={sp.locked === "1" && esa.state === "negotiating"}
                  >
                    {lead ? (
                      <AgreementStep db={db} lead={lead} mayManage={mayManage} now={now} viewHref={panelHref(path, sp, "esa-view")} requirementHref={"/leads/" + lead.id + "?view=requirement"} sendHref={sendHref(path, sp, "agreement", client.id)} />
                    ) : (
                      <Card title="Versions">
                        {activeDoc && <DraftDocument file={activeDoc} version={newest?.version ?? esa.version} />}
                        <AgreementVersions esa={esa} files={esaFiles} />
                      </Card>
                    )}
                  </AgreementView>
                );
              })()
            ) : lead && card.agreementNotSigned ? (
              <AgreementStep db={db} lead={lead} mayManage={mayManage} now={now} viewHref={panelHref(path, sp, "esa-view")} requirementHref={"/leads/" + lead.id + "?view=requirement"} />
            ) : (
              <Card title="Agreement">
                <EmptyState icon="file" title="No agreement file here">
                  {card.agreementNotSigned ? "No signed agreement yet." : "Standard Career 141 terms, signed before Ops or through the TA System."}
                </EmptyState>
              </Card>
            ))}

          {view === "contacts" && (
            <>
              <Contacts
                scope="client"
                id={client.id}
                contacts={contacts}
                mayManage={mayManage}
                heading="PEOPLE WE WRITE TO"
                hint="Their standard contacts get everything: CV sets, interview times, meeting invites. A person marked hr receives the CV sets."
              />
              <Card title="Billing and details" sub="Who we invoice and which WhatsApp group is theirs">
                {mayManage ? (
                  <form action={saveClientDetails} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <input type="hidden" name="clientId" value={client.id} />
                    {(
                      [
                        ["name", "Client name", client.name],
                        ["billingName", "Billing name", client.billingName],
                        ["billingEmail", "Invoice email", client.billingEmail],
                        ["billingAddress", "Billing address", client.billingAddress ?? ""],
                        ["groupName", "WhatsApp group", client.groupName],
                        ["industry", "Industry", client.industry ?? lead?.industry ?? ""],
                        ["countries", "Countries (separated by commas)", (client.countries ?? []).join(", ")],
                        ["notes", "Anything worth knowing", client.notes],
                      ] as const
                    ).map(([name, text, value]) => (
                      <label key={name} className="flex flex-col gap-1.5">
                        <span className="t-small text-ink-3">{text}</span>
                        <input name={name} defaultValue={value} className={panelInput} />
                      </label>
                    ))}
                    <div className="sm:col-span-2">
                      <button type="submit" className={pillPrimary}>
                        Save the details
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="t-body text-ink-2">{[client.billingName, client.billingEmail, client.billingAddress, client.groupName].filter(Boolean).join(" · ") || "Nothing written down."}</p>
                )}
              </Card>
              {(mayManage || mayMoveOwner) && (
                <Card title="Stage and owner" sub={(STAGE_MEANINGS[client.stage as ClientStage] ?? client.stage) + " · " + ownerName + " owns them"}>
                  <div className="grid grid-cols-1 gap-6 pg-lg:grid-cols-2">
                    {mayManage && stages.length > 0 && (
                      <form action={moveClientStage} className="flex flex-col gap-3">
                        <input type="hidden" name="clientId" value={client.id} />
                        <span className="t-small text-ink-3">Move stage</span>
                        <select name="stage" defaultValue={stages[0]} className={panelInput}>
                          {stages.map((s) => (
                            <option key={s} value={s}>
                              {STAGE_MEANINGS[s]}
                            </option>
                          ))}
                        </select>
                        <input name="reason" placeholder="Why are they moving?" className={panelInput} />
                        {card.agreementNotSigned && (client.stage === "lead" || client.stage === "onboarding") && (
                          <label className="t-small flex items-start gap-2 text-ink-2">
                            <input type="checkbox" name="onFile" className="mt-1" />
                            Signed before Ops, on file (write where, above)
                          </label>
                        )}
                        <button type="submit" className={pillSecondary + " self-start"}>
                          Move them
                        </button>
                      </form>
                    )}
                    {mayMoveOwner && (
                      <form action={moveClientOwner} className="flex flex-col gap-3">
                        <input type="hidden" name="clientId" value={client.id} />
                        <span className="t-small text-ink-3">Move owner</span>
                        <select name="ownerId" defaultValue="" className={panelInput}>
                          <option value="">Pick the new owner</option>
                          {db.members
                            .filter((m) => isOperationalOps(m) && m.id !== client.ownerId)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                        </select>
                        <input name="reason" placeholder="Why is the owner changing?" className={panelInput} />
                        <button type="submit" className={pillSecondary + " self-start"}>
                          Move the owner
                        </button>
                      </form>
                    )}
                  </div>
                </Card>
              )}
            </>
          )}

          {view === "history" && (
            <>
              <PipelineHistory rows={pipelineHistory(db, { clientId: client.id })} showPosition title="Pipeline history across this client's positions" />
              <Card
                title="Everything that happened"
                sub={history.length ? undefined : "Nothing recorded yet"}
                right={
                  <form action={path} className="flex h-10 w-[260px] items-center gap-2.5 rounded-full border border-rule px-4">
                    <input type="hidden" name="view" value="history" />
                    <Icon name="search" size={16} className="text-ink-3" />
                    <input name="q" defaultValue={q} autoComplete="off" placeholder="Search what happened" aria-label="Search what happened" className="t-body min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3" />
                  </form>
                }
              >
                {history.length === 0 ? (
                  <EmptyState icon="clock" title="Nothing matches">
                    {q ? "Try another word." : "What happens with this client is written here as it happens."}
                  </EmptyState>
                ) : (
                  history.map((g) => (
                    <div key={g.day} className="flex flex-col gap-3">
                      <span className={label}>{g.day}</span>
                      <ul className="flex flex-col">
                        {g.entries.map((e) => (
                          <li key={e.id} className="flex flex-col gap-0.5 border-t border-rule py-3 first:border-t-0">
                            <span className="t-small text-ink-3">{new Date(e.at + 5.5 * 3_600_000).toISOString().slice(11, 16)}</span>
                            <span className="t-body">{e.said}</span>
                            <span className="t-small text-ink-3">
                              {e.about}
                              {e.by ? " · " + e.by : " · automatic"}
                              {e.because && !e.said.includes(e.because) ? " · " + e.because : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </Card>
              {threads.length > 0 && (
                <Card title="Email and WhatsApp" sub={threads.length + (threads.length === 1 ? " conversation" : " conversations")}>
                  <ul className="flex flex-col">
                    {threads.map((t) => (
                      <li key={t.key} className="flex flex-wrap items-baseline justify-between gap-2 border-t border-rule py-3 first:border-t-0">
                        {myThreads.has(t.key) ? (
                          <Link href={"/mail/" + encodeURIComponent(t.key)} className="t-body-m text-brand hover:underline">
                            {t.subject}
                          </Link>
                        ) : (
                          <span className="t-body-m">{t.subject}</span>
                        )}
                        <span className="t-small text-ink-3">
                          {t.withName} · {threadInWords(t, now)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              <Card title="Where this client stands" sub="Agreements, roles, sets, invoices and holds in one paragraph">
                {aiOn ? (
                  <form action={summariseClient}>
                    <input type="hidden" name="clientId" value={client.id} />
                    <button type="submit" className={pillSecondary}>
                      Summarise their history
                    </button>
                  </form>
                ) : (
                  <AiOffer label="Summarise their history" why={aiOffReason(anyKeySet(), aiSwitches(db).on) ?? ""} />
                )}
                {summary && (
                  <div className="flex flex-col gap-1.5">
                    <p className="t-body whitespace-pre-wrap">{summary.summary}</p>
                    {summary.points?.map((p, i) => (
                      <p key={i} className="t-small text-ink-2">
                        · {p}
                      </p>
                    ))}
                    {notSaidInWords(summary.notSaid ?? []) && <p className="t-small text-warn">{notSaidInWords(summary.notSaid ?? [])}</p>}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>

        {/* The Agreement view gives the whole width to the document (25 Nov, the owner): no rail beside it. */}
        {view !== "agreement" && (
          <aside className="flex w-[440px] shrink-0 flex-col gap-[20px] max-pg-xl:w-full">
            {view === "overview" ? (
              <>
                <Card title="Client Contacts" sub="Who gets what">
                  {contacts.length === 0 && !person ? (
                    <EmptyState icon="user" title="Nobody written down">
                      <Link href={href("contacts")} className="text-brand underline">
                        Add the people we write to.
                      </Link>
                    </EmptyState>
                  ) : (
                    <div className="flex flex-col">
                      {/* Name · Designation · Number · Email on the card itself, no click (21 Dec, Asma). */}
                      {(contacts.length ? contacts : person ? [person] : []).map((c, i) => {
                        const f = contactFace(c);
                        return (
                          <div key={c.email || c.name} className="flex items-start gap-3 border-t border-rule py-3 first:border-t-0 first:pt-0">
                            {/* v6 C4: the first contact is blue, the second green, the rest grey. */}
                            <Avatar name={f.name} size="40" tone={(["info", "brand", "neutral"] as const)[Math.min(i, 2)]} />
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="t-body-m">{f.name}</span>
                              <span className="t-small text-ink-2">{[f.designation ?? "No job title written down", f.sends].filter(Boolean).join(" · ")}</span>
                              {f.phone && (
                                <a href={"tel:" + f.phone.replace(/\s/g, "")} className="t-small w-fit text-ink hover:text-brand hover:underline">
                                  {f.phone}
                                </a>
                              )}
                              {f.email && (
                                <a href={"mailto:" + f.email} className="t-small w-fit text-ink [overflow-wrap:anywhere] hover:text-brand hover:underline">
                                  {/* Breaks at the @ when it must, never in the middle of a word. */}
                                  {f.email.split("@")[0]}
                                  <wbr />@{f.email.split("@").slice(1).join("@")}
                                </a>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <ReachIcons phone={c.phone} email={c.email} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
                <Card title="Agreement Summary" sub={esa ? (esa.state === "countersigned" || esa.state === "signed" ? "Signed and active" : (ESA_STATES[esa.state as EsaState] ?? esa.state)) : "No agreement on file here"} right={esa ? <StatusChip label={esa.state === "countersigned" ? "Signed" : (ESA_STATES[esa.state as EsaState]?.split(".")[0] ?? esa.state)} tone={esa.state === "signed" || esa.state === "countersigned" ? "brand" : "warn"} /> : undefined}>
                  {esa ? (
                    <>
                      <dl className="grid grid-cols-3 gap-x-4 gap-y-5">
                        {[
                          ["Version", String(esa.version), ""],
                          ["Signed", dayOf(esa.signedAt), ""],
                          ["Countersigned", dayOf(esa.countersignedAt), esa.countersignedAt ? "Director" : ""],
                          ["Fee", fee || "—", ""],
                          ["Guarantee", esa.fields.guaranteeDays ? esa.fields.guaranteeDays + " days" : "—", ""],
                          ["Payment", esa.fields.paymentDays ? esa.fields.paymentDays + " days" : "—", ""],
                        ].map(([k, v, s]) => (
                          <div key={k} className="flex flex-col gap-1">
                            <dt className={label}>{k.toUpperCase()}</dt>
                            <dd className="t-body-m">{v}</dd>
                            {s && <span className="t-small -mt-0.5 text-ink-3">{s}</span>}
                          </div>
                        ))}
                      </dl>
                      <Link href={href("agreement")} className={pillSecondary + " !px-3.5 !py-2 !text-[12px] self-start"}>
                        <Icon name="chevron-right" size={14} />
                        Open the agreement
                      </Link>
                    </>
                  ) : (
                    <p className="t-body text-ink-2">{card.agreementNotSigned ? "No signed agreement yet." : "Standard Career 141 terms, signed before Ops or through the TA System (" + (client.taClientId || "not linked yet") + ")."}</p>
                  )}
                </Card>
              </>
            ) : (
            <RailCard title="Client details">
              {[
                ["Operates in", (client.countries ?? []).join(", ")],
                ["Billing name", client.billingName],
                ["Billing address", client.billingAddress],
                ["Invoice email", client.billingEmail],
                ["WhatsApp group", client.groupName],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-0.5">
                  <span className={label}>{k.toUpperCase()}</span>
                  <span className="t-body-m">{v || "Not written down"}</span>
                </div>
              ))}
            </RailCard>
            )}
            <Link className="t-label self-start text-brand" href={sendHref(path, sp, "check-in", client.id)} scroll={false}>Copy a check-in</Link>
          </aside>
        )}
      </div>
      {sp.send === "agreement" && esa && lead && (esa.state === "draft" || esa.state === "negotiating") && <SendAgreementModal db={db} leadId={lead.id} me={me} closeHref={closeSendHref(path, sp)} />}
      {sp.send === "agreement" && esa && (esa.state === "sent" || esa.state === "chasing") && (() => {
        const chase = agreementCards(db, now).find((c) => c.id === esa.id);
        return chase ? <ChaseAgreementSendModal db={db} card={chase} me={me} closeHref={closeSendHref(path, sp)} now={now} /> : null;
      })()}
      {sp.send === "check-in" && <CheckInSendModal card={card} me={me} closeHref={closeSendHref(path, sp)} db={db} now={now} />}
      {sp.panel === "esa-view" && esa && (
        <PopupBox
          title="Executive Search Agreement"
          sub={`${client.name} · Version ${esa.version}`}
          closeHref={closeHref(path, sp)}
          wide
        >
          {/* The page as it is filled, on a grey desk and a size larger so it reads without zooming. */}
          <div className="rounded-[18px] bg-sunk p-4">
            <div className="mx-auto max-w-[860px] shadow-card [zoom:1.15] max-md:[zoom:1]">
              <EsaDocument doc={esaDocument(esa.fields, { company: client.name, at: esa.updatedAt, directorName: db.members.find((m) => m.role === "director_ops")?.name ?? "The Director" }, esa.mode ?? "final")} />
            </div>
          </div>
        </PopupBox>
      )}
      {sp.panel === "esa-edit" && esa && lead && mayManage && (
        <AgreementEdit db={db} client={client} lead={lead} esa={esa} msg={msg} back={panelHref(path, sp, "esa-edit")} closeHref={closeHref(path, sp)} />
      )}
      {sp.panel === "requirement-call" && (
        <PopupBox
          title={callKind === "intro" ? "Intro call" : "Requirement call"}
          sub={callKind === "intro" ? "A first meeting. The requirement is taken in the same call." : forPosition ? "For " + forPosition.title + "." : "For a new role: held before the position is made."}
          closeHref={closeHref(path, sp)}
          right={
            <Link href={"/positions?panel=new-position&on=" + client.id} className={pillPrimary + " !px-3.5 !py-2 !text-[12px]"}>
              <Icon name="plus" size={14} />
              New position
            </Link>
          }
        >
          {/* The answer to a booking shows here, where it was made (2 Dec). */}
          <Msg msg={msg} />
          {calls.length > 0 && (
            <div className="flex flex-col">
              {calls.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center gap-3 border-t border-rule py-2.5 first:border-t-0 first:pt-0">
                  <span className="t-body-m">{m.kind === "intro" ? "Intro call" : "Requirement call"}</span>
                  <span className="t-small text-ink-3">{whenIn(m.at)} · {m.state.replace(/_/g, " ")}</span>
                  <Link href={"/leads/" + client.leadId + "?step=" + (m.kind === "intro" ? "intro" : "requirement")} className="t-body-m ml-auto text-brand hover:underline">
                    {m.heldAt ? "Open" : "Mark held or rebook"}
                  </Link>
                </div>
              ))}
            </div>
          )}
          {mayManage && (
            <details open>
              <summary className="t-body-m cursor-pointer text-brand hover:underline">{callKind === "intro" ? "Book the intro call" : "Book the requirement call"}</summary>
              <div className="pt-3">
                <MeetingBookingForm
                  action={bookClientCall}
                  leadId=""
                  hidden={{ clientId: client.id, back: panelHref(path, sp, "requirement-call"), ...(forPosition ? { positionId: forPosition.id } : {}) }}
                  contact={{ name: person?.name ?? "", email: person?.email ?? "" }}
                  contacts={everyoneOnce(callKind === "intro" ? (calls.find((m) => m.kind === "intro" && m.attendees?.length)?.attendees ?? []) : [], contacts)}
                  taPeople={taSide?.ok ? taSide.data.filter((p) => p.isActive) : []}
                  taLeadId={forPosition?.primaryTaId ?? undefined}
                  members={db.members}
                  organiserId={callKind === "intro" ? me.id : (forPosition && requirementOrganiser(forPosition, db.members)) || client.ownerId}
                  teamsOn={teamsOn}
                  submitLabel={callKind === "intro" ? "Book the intro call" : "Book the requirement call"}
                  primary
                  offerAlsoRequirement={callKind === "intro"}
                />
              </div>
            </details>
          )}
        </PopupBox>
      )}
      {sp.panel === "edit-details" && mayManage && (
        <EditClientDetailsModal
          client={{
            id: client.id,
            name: client.name,
            logoFileId: client.logoFileId ?? null,
            cardColor: client.cardColor ?? null,
            industry: client.industry ?? lead?.industry ?? "",
            countries: client.countries ?? [],
            clientType: client.clientType,
          }}
          tile={card.tile}
          tone={card.stageTone}
          closeHref={closeHref(path, sp)}
          back={closeHref(path, sp)}
          msg={msg}
        />
      )}
    </div>
  );
}

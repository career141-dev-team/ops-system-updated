import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { StatusChip, pillSecondary } from "@/app/ui/figma";
import { EmptyState } from "@/app/ui/figma";
import { desk, member as memberIn, switchedOn, taRosterPeople } from "@/data/desk";
import { teamsFake } from "@/lib/graphCalendar";
import {
  CLIENT_FILTERS,
  checkInText,
  chipFilter,
  clientCards,
  clientTotals,
  clientsLine,
  filterCards,
} from "@/lib/clientsView";
import { safeBack } from "@/lib/back";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref } from "@/lib/sendModal";
import { can, refusal } from "@/lib/roles";
import { clientColorFor } from "@/lib/clientColors";
import { currentMember } from "@/lib/session";
import { CheckInSendModal } from "../ClientSendModals";
import CopyButton from "../CopyButton";
import { contactFace } from "@/lib/contacts";
import { ClientLogo, ClientsHead, Msg } from "../parts";
import EditClientDetailsModal from "../EditClientDetailsModal";
import { deleteClientAction } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import CircleStack from "@/app/ui/CircleStack";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { Contacts } from "@/app/ui/Contacts";
import { SubmitButton } from "@/app/ui/SubmitButton";
import CheckInPanel from "./CheckInPanel";
import NewClientPanel from "./NewClientPanel";

type SP = { msg?: string; q?: string; f?: string; filter?: string; all?: string; panel?: string; send?: string; on?: string; after?: string };

/** C1 · Clients, all clients (v6 frame 177:122): a card for each client, three across on desktop. */
export default async function ClientsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  // Old links: the lead and agreement lists have their own pages now.
  if (sp.filter === "leads") redirect("/leads");
  if (sp.filter === "agreements") redirect("/clients/agreements");
  const { msg, q = "", f = "", all, panel, send, on, after } = sp;
  const db = await desk();
  const now = Date.now();

  const taSide = panel === "new-client" ? await taRosterPeople(db) : { ok: false as const, reason: "", data: [] as { id: string; fullName: string; isActive: boolean }[] };
  const cards = clientCards(db, now);
  const shown = filterCards(cards, f, q, me.id);
  const visible = all ? shown : shown.slice(0, 10);
  const totals = clientTotals(db, now);

  const keep = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const s = p.toString();
    return "/clients" + (s ? "?" + s : "");
  };
  const positionsCard = panel === "positions" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const checkInCard = panel === "check-in" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const contactsCard = panel === "contacts" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const editDetailsCard = panel === "edit-details" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const deleteCard = panel === "delete" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const sendCheckInCard = send === "check-in" && on ? (cards.find((c) => c.id === on) ?? null) : null;

  return (
    <div className="flex flex-col gap-[24px]">
      <ClientsHead tab="clients" line={clientsLine(totals)} counts={totals} q={q} filter={f} filters={CLIENT_FILTERS.map((x) => ({ ...x, href: keep({ f: chipFilter(x.key, f) }) }))} mayAdd={can(me, "client.manage")} />
      <Msg msg={msg} />
      <div>
        <div className="flex min-w-0 flex-1 flex-col gap-[22px] max-pg-xl:w-full">
          {visible.length === 0 ? (
            <EmptyState icon="clients" title={cards.length === 0 ? "No clients yet" : "Nobody matches"}>
              {cards.length === 0 ? "A client appears here when an enquiry becomes a company we work for." : "Try another filter, or clear the search."}
            </EmptyState>
          ) : (
            <div data-stagger className="grid grid-cols-1 gap-[18px] @min-[650px]/page:grid-cols-2 pg-xl:grid-cols-3">
              {visible.map((c) => {
                const primaryContact = c.contacts[0] ? contactFace(c.contacts[0]) : null;
                const cardTheme = clientColorFor(c.name, c.cardColor);
                return (
                <article key={c.id} className={"relative flex flex-col gap-3.5 rounded-[20px] border p-5 shadow-[0_2px_10px_rgb(15_23_42/0.06)] transition-shadow hover:z-10 hover:shadow-[0_6px_18px_rgb(15_23_42/0.10)] focus-within:z-10 focus-within:ring-2 focus-within:ring-ink/20 " + cardTheme.card}>
                  {/* Header: 38x38 logo or monogram tile + Company/Sub + inline Status Pill + subtle menu */}
                  <div className="flex items-start gap-3">
                    <ClientLogo name={c.name} tile={c.tile} tone={c.stageTone} logoFileId={c.logoFileId} />
                    <div className="min-w-0 flex-1">
                      <Link href={c.href} className="block truncate text-[15px] font-medium leading-[22px] text-ink after:absolute after:inset-0 after:rounded-[20px] hover:text-brand">
                        {c.name}
                      </Link>
                      <p className="truncate text-[12px] leading-[17px] text-ink-3">{c.about || "Client record"}</p>
                    </div>
                    <div className="relative z-10 flex shrink-0 items-center gap-1">
                      <StatusChip label={c.chip.text} tone={c.chip.tone} />
                      <details className="relative z-20 shrink-0 open:z-30">
                        <summary aria-label={"More about " + c.name} className="flex size-7 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 hover:bg-sunk hover:text-ink [&::-webkit-details-marker]:hidden">
                          <Icon name="more" size={15} />
                        </summary>
                        <CloseOnOutside />
                        <div className="absolute right-0 top-8 z-20 flex w-44 flex-col gap-0.5 rounded-[16px] bg-surface p-2 shadow-float">
                          <Link href={c.href} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                            <Icon name="eye" size={16} />
                            View
                          </Link>
                          <Link href={panelHref("/clients", sp, "contacts", c.id)} scroll={false} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                            <Icon name="user" size={16} />
                            Contacts ({c.contacts.length})
                          </Link>
                          {c.copy?.kind === "checkin" && (
                            <Link href={panelHref("/clients", sp, "check-in", c.id)} scroll={false} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                              <Icon name="mail" size={16} />
                              Check in
                            </Link>
                          )}
                          {can(me, "client.manage") && (
                            <Link href={panelHref("/clients", sp, "edit-details", c.id)} scroll={false} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                              <Icon name="pen" size={16} />
                              Change client details
                            </Link>
                          )}
                          <Link href={c.href + "?view=contacts"} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                            <Icon name="user" size={16} />
                            Edit contacts &amp; billing
                          </Link>
                          {can(me, "client.manage") && (
                            <Link href={panelHref("/clients", sp, "delete", c.id)} scroll={false} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 text-danger hover:bg-danger-soft">
                              <Icon name="trash" size={16} />
                              Delete client
                            </Link>
                          )}
                        </div>
                      </details>
                    </div>
                  </div>

                  {/* Inline 2-stat horizontal bar with 1x22 vertical divider (Figma 14:4519) */}
                  <div className={"relative z-10 flex items-center rounded-[12px] px-4 py-2.5 " + cardTheme.counterBar}>
                    {c.openRoles.length ? (
                      <Link href={panelHref("/clients", sp, "positions", c.id)} scroll={false} className="flex flex-1 items-baseline gap-2 text-info hover:underline">
                        <span className="text-[22px] font-light leading-[30px] tabular-nums">{c.openRoles.length}</span>
                        <span className="text-[12px] font-normal text-ink-2">Open positions</span>
                      </Link>
                    ) : (
                      <div className="flex flex-1 items-baseline gap-2 text-ink-3">
                        <span className="text-[22px] font-light leading-[30px] tabular-nums">0</span>
                        <span className="text-[12px] font-normal text-ink-3">Open positions</span>
                      </div>
                    )}
                    <span aria-hidden="true" className="mx-3 h-[22px] w-px shrink-0 bg-card-line" />
                    <div className={"flex flex-1 items-baseline gap-2 " + (c.placedThisYear ? "text-success" : "text-ink-3")}>
                      <span className="text-[22px] font-light leading-[30px] tabular-nums">{c.placedThisYear}</span>
                      <span className="text-[12px] font-normal text-ink-2">Placed this year</span>
                    </div>
                  </div>

                  {/* Direct contact lines on the face of the card (Figma 14:4527: Name · Designation, Phone, Email) */}
                  <div className="relative z-10 flex min-h-[60px] flex-col gap-1 text-[12px]">
                    {primaryContact ? (
                      <>
                        <div className="flex items-baseline gap-1.5 truncate">
                          <span className="text-[13px] font-medium text-ink">{primaryContact.name}</span>
                          {primaryContact.designation && <span className="truncate text-ink-3">· {primaryContact.designation}</span>}
                          {c.contacts.length > 1 && (
                            <Link href={panelHref("/clients", sp, "contacts", c.id)} scroll={false} className="ml-auto shrink-0 text-[11px] font-medium text-followup hover:underline">
                              +{c.contacts.length - 1} more
                            </Link>
                          )}
                        </div>
                        {primaryContact.phone && (
                          <a href={"tel:" + primaryContact.phone.replace(/[^\d+]/g, "")} className="inline-flex w-fit items-center gap-1.5 text-ink-2 hover:text-brand hover:underline">
                            <Icon name="phone" size={12} className="shrink-0 text-ink-3" />
                            <span>{primaryContact.phone}</span>
                          </a>
                        )}
                        {primaryContact.email && (
                          <a href={"mailto:" + primaryContact.email} className="inline-flex w-fit max-w-full items-center gap-1.5 truncate text-ink-2 hover:text-brand hover:underline">
                            <Icon name="mail" size={12} className="shrink-0 text-ink-3" />
                            <span className="truncate">{primaryContact.email}</span>
                          </a>
                        )}
                      </>
                    ) : (
                      <Link href={panelHref("/clients", sp, "contacts", c.id)} scroll={false} className="my-auto w-fit text-[12px] text-ink-3 hover:text-brand hover:underline">
                        + Add primary contact
                      </Link>
                    )}
                  </div>

                  {/* Clean footer: View client › (left) + + Add Position pill (right) (Figma 14:4540) */}
                  <div className="relative z-10 mt-auto flex items-center justify-between gap-2 border-t border-rule pt-3">
                    <Link href={c.href} className="text-[12.5px] font-medium text-followup hover:underline">
                      View client ›
                    </Link>
                    {can(me, "client.manage") && (
                      <Link href={c.href + "?panel=new-position"} className="inline-flex items-center rounded-full bg-info-soft px-3 py-1 text-[12px] font-medium text-info transition-colors hover:brightness-95">
                        + Add Position
                      </Link>
                    )}
                  </div>
                </article>
                );
              })}
            </div>
          )}
          {!all && shown.length > visible.length && (
            <div className="flex justify-center">
              <Link href={keep({ f, all: "1" })} className={pillSecondary + " !px-3 !py-[7px] !text-[12px]"}>
                Show all {shown.length}
              </Link>
            </div>
          )}
        </div>
      </div>
      {panel === "new-client" && (
        <NewClientPanel
          closeHref={after ? safeBack(after, "/clients") : closeHref("/clients", sp)}
          after={safeBack(after, "") || undefined}
          msg={msg}
          mayAdd={can(me, "client.manage")}
          refusal={refusal("client.manage")}
          call={{ taPeople: taSide.ok ? taSide.data.filter((p) => p.isActive) : [], members: db.members, organiserId: me.id, teamsOn: teamsFake() || switchedOn(db, "switch.teamsEnabled") }}
        />
      )}
      {positionsCard && (
        <PopupBox title="Open positions" sub={`${positionsCard.name} · ${positionsCard.positionsGiven} ${positionsCard.positionsGiven === 1 ? "position" : "positions"} given`} closeHref={closeHref("/clients", sp)}>
          {positionsCard.openRoles.length === 0 ? (
            <p className="t-body text-ink-3">No position is open for this client.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-rule">
              {positionsCard.openRoles.map((r) => (
                <li key={r.id}>
                  <Link href={"/positions/" + r.id} className="flex items-center gap-3 py-3.5 hover:text-brand">
                    <span className="t-body-m min-w-0 flex-1">{r.title}</span>
                    <StatusChip label={r.stage.replace(/_/g, " ")} tone="info" />
                    <Icon name="chevron-right" size={16} className="text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href={positionsCard.href + "#positions"} className="t-small w-fit text-ink-2 underline underline-offset-2 hover:text-ink">
            All positions on the client page
          </Link>
        </PopupBox>
      )}
      {contactsCard && (
        <PopupBox title="Contacts" sub={contactsCard.name} closeHref={closeHref("/clients", sp)}>
          {msg && (
            <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
              {msg}
            </p>
          )}
          <Contacts
            scope="client"
            id={contactsCard.id}
            contacts={contactsCard.contacts}
            mayManage={can(me, "client.manage")}
            heading="PEOPLE WE WRITE TO"
            hint="Their standard contacts get everything: CV sets, interview times, meeting invites. A person marked hr receives the CV sets."
            back={panelHref("/clients", sp, "contacts", contactsCard.id)}
          />
        </PopupBox>
      )}
      {checkInCard && (
        <CheckInPanel
          card={checkInCard}
          now={now}
          close={closeHref("/clients", sp)}
          checkIn={checkInText(checkInCard.person, memberIn(db, checkInCard.ownerId)?.name ?? me.name)}
        />
      )}
      {sendCheckInCard && (
        <CheckInSendModal card={sendCheckInCard} me={me} closeHref={closeSendHref("/clients", sp)} db={db} now={now} />
      )}
      {editDetailsCard && can(me, "client.manage") && (
        <EditClientDetailsModal
          client={editDetailsCard}
          tile={editDetailsCard.tile}
          tone={editDetailsCard.stageTone}
          closeHref={closeHref("/clients", sp)}
          back={closeHref("/clients", sp)}
          msg={msg}
        />
      )}
      {deleteCard && (
        <PopupBox title="Are you sure?" sub={deleteCard.name} closeHref={closeHref("/clients", sp)}>
          <p className="t-body text-ink-2">
            Deleting <span className="font-medium text-ink">{deleteCard.name}</span> will permanently remove all of this client&apos;s details
            {deleteCard.positionsGiven > 0
              ? ` and the ${deleteCard.positionsGiven} ${deleteCard.positionsGiven === 1 ? "position" : "positions"} under it`
              : ""}
            . This cannot be undone.
          </p>
          <form action={deleteClientAction} className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <input type="hidden" name="clientId" value={deleteCard.id} />
            <input type="hidden" name="back" value={closeHref("/clients", sp)} />
            <Link href={closeHref("/clients", sp)} scroll={false} replace className={pillSecondary}>
              Cancel
            </Link>
            <SubmitButton
              id="delete-client-confirm"
              autoFocus
              className="t-label cursor-pointer rounded-full bg-danger px-4 py-2 text-ink-inverse hover:brightness-95"
            >
              Okay
            </SubmitButton>
          </form>
        </PopupBox>
      )}
    </div>
  );
}

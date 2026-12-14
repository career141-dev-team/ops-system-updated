import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { StatusChip, pillSecondary } from "@/app/ui/figma";
import { EmptyState } from "@/app/ui/figma";
import { desk, member as memberIn, switchedOn, taRosterPeople } from "@/data/desk";
import { teamsFake } from "@/lib/graphCalendar";
import { agoShort } from "@/lib/clientCards";
import {
  CLIENT_FILTERS,
  checkInText,
  chipFilter,
  clientCards,
  clientTotals,
  clientsLine,
  filterCards,
  standsClients,
} from "@/lib/clientsView";
import { entryInWords, gather } from "@/lib/timeline";
import { safeBack } from "@/lib/back";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref, sendHref } from "@/lib/sendModal";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { CheckInSendModal } from "../ClientSendModals";
import CopyButton from "../CopyButton";
import { ClientsHead, Msg, PILL_TONE, RailCard, StandsCard } from "../parts";
import { deleteClientAction } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import CircleStack from "@/app/ui/CircleStack";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { Contacts } from "@/app/ui/Contacts";
import { SubmitButton } from "@/app/ui/SubmitButton";
import CheckInPanel from "./CheckInPanel";
import NewClientPanel from "./NewClientPanel";

type SP = { msg?: string; q?: string; f?: string; filter?: string; all?: string; panel?: string; send?: string; on?: string; after?: string };

/** C1 · Clients, all clients (v6 frame 177:122): a card for each client, the rail on the right. */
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
  const stands = standsClients(cards);

  // The latest word on any client, lead or agreement: the audit trail in the desk's own sentences.
  const ids = new Set<string>([...db.clients.map((c) => c.id), ...db.leads.map((l) => l.id), ...db.agreements.map((a) => a.id)]);
  const latest = gather(db, ids)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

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
  const deleteCard = panel === "delete" && on ? (cards.find((c) => c.id === on) ?? null) : null;
  const sendCheckInCard = send === "check-in" && on ? (cards.find((c) => c.id === on) ?? null) : null;

  return (
    <div className="flex flex-col gap-[22px]">
      <ClientsHead tab="clients" line={clientsLine(totals)} counts={totals} q={q} filter={f} mayAdd={can(me, "client.manage")} />
      <Msg msg={msg} />
      <div className="flex items-start gap-[22px] max-pg-xl:flex-col">
        <div className="flex min-w-0 flex-1 flex-col gap-[22px] max-pg-xl:w-full">
          <div className="flex flex-wrap items-center gap-2">
            {CLIENT_FILTERS.map((x) => (
              <Link
                key={x.key}
                href={keep({ f: chipFilter(x.key, f, q) })}
                aria-current={f === x.key || (!f && !q && x.key === "signed") ? "true" : undefined}
                className={"t-label rounded-full px-3.5 py-1.5 " + (f === x.key || (!f && !q && x.key === "signed") ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
              >
                {x.label}
              </Link>
            ))}
          </div>
          {visible.length === 0 ? (
            <EmptyState icon="clients" title={cards.length === 0 ? "No clients yet" : "Nobody matches"}>
              {cards.length === 0 ? "A client appears here when an enquiry becomes a company we work for." : "Try another filter, or clear the search."}
            </EmptyState>
          ) : (
            <div data-stagger className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visible.map((c) => (
                <article key={c.id} className="@container relative flex flex-col gap-4 rounded-[24px] bg-surface p-5 shadow-card hover:z-10 focus-within:z-10">
                  {/* Styled as the Positions role card (owner, 30 Nov): the name, then the contact's circle, role under it, beside the menu. */}
                  <div className="flex items-start gap-2">
                    <Link href={c.href} className="min-w-0 truncate pt-[3px] text-[22px] font-medium leading-[30px] after:absolute after:inset-0 after:rounded-[24px]">
                      {c.name}
                    </Link>
                    <span className="flex-1" />
                    <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                      {/* Everyone written down on the client, overlapped; a + when there is nobody (1 Dec). */}
                      <CircleStack
                        href={panelHref("/clients", sp, "contacts", c.id)}
                        label={c.contacts.length ? "Contacts of " + c.name + ": " + c.contacts.map((p) => p.name || p.email).join(", ") : "Add a contact for " + c.name}
                        names={c.contacts.map((p) => p.name || p.email)}
                        empty="Add a contact"
                      />
                      <span className="t-micro text-ink-3">{c.contacts[0]?.role === "hr" ? "HR" : "CONTACT"}</span>
                    </div>
                    {/* The owner chip gave way to a menu (owner, 24 Nov). Above the card's link, so it opens instead of following it. */}
                    <details className="relative z-20 shrink-0 self-start open:z-30">
                      <summary aria-label={"More about " + c.name} className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 hover:bg-sunk hover:text-ink [&::-webkit-details-marker]:hidden">
                        <Icon name="more" size={18} />
                      </summary>
                      <CloseOnOutside />
                      <div className="absolute right-0 top-10 z-20 flex w-44 flex-col gap-0.5 rounded-[18px] bg-surface p-2 shadow-float">
                        <Link href={c.href} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                          <Icon name="eye" size={16} />
                          View
                        </Link>
                        <Link href={c.href + "?view=contacts"} className="t-small flex items-center gap-2 rounded-lg px-3 py-1.5 hover:bg-sunk">
                          <Icon name="pen" size={16} />
                          Edit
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
                  <div className="h-px bg-rule" />
                  {/* A tag, like the status below it; the positions open in a popup (owner, 30 Nov). */}
                  {c.openRoles.length ? (
                    <Link href={panelHref("/clients", sp, "positions", c.id)} scroll={false} className={"relative z-10 flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5 text-[15px] font-medium leading-5 hover:brightness-95 " + PILL_TONE.info}>
                      Open positions
                      <span>{c.openRoles.length}</span>
                      <Icon name="chevron-right" size={16} />
                    </Link>
                  ) : (
                    <p className={"flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5 text-[15px] font-medium leading-5 " + PILL_TONE.neutral}>
                      Open positions <span>0</span>
                    </p>
                  )}
                  <div className="h-px bg-rule" />
                  <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-x-3 gap-y-2 text-[13px] @min-[340px]:text-[15px]">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={"whitespace-nowrap rounded-full px-3 py-1.5 font-medium leading-5 @min-[340px]:px-3.5 " + (PILL_TONE[c.status.tone] ?? PILL_TONE.neutral)}>{c.status.text}</span>
                      {c.agreementNotSigned && <StatusChip label="Agreement not signed" tone="warn" />}
                    </span>
                    {c.copy ? (
                      c.copy.kind === "checkin" ? (
                        <Link href={panelHref("/clients", sp, "check-in", c.id)} scroll={false} className="relative z-10 ml-auto shrink-0 rounded-full bg-ink px-3.5 py-1.5 font-medium leading-5 text-ink-inverse @min-[340px]:px-4">
                          {c.copy.label}
                        </Link>
                      ) : (
                        <span className="relative z-10 ml-auto shrink-0">
                          <CopyButton text={c.copy.text} label={c.copy.label} className="inline-flex cursor-pointer items-center rounded-full bg-ink px-3.5 py-1.5 font-medium @min-[340px]:px-4 leading-5 text-ink-inverse" />
                        </span>
                      )
                    ) : (
                      <span className="ml-auto text-right leading-[22px] text-ink-3">{c.line}</span>
                    )}
                  </div>
                </article>
              ))}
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
        <aside className="flex w-[360px] shrink-0 flex-col gap-5 max-pg-xl:w-full">
          <StandsCard head={stands.head} body={stands.body} people={stands.people.map((p) => ({ ...p, href: "/work", label: "Open work" }))} more={stands.more} />
          <RailCard title="Latest">
            {latest.length === 0 ? (
              <p className="t-small text-ink-3">Nothing has happened with a client yet.</p>
            ) : (
              latest.map((e) => (
                <div key={e.id} className="flex items-start gap-3">
                  <span className="flex pt-1.5">
                    <span aria-hidden="true" className={"size-1.5 rounded-[3px] " + (/chase|follow-up|draft|negotiat|changes|hold/i.test(e.action) ? "bg-warn" : "bg-info")} />
                  </span>
                  <span className="t-small w-[70px] shrink-0 text-ink-3">{agoShort(e.at, now)}</span>
                  <span className="t-small min-w-0 flex-1">{entryInWords(e)}</span>
                </div>
              ))
            )}
          </RailCard>
        </aside>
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

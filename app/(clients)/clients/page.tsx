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
import { contactFace } from "@/lib/contacts";
import { ClientsHead, EDGE_TONE, Msg, PILL_TONE, RailCard, StandsCard, TILE_TONE } from "../parts";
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
                href={keep({ f: chipFilter(x.key, f) })}
                aria-current={(f || "all") === x.key ? "true" : undefined}
                className={"t-label rounded-full px-3.5 py-1.5 " + ((f || "all") === x.key ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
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
            <div data-stagger className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
              {visible.map((c) => (
                // Colours by where the client stands (21 Dec, Asma): the top edge and the chip share the status tone.
                <article key={c.id} className={"relative flex flex-col gap-3 rounded-[20px] border-t-4 bg-surface p-4 shadow-card " + EDGE_TONE[c.chip.tone] + " transition-shadow hover:z-10 hover:shadow-float focus-within:z-10 focus-within:ring-2 focus-within:ring-ink/20"}>
                  <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className={"t-label flex size-10 shrink-0 items-center justify-center rounded-[14px] " + TILE_TONE[c.stageTone]}>
                      {c.tile}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={c.href} className="t-body-m line-clamp-2 after:absolute after:inset-0 after:rounded-[20px]">
                        {c.name}
                      </Link>
                      {c.about && <p className="t-small truncate text-ink-3">{c.about}</p>}
                      <div className="pt-1.5">
                        <StatusChip label={c.chip.text} tone={c.chip.tone} />
                      </div>
                    </div>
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
                  <div className="grid grid-cols-2 gap-2">
                    {c.openRoles.length ? (
                      <Link href={panelHref("/clients", sp, "positions", c.id)} scroll={false} className="relative z-10 rounded-[14px] bg-info-soft px-3 py-2 text-info hover:brightness-95">
                        <span className="t-h2 block">{c.openRoles.length}</span>
                        <span className="t-small">Open roles</span>
                      </Link>
                    ) : (
                      <div className="rounded-[14px] bg-sunk px-3 py-2 text-ink-3">
                        <span className="t-h2 block">0</span>
                        <span className="t-small">Open roles</span>
                      </div>
                    )}
                    <div className={"rounded-[14px] px-3 py-2 " + (c.placedThisYear ? "bg-bg-brand text-brand" : "bg-sunk text-ink-3")}>
                      <span className="t-h2 block">{c.placedThisYear}</span>
                      <span className="t-small">Placed this year</span>
                    </div>
                  </div>
                  {/* Who to call, on the card itself (21 Dec, Asma E1: "directly on the face of the card, no button click"). */}
                  {c.contacts.length > 0 && (
                    <div className="relative z-10 flex flex-col gap-2">
                      {c.contacts.slice(0, 2).map((p, i) => {
                        const f = contactFace(p);
                        return (
                          <div key={i} className="t-small flex flex-col gap-0.5 rounded-[14px] bg-sunk px-3 py-2">
                            <span className="truncate font-medium text-ink">{f.name}</span>
                            <span className="truncate text-ink-3">{f.designation ?? "No job title written down"}</span>
                            {f.phone && (
                              <a href={"tel:" + f.phone.replace(/[^\d+]/g, "")} className="truncate text-ink-2 hover:text-brand hover:underline">
                                {f.phone}
                              </a>
                            )}
                            {f.email && (
                              <a href={"mailto:" + f.email} className="truncate text-ink-2 hover:text-brand hover:underline">
                                {f.email}
                              </a>
                            )}
                          </div>
                        );
                      })}
                      {c.contacts.length > 2 && (
                        <Link href={panelHref("/clients", sp, "contacts", c.id)} scroll={false} className="t-small text-brand hover:underline">
                          {c.contacts.length - 2} more contact{c.contacts.length > 3 ? "s" : ""}
                        </Link>
                      )}
                    </div>
                  )}
                  <div className="mt-auto flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <CircleStack
                        href={panelHref("/clients", sp, "contacts", c.id)}
                        label={c.contacts.length ? "Contacts of " + c.name + ": " + c.contacts.map((p) => p.name || p.email).join(", ") : "Add a contact for " + c.name}
                        names={c.contacts.map((p) => p.name || p.email)}
                        empty="Add a contact"
                      />
                      {c.copy &&
                        (c.copy.kind === "checkin" ? (
                          <Link href={panelHref("/clients", sp, "check-in", c.id)} scroll={false} className="t-label relative z-10 shrink-0 rounded-full border border-rule bg-surface px-3 py-1.5 hover:bg-sunk">
                            Check in
                          </Link>
                        ) : (
                          <span className="relative z-10 shrink-0">
                            <CopyButton
                              text={c.copy.text}
                              label={c.copy.label}
                              className={"t-label inline-flex cursor-pointer items-center rounded-full px-3 py-1.5 " + (c.needsYou ? "bg-ink text-ink-inverse" : "border border-rule bg-surface")}
                            />
                          </span>
                        ))}
                    </div>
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

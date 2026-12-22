import Link from "next/link";
import type { ReactNode } from "react";

import { draftInvoiceForPlacement, markJoined, requestPaymentDetails, savePlacementPhone } from "@/app/actions";
import { recordFollowUp, saveAcceptanceDate, tickOfferCheck } from "@/app/actions/offerJoining";
import Icon from "@/app/Icon";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { Avatar, Card, EmptyState, StatusChip, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { statusWords } from "@/lib/accountsBoard";
import { colomboDateInWords } from "@/lib/calendar";
import { feeMonthsFor, isExpat, moneyWhole } from "@/lib/money";
import { guaranteeDay, missingInWords, offerStage } from "@/lib/offerBoard";
import { CANDIDATE_CHECKS, CLIENT_CHECKS, FOLLOW_UP_OUTCOMES, reminderWords } from "@/lib/offerJoining";
import { closeHref, panelHref } from "@/lib/panel";
import { can } from "@/lib/roles";

import type { TabProps } from "./ctx";
import CopyButton from "./offer/CopyButton";
import AddOffer from "./offer/AddOffer";
import OfferPanels, { shortDay } from "./offer/panels";

const PANELS = ["record-address", "move-doj", "offer-declined", "did-not-join", "confirm-nationality", "testimonial", "joining-edit"];
const DAY = 86_400_000;
const small = " !px-3 !py-[7px] !text-[12px] !leading-4";

const STAGES = ["Offered", "Accepted", "Details collection", "Pre-joining follow-up", "Joined"];

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-rule py-2 last:border-0">
      <span className="t-small text-ink-3">{label}</span>
      <span className="t-body">{value || "—"}</span>
    </div>
  );
}

/**
 * One checklist. With `tick` (placement id and where to land), each item is a button that ticks or unticks it
 * (21 Dec, the Ops lead's own lists); without, it only reads the desk (the items invoicing needs).
 */
function Checklist({ title, items, tick }: { title: string; items: [string, string, boolean][]; tick?: { placementId: string; back: string } }) {
  const done = items.filter(([, , ok]) => ok).length;
  const mark = (ok: boolean) => (
    <span className={"flex size-4 shrink-0 items-center justify-center rounded-full " + (ok ? "bg-brand text-ink-inverse" : "border border-rule")}>{ok && <Icon name="check" size={10} />}</span>
  );
  const rows = items.map(([key, label, ok]) =>
    tick ? (
      <button key={key} type="submit" name="key" value={key} aria-pressed={ok} className={"t-small flex items-center gap-2 rounded-[8px] text-left hover:bg-sunk " + (ok ? "text-ink" : "text-ink-3")}>
        {mark(ok)}
        {label}
      </button>
    ) : (
      <span key={key} className={"t-small flex items-center gap-2 " + (ok ? "text-ink" : "text-ink-3")}>
        {mark(ok)}
        {label}
      </span>
    ),
  );
  return (
    <div className="flex flex-col gap-1.5 border-b border-rule pb-3 last:border-0">
      <span className="t-body-m">{title}</span>
      <span className="t-small text-ink-3">
        {done} of {items.length} completed
      </span>
      <span className="h-1.5 w-full rounded-[3px] bg-rule">
        <span className="block h-1.5 rounded-[3px] bg-brand" style={{ width: (done / items.length) * 100 + "%" }} />
      </span>
      {tick ? (
        <form action={tickOfferCheck} className="flex flex-col gap-1.5">
          <input type="hidden" name="placementId" value={tick.placementId} />
          <input type="hidden" name="back" value={tick.back} />
          {rows}
        </form>
      ) : (
        rows
      )}
    </div>
  );
}

/**
 * Offer and Joining (Pic 06, 15 Dec): the five steps with how many people are at each, the people on the left and the
 * one chosen on the right as five cards. Always drawn, even with nobody placed (21 Dec, the Ops lead: "the view
 * itself must still be visible"): the steps read zero and the candidates panel says so.
 */
export default function Offer({ c, sp }: TabProps) {
  const { db, itsPlacements, now, client, clientName } = c;
  const path = `/positions/${c.position.id}`;
  const back = closeHref(path, sp);
  const mayManage = can(c.me, "client.manage");
  const addressKnown = Boolean(client?.billingAddress.trim());
  const open = (panel: string, on: string) => panelHref(path, sp, panel, on);
  const total = (g: { startsAt: number; endsAt: number }) => Math.max(1, Math.round((g.endsAt - g.startsAt) / DAY));

  const cards = itsPlacements.map((pl) => {
    // A replacement under the guarantee is not invoiced again, so it waits for no address.
    const known = addressKnown || Boolean(pl.isReplacementOf);
    return {
      pl,
      known,
      stage: offerStage(pl, known),
      problems: pl.state === "placed" ? missingInWords(pl, known) : [],
      guarantee: db.guarantees.find((g) => g.placementId === pl.id) ?? null,
      invoice: db.invoices.find((inv) => inv.placementId === pl.id) ?? null,
    };
  });
  const sel = cards.find((x) => x.pl.id === sp.on) ?? cards.find((x) => x.pl.state === "placed") ?? cards[0] ?? null;
  const here = sel ? `${path}?view=offer&on=${sel.pl.id}` : `${path}?view=offer`;
  const oj = sel?.pl.offerJoining ?? {};
  const ticked = (key: string) => Boolean(oj.ticks?.includes(key));
  const accepted = Boolean(sel?.pl.offerLetterFileRef || oj.acceptedAt);
  const atStage = (n: number) => cards.filter((x) => x.stage === n).length;

  const contact = client?.contacts?.[0] ?? null;
  const contactFirst = (contact?.name ?? clientName).split(" ")[0];
  const message = (x: (typeof cards)[number]) =>
    !x.known && x.pl.state === "placed"
      ? `Hello ${contactFirst}, ${x.pl.candidateName.split(" ")[0]} joins you${x.pl.joinDate ? " on " + colomboDateInWords(x.pl.joinDate) : ""}. Could you send us the full address the invoice should go to, and whether it needs a name or a PO number on it? Thank you.`
      : null;

  const stageCard = (n: number, body: ReactNode) => (
    <div key={n} className="flex min-w-0 flex-col gap-2 rounded-[20px] bg-surface-2 px-4 py-4">
      <div className="flex items-center gap-2.5">
        <span className={"flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] " + (sel && sel.stage > n ? "bg-brand text-ink-inverse" : sel?.stage === n ? "border-2 border-brand text-brand" : "border border-rule text-ink-3")}>
          {sel && sel.stage > n ? <Icon name="check" size={14} /> : n}
        </span>
        <span className="t-body-m">{STAGES[n - 1]}</span>
      </div>
      {body}
    </div>
  );

  return (
    <>
      {PANELS.includes(sp.panel ?? "") && <OfferPanels c={c} sp={sp} path={path} />}
      {sp.panel === "add-offer" && mayManage && <AddOffer c={c} closeHref={back} />}
      <Card
        title="Offer and Joining"
        sub="Track candidates from offer to joining with documentation, follow-ups and confirmations."
        right={
          mayManage ? (
            <Link scroll={false} href={open("add-offer", "")} className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-[11px] text-[14px] font-medium leading-[21px] text-ink-inverse hover:bg-brand-strong">
              <Icon name="plus" size={16} /> Add to Offer and Joining
            </Link>
          ) : undefined
        }
      >
        <>
            {/* The process as a progress bar (18 Dec, the Ops lead): the line fills up to the chosen candidate's step. */}
            <ol className="relative grid grid-cols-5 gap-2" aria-label="Progress of the chosen candidate">
              <span aria-hidden className="absolute left-[10%] right-[10%] top-4 h-[3px] -translate-y-1/2 rounded-full bg-rule" />
              <span aria-hidden className="absolute left-[10%] top-4 h-[3px] -translate-y-1/2 rounded-full bg-brand" style={{ width: Math.max(0, Math.min(4, (sel?.stage ?? 1) - 1)) * 20 + "%" }} />
              {STAGES.map((name, i) => {
                const done = Boolean(sel && sel.stage > i + 1);
                const current = sel?.stage === i + 1;
                return (
                  <li key={name} className="relative flex flex-col items-center gap-1 text-center">
                    <span className={"flex size-8 items-center justify-center rounded-full text-[14px] font-medium " + (done ? "bg-brand text-ink-inverse" : current ? "border-2 border-brand bg-surface text-brand" : "border border-rule bg-surface text-ink-3")}>
                      {done ? <Icon name="check" size={16} /> : i + 1}
                    </span>
                    <span className={"t-body-m max-md:text-[12px] " + (done || current ? "" : "text-ink-2")}>{name}</span>
                    <span className="t-small text-ink-3">({atStage(i + 1)})</span>
                  </li>
                );
              })}
            </ol>

            <div className="flex flex-col gap-[18px] pg-lg:flex-row">
              <nav aria-label="Candidates" className="flex shrink-0 flex-col gap-2 pg-lg:w-[260px]">
                <p className="t-body-m px-1">Candidates ({cards.length})</p>
                {cards.length === 0 && (
                  <p className="t-small rounded-[16px] border border-dashed border-rule px-3.5 py-3 text-ink-3">
                    Nobody yet. Somebody appears here when the TA System places them{mayManage ? ", or add them yourself" : ""}.
                  </p>
                )}
                {cards.map((x) => (
                  <Link
                    key={x.pl.id}
                    scroll={false}
                    href={`${path}?view=offer&on=${x.pl.id}`}
                    aria-current={x.pl.id === sel?.pl.id ? "true" : undefined}
                    className={"flex items-center gap-3 rounded-[16px] border px-3.5 py-3 " + (x.pl.id === sel?.pl.id ? "border-brand bg-bg-brand" : "border-rule hover:bg-sunk")}
                  >
                    <Avatar name={x.pl.candidateName} size="36" tone={x.pl.id === sel?.pl.id ? "brand" : "neutral"} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body-m truncate">{x.pl.candidateName}</span>
                      <span className="t-small truncate text-ink-3">{x.stage ? STAGES[x.stage - 1] : x.pl.state === "no_show" ? "Did not join" : "Not placed"}</span>
                    </span>
                    <Icon name="chevron-right" size={16} className="text-ink-3" />
                  </Link>
                ))}
              </nav>

              {!sel ? (
                <div className="min-w-0 flex-1">
                  <EmptyState title="Nobody has been placed on this role yet">
                    The five steps fill in when the TA System places somebody{mayManage ? ", or when you add them with Add to Offer and Joining" : ""}.
                  </EmptyState>
                </div>
              ) : (
              <div className="flex min-w-0 flex-1 flex-col gap-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={sel.pl.candidateName} size="48" tone="brand" />
                  <span className="min-w-0 flex-1">
                    <p className="t-h3 truncate">{sel.pl.candidateName}</p>
                    <p className="t-small text-ink-3">{c.position.title} · {clientName}</p>
                  </span>
                  <StatusChip label={sel.stage ? STAGES[sel.stage - 1] : "Did not join"} tone={sel.stage === 5 ? "ok" : sel.stage ? "warn" : "neutral"} />
                  {sel.pl.state !== "joined" && mayManage && (
                    <details className="group relative">
                      <summary aria-label={"More for " + sel.pl.candidateName} className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full border border-rule hover:bg-sunk [&::-webkit-details-marker]:hidden">
                        <Icon name="more" size={16} />
                      </summary>
                      <CloseOnOutside />
                      <div className="absolute right-0 z-10 mt-1 flex w-44 flex-col rounded-[14px] border border-rule bg-surface p-1 shadow-card">
                        {sel.pl.state === "placed" && <Link scroll={false} className="t-small rounded-[10px] px-3 py-2 hover:bg-sunk" href={open("move-doj", sel.pl.id)}>Move the DOJ</Link>}
                        {sel.pl.state === "placed" && <Link scroll={false} className="t-small rounded-[10px] px-3 py-2 hover:bg-sunk" href={open("offer-declined", sel.pl.id)}>Offer declined</Link>}
                        <Link scroll={false} className="t-small rounded-[10px] px-3 py-2 hover:bg-sunk" href={open("did-not-join", sel.pl.id)}>Did not join</Link>
                      </div>
                    </details>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2 pg-xl:grid-cols-5">
                  {stageCard(
                    1,
                    <>
                      <Row label="Offer date" value={shortDay(sel.pl.createdAt)} />
                      <Row label="Package" value={sel.pl.monthlySalary ? moneyWhole(sel.pl.monthlySalary, sel.pl.currency) : null} />
                      <Row label="Expected joining" value={sel.pl.joinDate ? shortDay(sel.pl.joinDate) : null} />
                      {sel.pl.offerLetterFileRef && (
                        <a href={`/api/files/${sel.pl.offerLetterFileRef}/view`} target="_blank" rel="noreferrer" className={pillSecondary + small + " w-fit"}>
                          <Icon name="file" size={13} /> View Offer
                        </a>
                      )}
                    </>,
                  )}
                  {stageCard(
                    2,
                    <>
                      <Row label="Acceptance Date" value={oj.acceptedAt ? shortDay(oj.acceptedAt) : null} />
                      {mayManage && (
                        <form action={saveAcceptanceDate} className="flex gap-2">
                          <input type="hidden" name="placementId" value={sel.pl.id} />
                          <input type="hidden" name="back" value={here} />
                          <input type="date" name="acceptedAt" required defaultValue={oj.acceptedAt ? new Date(oj.acceptedAt).toISOString().slice(0, 10) : ""} aria-label="Acceptance Date" className={panelInput + " !py-1.5 !text-[13px]"} />
                          <button type="submit" className={pillSecondary + small + " shrink-0"}>Save</button>
                        </form>
                      )}
                      <Row label="Acceptance Confirmation" value={<StatusChip label={accepted ? "Confirmed" : "Waiting"} tone={accepted ? "ok" : "warn"} />} />
                      <Row label="Agreed Package" value={sel.pl.monthlySalary ? moneyWhole(sel.pl.monthlySalary, sel.pl.currency) : null} />
                      <Row label="Confirmed Joining" value={sel.pl.joinDate ? shortDay(sel.pl.joinDate) : null} />
                      {sel.pl.offerLetterFileRef ? (
                        <a href={`/api/files/${sel.pl.offerLetterFileRef}/view`} target="_blank" rel="noreferrer" className={pillSecondary + small + " w-fit"}>
                          <Icon name="file" size={13} /> View Confirmation
                        </a>
                      ) : (
                        <p className="t-small text-ink-3">No signed letter on file yet.</p>
                      )}
                    </>,
                  )}
                  {stageCard(
                    3,
                    <>
                      <Checklist title="Candidate Details" items={CANDIDATE_CHECKS.map(([k, label]) => [k, label, ticked(k)])} tick={mayManage ? { placementId: sel.pl.id, back: here } : undefined} />
                      <Checklist title="Client Details" items={CLIENT_CHECKS.map(([k, label]) => [k, label, ticked(k)])} tick={mayManage ? { placementId: sel.pl.id, back: here } : undefined} />
                      {/* What the invoice needs (kept, 21 Dec): read from the desk, not ticked by hand. */}
                      <Checklist
                        title="For the invoice"
                        items={[
                          ["phone", "Phone number", Boolean(sel.pl.candidatePhone)],
                          ["nationality", "Nationality confirmed", Boolean(sel.pl.nationalityConfirmedAt && sel.pl.nationality)],
                          ["letter", "Signed offer letter back", Boolean(sel.pl.offerLetterFileRef)],
                          ["address", "Invoice address", sel.known],
                          ["package", "Package recorded", Boolean(sel.pl.monthlySalary)],
                          ["joining", "Joining day agreed", Boolean(sel.pl.joinDate)],
                        ]}
                      />
                      {sel.problems.map((p, i) => (
                        <p key={p} className={"t-small " + (i === 0 ? "text-danger" : "text-ink-3")}>{p}</p>
                      ))}
                      <div className="flex flex-wrap gap-2">
                        {!sel.known && sel.pl.state === "placed" && (
                          <Link scroll={false} href={open("record-address", sel.pl.id)} className={pillPrimary + small}>Record the address</Link>
                        )}
                        {message(sel) && <CopyButton text={message(sel)!} label={`Copy the message to ${contactFirst}`} className="rounded-full border border-rule px-3 py-1.5 text-[12px] font-medium text-ink" />}
                        {mayManage && !(sel.pl.nationalityConfirmedAt && sel.pl.nationality) && (
                          <Link scroll={false} href={open("confirm-nationality", sel.pl.id)} className={pillSecondary + small}>Confirm nationality</Link>
                        )}
                      </div>
                      <form action={savePlacementPhone} className="flex gap-2 border-t border-rule pt-2.5">
                        <input type="hidden" name="placementId" value={sel.pl.id} />
                        <input type="hidden" name="back" value={`${path}?view=offer&on=${sel.pl.id}`} />
                        <input name="candidatePhone" defaultValue={sel.pl.candidatePhone ?? ""} aria-label="Candidate phone" placeholder="077 123 4567" className={panelInput + " !py-1.5 !text-[13px]"} />
                        <button type="submit" className={pillSecondary + small + " shrink-0"}>Save</button>
                      </form>
                    </>,
                  )}
                  {stageCard(
                    4,
                    <>
                    <p className="t-small text-ink-3">Automated reminders and candidate confirmation.</p>
                    {sel.pl.joinDate ? (
                      <>
                        {(
                          [
                            ["2 weeks before joining", sel.pl.joinDate - 14 * DAY, "doj.remind.fortnight"],
                            ["1 day before joining", sel.pl.joinDate - DAY, "doj.remind.day"],
                          ] as const
                        ).map(([label, at, kind]) => {
                          const words = reminderWords(db.timers, sel.pl.id, kind);
                          return (
                            <div key={label} className="flex items-start gap-2 rounded-[14px] bg-surface px-3 py-2.5">
                              <Icon name="calendar" size={16} className="mt-0.5 text-ink-3" />
                              <span className="flex flex-col items-start gap-1">
                                <span className="t-body-m">{label}</span>
                                <span className="t-small text-ink-3">{shortDay(at)}</span>
                                <StatusChip label={words} tone={words === "Not scheduled" ? "neutral" : "ok"} />
                              </span>
                            </div>
                          );
                        })}
                        {sel.pl.dojHistory.map((m) => (
                          <p key={m.at} className="t-small text-ink-3">
                            Moved {m.from ? shortDay(m.from) : "unset"} → {shortDay(m.to)}: {m.reason}
                          </p>
                        ))}
                        {mayManage && sel.pl.state === "placed" && (
                          <Link scroll={false} href={open("move-doj", sel.pl.id)} className={pillSecondary + small + " w-fit"}>Move the DOJ</Link>
                        )}
                      </>
                    ) : (
                      <p className="t-small text-ink-3">The reminders are dated from the joining day. Record it first.</p>
                    )}
                    {(oj.followUps ?? []).slice(-3).reverse().map((f) => (
                      <p key={f.at} className="t-small text-ink-2">
                        {shortDay(f.at)} · <strong className="font-medium text-ink">{f.outcome}</strong>{f.notes ? ": " + f.notes : ""}
                      </p>
                    ))}
                    {mayManage && (
                      <form action={recordFollowUp} className="flex flex-col gap-2 border-t border-rule pt-2.5">
                        <input type="hidden" name="placementId" value={sel.pl.id} />
                        <input type="hidden" name="back" value={here} />
                        <label className="t-small text-ink-3" htmlFor={"outcome-" + sel.pl.id}>Follow-up outcome</label>
                        <select id={"outcome-" + sel.pl.id} name="outcome" required defaultValue="" className={panelInput + " !py-1.5 !text-[13px]"}>
                          <option value="" disabled>Select outcome</option>
                          {FOLLOW_UP_OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                        <textarea name="notes" rows={2} maxLength={1000} placeholder="Add notes..." aria-label="Notes" className={panelInput + " !py-1.5 !text-[13px]"} />
                        <button type="submit" className={pillPrimary + small}><Icon name="check" size={13} /> Record follow-up</button>
                      </form>
                    )}
                    </>,
                  )}
                  {stageCard(
                    5,
                    <>
                      <Row label="Actual Joining Date" value={sel.pl.state === "joined" ? shortDay(sel.pl.joinedAt ?? sel.pl.joinDate ?? now) : sel.pl.state === "no_show" ? "Did not turn up" : null} />
                      <Row label="Candidate Confirmation" value={<StatusChip label={oj.candidateConfirmed ? "Confirmed" : "Pending"} tone={oj.candidateConfirmed ? "ok" : "neutral"} />} />
                      <Row label="Client Confirmation" value={<StatusChip label={oj.clientConfirmed ? "Confirmed" : "Pending"} tone={oj.clientConfirmed ? "ok" : "neutral"} />} />
                      <Row label="Joining Remarks" value={oj.remarks || null} />
                      {mayManage && (
                        <Link scroll={false} href={open("joining-edit", sel.pl.id)} className={pillSecondary + small + " w-fit"}>
                          <Icon name="pen" size={13} /> Edit
                        </Link>
                      )}
                      {sel.pl.nationalityConfirmedAt && sel.pl.nationality && (
                        <p className="t-small text-ink-2">
                          Nationality: <strong className="font-medium text-ink">{sel.pl.nationality}</strong> ({isExpat(sel.pl.nationality) ? `Expat · ${feeMonthsFor(sel.pl)} mo` : `Local · ${feeMonthsFor(sel.pl)} mo`})
                        </p>
                      )}
                      {sel.guarantee && <p className="t-small text-brand">Guarantee day {guaranteeDay(sel.guarantee, now, total(sel.guarantee))} of {total(sel.guarantee)}</p>}
                      {sel.pl.state === "placed" && sel.problems.length === 0 && mayManage && (
                        <form action={markJoined}>
                          <input type="hidden" name="placementId" value={sel.pl.id} />
                          <button className={pillPrimary + small}>They joined</button>
                        </form>
                      )}
                      {sel.pl.state === "joined" && (
                        <>
                          <p className="t-small text-ink-3">Testimonial: candidate {sel.pl.testimonial?.candidate ?? "pending"} · client {sel.pl.testimonial?.client ?? "pending"}</p>
                          {mayManage && <Link scroll={false} href={open("testimonial", sel.pl.id)} className={pillSecondary + small + " w-fit"}>Testimonial</Link>}
                          {sel.invoice ? (
                            <Link href={`/invoices/${sel.invoice.id}`} className="t-small text-ink-2 hover:text-brand">Invoice {sel.invoice.number} · {statusWords(sel.invoice, now)}</Link>
                          ) : sel.pl.isReplacementOf ? (
                            <p className="t-small text-ink-3">A replacement: no new invoice</p>
                          ) : (
                            mayManage && (
                              <div className="flex flex-wrap gap-2">
                                <form action={draftInvoiceForPlacement}>
                                  <input type="hidden" name="placementId" value={sel.pl.id} />
                                  <input type="hidden" name="back" value={back} />
                                  <button className={pillSecondary + small}>Draft the invoice</button>
                                </form>
                                {/* 26 Nov (PR 3 review): a client with no billing details never gets an invoice row, so ask from the placement. */}
                                <form action={requestPaymentDetails}>
                                  <input type="hidden" name="placementId" value={sel.pl.id} />
                                  <input type="hidden" name="back" value={back} />
                                  <button className={pillSecondary + small}>Ask the client for payment details</button>
                                </form>
                              </div>
                            )
                          )}
                        </>
                      )}
                    </>,
                  )}
                </div>
              </div>
              )}
            </div>
        </>
      </Card>
    </>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { EmptyState } from "@/app/ui/figma";
import { agreementForLead, desk, meetingsForLead, numberOf, switchedOn, taRosterPeople } from "@/data/desk";
import {
  clientTotals,
  clientsLine,
} from "@/lib/clientsView";
import { enquiryDrop, type EnquiryColumn } from "@/lib/clientsBoard";
import { startingFields } from "@/lib/esa";
import { currentTemplate } from "@/lib/files";
import { teamsFake } from "@/lib/graphCalendar";
import { REFUND_PCT } from "@/lib/guarantee";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref } from "@/lib/sendModal";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { SendAgreementModal } from "../ClientSendModals";
import { ClientsHead, Msg, TILE_TONE, TONE_TEXT } from "../parts";
import BoardDrag, { type Moves } from "../BoardDrag";
import LeadStepDrawer from "./LeadStepDrawer";
import { leadTarget } from "@/lib/leadTarget";
import { CheckEnquiryPanel, DuplicatePanel, IntroCallPanel, SendAgreementPanel } from "./EnquiryPanels";

type SP = { msg?: string; q?: string; panel?: string; send?: string; on?: string; near?: string };

const COLUMNS: { key: EnquiryColumn; label: string; dot: string }[] = [
  { key: "new", label: "New", dot: "bg-warn" },
  { key: "intro", label: "Call", dot: "bg-info" },
  { key: "send", label: "Agreement to send", dot: "bg-brand" },
];

/** C2 · Clients, enquiries (v6 frame 134:2): each enquiry moves right as it is checked, the call is held and the agreement goes. */
export default async function LeadsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  // `near` belongs to one card's check: left out of `sp` so no other card's link carries it along.
  const { near, ...sp } = await searchParams;
  const { msg, q = "", panel, on } = sp;
  const db = await desk();
  const now = Date.now();
  const totals = clientTotals(db, now);
  const search = q.trim().toLowerCase();
  const cards = totals.enquiryCards.filter((c) => !search || [c.company, c.contact?.name, c.contact?.email].some((v) => (v ?? "").toLowerCase().includes(search)));
  const byColumn = (k: EnquiryColumn) => cards.filter((c) => c.column === k);
  const all = totals.enquiryCards;
  const count = (k: EnquiryColumn) => all.filter((c) => c.column === k).length;

  // Closed this month: the enquiries that ended without an agreement, by name.
  const monthAgo = now - 30 * 86_400_000;
  const closed = db.leads.filter((l) => (l.state.startsWith("closed") || l.state === "declined_industry") && l.updatedAt > monthAgo);

  const unbooked = all.filter((c) => c.column === "intro" && !c.meeting);
  const toCheck = all.filter((c) => c.column === "new" && c.flags.length > 0);

  const mayManage = can(me, "client.manage");
  const moves: Moves = Object.fromEntries(
    (mayManage ? cards : []).map((c) => [
      c.id,
      Object.fromEntries(
        COLUMNS.flatMap((col) => {
          const move = enquiryDrop(c.column, col.key, c.flags[0]?.panel ?? null);
          return move ? [[col.key, "panel" in move ? { href: panelHref("/leads", sp, move.panel, c.id) } : { say: move.say }]] : [];
        }),
      ),
    ]),
  );
  const close = closeHref("/leads", sp);
  // An enquiry's own address only redirects to its form, so the board's links go there in one step.
  const direct = (href: string) => {
    const [path, query] = href.split("?");
    const id = /^\/leads\/([^/]+)$/.exec(path)?.[1];
    return id ? leadTarget(db, id, Object.fromEntries(new URLSearchParams(query))) : href;
  };
  const lead = panel && on ? (db.leads.find((l) => l.id === on) ?? null) : null;
  const card = lead ? (all.find((c) => c.id === lead.id) ?? null) : null;
  const esa = lead ? agreementForLead(db, lead.id) : null;
  const startFields = lead
    ? startingFields(
        {
          guaranteeDays: numberOf(db, "guarantee.days", 90),
          paymentDays: numberOf(db, "invoice.dueDays", 30),
          replacementWorkingDays: numberOf(db, "replacement.workingDays", 60),
          refundPct: numberOf(db, "refund.pct", REFUND_PCT),
        },
        lead,
      )
    : {};
  const ta = panel === "intro-call" ? await taRosterPeople(db) : null;

  return (
    <div data-popup-page className="flex flex-col gap-[24px]">
      <ClientsHead tab="enquiries" line={clientsLine(totals)} counts={totals} q={q} mayAdd={can(me, "client.manage")} />
      <section className="flex flex-wrap items-center gap-[14px] rounded-[16px] bg-violet-soft px-[20px] py-[14px] text-ink">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-surface text-violet shadow-xs">
          <Icon name="sparkle" size={16} />
        </span>
        <div className="min-w-[200px] flex-1">
          <h2 className="t-micro text-violet">Where it stands</h2>
          <p className="t-small text-ink">{all.length} active enquiries · {toCheck.length} waiting for checks · {unbooked.length} calls to schedule · {count("send")} agreements ready to send</p>
        </div>
        {COLUMNS.map(col => {
          const pillCls =
            col.key === "new"
              ? "bg-info-soft text-info"
              : col.key === "intro"
                ? "bg-warn-soft text-warn"
                : "bg-bg-brand text-success";
          return (
            <span key={col.key} className={"rounded-full px-3 py-1 text-[12px] font-medium " + pillCls}>
              {count(col.key)} {col.label}
            </span>
          );
        })}
      </section>
      <Msg msg={msg} />
      <div>
        <section data-popup-board>
          {all.length === 0 ? (
            <EmptyState icon="inbox" title="No open enquiries">
              An enquiry appears here when the website form, a call or the Add button brings one in.
            </EmptyState>
          ) : (
            <BoardDrag moves={moves} className="flex snap-x gap-[18px] overflow-x-auto pb-2">
              {COLUMNS.map((col) => {
                const colTint =
                  col.key === "new"
                    ? "bg-info-soft/50"
                    : col.key === "intro"
                      ? "bg-warn-soft/55"
                      : "bg-bg-brand/50";
                const dotCls =
                  col.key === "new"
                    ? "bg-info"
                    : col.key === "intro"
                      ? "bg-warn"
                      : "bg-success";
                return (
                <div key={col.key} data-column={col.key} className={"flex w-[calc((100%-36px)/3)] min-w-[280px] shrink-0 snap-start flex-col gap-3 self-start rounded-[20px] p-[16px] " + colTint}>
                  <div className="flex items-center gap-2 px-1 pb-0.5">
                    <span aria-hidden="true" className={"size-2 rounded-full " + dotCls} />
                    <h3 className="text-[13.5px] font-medium flex-1 text-ink">{col.label}</h3>
                    <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2 shadow-xs">{byColumn(col.key).length}</span>
                  </div>
                  {/* The cards scroll under a heading that stays put. */}
                  <div className="flex max-h-[64vh] min-h-[80px] flex-col gap-3 overflow-y-auto pr-0.5">
                  {byColumn(col.key).map((c) => {
                    const action =
                      col.key === "intro"
                        ? c.meeting
                          ? { name: "intro-call", label: "Held", icon: "check" as const, cls: "bg-info-soft text-info hover:brightness-95" }
                          : { name: "intro-call", label: "Book intro call", icon: "calendar" as const, cls: "bg-warn-soft text-warn hover:brightness-95" }
                        : col.key === "send"
                          ? { name: "send-agreement", label: "Send ESA", icon: "mail" as const, cls: "bg-brand text-white hover:bg-brand-strong" }
                          : { name: "check-enquiry", label: "Check enquiry", icon: "check" as const, cls: "bg-info-soft text-info hover:brightness-95" };
                    const statePill =
                      c.state.tone === "danger"
                        ? "bg-danger-soft text-danger"
                        : c.state.tone === "warn"
                          ? "bg-warn-soft text-warn"
                          : c.state.tone === "brand"
                            ? "bg-bg-brand text-success"
                            : "bg-info-soft text-info";
                    return (
                      <article key={c.id} data-card={c.id} draggable={mayManage} className={"flex shrink-0 flex-col gap-2.5 rounded-[16px] bg-white p-4 shadow-[0_2px_8px_rgb(15_23_42/0.05)] dark:bg-surface" + (mayManage ? " cursor-grab active:cursor-grabbing" : "")}>
                        <div className="flex flex-col gap-0.5">
                          <Link href={direct(c.href)} className="text-[14px] font-medium leading-[21px] text-ink hover:text-brand hover:underline">
                            {c.company}
                          </Link>
                          <span className="truncate text-[12px] leading-[18px] text-ink-2">{c.line}</span>
                        </div>
                        <span className={"w-fit rounded-full px-2.5 py-0.5 text-[11.5px] font-medium " + statePill}>{c.state.text}</span>
                        {c.flags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {c.flags.map((f) => (
                              <Link key={f.panel} href={panelHref("/leads", sp, f.panel, c.id)} scroll={false} className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-medium text-warn hover:brightness-95">
                                {f.text}
                              </Link>
                            ))}
                          </div>
                        )}
                        <div className="mt-0.5 flex items-center justify-between gap-2 pt-1">
                          <Link href={panelHref("/leads", sp, action.name, c.id)} scroll={false} className={"inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors " + action.cls}>
                            {action.label}
                          </Link>
                          <Link href={direct(c.href)} className="text-[12px] font-medium text-ink-2 hover:text-brand hover:underline">
                            Open ›
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                  </div>
                </div>
                );
              })}
            </BoardDrag>
          )}
          <p className="t-small text-ink-3">{closed.length ? "Closed this month: " + closed.map((l) => l.company).join(", ") + "." : "Nothing has closed this month."}</p>
        </section>
      </div>
      {lead && panel === "check-enquiry" && card && <CheckEnquiryPanel lead={lead} card={card} close={close} mayManage={mayManage} near={near} />}
      {lead && panel === "duplicate-check" && <DuplicatePanel lead={lead} card={card} close={close} mayManage={mayManage} />}
      {lead && panel === "intro-call" && (
        <IntroCallPanel
          lead={lead}
          meetings={meetingsForLead(db, lead.id)}
          invites={db.messages.filter((m) => m.subjectType === "meeting")}
          esa={esa}
          close={close}
          mayManage={mayManage}
          members={db.members}
          taPeople={ta && ta.ok ? ta.data.filter((p) => p.isActive) : []}
          teamsOn={teamsFake() || switchedOn(db, "switch.teamsEnabled")}
          startFields={startFields}
          meId={me.id}
        />
      )}
      {lead && panel === "send-agreement" && (
        <SendAgreementPanel lead={lead} esa={esa} db={db} close={close} mayManage={mayManage} startFields={startFields} esaTemplate={!!currentTemplate(db.files, "esa_draft")} />
      )}
      {on && (panel === "lead-agreement" || panel === "lead-requirement" || panel === "lead-opening" || panel === "lead-record" || panel === "esa-view") && (
        <LeadStepDrawer id={on} panel={panel} sp={sp} close={close} />
      )}
      {sp.send === "send-agreement" && on && (
        <SendAgreementModal db={db} leadId={on} me={me} closeHref={closeSendHref("/leads", sp)} />
      )}
    </div>
  );
}

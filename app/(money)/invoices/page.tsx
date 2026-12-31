import Link from "next/link";
import { redirect } from "next/navigation";
import Icon from "@/app/Icon";
import { draftInvoiceForPlacement } from "@/app/actions";
import {
  clientIn,
  desk,
  invoicesNewestFirst,
  numberOf,
  placementIn,
  positionIn,
  runClocks,
  unreportedToAsk,
} from "@/data/desk";
import { Card, PageTitle, pillGhost, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import { boardSummary, columnOf, columnsForFilter, matchesFilter, type Column, type InvoiceFilter } from "@/lib/accountsBoard";
import { WARN_DAY } from "@/lib/guarantee";
import { guaranteeColumn, guaranteeDay } from "@/lib/offerBoard";
import { closeHref, panelHref } from "@/lib/panel";
import LeaverPanel from "@/app/ui/LeaverPanel";
import { closeSendHref, sendHref } from "@/lib/sendModal";
import { WRITE_OFF_DAYS, balanceOf, feeMonthsFor, invoiceBlockers, isExpat, money, moneyWhole } from "@/lib/money";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { AccountsSendModal } from "./AccountsSendModals";
import InvoicePanel from "./InvoicePanel";
import WriteOffPanel from "./WriteOffPanel";

export const dynamic = "force-dynamic";

const PATH = "/invoices";
const SHOWN = 2;

/** "17 Nov" and "Thu 3 Dec", in Colombo. */
const COLOMBO = 5.5 * 3_600_000;
const short = (at: number) => new Date(at + COLOMBO).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longDay = (at: number) => new Date(at + COLOMBO).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

const COLUMNS: { key: Column; title: string; dot: string; colBg: string; badge: string }[] = [
  { key: "to_send", title: "To be sent", dot: "bg-warn", colBg: "bg-warn-soft/50", badge: "bg-warn-soft text-warn" },
  { key: "sent", title: "Sent", dot: "bg-info", colBg: "bg-info-soft/50", badge: "bg-info-soft text-info" },
  { key: "late", title: "Late payment", dot: "bg-danger", colBg: "bg-danger-soft/45", badge: "bg-danger-soft text-danger" },
  { key: "paid", title: "Paid", dot: "bg-brand", colBg: "bg-brand-soft/50", badge: "bg-brand-soft text-brand" },
];

const SHOW_FILTERS: { key: InvoiceFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unpaid", label: "Unpaid" },
  { key: "late", label: "Late payment" },
  { key: "paid", label: "Paid" },
];

const smallBtn = "inline-flex cursor-pointer items-center rounded-full bg-sunk px-3.5 py-[7px] t-label text-ink-2 hover:bg-rule/60 hover:text-ink";
const smallInk = "inline-flex cursor-pointer items-center rounded-full bg-brand px-3.5 py-[7px] t-label text-white hover:bg-brand/90";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; panel?: string; send?: string; on?: string; more?: string; show?: string; view?: string }>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  if (!can(me, "money.manage")) redirect("/?msg=" + encodeURIComponent("Accounts is restricted to accounts, ops lead and directors."));

  const sp = await searchParams;
  const view = sp.view === "tracker" ? "tracker" : "invoices";
  const show: InvoiceFilter =
    sp.show === "paid" || sp.show === "unpaid" || sp.show === "late" ? sp.show : "all";
  const canMoney = can(me, "money.manage");

  await runClocks();
  const db = await desk();
  const now = Date.now();
  const all = invoicesNewestFirst(db);
  const sum = boardSummary(all, now);
  const month = new Date(now + COLOMBO).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

  const placed = (id: string | null) => (id ? placementIn(db, id) : null);
  const byColumn = new Map<Column, typeof all>();
  for (const inv of all) {
    if (!matchesFilter(inv, show, now)) continue;
    const col: Column | null = show === "paid" && inv.state === "paid" ? "paid" : columnOf(inv, now);
    if (col) byColumn.set(col, [...(byColumn.get(col) ?? []), inv]);
  }
  const visibleColumns = COLUMNS.filter((c) => columnsForFilter(show).includes(c.key));
  // Oldest late first: that is the one to chase.
  byColumn.get("late")?.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));

  // Joined, and nobody has made the invoice (a replacement under the guarantee is not invoiced again).
  const joinedNoInvoice = db.placements.filter((p) => p.state === "joined" && !p.invoiceId && !p.isReplacementOf);
  const unreported = unreportedToAsk(db);

  const invoiceCount = all.filter((i) => i.kind !== "credit_note").length;


  const numbers: { label: string; value: number; tone: string; tint: string; icon: Parameters<typeof Icon>[0]["name"]; caption: string }[] = [
    { label: "To be sent", value: sum.toSend, tone: "text-warn", tint: "bg-warn-soft", icon: "file", caption: "drafted, need you" },
    { label: "Sent", value: sum.sent, tone: "text-info", tint: "bg-info-soft", icon: "send", caption: "waiting for payment" },
    { label: "Due this week", value: sum.dueThisWeek, tone: "text-warn", tint: "bg-warn-soft", icon: "calendar", caption: `by ${longDay(now + 7 * 86_400_000)}` },
    { label: "Late payment", value: sum.late, tone: "text-danger", tint: "bg-danger-soft", icon: "alert", caption: sum.late ? `oldest ${sum.oldestLateDays} day${sum.oldestLateDays === 1 ? "" : "s"}` : "none late" },
    { label: "Paid this month", value: sum.paidCount, tone: "text-brand", tint: "bg-bg-brand", icon: "check", caption: moneyWhole(sum.paidSum, "LKR") },
  ];

  const leaver = view === "tracker" && sp.panel === "record-leaver" ? db.guarantees.find((g) => g.id === sp.on) : undefined;
  const open = sp.panel === "invoice" || sp.panel === "write-off" ? all.find((i) => i.id === sp.on) : null;
  const close = closeHref(PATH, sp);

  return (
    <div className="flex flex-col gap-[24px]">
      <PageTitle
        title={view === "tracker" ? "Post-Placement Follow-up Tracker" : "Accounts & Invoices"}
        sub={
          view === "tracker"
            ? `${db.placements.length} placement${db.placements.length === 1 ? "" : "s"} · ${db.guarantees.length} guarantee${db.guarantees.length === 1 ? "" : "s"} · ${longDay(now)}`
            : `${invoiceCount} invoice${invoiceCount === 1 ? "" : "s"} · ${longDay(now)}`
        }
        active={view}
        tabs={[
          { key: "invoices", label: "Invoices", count: invoiceCount, href: "/invoices" },
          { key: "tracker", label: "Guarantee Tracker", count: db.guarantees.length, href: "/invoices?view=tracker" },
        ]}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {canMoney && (
              <Link href="/invoices/payment" className={pillSecondary}>
                Payments and refunds
              </Link>
            )}
            <a href="/api/exports/invoices.csv" className={pillGhost}>Invoices CSV</a>
            <a href="/api/exports/payments.csv" className={pillGhost}>Payments CSV</a>
          </div>
        }
      />

      {sp.msg && !open && <p role="status" className="t-body rounded-[18px] bg-brand-tint px-4 py-3">{sp.msg}</p>}

      {leaver && (
        <LeaverPanel
          g={leaver}
          clientName={(leaver.clientId ? clientIn(db, leaver.clientId)?.name : null) ?? "the client"}
          positionTitle={positionIn(db, placementIn(db, leaver.placementId)?.positionId ?? "")?.title ?? ""}
          contact={leaver.clientId ? clientIn(db, leaver.clientId)?.contacts?.[0] : undefined}
          closeHref={`${PATH}?view=tracker`}
          back={`${PATH}?view=tracker`}
          mayManage={can(me, "client.manage")}
        />
      )}

      {view === "tracker" ? (
        <Card
          title="Follow-up and guarantee"
          sub="Every placement: joining checks at 14 days and 1 day, the guarantee countdown, and the fee invoice."
        >
          {db.placements.length === 0 ? (
            <p className="t-small text-ink-3">No placements recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule t-micro text-ink-3">
                    <th className="py-2.5 pr-4">Candidate</th>
                    <th className="py-2.5 pr-4">Client &amp; Role</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Join Date</th>
                    <th className="py-2.5 pr-4">Guarantee</th>
                    <th className="py-2.5 pr-4">Day {WARN_DAY} call</th>
                    <th className="py-2.5 pr-4">Expires</th>
                    <th className="py-2.5 pr-4">Invoice</th>
                    <th className="py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule t-small">
                  {[...db.placements].sort((a, b) => (b.joinDate ?? b.createdAt) - (a.joinDate ?? a.createdAt)).map((pl) => {
                    const cl = pl.clientId ? clientIn(db, pl.clientId) : null;
                    const g = db.guarantees.find((x) => x.placementId === pl.id) ?? null;
                    const inv = db.invoices.find((x) => x.placementId === pl.id) ?? null;
                    const col = g ? guaranteeColumn(g, now) : null;
                    const total = g ? Math.max(1, Math.round((g.endsAt - g.startsAt) / 86_400_000)) : 0;
                    return (
                      <tr key={pl.id}>
                        <td className="py-3 pr-4 t-body-m text-ink">
                          {pl.candidateName}
                          {pl.isReplacementOf && <span className="ml-1.5 rounded-full bg-sunk px-2 py-0.5 text-[11px] text-ink-3">Replacement</span>}
                        </td>
                        <td className="py-3 pr-4 text-ink-2">
                          {cl?.name ?? "Client"} · {(pl.positionId ? positionIn(db, pl.positionId)?.title : null) ?? pl.openingTaId}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] font-medium text-ink">{pl.state}</span>
                        </td>
                        <td className="py-3 pr-4 text-ink">
                          {pl.joinDate ? short(pl.joinDate) : "TBC"}
                        </td>
                        <td className="py-3 pr-4 text-ink-2">
                          {!g ? "—" : col === "leaver" ? "Leaver: replacing" : col === "ended" ? "Ended" : `Day ${guaranteeDay(g, now, total)} of ${total}`}
                        </td>
                        <td className="py-3 pr-4 text-ink-2">{g ? short(g.startsAt + WARN_DAY * 86_400_000) : "—"}</td>
                        <td className="py-3 pr-4 text-ink-2">{g ? short(g.endsAt) : "—"}</td>
                        <td className="py-3">
                          {inv ? (
                            <Link href={`/invoices?panel=invoice&on=${inv.id}`} className="text-brand hover:underline">
                              {inv.state} · {moneyWhole(inv.amount, inv.currency)}
                            </Link>
                          ) : pl.isReplacementOf ? (
                            <span className="text-ink-3">Free replacement</span>
                          ) : (
                            <span className="text-warn">Not drafted</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {g && (col === "in" || col === "call") && can(me, "client.manage") && (
                            <Link scroll={false} href={`${PATH}?view=tracker&panel=record-leaver&on=${g.id}`} className={smallBtn}>
                              Record a leaver
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
      <>

      {/* Matches the My Work overview metric dock. */}
      <section className="grid grid-cols-2 divide-y divide-card-line rounded-[20px] border border-card-line bg-surface shadow-card sm:grid-cols-3 sm:divide-x pg-xl:grid-cols-5 pg-xl:divide-y-0">
        {numbers.map((n) => (
          <div key={n.label} className="flex flex-col gap-[6px] px-[18px] py-[18px] transition-colors first:rounded-tl-[20px] last:rounded-br-[20px] hover:bg-sunk/60">
            <span className="flex items-center gap-3">
              <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] " + n.tint}>
                <Icon name={n.icon} size={16} className={n.tone} />
              </span>
              <span className={"text-[30px] font-light leading-[34px] tabular-nums " + n.tone}>{String(n.value).padStart(2, "0")}</span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-medium leading-[18px] text-ink">{n.label}</span>
              <span className="text-[11px] font-normal leading-[15px] text-ink-2">{n.caption}</span>
            </span>
          </div>
        ))}
      </section>

      <div className="min-w-0">
        <Card title="Invoices" sub="Grouped by where each one stands. Each card has one button.">
          {(joinedNoInvoice.length > 0 || unreported.length > 0) &&
            <div className="flex flex-col gap-2">
              {joinedNoInvoice.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-[18px] rounded-[18px] bg-sunk px-5 py-4">
                  <span className="flex w-[150px] items-center gap-2 t-label text-warn"><span className="size-2 rounded-[4px] bg-warn" />Needs you</span>
                  <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
                    <p className="t-body-m">Joined, no invoice</p>
                    <p className="t-small text-ink-2">
                      {p.candidateName} joined {(p.clientId ? clientIn(db, p.clientId)?.name : null) ?? "the client"}
                      {p.joinedAt ? " on " + short(p.joinedAt) : ""}. No invoice has been made.
                    </p>
                  </div>
                  {(canMoney || can(me, "client.manage")) && (
                    <form action={draftInvoiceForPlacement}>
                      <input type="hidden" name="placementId" value={p.id} />
                      <SubmitButton id={"make-" + p.id} className={smallBtn}>Make the invoice</SubmitButton>
                    </form>
                  )}
                </div>
              ))}
              {unreported.map((t) => {
                const set = db.clientSets.find((s) => s.id === t.subjectId);
                const client = set?.clientId ? clientIn(db, set.clientId) : null;
                return (
                  <div key={t.id} className="flex flex-wrap items-center gap-[18px] rounded-[18px] bg-sunk px-5 py-4">
                    <span className="flex w-[150px] items-center gap-2 t-label text-warn"><span className="size-2 rounded-[4px] bg-warn" />Needs you</span>
                    <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
                      <p className="t-body-m">Possible unreported hire</p>
                      <p className="t-small text-ink-2">{client?.name ?? "A client"} · {set?.role ?? "a role"}. The 3-month check flagged it.</p>
                    </div>
                    <Link href={`/invoices/unreported?setId=${encodeURIComponent(t.subjectId)}`} className={smallBtn}>Review</Link>
                  </div>
                );
              })}
            </div>}

          <div className="flex flex-wrap items-center gap-2">
            {SHOW_FILTERS.map((f) => {
              const active = show === f.key;
              const href = f.key === "all" ? PATH : `${PATH}?show=${f.key}`;
              return (
                <Link
                  key={f.key}
                  href={href}
                  className={active ? smallInk : smallBtn}
                >
                  {f.label}
                </Link>
              );
            })}
          </div>

          <div className={"grid grid-cols-1 gap-3 " + (visibleColumns.length === 1 ? "" : visibleColumns.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2 pg-xl:grid-cols-4")}>
            {visibleColumns.map((col) => {
              const rows = byColumn.get(col.key) ?? [];
              const expanded = show !== "all" || (sp.more ?? "").split(",").includes(col.key);
              const shown = expanded ? rows : rows.slice(0, SHOWN);
              return (
                <div key={col.key} className={"flex min-w-0 flex-col gap-2.5 rounded-[20px] px-3 py-3.5 " + col.colBg}>
                  <div className="flex items-center gap-2 px-1 pb-0.5">
                    <span className={"size-2 rounded-[4px] " + col.dot} />
                    <h3 className="t-body-m flex-1 text-ink">{col.title}</h3>
                    <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + col.badge}>{rows.length}</span>
                  </div>
                  {rows.length === 0 && <p className="t-small px-1 text-ink-3">Nothing here.</p>}
                  {shown.map((inv) => {
                    const client = inv.clientId ? clientIn(db, inv.clientId) : null;
                    const pl = placed(inv.placementId);
                    const who = pl?.candidateName ?? inv.about ?? "";
                    const role = pl?.positionId ? positionIn(db, pl.positionId)?.title : null;
                    const late = inv.dueAt ? Math.floor((now - inv.dueAt) / 86_400_000) : 0;
                    const blockers = inv.kind === "fee" && col.key === "to_send" ? invoiceBlockers(pl) : [];
                    return (
                      <article key={inv.id} className="flex flex-col gap-1.5 rounded-[16px] bg-surface p-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
                        <Link href={panelHref(PATH, sp, "invoice", inv.id)} scroll={false} className="t-body-m hover:underline">
                          {client?.name ?? "Client"}
                        </Link>
                        <p className="t-small break-words text-ink-3">{inv.number}{who ? " · " + who : ""}{role && !who ? " · " + role : ""}</p>
                        {pl && (
                          <p className={"t-small " + (pl.nationalityConfirmedAt && pl.nationality ? (isExpat(pl.nationality) ? "font-medium text-warn" : "text-ink-2") : "text-warn")}>
                            {pl.nationalityConfirmedAt && pl.nationality
                              ? `${pl.nationality} · ${isExpat(pl.nationality) ? `Expat (${feeMonthsFor(pl)} mo)` : `Local (${feeMonthsFor(pl)} mo)`}`
                              : `Nationality not confirmed${pl.nationalityFromCv ? ` (CV: ${pl.nationalityFromCv})` : ""}`}
                          </p>
                        )}
                        <p className="text-[16px] font-medium leading-6">{money(balanceOf(inv) > 0 && col.key !== "to_send" ? balanceOf(inv) : inv.amount, inv.currency)}</p>
                        {col.key === "to_send" && <p className="t-small text-ink-3">{pl?.joinedAt ? "Joined " + short(pl.joinedAt) : "Draft, not sent"}</p>}
                        {blockers.length > 0 && (
                          <p className="t-small text-warn">Waiting: {blockers.join(", ")}</p>
                        )}
                        {col.key === "sent" && (
                          <p className="t-small text-info">
                            {inv.disputed ? "Disputed · " : ""}
                            {inv.sentAt ? "Sent " + short(inv.sentAt) : "Sent"}
                            {inv.dueAt ? " · due " + longDay(inv.dueAt) : ""}
                            {(inv.remindersSent ?? 0) > 0 ? ` · ${inv.remindersSent}/3 reminders drafted` : ""}
                          </p>
                        )}
                        {col.key === "late" && <p className="t-small text-danger">Late payment · {late} day{late === 1 ? "" : "s"}</p>}
                        {col.key === "paid" && <p className="t-small text-brand">Paid {inv.paidAt ? short(inv.paidAt) : ""}</p>}
                        {canMoney && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {col.key === "to_send" && (
                              <>
                                <Link href={sendHref(PATH, sp, "invoice", inv.id)} scroll={false} className={smallInk}>Preview and send</Link>
                                <Link href={panelHref(PATH, sp, "invoice", inv.id)} scroll={false} className={smallBtn}>Details</Link>
                              </>
                            )}
                            {col.key === "sent" && (
                              <Link href={panelHref(PATH, sp, "invoice", inv.id)} scroll={false} className={smallBtn}>Record a payment</Link>
                            )}
                            {col.key === "late" && (
                              <>
                                <Link href={panelHref(PATH, sp, "invoice", inv.id)} scroll={false} className={smallBtn}>Copy a reminder</Link>
                                <Link href={panelHref(PATH, sp, "write-off", inv.id)} scroll={false} className={smallBtn}>Write off</Link>
                              </>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                  {rows.length > SHOWN && !expanded && (
                    <Link
                      href={{ pathname: PATH, query: { ...sp, more: [...(sp.more ? sp.more.split(",") : []), col.key].join(",") } }}
                      scroll={false}
                      className="t-small px-1 text-ink-3 hover:text-ink"
                    >
                      {rows.length - SHOWN} more
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

      </div>
      </>
      )}

      {open && sp.panel === "invoice" && (
        <InvoicePanel db={db} inv={open} now={now} canMoney={canMoney} closeHref={close} msg={sp.msg} latePct={numberOf(db, "invoice.latePctPerMonth", 5)} />
      )}
      {open && sp.panel === "write-off" && (
        <WriteOffPanel db={db} inv={open} now={now} me={me} closeHref={close} msg={sp.msg} writeOffDays={numberOf(db, "invoice.writeOffDays", WRITE_OFF_DAYS)} />
      )}
      {sp.send && (
        <AccountsSendModal send={sp.send} on={sp.on} db={db} me={me} closeHref={closeSendHref(PATH, sp)} />
      )}
    </div>
  );
}

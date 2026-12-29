import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { EmptyState, pillSecondary } from "@/app/ui/figma";
import { desk } from "@/data/desk";
import { agreementDrop, type AgreementColumn } from "@/lib/clientsBoard";
import { type AgreementCard, AGREEMENT_FILTERS, agreementCards, clientTotals, clientsLine, columnShown, dayWords } from "@/lib/clientsView";
import { closeHref, panelHref } from "@/lib/panel";
import LeadStepDrawer from "../../leads/LeadStepDrawer";
import { closeSendHref, sendHref } from "@/lib/sendModal";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import BoardDrag, { type Moves } from "../../BoardDrag";
import { ChaseAgreementSendModal, SendAgreementModal } from "../../ClientSendModals";
import CopyButton from "../../CopyButton";
import { ClientsHead, Msg, TILE_TONE, TONE_TEXT } from "../../parts";
import { AgreementDeclinedPanel, ChaseAgreementPanel } from "./AgreementPanels";

type SP = { f?: string; msg?: string; q?: string; panel?: string; send?: string; on?: string };

const COLUMNS: { key: AgreementColumn; label: string; dot: string }[] = [
  { key: "send", label: "To send", dot: "bg-warn" },
  { key: "chasing", label: "Sent · following up", dot: "bg-warn" },
  { key: "changes", label: "Changes wanted", dot: "bg-warn" },
  { key: "signed", label: "Signed · waits for the Director", dot: "bg-info" },
  { key: "done", label: "Done this month", dot: "bg-brand" },
];

/** C3 · Clients, agreements (v6 frame 136:2): each agreement moves right - send it, chase it, record the answer, countersign. */
export default async function AgreementsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  const { msg, q = "", f = "", panel, on } = sp;
  const db = await desk();
  const now = Date.now();
  const totals = clientTotals(db, now);
  const search = q.trim().toLowerCase();
  const all = agreementCards(db, now);
  const cards = all.filter((c) => !search || c.find.includes(search));
  const inColumn = (k: AgreementColumn, list: AgreementCard[] = cards) => list.filter((c) => c.column === k);
  const chasing = inColumn("chasing", all);
  const changes = inColumn("changes", all);
  const signed = inColumn("signed", all);

  // A client's agreement is on their page, an enquiry with no client record keeps it on the enquiry. Either opens
  // over this board as a popup (30 Nov): both addresses are intercepted by the `@modal` slot.
  const agreementHref = (leadId: string) => {
    const client = db.clients.find((c) => c.leadId === leadId);
    return client ? "/clients/agreements/client/" + client.id : "/clients/agreements?panel=lead-agreement&on=" + leadId;
  };

  const mayManage = can(me, "client.manage");
  const close = closeHref("/clients/agreements", sp);
  const moves: Moves = Object.fromEntries(
    (mayManage ? cards : []).map((c) => {
      const hrefs = { send: sendHref("/clients/agreements", sp, "send-agreement", c.leadId), chase: panelHref("/clients/agreements", sp, "chase-agreement", c.id), agreement: agreementHref(c.leadId) };
      return [
        c.id,
        Object.fromEntries(
          COLUMNS.flatMap((col) => {
            const move = agreementDrop(c.column, col.key);
            return move ? [[col.key, "form" in move ? { href: hrefs[move.form] } : { say: move.say }]] : [];
          }),
        ),
      ];
    }),
  );
  const esa = panel && on ? (db.agreements.find((a) => a.id === on) ?? null) : null;
  const card = esa ? (all.find((c) => c.id === esa.id) ?? null) : null;
  const open = all.filter((c) => c.column === "chasing" || c.column === "changes" || c.column === "send").map((c) => ({ id: c.id, company: c.company }));

  return (
    <div data-popup-page className="flex flex-col gap-[24px]">
      <ClientsHead
        tab="agreements"
        line={clientsLine(totals)}
        counts={totals}
        q={q}
        mayAdd={can(me, "client.manage")}
        extra={
          <Link href={panelHref("/clients/agreements", sp, "agreement-declined")} scroll={false} className={pillSecondary + " !px-3.5 !py-2 !text-[12px]"}>
            Agreement declined or expired
          </Link>
        }
      />
      {/* Exact 1:1 Figma 14 · Clients — Agreements 4-stat metric dock (14:5007) */}
      <section className="grid grid-cols-2 divide-x divide-rule rounded-[20px] bg-surface py-5 shadow-[0_2px_10px_rgb(15_23_42/0.05)] md:grid-cols-4">
        {(
          [
            ["Countersigned", "Active client ESAs", inColumn("done", all).length, "text-success"],
            ["Sent · Awaiting reply", "Follow-up 1 after 3 days", chasing.length, "text-info"],
            ["In legal revision", "Changes requested", changes.length, "text-warn"],
            ["Awaiting countersignature", "Director sign-off pending", signed.length, "text-violet"],
          ] as const
        ).map(([label, sub, value, numCls]) => (
          <div key={label} className="flex flex-col gap-1 px-6">
            <span className={"text-[34px] font-light leading-[42px] tabular-nums " + numCls}>{String(value).padStart(2, "0")}</span>
            <span className="text-[13.5px] font-medium leading-[20px] text-ink">{label}</span>
            <span className="text-[11.5px] leading-[17px] text-ink-3">{sub}</span>
          </div>
        ))}
      </section>
      <Msg msg={msg} />
      <div className="flex items-start gap-[22px] max-pg-xl:flex-col">
        <section data-popup-board className="flex min-w-0 flex-1 flex-col gap-[18px] rounded-[28px] bg-surface px-7 py-[26px] shadow-card max-pg-xl:w-full">
          <nav aria-label="Agreement status" className="flex flex-wrap gap-2">
            {AGREEMENT_FILTERS.map((x) => (
              <Link
                key={x.key}
                href={x.key === "all" ? "/clients/agreements" + (q ? "?q=" + encodeURIComponent(q) : "") : "/clients/agreements?f=" + x.key + (q ? "&q=" + encodeURIComponent(q) : "")}
                aria-current={(f || "all") === x.key ? "true" : undefined}
                className={"rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors " + ((f || "all") === x.key ? "bg-brand text-white" : "bg-sunk text-ink-2 hover:bg-shell hover:text-ink")}
              >
                {x.label}
              </Link>
            ))}
          </nav>
          {all.length === 0 ? (
            <EmptyState icon="file" title="No agreement yet">
              One appears here when an intro call is held and its agreement is drafted.
            </EmptyState>
          ) : (
            <BoardDrag moves={moves} className="flex flex-col divide-y divide-rule">
              <div className="t-micro hidden grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1.5fr] gap-3 py-3 text-ink-3 pg-xl:grid">
                <span>Client</span><span>Fee structure</span><span>Guarantee</span><span>Status</span><span>Last updated</span><span>Action</span>
              </div>
              {COLUMNS.filter((col) => columnShown(col.key, f)).map((col) => {
                const list = inColumn(col.key);
                return (
                  <div key={col.key} data-column={col.key} className="divide-y divide-rule">
                    <h3 className="t-small flex items-center gap-2 py-2 text-ink-3 pg-xl:sr-only">
                      <span className={"size-2 rounded-full " + col.dot} />{col.label} ({list.length})
                    </h3>
                    {!list.length && mayManage && <p className="sr-only">Drop here · {col.label}</p>}
                    {list.map((c) => {
                      const openHref = agreementHref(c.leadId);
                      const pill = "inline-flex items-center gap-1.5 rounded-full bg-sunk px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:bg-shell";
                      const rowEsa = db.agreements.find((a) => a.id === c.id);
                      const docFile = rowEsa
                        ? (rowEsa.countersignedFileId ? db.files.find((f) => f.id === rowEsa.countersignedFileId) : null) ??
                          (rowEsa.signedFileId ? db.files.find((f) => f.id === rowEsa.signedFileId) : null) ??
                          (rowEsa.draftFileId ? db.files.find((f) => f.id === rowEsa.draftFileId) : null) ??
                          db.files.filter((f) => f.subjectType === "esa" && f.subjectId === rowEsa.id).at(-1) ??
                          null
                        : null;
                      return (
                        <article key={c.id} data-card={c.id} draggable={mayManage} className={"grid items-center gap-3 py-[14px] text-[12.5px] pg-xl:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1.5fr]" + (mayManage ? " cursor-grab active:cursor-grabbing" : "")}>
                          <div className="flex min-w-0 flex-col">
                            <Link href={col.key === "chasing" ? panelHref("/clients/agreements", sp, "chase-agreement", c.id) : openHref} scroll={false} className="truncate text-[13.5px] font-medium text-ink hover:text-brand hover:underline">
                              {c.company}
                            </Link>
                          </div>
                          <span><span className="pg-xl:hidden">Fee · </span>{rowEsa?.fields.feeMonths ? rowEsa.fields.feeMonths + " months" : "—"}</span>
                          <span><span className="pg-xl:hidden">Guarantee · </span>{rowEsa?.fields.guaranteeDays ? rowEsa.fields.guaranteeDays + " days" : "—"}</span>
                          <div className="flex flex-col gap-1">
                          {col.key === "chasing" && c.due ? (
                            <span className={"w-fit rounded-full px-2.5 py-1 text-[11.5px] font-medium " + (c.due.tone === "info" ? "bg-info-soft text-info" : "bg-danger-soft text-danger")}>
                              Next follow-up · {dayWords(c.due.at)}
                            </span>
                          ) : (
                            <span className={"w-fit rounded-full px-2.5 py-1 text-[11.5px] font-medium " + (col.key === "done" ? "bg-bg-brand text-success" : col.key === "signed" ? "bg-violet-soft text-violet" : col.key === "changes" ? "bg-warn-soft text-warn" : col.key === "chasing" ? "bg-info-soft text-info" : "bg-warn-soft text-warn")}>
                              {c.state.text}
                            </span>
                          )}
                          {c.extra && <p className="text-[11px] text-ink-3">{c.extra}</p>}
                          </div>
                          <span>{rowEsa ? dayWords(rowEsa.updatedAt) : "—"}</span>
                          <div className="flex flex-wrap gap-1.5">
                            <Link href={openHref} scroll={false} className={pill}>{mayManage ? "Edit Agreement" : "View Agreement"}</Link>
                            {col.key === "send" && (
                              <Link href={sendHref("/clients/agreements", sp, "send-agreement", c.leadId)} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-[12px] font-medium text-white hover:bg-brand-strong">
                                <Icon name="mail" size={13} />
                                Send ESA
                              </Link>
                            )}
                            {col.key === "chasing" &&
                              (c.copy ? (
                                <CopyButton text={c.copy.text} label={c.copy.label} tone="pill" />
                              ) : (
                                <Link href={openHref} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-info-soft px-3 py-1.5 text-[12px] font-medium text-info hover:brightness-95">
                                  <Icon name="check" size={13} />
                                  Signed back
                                </Link>
                              ))}
                            {col.key === "changes" && (
                              <Link href={openHref} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1.5 text-[12px] font-medium text-warn hover:brightness-95">
                                <Icon name="user" size={13} />
                                Record answer
                              </Link>
                            )}
                            {col.key === "signed" && (
                              <Link href={openHref} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-bg-brand px-3 py-1.5 text-[12px] font-medium text-success hover:brightness-95">
                                <Icon name="check" size={13} />
                                Countersigned
                              </Link>
                            )}
                            {docFile && (
                              <a href={`/api/files/${docFile.id}/view`} target="_blank" rel="noreferrer" className={pill}>
                                <Icon name="file" size={14} />
                                View ESA
                              </a>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })}
            </BoardDrag>
          )}
        </section>
      </div>
      {panel === "chase-agreement" && esa && card && <ChaseAgreementPanel db={db} esa={esa} card={card} now={now} close={close} mayManage={mayManage} />}
      {on && (panel === "lead-agreement" || panel === "esa-view") && <LeadStepDrawer id={on} panel={panel} sp={sp} close={close} />}
      {panel === "agreement-declined" && <AgreementDeclinedPanel db={db} esa={esa} card={card} close={close} mayManage={mayManage} open={open} />}
      {sp.send === "send-agreement" && on && <SendAgreementModal db={db} leadId={on} me={me} closeHref={closeSendHref("/clients/agreements", sp)} />}
      {sp.send === "chase-agreement" && on && (() => {
        const sc = all.find((c) => c.id === on);
        return sc ? <ChaseAgreementSendModal db={db} card={sc} me={me} closeHref={closeSendHref("/clients/agreements", sp)} /> : null;
      })()}
    </div>
  );
}

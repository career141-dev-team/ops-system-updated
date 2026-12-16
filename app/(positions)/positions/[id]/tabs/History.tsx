import Link from "next/link";

import { recordHistoryCorrection } from "@/app/actions";
import Icon from "@/app/Icon";
import { Avatar, Card, EmptyState, StatusChip, panelInput, pillPrimary, pillSecondary, type Tone } from "@/app/ui/figma";
import PipelineHistory from "@/app/ui/PipelineHistory";
import { HISTORY_TYPES, historyStatus, historyType, type HistoryType } from "@/lib/historyType";
import { threadInWords } from "@/lib/mailbox";
import { pipelineHistory } from "@/lib/pipelineHistory";
import { subjectsOfPosition } from "@/lib/timeline";

import type { TabProps } from "./ctx";
import { clock, dayKey, dayMonth } from "./shared/fmt";

const PAGE = 25;
const COLS = "grid grid-cols-[140px_180px_minmax(220px,1fr)_170px_110px_20px] items-center gap-3";

const TONE: Record<HistoryType, Tone> = {
  "Position creation": "ok",
  "Status change": "brand",
  "CV submission": "info",
  "Shortlist change": "info",
  "Interview booking": "ok",
  "Interview reschedule": "warn",
  "Withdrawal approval": "danger",
  "Requirement change": "violet",
  "Assignment & transfer": "info",
  "Offer & joining update": "ok",
  Message: "neutral",
  Call: "neutral",
  Other: "quiet",
};

const fileBadge = (name: string) => {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  return ext === "zip" ? { t: "ZIP", cls: "bg-info-soft text-info" } : { t: ext.slice(0, 4).toUpperCase() || "FILE", cls: "bg-sunk text-ink-3" };
};

/** Activity History (Pic 07, 15 Dec): the audit trail of this role as a table, searched, dated, filtered by type and exported. */
export default function History({ c, sp }: TabProps) {
  const { db, position, now, history, itsThreads, myThreads } = c;
  const path = `/positions/${position.id}`;
  const subjects = subjectsOfPosition(db, position);

  const q = (sp.q ?? "").trim().toLowerCase();
  const type = sp.type ?? "";
  const fromDate = (sp.from ?? "").trim();
  const toDate = (sp.to ?? "").trim();
  const fromMs = /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? Date.parse(fromDate + "T00:00:00+05:30") : null;
  const toMs = /^\d{4}-\d{2}-\d{2}$/.test(toDate) ? Date.parse(toDate + "T23:59:59+05:30") : null;
  const person = (id: string | null) => db.members.find((m) => m.id === id) ?? null;

  const rows = [
    ...history.flatMap((g) => g.entries).map((e) => ({
      id: e.id,
      at: e.at,
      type: historyType(e.action),
      status: historyStatus(e.action),
      said: e.said,
      because: e.because,
      before: e.before,
      after: e.after,
      by: e.by ?? "System",
      role: person(e.actorId)?.role.replace(/_/g, " ") ?? "",
      correctable: true,
    })),
    ...db.calls
      .filter((x) => x.subjectId && subjects.has(x.subjectId))
      .map((x) => ({
        id: "call" + x.id,
        at: x.at,
        type: "Call" as HistoryType,
        status: "Logged",
        said: `Called ${x.toName}${x.outcome ? ". " + x.outcome : ""}`,
        because: null as string | null,
        before: null as string | null,
        after: null as string | null,
        by: person(x.by)?.name ?? "Ops",
        role: person(x.by)?.role.replace(/_/g, " ") ?? "",
        correctable: false,
      })),
  ]
    .filter((r) => !type || r.type === type)
    .filter((r) => !q || `${r.said} ${r.because ?? ""} ${r.by} ${r.type}`.toLowerCase().includes(q))
    .filter((r) => (fromMs === null || r.at >= fromMs) && (toMs === null || r.at <= toMs))
    .sort((a, b) => b.at - a.at);
  const shown = sp.older ? rows : rows.slice(0, PAGE);

  const filters = new URLSearchParams();
  for (const [k, v] of Object.entries({ q: sp.q, type, from: fromDate, to: toDate })) if (v) filters.set(k, v);
  const query = filters.toString();
  const year = (at: number) => new Date(at + 5.5 * 3_600_000).getUTCFullYear();
  const when = (at: number) => (dayKey(at) === dayKey(now) ? "Today" : `${dayMonth(at)} ${year(at)}`) + ", " + clock(at);

  const files = db.files.filter((f) => f.subjectId && subjects.has(f.subjectId)).sort((a, b) => b.uploadedAt - a.uploadedAt);

  return (
    <div className="flex flex-col gap-[22px]">
      <Card
        title="Activity History"
        sub="A complete audit trail of all activities and changes for this position."
        right={
          <a href={`/api/positions/${position.id}/history${query ? "?" + query : ""}`} className={pillPrimary}>
            Export
          </a>
        }
      >
        <form action={path} method="get" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value="history" />
          <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Search activities, users or details" className={panelInput + " !w-[260px] !py-1.5 !text-[13px]"} />
          <input type="date" name="from" defaultValue={fromDate} aria-label="From date" className={panelInput + " !w-[140px] !py-1.5 !text-[13px]"} />
          <input type="date" name="to" defaultValue={toDate} aria-label="To date" className={panelInput + " !w-[140px] !py-1.5 !text-[13px]"} />
          <select name="type" defaultValue={type} aria-label="Activity type" className={panelInput + " !w-auto !py-1.5 !text-[13px]"}>
            <option value="">All Activity Types</option>
            {HISTORY_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button type="submit" className={pillSecondary + " !py-1.5 !text-[13px]"}>
            Apply
          </button>
          {query && (
            <Link href={`${path}?view=history`} className="t-small text-ink-3 underline">
              Clear
            </Link>
          )}
        </form>

        {rows.length === 0 ? (
          <EmptyState icon="clock" title="Nothing recorded">
            Events appear here as sets are sent, interviews are booked and clocks run.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              <div className={COLS + " t-small rounded-[12px] bg-sunk px-3 py-2.5 font-medium text-ink-2"}>
                <span>Date &amp; time</span>
                <span>Activity type</span>
                <span>Activity details</span>
                <span>User</span>
                <span>Status</span>
                <span />
              </div>
              {shown.map((r) => (
                <details key={r.id} className="group border-b border-rule">
                  <summary className={COLS + " cursor-pointer list-none px-3 py-3 hover:bg-sunk/50 [&::-webkit-details-marker]:hidden"}>
                    <span className="t-small flex items-center gap-2 text-ink-2">
                      <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand" />
                      {when(r.at)}
                    </span>
                    <span>
                      <StatusChip label={r.type} tone={TONE[r.type]} />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="t-body-m">{r.said}</span>
                      {r.because && <span className="t-small truncate text-ink-3">{r.because}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <Avatar name={r.by} size="28" />
                      <span className="flex flex-col">
                        <span className="t-small">{r.by}</span>
                        {r.role && <span className="t-small capitalize text-ink-3">{r.role}</span>}
                      </span>
                    </span>
                    <span>
                      <StatusChip label={r.status} tone="neutral" />
                    </span>
                    <Icon name="chevron-down" size={16} className="text-ink-3 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="flex flex-col gap-2 bg-sunk/40 px-3 py-3 pl-[160px]">
                    {(r.before || r.after) && (
                      <p className="t-small text-ink-2">
                        {r.before || "—"} → {r.after || "—"}
                      </p>
                    )}
                    {r.because && <p className="t-small text-ink-2">Reason: {r.because}</p>}
                    {r.correctable && (
                      <form action={recordHistoryCorrection} className="flex max-w-[480px] gap-2">
                        <input type="hidden" name="auditId" value={r.id} />
                        <input type="hidden" name="subjectType" value="position" />
                        <input type="hidden" name="subjectId" value={position.id} />
                        <input type="hidden" name="back" value={`${path}?view=history`} />
                        <input name="note" required minLength={4} placeholder="Add a correction note (history is append-only)" aria-label="Correction note" className={panelInput + " !py-1.5 !text-[12px]"} />
                        <button type="submit" className={pillSecondary + " !px-3 !py-1 !text-[12px] shrink-0"}>
                          Save note
                        </button>
                      </form>
                    )}
                  </div>
                </details>
              ))}
              {!sp.older && rows.length > PAGE && (
                <Link href={`${path}?view=history&older=1${query ? "&" + query : ""}`} className="t-body-m block pt-3 text-brand hover:underline">
                  Show older ({rows.length - PAGE} more)
                </Link>
              )}
            </div>
          </div>
        )}
      </Card>

      <details className="rounded-[28px] bg-surface px-7 py-4 shadow-card">
        <summary className="t-h3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">Pipeline moves</summary>
        <div className="pt-3">
          <PipelineHistory rows={pipelineHistory(db, { positionId: position.id })} showPosition={false} />
        </div>
      </details>

      <div className="grid gap-[22px] pg-lg:grid-cols-2 pg-lg:items-start">
        <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
          <p className="t-micro text-ink-3">FILES</p>
          {files.length === 0 ? (
            <p className="t-small text-ink-3">No files kept for this role yet.</p>
          ) : (
            files.map((f) => {
              const b = fileBadge(f.name);
              return (
                <a key={f.id} href={`/api/files/${f.id}`} className="flex items-center gap-3 rounded-[12px] py-1 hover:bg-sunk/60">
                  <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] text-[10px] font-medium " + b.cls}>{b.t}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="t-body-m truncate">{f.name}</span>
                    <span className="t-small text-ink-3">{dayMonth(f.uploadedAt)}</span>
                  </span>
                </a>
              );
            })
          )}
        </section>

        {itsThreads.length > 0 && (
          <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
            <p className="t-micro text-ink-3">CONVERSATIONS WITH THE CLIENT</p>
            {itsThreads.map((thread) => (
              /* Somebody else's conversation is listed, not opened (1 Dec). */
              <Link key={thread.key} href={myThreads.has(thread.key) ? `/mail/${encodeURIComponent(thread.key)}` : "#"} aria-disabled={!myThreads.has(thread.key)} className={"flex items-center justify-between gap-3 rounded-[12px] py-1 " + (myThreads.has(thread.key) ? "hover:bg-sunk/60" : "pointer-events-none")}>
                <span className="flex min-w-0 flex-col">
                  <span className="t-body-m truncate">{thread.subject}</span>
                  <span className="t-small text-ink-3">
                    {thread.withName} · {threadInWords(thread, now)}
                  </span>
                </span>
                {myThreads.has(thread.key) && <Icon name="chevron-right" size={16} className="shrink-0 text-ink-3" />}
              </Link>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

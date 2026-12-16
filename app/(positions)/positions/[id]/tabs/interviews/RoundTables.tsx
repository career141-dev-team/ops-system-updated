import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { Card, StatusChip, type Tone } from "@/app/ui/figma";
import { ROUND_DECISIONS } from "@/lib/interviews";
import type { RoundBucket } from "@/lib/interviewRounds";
import { panelHref } from "@/lib/panel";
import { sendHref } from "@/lib/sendModal";
import { columnOf, dayWords, slotWords, timesThatFit } from "@/lib/roleInterviews";

import type { TabProps } from "../ctx";

type Iv = TabProps["c"]["itsInterviews"][number];

const STATUS: Record<string, [string, Tone]> = {
  slots: ["Times offered", "warn"],
  agreed: ["Time agreed", "warn"],
  booked: ["Booked", "ok"],
  reconfirmed: ["Reconfirmed", "ok"],
  attended: ["Held", "info"],
  withdrew: ["Withdrawn", "neutral"],
  cancelled: ["Cancelled", "neutral"],
  no_show: ["No show", "danger"],
};

const th = "px-3 py-2 font-medium";
const td = "px-3 py-2.5 align-middle";

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-rule">
      <table className="t-small w-full text-left">
        <thead className="bg-sunk text-ink-2">
          <tr>
            {head.map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">{children}</tbody>
      </table>
    </div>
  );
}

function Empty({ cols, words }: { cols: number; words: string }) {
  return (
    <tr>
      <td colSpan={cols} className={td + " text-ink-3"}>
        {words}
      </td>
    </tr>
  );
}

/** What can be done to one interview, from the "..." of its row (the buttons the old board cards had, plus withdrawal). */
function RowMenu({ iv, c, sp }: { iv: Iv; c: TabProps["c"]; sp: TabProps["sp"] }) {
  const path = `/positions/${c.position.id}`;
  const open = (panel: string) => panelHref(path, sp, panel, iv.id);
  const send = (kind: string) => sendHref(path, sp, kind, iv.id);
  const col = columnOf(iv);
  const items: [string, string][] = [];
  if (col === "needs") {
    items.push(iv.scheduler === "client" ? ["Record their date", open("client-books-directly")] : ["Find a time", open("find-a-time")]);
    if (timesThatFit(iv).length) items.push(["Preview & book", send("book-interview")]);
  }
  if (col === "booked") {
    items.push(["Reconfirm", open("reconfirm")], ["Preview the reconfirmation", send("reconfirm")]);
    if (iv.at !== null && iv.at < c.now) items.push(["Add the result", open("add-result")]);
  }
  if (col === "waiting") items.push(["Add the result", open("add-result")]);
  if (col === "done" && iv.state === "attended") items.push(iv.candidateFeedback ? ["Preview the feedback", send("candidate-feedback")] : ["Candidate's feedback", open("candidate-feedback")]);
  // The owner's emails to the candidate after an interview (16 Dec), each a draft a person approves.
  if (c.mayManage && iv.state === "attended") {
    if (!iv.decision) items.push(["Email: thank you for attending", open("email-thank-you")]);
    if (iv.decision === "rejected") items.push(["Email: not selected", open("email-not-selected")]);
    if (iv.decision === "selected") items.push(["Email: offer acceptance", open("email-offer")]);
  }
  if (c.mayManage && !["withdrew", "cancelled", "no_show"].includes(iv.state)) items.push(["Request withdrawal", open("request-withdrawal")]);
  if (items.length === 0) return null;
  return (
    <details className="group relative">
      <summary aria-label={"More for " + iv.candidateName} className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full hover:bg-sunk [&::-webkit-details-marker]:hidden">
        <Icon name="more" size={16} />
      </summary>
      <CloseOnOutside />
      <div className="absolute right-0 z-10 mt-1 flex w-[210px] flex-col rounded-[14px] border border-rule bg-surface p-1.5 shadow-card">
        {items.map(([label, href]) => (
          <Link key={label} scroll={false} href={href} className="t-body rounded-[10px] px-3 py-2 hover:bg-sunk">
            {label}
          </Link>
        ))}
      </div>
    </details>
  );
}

/**
 * One round: its interviews, the ones that moved and the withdrawals (Pic 05). Rounds 1 and 2 show three rows with "View all";
 * the finals are one wide table with the client's feedback.
 */
export function RoundSection({
  title,
  bucket,
  c,
  sp,
  final,
  waiting = [],
}: {
  title: string;
  bucket: RoundBucket<Iv>;
  c: TabProps["c"];
  sp: TabProps["sp"];
  final?: boolean;
  /** The client wants them in this round and no interview is assigned yet (16 Dec). */
  waiting?: { applicationTaId: string; candidateName: string }[];
}) {
  const path = `/positions/${c.position.id}`;
  const all = sp.all === title;
  const rows = final || all ? bucket.interviews : bucket.interviews.slice(0, 3);
  const taOf = (iv: Iv) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === iv.interviewTaId)?.fullName.split(" ")[0] ?? "—";
  const when = (iv: Iv) => (iv.at ? slotWords(iv.at) : "—");
  const status = (iv: Iv) => {
    const [label, tone] = STATUS[iv.state] ?? [iv.state, "neutral" as Tone];
    return <StatusChip label={label} tone={tone} />;
  };
  const who = (iv: Iv) => (
    <Link href={`${path}/candidates/${encodeURIComponent(iv.applicationTaId)}`} className="font-medium hover:underline">
      {iv.candidateName}
    </Link>
  );

  const interviews = (
    <Card title={title} right={<span className="t-small rounded-full bg-sunk px-2.5 py-0.5">{bucket.interviews.length + waiting.length}</span>}>
      <Table head={final ? ["Candidate", "Date & time", "TA", "Client feedback", "Status", ""] : ["Candidate", "Date & time", "TA", "Status", ""]}>
        {waiting.map((w) => (
          <tr key={"waiting-" + w.applicationTaId} className="bg-brand-tint/40">
            <td className={td}>
              <Link href={`${path}/candidates/${encodeURIComponent(w.applicationTaId)}`} className="font-medium hover:underline">
                {w.candidateName}
              </Link>
            </td>
            <td className={td + " text-ink-3"} colSpan={final ? 3 : 2}>
              Moved on by the client: no interview yet
            </td>
            <td className={td}>
              <StatusChip label="To assign" tone="warn" />
            </td>
            <td className={td}>
              {c.mayManage && (
                <Link scroll={false} href={panelHref(path, sp, "assign-interview", w.applicationTaId)} className="t-small whitespace-nowrap text-brand hover:underline">
                  Assign interview
                </Link>
              )}
            </td>
          </tr>
        ))}
        {rows.length === 0 && waiting.length === 0 && <Empty cols={final ? 6 : 5} words="Nobody yet." />}
        {rows.map((iv) => (
          <tr key={iv.id}>
            <td className={td}>{who(iv)}</td>
            <td className={td + " whitespace-nowrap"}>{when(iv)}</td>
            <td className={td}>{taOf(iv)}</td>
            {final && (
              <td className={td}>
                <StatusChip label={iv.decision ? (ROUND_DECISIONS[iv.decision] ?? iv.decision) : "Pending"} tone="neutral" />
              </td>
            )}
            <td className={td}>{status(iv)}</td>
            <td className={td}>
              <RowMenu iv={iv} c={c} sp={sp} />
            </td>
          </tr>
        ))}
      </Table>
      {!final && !all && bucket.interviews.length > 3 && (
        <Link scroll={false} href={`${path}?view=interviews&all=${encodeURIComponent(title)}`} className="t-small w-fit text-brand hover:underline">
          View all {bucket.interviews.length} candidates →
        </Link>
      )}
    </Card>
  );
  if (final) return interviews;

  return (
    <div className="grid gap-[22px] pg-xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
      {interviews}
      <Card title="Reschedules" right={<span className="t-small rounded-full bg-sunk px-2.5 py-0.5">{bucket.reschedules.length}</span>}>
        <Table head={["Candidate", "New date & time", "Status"]}>
          {bucket.reschedules.length === 0 && <Empty cols={3} words="Nothing has moved." />}
          {bucket.reschedules.map((r) => (
            <tr key={r.interviewId}>
              <td className={td + " font-medium"}>{r.candidateName}</td>
              <td className={td + " whitespace-nowrap"}>{slotWords(r.to)}</td>
              <td className={td}>
                <StatusChip label={r.confirmed ? "Confirmed" : "Pending"} tone={r.confirmed ? "ok" : "warn"} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Withdrawals" right={<span className="t-small rounded-full bg-sunk px-2.5 py-0.5">{bucket.withdrawals.length}</span>}>
        <Table head={["Candidate", "Requested on", "Reason", "Approval"]}>
          {bucket.withdrawals.length === 0 && <Empty cols={4} words="No withdrawals." />}
          {bucket.withdrawals.map((w) => (
            <tr key={w.interviewId}>
              <td className={td + " font-medium"}>{w.candidateName}</td>
              <td className={td + " whitespace-nowrap"}>{dayWords(w.requestedAt)}</td>
              <td className={td}>{w.reason || "—"}</td>
              <td className={td}>
                <StatusChip label={w.approval === "Pending" ? "Pending (Lead approval)" : "Approved"} tone={w.approval === "Pending" ? "warn" : "ok"} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

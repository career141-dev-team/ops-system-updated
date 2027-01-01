import Link from "next/link";
import type { ReactNode } from "react";

import { Card, StatusChip, type Tone } from "@/app/ui/figma";
import { ROUND_DECISIONS, inviteWaiting } from "@/lib/interviews";
import type { RoundBucket } from "@/lib/interviewRounds";
import { FLAG_ROW, FLAG_TONE, flagOf, interviewTa } from "@/lib/interviewSummary";
import { panelHref } from "@/lib/panel";
import { sendHref } from "@/lib/sendModal";
import { columnOf, dayWords, slotWords, timesThatFit } from "@/lib/roleInterviews";

import type { TabProps } from "../ctx";
import RowMenuPopup from "./RowMenuPopup";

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
  // The invite is written and nobody has sent it: that is the next step, not finding a time again (1 Jan 2027).
  if (inviteWaiting(iv)) {
    items.push(["Open the invite to send", "/messages/" + iv.inviteMessageId]);
    if (c.mayManage) items.push(["Edit interview", open("edit-interview")]);
  } else if (col === "needs") {
    items.push(iv.scheduler === "client" ? ["Record their date", open("client-books-directly")] : ["Find a time", open("find-a-time")]);
    if (timesThatFit(iv).length) items.push(["Preview & book", send("book-interview")]);
  }
  if (col === "booked") {
    if (c.mayManage) items.push(["Edit interview", open("edit-interview")]);
    items.push(["Reconfirm", open("reconfirm")], ["Preview the reconfirmation", send("reconfirm")]);
    if (iv.at !== null && iv.at < c.now) items.push(["Add the result", open("add-result")]);
  }
  if (col === "waiting") items.push(["Add the result", open("add-result")]);
  if (col === "done" && iv.state === "attended") items.push(iv.candidateFeedback ? ["Preview the feedback", send("candidate-feedback")] : ["Candidate's feedback", open("candidate-feedback")]);
  // Held and no answer yet: the two ways it can go, opening the result panel with that choice ticked (17 Dec, owner).
  if (c.mayManage && iv.state === "attended" && !iv.decision) {
    if (iv.round < 3) items.push(["Proceed to next round", open("add-result") + "&pick=next"]);
    items.push(["Reject", open("add-result") + "&pick=rejected"]);
  }
  // The owner's emails to the candidate after an interview (16 Dec), each a draft a person approves.
  if (c.mayManage && iv.state === "attended") {
    if (!iv.decision) items.push(["Email: thank you for attending", open("email-thank-you")]);
    if (iv.decision === "rejected") items.push(["Email: not selected", open("email-not-selected")]);
    // Held in round 2 or 3: the offer can go (it used to wait for "Selected" to be recorded first; 17 Dec, owner).
    if (iv.round >= 2 && iv.decision !== "rejected") items.push(["Send the offer", open("email-offer")]);
  }
  if (c.mayManage && !["withdrew", "cancelled", "no_show"].includes(iv.state)) items.push(["Request withdrawal", open("request-withdrawal")]);
  if (items.length === 0) return null;
  return <RowMenuPopup label={"More for " + iv.candidateName} items={items} />;
}

/**
 * One round: its interviews, the ones that moved and the withdrawals (Pic 05). Rounds 1 and 2 show three rows with "View all";
 * the 3rd round also shows the client's feedback.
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
  // The Calendar sheet's rule (#117): the interview's TA, else the set's, else the position's primary TA (21 Dec: was "—").
  const taNameOf = (id: string) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === id)?.fullName.split(" ")[0] ?? null;
  // The candidate's own TA, else whoever sent their set (the Sets tab's "Shared by").
  const setTaOf = (iv: Iv) => {
    const set = c.itsSets.find((s) => s.candidates.some((x) => x.applicationTaId === iv.applicationTaId));
    return set?.candidates.find((x) => x.applicationTaId === iv.applicationTaId)?.taName || set?.sentByTa;
  };
  // A position not linked to the TA System has no TA to name: say so, rather than a bare dash that looks like a fault.
  const noTa = c.position.openingTaId ? "—" : "Not linked to TA";
  const taOf = (iv: Iv) => interviewTa(iv, setTaOf(iv), c.position.primaryTaId, taNameOf) || noTa;
  // A withdrawal (asked or done) is red, a moved time amber, on the row and its chip (21 Dec, the Ops lead).
  const flagFor = (iv: Iv) => flagOf(iv, bucket.withdrawals.some((w) => w.interviewId === iv.id && w.approval === "Pending"));
  const when = (iv: Iv) => (iv.at ? slotWords(iv.at) : "—");
  const status = (iv: Iv) => {
    const flag = flagFor(iv);
    if (flag !== "withdrawal" && inviteWaiting(iv)) return <StatusChip label="Invite not sent" tone="warn" />;
    if (flag === "withdrawal") return <StatusChip label={iv.state === "withdrew" ? "Withdrawn" : "Withdrawal pending"} tone={FLAG_TONE.withdrawal} />;
    // Moved and no invite written: nobody has been told the new time, so it is not "Rescheduled" yet.
    if (flag === "rescheduled" && iv.state !== "agreed") return <StatusChip label="Rescheduled" tone={FLAG_TONE.rescheduled} />;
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
      <Table head={final ? ["Candidate", "Interview Date & Time", "TA", "Client Feedback", "Status", "Actions"] : ["Candidate", "Interview Date & Time", "TA", "Status", "Actions"]}>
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
          <tr key={iv.id} className={flagFor(iv) ? FLAG_ROW[flagFor(iv)!] : undefined}>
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
  const reschedules = (
      <Card title="Reschedules" right={<span className="t-small rounded-full bg-sunk px-2.5 py-0.5">{bucket.reschedules.length}</span>}>
        <Table head={["Candidate", "Stage", "New date & time", "TA", "Reason", "Status"]}>
          {bucket.reschedules.length === 0 && <Empty cols={6} words="Nothing has moved." />}
          {bucket.reschedules.map((r) => (
            <tr key={r.interviewId} className={FLAG_ROW.rescheduled}>
              <td className={td + " font-medium"}>{r.candidateName}</td>
              <td className={td}>{r.stage}</td>
              <td className={td + " whitespace-nowrap"}>{slotWords(r.to)}</td>
              <td className={td}>{(() => { const iv = bucket.interviews.find((i) => i.id === r.interviewId); return iv ? taOf(iv) : noTa; })()}</td>
              <td className={td}>{r.reason || "—"}</td>
              <td className={td}>
                <StatusChip label={r.confirmed ? "Confirmed" : "Pending"} tone={r.confirmed ? "ok" : "warn"} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>
  );
  const withdrawals = (
      <Card title="Withdrawals" right={<span className="t-small rounded-full bg-sunk px-2.5 py-0.5">{bucket.withdrawals.length}</span>}>
        <Table head={["Candidate", "Requested on", "Reason", "Approval"]}>
          {bucket.withdrawals.length === 0 && <Empty cols={4} words="No withdrawals." />}
          {bucket.withdrawals.map((w) => (
            <tr key={w.interviewId} className={FLAG_ROW.withdrawal}>
              <td className={td + " font-medium"}>{w.candidateName}</td>
              <td className={td + " whitespace-nowrap"}>{dayWords(w.requestedAt)}</td>
              <td className={td}>{w.reason || "—"}</td>
              <td className={td}>
                <StatusChip label={w.approval === "Pending" ? "Pending (Lead approval)" : "Approved"} tone={FLAG_TONE.withdrawal} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>
  );
  // Finals take the whole width (Pic 05); their moves and withdrawals show under them only when there are some.
  if (final)
    return (
      <>
        {interviews}
        {bucket.reschedules.length + bucket.withdrawals.length > 0 && (
          <div className="grid gap-[22px] pg-xl:grid-cols-2">
            {reschedules}
            {withdrawals}
          </div>
        )}
      </>
    );
  return (
    <div className="grid gap-[22px] pg-xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
      {interviews}
      {reschedules}
      {withdrawals}
    </div>
  );
}

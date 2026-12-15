import Link from "next/link";

import { Card } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
import { unanswered } from "@/lib/setsBoard";

import type { TabProps } from "./ctx";
import HoldPanel from "./overview/HoldPanel";
import NotPracticalPanel from "./overview/NotPracticalPanel";
import OverviewCards from "./overview/Cards";
import JdPanel from "./overview/JdPanel";
import { clock, dayKey, dayMonth, weekdayDayMonth } from "./shared/fmt";

const DAY = 86_400_000;

type Person = { key: string; name: string; line: string; status?: string; statusTone?: "ok" | "warn" | "danger" | "info" };

/**
 * The role's overview (15 Dec, owner): the cards of Pic 08 and 09, each with its own "..." to edit, and the
 * board of where each person is. What needs the desk is answered on the cards and the other tabs now.
 */
export default function Overview({ c, sp }: TabProps) {
  const { db, position, now, client, itsInterviews, itsSets, itsPlacements, allCandidates } = c;
  const path = `/positions/${position.id}`;
  const live = itsInterviews.filter((iv) => ["slots", "agreed", "booked", "reconfirmed"].includes(iv.state));
  const today = dayKey(now);
  const missingAddress = !(client?.billingAddress ?? "").trim();

  // Where each person is now.
  const sentSetIds = new Set(itsSets.filter((s) => s.state === "sent").map((s) => s.id));
  const taShortlist: Person[] = allCandidates
    .filter((cand) => (cand.level === "found" || cand.level === "internal") && (!cand.setId || !sentSetIds.has(cand.setId)))
    .map((cand) => ({
      key: "ta-" + cand.id,
      name: cand.name,
      line: cand.setName ? `${cand.setName} · ready for Ops` : cand.statusLabel || "TA shortlisted",
      status: cand.setName ? "Ready to send" : "TA shortlist",
      statusTone: cand.setName ? "warn" : "info",
    }));
  const ivOf = (name: string) => live.find((iv) => iv.candidateName.toLowerCase() === name.toLowerCase());
  const withClient: Person[] = itsSets
    .filter((s) => s.state === "sent")
    .flatMap((s) =>
      s.candidates
        .filter((x) => x.decision !== "rejected")
        .map((x): Person => {
          const iv = ivOf(x.name);
          return {
            key: s.id + x.applicationTaId,
            name: x.name,
            line: `SET ${s.setNumber} · ${unanswered(x) ? "waiting for an answer" : (x.decision ?? "client already had this CV")}`,
            status: iv ? (iv.at ? `Round ${iv.round} booked ${weekdayDayMonth(iv.at)}` : "Needs a time") : undefined,
            statusTone: iv ? (iv.at ? "info" : "warn") : undefined,
          };
        }),
    );
  const toIvPerson = (iv: (typeof live)[number]): Person => ({
    key: iv.id,
    name: iv.candidateName,
    line: `Round ${iv.round}${iv.at ? " · " + weekdayDayMonth(iv.at) : ""}`,
    status: iv.at === null ? "Needs a time" : dayKey(iv.at) === today && iv.state === "booked" ? "Reconfirm today" : `Booked ${clock(iv.at)}`,
    statusTone: iv.at === null || iv.state === "booked" ? "warn" : "info",
  });
  const interview1: Person[] = live.filter((iv) => iv.round === 1).map(toIvPerson);
  const interview2: Person[] = live.filter((iv) => iv.round === 2).map(toIvPerson);
  const interview3: Person[] = live.filter((iv) => iv.round >= 3).map(toIvPerson);
  const offer: Person[] = itsPlacements.filter((p) => p.state === "placed" && p.joinDate === null).map((p) => ({ key: p.id, name: p.candidateName, line: "Offer made" }));
  const joining: Person[] = itsPlacements
    .filter((p) => p.state === "placed" && p.joinDate !== null)
    .map((p) => ({
      key: p.id,
      name: p.candidateName,
      line: `DOJ ${dayMonth(p.joinDate as number)}`,
      status: missingAddress ? "Invoice address missing" : undefined,
      statusTone: "danger",
    }));
  const guarantee: Person[] = db.guarantees
    .filter((g) => itsPlacements.some((p) => p.id === g.placementId) && ["running", "warned", "replacing"].includes(g.state))
    .map((g) => ({
      key: g.id,
      name: g.candidateName,
      line: `Joined ${dayMonth(g.startsAt)}`,
      status: `Day ${Math.max(1, Math.floor((now - g.startsAt) / DAY) + 1)} of ${Math.max(1, Math.round((g.endsAt - g.startsAt) / DAY))}`,
      statusTone: "ok",
    }));
  const columns = [
    { label: "TA", dot: "bg-ink-3", people: taShortlist, href: `${path}?view=sets` },
    { label: "Sets", dot: "bg-info", people: withClient, href: `${path}?view=sets` },
    { label: "Interview 1", dot: "bg-warn", people: interview1, href: `${path}?view=interviews` },
    { label: "Interview 2", dot: "bg-warn", people: interview2, href: `${path}?view=interviews` },
    { label: "Interview 3", dot: "bg-warn", people: interview3, href: `${path}?view=interviews` },
    { label: "Offer", dot: "bg-brand", people: offer, href: `${path}?view=offer` },
    { label: "Joining", dot: "bg-info", people: joining, href: `${path}?view=offer` },
    { label: "Guarantee", dot: "bg-brand", people: guarantee, href: "/guarantees" },
  ];
  const toneCls = { ok: "text-brand", warn: "text-warn", danger: "text-danger", info: "text-info" };

  return (
    <>
      <OverviewCards c={c} />

      <Card title="Where each person is now">
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((col) => (
            <div key={col.label} className="flex w-[220px] shrink-0 flex-col gap-2.5 self-start rounded-[18px] bg-sunk p-3">
              <Link href={col.href} className="flex items-center gap-2 px-1 py-0.5">
                <span aria-hidden className={"size-2 rounded-full " + col.dot} />
                <span className="t-body-m flex-1">{col.label}</span>
                <span className="t-small text-ink-3">{col.people.length}</span>
              </Link>
              {col.people.length === 0 ? (
                <p className="t-small rounded-[12px] border border-rule px-3 py-2.5 text-ink-3">None now</p>
              ) : (
                col.people.slice(0, 2).map((p) => (
                  <div key={p.key} className="flex flex-col gap-0.5 rounded-[14px] bg-surface px-3.5 py-3">
                    <span className="t-body-m">{p.name}</span>
                    <span className="t-small text-ink-3">{p.line}</span>
                    {p.status && <span className={"t-small " + toneCls[p.statusTone ?? "info"]}>{p.status}</span>}
                  </div>
                ))
              )}
              {col.people.length > 2 && (
                <Link href={col.href} className="t-small px-1 text-ink-3 hover:text-ink">
                  {col.people.length - 2} more
                </Link>
              )}
            </div>
          ))}
        </div>
      </Card>

      {sp.panel === "hold-close-reopen" && <HoldPanel c={c} sp={sp} />}
      {sp.panel === "not-practical" && <NotPracticalPanel c={c} sp={sp} />}
      {sp.panel === "jd" && <JdPanel c={c} sp={sp} />}
    </>
  );
}

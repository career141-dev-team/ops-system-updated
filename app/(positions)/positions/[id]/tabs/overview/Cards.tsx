import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, StatusChip } from "@/app/ui/figma";
import { shortlistCounts } from "@/lib/shortlistCounts";

import type { RoleCtx } from "../ctx";
import { dayMonth } from "../shared/fmt";

const DAY = 86_400_000;
const longDay = (at: number) => dayMonth(at) + " " + new Date(at + 5.5 * 3_600_000).getUTCFullYear();

/** A label over a value, one cell of a card (Pic 08). Nothing recorded reads "—", never a made-up value. */
function Fact({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 border-b border-rule py-2.5">
      <span className="t-micro text-ink-3">{label.toUpperCase()}</span>
      <span className="t-body truncate">{value || "—"}</span>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="t-body flex items-center justify-between gap-3 border-b border-rule py-2 last:border-0">
      <span className="text-ink-2">{label}</span>
      <span className="font-medium">{value ?? "—"}</span>
    </div>
  );
}

const linkBtn = "t-label inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rule bg-surface px-3.5 py-2 text-ink hover:bg-sunk";

/** The cards of Pic 08 and 09 that sit above the working cards of the Overview (15 Dec). */
export default function OverviewCards({ c }: { c: RoleCtx }) {
  const { db, position, requirement, itsInterviews, itsSets, sentSets, allCandidates, itsPlacements, history, now, numbers: n } = c;
  const path = `/positions/${position.id}`;
  const sl = shortlistCounts({ candidates: allCandidates, sets: itsSets, interviews: itsInterviews });
  const firstInterviews = itsInterviews.filter((iv) => iv.round === 1).length;
  const f = requirement?.fields ?? {};

  const lastActivity = history.flatMap((g) => g.entries)[0]?.at ?? null;
  const firstCv = sentSets.map((s) => s.sentAt).filter((x): x is number => !!x).sort((a, b) => a - b)[0] ?? null;
  const cvsShared = sentSets.reduce((total, s) => total + s.candidates.length, 0);
  const approved = sentSets.reduce((total, s) => total + s.candidates.filter((x) => x.decision === "shortlisted").length, 0);

  const placement = itsPlacements[0] ?? null;
  const guarantee = placement ? db.guarantees.find((g) => g.placementId === placement.id) ?? null : null;
  const topJobs = db.ads.find((a) => a.openingTaId === position.openingTaId && a.state !== "dropped") ?? null;

  const advert = (name: string, chip: string | null, tone: "ok" | "warn" | "neutral", href?: string, cta?: string) => (
    <div key={name} className="flex items-center gap-4 border-b border-rule py-3 last:border-0">
      <span className="t-body-m w-[110px] shrink-0">{name}</span>
      {chip ? <StatusChip label={chip} tone={tone} /> : <span className="t-small text-ink-3">—</span>}
      <span className="ml-auto">
        {href && cta ? (
          <Link href={href} className="t-small text-brand hover:underline">
            {cta} <Icon name="arrow-right" size={12} className="inline" />
          </Link>
        ) : (
          <span className="t-small text-ink-3">—</span>
        )}
      </span>
    </div>
  );

  return (
    <div className="flex flex-col gap-[22px] max-md:hidden">
      <div className="grid gap-[22px] pg-lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-[22px]">
          <Card title="Recruitment pipeline">
            <div className="grid grid-cols-2 gap-4 rounded-[18px] bg-bg-brand px-5 py-4 md:grid-cols-4">
              {[
                [sl.internal, "Internal shortlist"],
                [sl.external, `External shortlist · ${sl.externalSets} ${sl.externalSets === 1 ? "set" : "sets"}`],
                [firstInterviews, "1st interviews"],
                [sl.finals, "Finals"],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col">
                  <span className="text-[32px] font-light leading-[40px]">{value}</span>
                  <span className="t-small text-ink-2">{label}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Position information">
            <div className="grid gap-x-8 md:grid-cols-2">
              <Fact label="Client" value={c.clientName} />
              <Fact label="Location" value={f.locations} />
              <Fact label="Package" value={f.salary} />
              <Fact label="Days open" value={`${c.daysOpen} ${c.daysOpen === 1 ? "day" : "days"}`} />
            </div>
          </Card>
          <Card title="Hand-over and team">
            <div className="grid gap-x-8 md:grid-cols-2">
              <Fact label="Primary TA" value={c.primaryTaPerson?.fullName ?? c.taName} />
              <Fact label="Main Ops" value={c.opsOwner?.name} />
              <Fact label="Parallel Ops" value={c.backupName} />
              <Fact label="Date handed over" value={longDay(position.handedOverAt ?? position.createdAt)} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-[22px]">
          <Card
            title="Requirement"
            right={<StatusChip label={requirement ? "Recorded" : "Not recorded"} tone={requirement ? "ok" : "warn"} />}
          >
            <div className="flex items-end justify-between gap-3">
              <p className="t-small text-ink-3">{requirement ? "The requirement is recorded on this position." : "No requirement is recorded yet."}</p>
              <Link href={`${path}?view=requirement`} className={linkBtn}>
                View requirement <Icon name="arrow-right" size={13} />
              </Link>
            </div>
          </Card>
          <Card
            title="Job Description"
            right={<StatusChip label={position.jdApprovedAt ? "Approved" : "Waiting"} tone={position.jdApprovedAt ? "ok" : "warn"} />}
          >
            <div className="flex items-end justify-between gap-3">
              <p className="t-small text-ink-3">{position.jdApprovedAt ? `Approved · ${longDay(position.jdApprovedAt)}` : "Not approved yet"}</p>
              <Link href={`${path}?view=requirement&open=jd#jd`} className={linkBtn}>
                Open JD <Icon name="arrow-right" size={13} />
              </Link>
            </div>
          </Card>
          <Card title="Adverts">
            <div className="flex flex-col">
              {advert("LinkedIn", position.linkedInUrl ? "Posted" : "Not posted", position.linkedInUrl ? "ok" : "neutral", position.linkedInUrl ?? undefined, "View post")}
              {advert("TopJobs", topJobs ? topJobs.state[0].toUpperCase() + topJobs.state.slice(1) : "Not ordered", topJobs?.state === "live" ? "ok" : "neutral", `${path}?view=requirement`, "View advert")}
              {advert("Talent Pulse", null, "neutral", "/talent-pulse", "Open")}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-[22px] pg-lg:grid-cols-3">
        <Card title="Position timeline">
          <div className="flex flex-col">
            <Row label="Position opened" value={longDay(position.receivedAt ?? position.createdAt)} />
            <Row label="Position handed over" value={longDay(position.handedOverAt ?? position.createdAt)} />
            <Row label="JD approved" value={position.jdApprovedAt ? longDay(position.jdApprovedAt) : null} />
            <Row label="First CV shared" value={firstCv ? longDay(firstCv) : null} />
            <Row label="Last candidate activity" value={lastActivity ? longDay(lastActivity) : null} />
          </div>
        </Card>
        <Card title="Position performance" className="bg-bg-brand">
          <div className="flex flex-col">
            <Row label="Days open" value={`${c.daysOpen} days`} />
            <Row label="Days since last activity" value={lastActivity ? `${Math.max(0, Math.floor((now - lastActivity) / DAY))} days` : null} />
            <Row label="Total CVs shared" value={cvsShared} />
            <Row label="Client-approved candidates" value={approved} />
            <Row label="Placed" value={n.placed.of ? `${n.placed.done} of ${n.placed.of}` : n.placed.done} />
            <Row label="Conversion (shortlist to placement)" value={c.conversion.label} />
          </div>
        </Card>
        <Card
          title="Guarantee & placement details"
          right={<StatusChip label={placement ? "Placed" : "Not placed"} tone={placement ? "ok" : "neutral"} />}
        >
          <div className="flex flex-col">
            <Row label="Placement date" value={placement ? longDay(placement.createdAt) : null} />
            <Row label="Guarantee period" value={guarantee ? `${Math.max(1, Math.round((guarantee.endsAt - guarantee.startsAt) / DAY))} days` : null} />
            <Row label="Guarantee expiry date" value={guarantee ? longDay(guarantee.endsAt) : null} />
            <Row label="Pending commission" value={null} />
          </div>
          {guarantee && (
            <Link href="/guarantees" className="t-small text-brand hover:underline">
              Open the follow-up tracker
            </Link>
          )}
        </Card>
      </div>
    </div>
  );
}

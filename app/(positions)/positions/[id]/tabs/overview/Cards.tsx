import Link from "next/link";

import Icon from "@/app/Icon";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { Avatar, Card, StatusChip } from "@/app/ui/figma";
import { personColorFor } from "@/lib/personColors";
import { contactsFor } from "@/lib/contacts";
import { guaranteeColumn } from "@/lib/offerBoard";
import { panelHref } from "@/lib/panel";
import { can } from "@/lib/roles";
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

/** The three dots of a card: the Edit popup, opened on this card's group (15 Dec, owner). */
function CardMenu({ items }: { items: { label: string; href: string }[] }) {
  return (
    <details className="group relative">
      <summary aria-label="More" className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk [&::-webkit-details-marker]:hidden">
        <Icon name="more" size={16} />
      </summary>
      <CloseOnOutside />
      <div className="absolute right-0 z-10 mt-2 flex w-[200px] flex-col rounded-[16px] border border-rule bg-surface p-1.5 shadow-card">
        {items.map((i) => (
          <Link key={i.label} scroll={false} href={i.href} className="t-body rounded-[10px] px-3 py-2 hover:bg-sunk">
            {i.label}
          </Link>
        ))}
      </div>
    </details>
  );
}

const linkBtn = "t-label inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rule bg-surface px-3.5 py-2 text-ink hover:bg-sunk";

/** The cards of Pic 08 and 09 that sit above the working cards of the Overview (15 Dec). */
export default function OverviewCards({ c }: { c: RoleCtx }) {
  const { db, position, requirement, itsInterviews, itsSets, sentSets, allCandidates, itsPlacements, history, now, numbers: n } = c;
  const path = `/positions/${position.id}`;
  const edit = (sec: string) => panelHref(path, { view: "overview" }, "edit-position", sec);
  const menu = (sec: string, more: { label: string; href: string }[] = []) =>
    c.mayManage ? <CardMenu items={[...more, { label: "Edit", href: edit(sec) }]} /> : undefined;
  const contacts = contactsFor({ position: position.contacts, client: c.client?.contacts });
  const taNames = [c.primaryTaPerson?.fullName ?? c.taName, ...(position.team ?? []).map((t) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === t.taId)?.fullName ?? t.taId)];
  const sl = shortlistCounts({ candidates: allCandidates, sets: itsSets, interviews: itsInterviews, placements: itsPlacements, submissionRows: c.allSubmissions });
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
    <div className="flex flex-col gap-[22px]">
      <div className="grid gap-[20px] pg-xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="flex flex-col gap-[22px]">
          <Card title="Recruitment pipeline">
            <div className="grid grid-cols-2 gap-4 rounded-[18px] bg-bg-brand px-5 py-4 md:grid-cols-3">
              {[
                [sl.sets, sl.sets === 1 ? "Set" : "Sets"],
                [sl.internal, "Internal shortlist"],
                [sl.external, `External shortlist · ${sl.externalSets} ${sl.externalSets === 1 ? "set" : "sets"}`],
                [
                  sl.interviews,
                  sl.scheduledInterviews > 0
                    ? `Interviews · ${sl.scheduledInterviews} scheduled`
                    : sl.finals > 0
                      ? `Interviews · ${sl.finals} final`
                      : "Interviews",
                ],
                [sl.offered, "Offered / Placed"],
                [sl.joined, "Joined"],
              ].map(([value, label]) => (
                <div key={String(label)} className="flex flex-col">
                  <span className="text-[32px] font-light leading-[40px]">{value}</span>
                  <span className="t-small text-ink-2">{label}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Position information" right={menu("position")}>
            <div className="grid gap-x-8 md:grid-cols-2">
              <Fact label="Client" value={c.clientName} />
              <Fact label="Location" value={f.locations} />
              <Fact label="Package" value={f.salary} />
              <Fact label="Days open" value={c.daysOpen === null ? null : `${c.daysOpen} ${c.daysOpen === 1 ? "day" : "days"}`} />
            </div>
            <div className="flex flex-col gap-2">
              <span className="t-micro text-ink-3">PEOPLE ON THIS OPENING</span>
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {[
                  ...taNames.map((name, i) => ({ name, role: i === 0 ? "Primary TA" : "TA", tone: "info" as const })),
                  ...contacts.map((x) => ({ name: x.name, role: x.role ? x.role.toUpperCase() : "Client contact", tone: "neutral" as const })),
                ].map((x, i) => (
                  <li key={x.name + i} className="flex items-center gap-2">
                    <Avatar name={x.name} size="28" tone={x.tone} />
                    <span className="t-body">{x.name}</span>
                    <span className="t-small text-ink-3">{x.role}</span>
                  </li>
                ))}
              </ul>
              {c.mayManage && (
                <Link scroll={false} href={edit("contacts")} className="t-small w-fit text-brand hover:underline">
                  Add or change people
                </Link>
              )}
            </div>
          </Card>
          <Card title="Hand-over and team" right={menu("people")}>
            <div className="grid gap-x-8 md:grid-cols-2">
              <Fact label="Primary TA" value={c.primaryTaPerson?.fullName ?? c.taName} />
              <div className="flex flex-col gap-1 border-b border-rule py-3">
                <span className="t-micro text-ink-3">MAIN OPS</span>
                {c.opsOwner ? (
                  <span className="inline-flex w-fit items-center gap-2">
                    <Avatar name={c.opsOwner.name} color={c.opsOwner.color} size="24" />
                    <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium " + personColorFor(c.opsOwner.name, c.opsOwner.color).badge}>
                      <span aria-hidden className={"size-1.5 rounded-full " + personColorFor(c.opsOwner.name, c.opsOwner.color).dot} />
                      {c.opsOwner.name}
                    </span>
                  </span>
                ) : (
                  <span className="t-body text-ink-3">—</span>
                )}
              </div>
              <div className="flex flex-col gap-1 border-b border-rule py-3">
                <span className="t-micro text-ink-3">PARALLEL OPS</span>
                {c.backupName ? (
                  (() => {
                    const bm = c.db.members.find((m) => m.name === c.backupName);
                    const bc = personColorFor(c.backupName, bm?.color);
                    return (
                      <span className="inline-flex w-fit items-center gap-2">
                        <Avatar name={c.backupName} color={bm?.color} size="24" />
                        <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium " + bc.badge}>
                          <span aria-hidden className={"size-1.5 rounded-full " + bc.dot} />
                          {c.backupName}
                        </span>
                      </span>
                    );
                  })()
                ) : (
                  <span className="t-body text-ink-3">—</span>
                )}
              </div>
              <Fact label="Date handed over" value={position.sourceRef ? null : longDay(position.handedOverAt ?? position.createdAt)} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-[22px]">
          <Card
            title="Requirement"
            right={
              <span className="flex items-center gap-2">
                <StatusChip label={requirement ? "Recorded" : "Not recorded"} tone={requirement ? "ok" : "warn"} />
                {menu("requirement")}
              </span>
            }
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
            right={
              <span className="flex items-center gap-2">
                <StatusChip label={position.jdApprovedAt ? "Approved" : "Waiting"} tone={position.jdApprovedAt ? "ok" : "warn"} />
                {menu("requirement", [{ label: "Open the description", href: panelHref(path, { view: "overview" }, "jd") }])}
              </span>
            }
          >
            <div className="flex items-end justify-between gap-3">
              <p className="t-small text-ink-3">{position.jdApprovedAt ? `Approved · ${longDay(position.jdApprovedAt)}` : "Not approved yet"}</p>
              <Link scroll={false} href={panelHref(path, { view: "overview" }, "jd")} className={linkBtn}>
                Open JD <Icon name="arrow-right" size={13} />
              </Link>
            </div>
          </Card>
          <Card title="Adverts" right={menu("adverts")}>
            <div className="flex flex-col">
              {advert("LinkedIn", position.linkedInUrl ? "Posted" : "Not posted", position.linkedInUrl ? "ok" : "neutral", position.linkedInUrl ?? undefined, "View post")}
              {advert("TopJobs", topJobs ? topJobs.state[0].toUpperCase() + topJobs.state.slice(1) : "Not ordered", topJobs?.state === "live" ? "ok" : "neutral", `${path}?view=requirement`, "View advert")}
              {advert("Talent Pulse", null, "neutral", "/talent-pulse", "Open")}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-[22px] pg-lg:grid-cols-3">
        <Card title="Position timeline" right={menu("position")}>
          <div className="flex flex-col">
            <Row label="Position opened" value={c.dates.created ? longDay(c.dates.created) : null} />
            {c.dates.placed && <Row label="Position placed" value={longDay(c.dates.placed)} />}
            <Row label="Position handed over" value={position.sourceRef ? null : longDay(position.handedOverAt ?? position.createdAt)} />
            <Row label="JD approved" value={position.jdApprovedAt ? longDay(position.jdApprovedAt) : null} />
            <Row label="First CV shared" value={firstCv ? longDay(firstCv) : null} />
            <Row label="Last candidate activity" value={lastActivity ? longDay(lastActivity) : null} />
          </div>
        </Card>
        <Card title="Position performance" className="bg-bg-brand">
          <div className="flex flex-col">
            <Row label="Days open" value={c.daysOpen === null ? null : `${c.daysOpen} days`} />
            <Row label="Days since last activity" value={lastActivity ? `${Math.max(0, Math.floor((now - lastActivity) / DAY))} days` : null} />
            <Row label="Sets" value={sl.sets} />
            <Row label="Total CVs shared" value={cvsShared} />
            <Row label="Client-approved candidates" value={approved} />
            <Row label="Offered / Placed" value={n.placed.of ? `${sl.offered} of ${n.placed.of}` : sl.offered} />
            <Row label="Joined" value={sl.joined} />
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
            <div className="flex flex-wrap items-center gap-3">
              {c.mayManage && ["in", "call"].includes(guaranteeColumn(guarantee, now)) && (
                <Link scroll={false} href={panelHref(path, { view: "overview" }, "record-leaver", guarantee.id)} className={linkBtn}>
                  Record a leaver
                </Link>
              )}
              {can(c.me, "money.manage") && (
                <Link href="/guarantees" className="t-small text-brand hover:underline">
                  Open the follow-up tracker
                </Link>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

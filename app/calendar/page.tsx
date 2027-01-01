import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { Card, PageTitle, StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel from "@/app/ui/Panel";
import { PanelMsg } from "@/app/ui/PanelBack";
import CopyButton from "@/app/(clients)/CopyButton";
import { ExternalInterviewForm, InternalInterviewForm } from "./StartInterviewForms";
import { desk, switchedOn, textOf } from "@/data/desk";
import { sampleCalendarItems } from "@/data/sampleCalendar";
import { listEvents, teamsFake } from "@/lib/graphCalendar";
import { wantsSampleDesk } from "@/lib/firstRun";
import {
  CALENDAR_CATEGORY_FILTERS,
  CALENDAR_WHO_FILTERS,
  calendarItems,
  clockOf,
  dayWord,
  filterCalendarCards,
  kindFrom,
  outlookItems,
  saturdayAfter,
  weekLabel,
  whoFrom,
  type CalendarEventItem,
  type CalendarKind,
  type CalendarKindFilter,
  type CalendarWho,
} from "@/lib/calendarBoard";
import { contactsFor } from "@/lib/contacts";
import { colomboDateTimeInput, defaultHiringInterviewAt, hiringInterviewersFrom, problemWithBookingStage } from "@/lib/hiring";
import { FORMAT_MEANINGS, inviteWaiting, weekDays, type InterviewFormat } from "@/lib/interviews";
import { FLAG_TONE, flagOf } from "@/lib/interviewSummary";
import { closeHref, panelHref } from "@/lib/panel";
import { can, isLeadRole } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/** The card colours of the frame, one per kind. */
const KIND_STYLE: Record<CalendarKind, { box: string; clock: string; dot: string; border: string; selectedBorder: string; legend: string }> = {
  client: { box: "bg-info-soft", clock: "text-info", dot: "bg-info", border: "border-info/25", selectedBorder: "border-info", legend: "Client interview" },
  internal: { box: "bg-violet-soft", clock: "text-violet", dot: "bg-violet", border: "border-violet/25", selectedBorder: "border-violet", legend: "Internal interview" },
  joining: { box: "bg-bg-ok", clock: "text-success", dot: "bg-success", border: "border-success/25", selectedBorder: "border-success", legend: "Joining day" },
  meeting: { box: "bg-followup-soft", clock: "text-followup", dot: "bg-followup", border: "border-followup/25", selectedBorder: "border-followup", legend: "Client meeting" },
  outlook: { box: "bg-warn-soft", clock: "text-warn", dot: "bg-warn", border: "border-warn/25", selectedBorder: "border-warn", legend: "Teams / Outlook" },
};

// Whose Teams / Outlook calendar the Team view reads (30 Nov): operational Ops people (excludes Admins).
const OPS_CALENDAR_ROLES = new Set(["ops_owner", "ops_lead"]);

type CalendarEvent = CalendarEventItem;

/**
 * K1 · Calendar. The week of client interviews, intro/requirement meetings, and joining days,
 * Monday to Saturday, with the selected item on the right, unbooked interviews below it, and a
 * 680px `?panel=start-interview` drawer to start a new interview right from the calendar.
 * Internal interviews are the booked applicants of Scoops & vacancies.
 */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string; weekOffset?: string; msg?: string; show?: string; who?: string; kind?: string; on?: string; panel?: string; view?: string; hiring?: string; client?: string; mode?: string; status?: string; from?: string; to?: string; bookedOn?: string; bookedBy?: string }>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  const { weekOffset: raw = "0", msg, show, on, panel } = sp;
  const offset = Number.parseInt(raw, 10) || 0;
  const who = whoFrom(sp.who, show);
  const kind = kindFrom(sp.kind, show);
  const mayManage = can(me, "client.manage");
  // The table view moved into each position's Interviews tab (21 Dec, Asma); the Calendar is the week.
  const table = false;
  // One team member's week, for a Lead (review item 10). Anyone else is ignored.
  const lead = isLeadRole(me);
  const person = lead ? sp.person : undefined;

  const here = (o: { weekOffset?: number; who?: CalendarWho; kind?: CalendarKindFilter; on?: string; person?: string }) => {
    const q = new URLSearchParams();
    const w = o.weekOffset ?? offset;
    if (w) q.set("weekOffset", String(w));
    const nextWho = o.who ?? who;
    if (nextWho !== "team") q.set("who", nextWho);
    const nextKind = o.kind ?? kind;
    if (nextKind !== "all") q.set("kind", nextKind);
    const nextPerson = o.who ? undefined : (o.person ?? person);
    if (nextPerson) q.set("person", nextPerson);
    if (o.on) q.set("on", o.on);
    const s = q.toString();
    return "/calendar" + (s ? "?" + s : "");
  };

  const db = await desk();
  const now = Date.now();
  const week = weekDays(now, offset);
  const days = [...week.days, saturdayAfter(week.days[4].endMs, now)];

  // Each person's own Teams / Outlook week (30 Nov), read only when Teams is on and the filter wants it.
  // listEvents never throws and gives up after 2.5s, so Microsoft cannot hang the page.
  let outlookProblem: string | undefined;
  let outlook: CalendarEvent[] = [];
  if ((kind === "all" || kind === "outlook") && (teamsFake() || switchedOn(db, "switch.teamsEnabled"))) {
    const people = person
      ? db.members.filter((m) => m.id === person && m.email)
      : who === "mine" ? [me] : db.members.filter((m) => m.active && m.email && (m.id === me.id || OPS_CALENDAR_ROLES.has(m.role)));
    const from = new Date(days[0].startMs).toISOString();
    const to = new Date(days[5].endMs).toISOString();
    const read = await Promise.all(people.map(async (m) => ({ memberId: m.id, name: m.name, ...(await listEvents(m.email, from, to)) })));
    outlookProblem = read.find((r) => r.problem)?.problem;
    outlook = outlookItems(read, db);
  }

  const all: CalendarEvent[] = [...calendarItems(db), ...outlook].map((ev) => ({
    ...ev,
    href: ev.kind === "client" ? here({ on: ev.id }) : ev.href,
  }));
  if (wantsSampleDesk(process.env)) {
    all.push(...sampleCalendarItems(now, me.id));
  }
  const cards = filterCalendarCards(all, { who, kind, person }, me.id);
  const booked = cards.filter((c) => c.when !== null).sort((a, b) => (a.when as number) - (b.when as number));
  const notBooked = cards.filter((c) => c.iv && c.status?.needsTime && c.when === null);

  // Any item can be picked (v6 K1): a click selects it and the card on the right says what it is. Nothing is
  // chosen for you but the first client interview of the week, as before.
  const selected =
    booked.find((c) => c.id === on) ??
    booked.find((c) => c.iv && c.when! >= week.days[0].startMs && c.when! < days[5].endMs) ??
    null;
  const selectedIv = selected?.iv ? selected : null;
  const selectedOther = selected && !selected.iv ? selected : null;

  const roleLink = (c: CalendarEvent, p: string) => (c.positionId && c.iv ? `/positions/${c.positionId}?view=interviews&panel=${p}&on=${c.iv.id}` : null);
  const roundWord = (c: CalendarEvent) => (c.iv && c.iv.round > 1 ? "Round " + c.iv.round : "First round");

  // Team view for a Lead/Admin/Director: each task box shows the assigned person (30 Dec).
  const showOwnerTag = lead && who === "team" && !person;
  const memberById = new Map(db.members.map((m) => [m.id, m]));

  const openPositions = db.positions.filter((p) => p.stage !== "closed" && Boolean(p.openingTaId));
  const clientChoices = db.clients
    .map((c) => ({
      id: c.id,
      name: c.name,
      emails: contactsFor({ client: c.contacts }).map((x) => x.email).join(", "),
      roles: openPositions.filter((p) => p.clientId === c.id).map((p) => ({ openingTaId: p.openingTaId as string, title: p.title })),
    }))
    .filter((c) => c.roles.length > 0);
  const vacancyChoices = (db.vacancies ?? [])
    .map((v) => ({
      id: v.id,
      title: v.title,
      applicants: (db.applicants ?? []).filter((a) => a.vacancyId === v.id && !problemWithBookingStage(a.stage)).map((a) => ({ id: a.id, name: a.name, email: a.email ?? "" })),
    }))
    .filter((v) => v.applicants.length > 0);
  const internal = sp.hiring === "internal";
  const hiringHref = (hiring: string) => {
    const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => Boolean(e[1])));
    q.delete("msg");
    q.set("hiring", hiring);
    return "/calendar?" + q.toString();
  };

  return (
    <div className="flex flex-col gap-[22px]">
      <PageTitle
        title="Calendar"
        sub="Your week and the team's · Teams meetings created inside Ops · Color-coded by event type"
        right={
          <div className="flex flex-wrap items-center gap-3">
            {!table && (
              <div className="inline-flex items-center gap-1 rounded-full bg-sunk px-1.5 py-1">
                <Link href={here({ weekOffset: offset - 1 })} aria-label="Earlier week" className="flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-surface hover:text-ink">
                  <Icon name="chevron-left" size={16} />
                </Link>
                <span className="px-2 text-[12.5px] font-medium text-ink">{weekLabel(week.days[0].startMs)}</span>
                <Link href={here({ weekOffset: offset + 1 })} aria-label="Later week" className="flex size-8 items-center justify-center rounded-full text-ink-2 hover:bg-surface hover:text-ink">
                  <Icon name="chevron-right" size={16} />
                </Link>
              </div>
            )}
            {mayManage && (
              <Link href={panelHref("/calendar", sp, "start-interview")} scroll={false} className={pillPrimary}>
                <Icon name="plus" size={15} />
                Start interview
              </Link>
            )}
          </div>
        }
      />
      {msg && (
        <p role="status" className="t-body rounded-[18px] bg-sunk px-5 py-3">
          {msg}
        </p>
      )}

      {outlookProblem && !table && (
        <p role="status" className="t-small rounded-[18px] bg-warn-soft px-5 py-3 text-warn">
          Teams / Outlook events are missing from this week: {outlookProblem}
        </p>
      )}
      <nav className={"flex flex-wrap items-center gap-2 rounded-[20px] border border-card-line bg-surface px-4 py-2.5 shadow-card" + (table ? " hidden" : "")} aria-label="Show">
        <div className="flex flex-wrap items-center gap-1 rounded-full bg-sunk p-1">
          {CALENDAR_WHO_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={here({ who: f.key })}
              aria-current={f.key === who && !person ? "page" : undefined}
              className={"whitespace-nowrap rounded-full px-3.5 py-1 text-[12px] font-medium transition-colors " + (f.key === who && !person ? "bg-ink text-ink-inverse shadow-xs" : "text-ink-2 hover:text-ink")}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <span className="h-4 w-px bg-rule" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-1.5">
          {CALENDAR_CATEGORY_FILTERS.map((f) => {
            const on = f.key === kind;
            const styleKind: CalendarKind | null =
              f.key === "all" ? null : f.key === "meetings" ? "meeting" : f.key;
            const st = styleKind ? KIND_STYLE[styleKind] : null;
            return (
              <Link
                key={f.key}
                href={here({ kind: f.key })}
                aria-current={on ? "page" : undefined}
                className={
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors " +
                  (on
                    ? "bg-info text-white"
                    : st
                      ? st.box + " " + st.clock + " hover:brightness-95"
                      : "bg-sunk text-ink-2 hover:bg-shell hover:text-ink")
                }
              >
                {st && <span aria-hidden="true" className={"size-1.5 rounded-full " + (on ? "bg-white" : st.dot)} />}
                {f.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className={"flex flex-col items-start gap-[20px] pg-xl:flex-row" + (table ? " hidden" : "")}>
        <div className="w-full min-w-0 flex-1">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 pg-xl:grid-cols-6">
              {days.map((day) => {
                const there = booked.filter((c) => c.when! >= day.startMs && c.when! < day.endMs);
                return (
                  <div key={day.name} className={"flex min-h-[140px] flex-col gap-2.5 rounded-[18px] border bg-surface p-3 shadow-card-plain pg-xl:min-h-[540px] " + (day.isToday ? "border-info/35" : "border-card-line")}>
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <p className={"text-[13px] font-medium " + (day.isToday ? "text-info" : "text-ink")}>
                        {day.name} {day.dayNum}
                      </p>
                      {day.isToday && (
                        <span className="rounded-full bg-info-soft px-2 py-0.5 text-[10.5px] font-medium text-info">
                          Today
                        </span>
                      )}
                    </div>
                    <div className="h-px bg-rule" />
                    {there.length === 0 && <p className="px-0.5 text-[11.5px] text-ink-3">No events</p>}
                    {there.map((c) => {
                      const st = KIND_STYLE[c.kind];
                      const isSel = selected?.id === c.id;
                      const owner = showOwnerTag && c.ownerId ? memberById.get(c.ownerId) : undefined;
                      return (
                        <Link
                          key={c.id}
                          href={here({ on: c.id })}
                          scroll={false}
                          className={`flex flex-col gap-0.5 rounded-[14px] border-2 px-3 py-2.5 ${st.box} ${isSel ? st.selectedBorder : st.border}`}
                        >
                          <span className="flex items-center justify-between gap-1.5">
                            <span className={"t-small " + st.clock}>
                              {c.kind === "joining" && clockOf(c.when!) === "00:00" ? "All day" : clockOf(c.when!)}
                            </span>
                            {owner && (
                              <span className="shrink-0 rounded-full bg-surface/80 px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-2">
                                {owner.name.split(" ")[0]}
                              </span>
                            )}
                          </span>
                          <span className="t-body-m">{c.title}</span>
                          <span className="t-small text-ink-3">{c.sub}</span>
                          {c.iv?.state === "agreed" && <StatusChip label={inviteWaiting(c.iv) ? "Invite not sent" : "Not booked yet"} tone="warn" />}
                          {c.iv && c.iv.state !== "agreed" && flagOf(c.iv) && (
                            <StatusChip label={flagOf(c.iv) === "withdrawal" ? "Withdrew" : "Rescheduled"} tone={FLAG_TONE[flagOf(c.iv)!]} />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            {booked.length === 0 && (
              <p className="t-small text-ink-3">
                {kind === "internal"
                  ? "No internal interviews are booked yet."
                  : "Nothing is booked for this filter yet."}
              </p>
            )}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-5 pg-xl:w-[390px]">
          {selectedIv && selectedIv.iv && (
            <section className="flex flex-col gap-3.5 rounded-[24px] border border-card-line bg-surface px-6 py-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-info-soft px-3 py-1 text-[11.5px] font-medium text-info">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-info" />
                  Client Interview · {roundWord(selectedIv)}
                </span>
                <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium " + (selectedIv.iv.state === "reconfirmed" ? "bg-bg-brand text-brand" : "bg-warn-soft text-warn")}>
                  {selectedIv.iv.state === "reconfirmed" ? "Confirmed" : selectedIv.status?.label}
                </span>
              </div>
              <div className="border-b border-rule pb-3">
                <Link href={`/interviews/${selectedIv.iv.id}`} className="text-[20px] font-medium leading-7 text-ink hover:underline">
                  {selectedIv.iv.candidateName}
                </Link>
                <p className="t-small mt-0.5 text-ink-2">
                  {selectedIv.roleTitle} · {selectedIv.clientName}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 text-[13px]">
                <div>
                  <p className="text-[11.5px] text-ink-3">Schedule Time</p>
                  <p className="font-medium text-ink">{dayWord(selectedIv.when!)} · {clockOf(selectedIv.when!)} (Sri Lanka)</p>
                </div>
                <div>
                  <p className="text-[11.5px] text-ink-3">Mode</p>
                  <p className="font-medium text-ink">{FORMAT_MEANINGS[selectedIv.iv.format as InterviewFormat] ?? selectedIv.iv.format}</p>
                </div>
                {selectedIv.iv.interviewers.length > 0 && (
                  <div>
                    <p className="text-[11.5px] text-ink-3">Panel</p>
                    <p className="font-medium text-ink">{selectedIv.iv.interviewers.join(", ")}</p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                {selectedIv.positionId && (
                  <Link href={`/positions/${selectedIv.positionId}?view=interviews`} className="inline-flex flex-1 items-center justify-center rounded-full bg-brand px-4 py-2 text-[12.5px] font-medium text-white hover:bg-brand-strong">
                    Open Position ›
                  </Link>
                )}
                {selectedIv.iv.state === "booked" && roleLink(selectedIv, "reconfirm") && (
                  <Link href={roleLink(selectedIv, "reconfirm")!} className="inline-flex items-center justify-center rounded-full bg-bg-brand px-4 py-2 text-[12.5px] font-medium text-brand hover:brightness-95">
                    Reconfirmed
                  </Link>
                )}
                {roleLink(selectedIv, "find-a-time") && (
                  <Link href={roleLink(selectedIv, "find-a-time")!} className="inline-flex flex-1 items-center justify-center rounded-full bg-warn-soft px-4 py-2 text-[12.5px] font-medium text-warn hover:brightness-95">
                    Reschedule
                  </Link>
                )}
              </div>
            </section>
          )}
          {selectedOther && (
            <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
              <p className="t-micro text-ink-3">Selected</p>
              <p className="t-h2">{selectedOther.title}</p>
              <p className="t-body-m">
                {dayWord(selectedOther.when!)}
                {selectedOther.kind === "joining" ? "" : ", " + clockOf(selectedOther.when!)}
              </p>
              <p className="t-small text-ink-3">
                {selectedOther.sub}. {KIND_STYLE[selectedOther.kind].legend}.
              </p>
              {selectedOther.kind === "outlook" ? (
                selectedOther.href && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a href={selectedOther.href} target="_blank" rel="noreferrer" className={pillPrimary}>
                      Join in Teams
                    </a>
                    <CopyButton text={selectedOther.href} label="Copy link" tone="pill" />
                  </div>
                )
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {selectedOther.joinUrl && (
                    <>
                      <a href={selectedOther.joinUrl} target="_blank" rel="noreferrer" className={pillPrimary}>
                        Join in Teams
                      </a>
                      <CopyButton text={selectedOther.joinUrl} label="Copy link" tone="pill" />
                    </>
                  )}
                  <Link href={selectedOther.href} className={selectedOther.joinUrl ? pillSecondary : pillPrimary}>
                    Open
                  </Link>
                </div>
              )}
            </section>
          )}
          {notBooked.map((c) => (
            <section key={c.id} className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
              <p className="t-micro text-ink-3">Not booked yet</p>
              <p className="t-body-m">{c.title}</p>
              <p className="t-small text-ink-3">
                {roundWord(c)} · {c.clientName} · {c.roleTitle}.
                {c.iv && c.iv.slots.length > 0 ? " Offered: " + c.iv.slots.map((s) => dayWord(s) + " at " + clockOf(s)).join(" or ") + "." : ""}
              </p>
              {roleLink(c, "find-a-time") && (
                <div className="pt-1">
                  <Link href={roleLink(c, "find-a-time")!} className={pillSecondary}>
                    Find a time
                  </Link>
                </div>
              )}
            </section>
          ))}
          {!selected && notBooked.length === 0 && (
            <section className="flex flex-col gap-2 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
              <p className="t-micro text-ink-3">Selected</p>
              <p className="t-small text-ink-3">Nothing selected. Pick an item in the week.</p>
            </section>
          )}
        </aside>
      </div>

      {panel === "start-interview" && mayManage && (
        <Panel
          step
          kicker="Calendar Drawer · ?panel=start-interview"
          kickerTone="info"
          title="Start a new interview"
          sub="Creates Microsoft Teams link & sends invites directly inside Ops"
          closeHref={closeHref("/calendar", sp)}
        >
          <PanelMsg />
          {/* Chips, not PillTabs: a page has one sliding tab bar, and it is Week / Table. */}
          <nav className="flex flex-wrap gap-2 pb-4" aria-label="Whose hiring">
            {(["external", "internal"] as const).map((k) => {
              const on = (k === "internal") === internal;
              return (
                <Link
                  key={k}
                  href={hiringHref(k)}
                  replace
                  scroll={false}
                  aria-current={on ? "true" : undefined}
                  className={"rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors " + (on ? "bg-info text-white" : "bg-sunk text-ink-2 hover:bg-shell")}
                >
                  {k === "external" ? "External Client Interview" : "Internal Hiring Interview"}
                </Link>
              );
            })}
          </nav>
          {internal ? (
            <InternalInterviewForm
              key="internal"
              vacancies={vacancyChoices}
              interviewers={hiringInterviewersFrom(textOf(db, "hiring.interviewers", ""), db.members)}
              defaultAt={colomboDateTimeInput(defaultHiringInterviewAt(now, db.holidays.map((h) => h.date)))}
              close={closeHref("/calendar", sp)}
            />
          ) : (
            <ExternalInterviewForm key="external" clients={clientChoices} close={closeHref("/calendar", sp)} />
          )}
        </Panel>
      )}
    </div>
  );
}

/** The team's Excel sheet columns, in its order (18 Dec). */


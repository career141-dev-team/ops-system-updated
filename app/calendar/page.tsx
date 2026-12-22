import Link from "next/link";
import { redirect } from "next/navigation";

import Icon from "@/app/Icon";
import { Card, DataTable, PageTitle, StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel from "@/app/ui/Panel";
import { PanelMsg } from "@/app/ui/PanelBack";
import CopyButton from "@/app/(clients)/CopyButton";
import { ExternalInterviewForm, InternalInterviewForm } from "./StartInterviewForms";
import { desk, switchedOn, taRosterPeople, textOf } from "@/data/desk";
import { listEvents, teamsFake } from "@/lib/graphCalendar";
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
import { FORMAT_MEANINGS, weekDays, type InterviewFormat } from "@/lib/interviews";
import { FLAG_FILL, FLAG_ROW, FLAG_TONE, SHEET_COLUMNS, SUMMARY_MODES, SUMMARY_STATUSES, filterSummary, flagOf, flagOfStatus, sheetCells, summaryRows } from "@/lib/interviewSummary";
import CopyTableImage from "./CopyTableImage";
import { colomboDate } from "@/lib/calendar";
import { closeHref, panelHref } from "@/lib/panel";
import { can, isLeadRole } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/** The card colours of the frame, one per kind. */
const KIND_STYLE: Record<CalendarKind, { box: string; clock: string; dot: string; legend: string }> = {
  client: { box: "bg-info-soft", clock: "text-info", dot: "bg-info", legend: "Client interview" },
  internal: { box: "bg-violet-soft", clock: "text-violet", dot: "bg-violet", legend: "Internal interview" },
  joining: { box: "bg-brand-soft", clock: "text-brand", dot: "bg-brand", legend: "Joining day" },
  meeting: { box: "bg-sunk", clock: "text-ink-2", dot: "bg-ink-2", legend: "Client meeting" },
  outlook: { box: "bg-warn-soft", clock: "text-warn", dot: "bg-warn", legend: "Teams / Outlook" },
};

// Whose Teams / Outlook calendar the Team view reads (30 Nov): the people who run the desk.
const OPS_CALENDAR_ROLES = new Set(["ops_owner", "ops_lead", "admin"]);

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
  const table = sp.view === "table";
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
        sub="Your week and the team's"
        tabs={[
          { key: "week", label: "Week view", href: here({}) },
          { key: "table", label: "Table view", href: "/calendar?view=table" },
        ]}
        active={table ? "table" : "week"}
        right={
          <div className="flex flex-wrap items-center gap-3">
            {mayManage && (
              <Link href={panelHref("/calendar", sp, "start-interview")} scroll={false} className={pillPrimary}>
                <Icon name="plus" size={16} />
                Start a Discussion
              </Link>
            )}
            {!table && (
              <>
                <Link href={here({ weekOffset: offset - 1 })} aria-label="Earlier week" className="flex size-10 items-center justify-center rounded-full border border-rule bg-surface hover:bg-sunk">
                  <Icon name="chevron-left" size={18} />
                </Link>
                <span className="t-body-m">{weekLabel(week.days[0].startMs)}</span>
                <Link href={here({ weekOffset: offset + 1 })} aria-label="Later week" className="flex size-10 items-center justify-center rounded-full border border-rule bg-surface hover:bg-sunk">
                  <Icon name="chevron-right" size={18} />
                </Link>
              </>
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
      {table && <InterviewTable db={db} now={now} sp={sp} me={me} />}
      <nav className={"flex flex-wrap items-center gap-3" + (table ? " hidden" : "")} aria-label="Show">
        <div className="flex flex-wrap items-center gap-1.5">
          {CALENDAR_WHO_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={here({ who: f.key })}
              aria-current={f.key === who && !person ? "page" : undefined}
              className={"t-label whitespace-nowrap rounded-full px-3.5 py-[7px] " + (f.key === who && !person ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
            >
              {f.label}
            </Link>
          ))}
        </div>
        {lead && (
          <div className="flex flex-wrap items-center gap-1.5">
            {db.members.filter((m) => m.active && m.id !== me.id && OPS_CALENDAR_ROLES.has(m.role)).map((m) => (
              <Link
                key={m.id}
                href={here({ person: m.id })}
                aria-current={m.id === person ? "page" : undefined}
                className={"t-label whitespace-nowrap rounded-full px-3.5 py-[7px] " + (m.id === person ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
              >
                {m.name.split(" ")[0]}
              </Link>
            ))}
          </div>
        )}
        <span className="h-4 w-px bg-rule" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-1.5">
          {CALENDAR_CATEGORY_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={here({ kind: f.key })}
              aria-current={f.key === kind ? "page" : undefined}
              className={"t-label whitespace-nowrap rounded-full px-3.5 py-[7px] " + (f.key === kind ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </nav>

      <div className={"flex flex-col items-start gap-[22px] pg-xl:flex-row" + (table ? " hidden" : "")}>
        <div className="w-full min-w-0 flex-1">
          <Card className="gap-[18px] !p-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 pg-xl:grid-cols-6">
              {days.map((day) => {
                const there = booked.filter((c) => c.when! >= day.startMs && c.when! < day.endMs);
                return (
                  <div key={day.name} className="flex min-h-[120px] flex-col gap-2 pg-xl:min-h-[560px] pg-xl:border-l pg-xl:border-rule pg-xl:pl-3 pg-xl:first:border-l-0 pg-xl:first:pl-0">
                    <div className={"flex flex-col gap-0.5 rounded-[14px] px-2.5 py-2 " + (day.isToday ? "bg-brand-soft text-brand" : "")}>
                      <p className={"t-micro " + (day.isToday ? "" : "text-ink-3")}>{day.name}</p>
                      <p className={"t-h2 " + (day.isToday ? "" : "text-ink")}>{day.dayNum}</p>
                    </div>
                    <div className="h-px bg-rule" />
                    {there.map((c) => {
                      const st = KIND_STYLE[c.kind];
                      const isSel = selected?.id === c.id;
                      return (
                        <Link
                          key={c.id}
                          href={here({ on: c.id })}
                          scroll={false}
                          className={`flex flex-col gap-0.5 rounded-[14px] px-3 py-2.5 ${st.box} ${isSel ? "border-2 border-info" : "border-2 border-transparent"}`}
                        >
                          <span className={"t-small " + st.clock}>
                            {c.kind === "joining" && clockOf(c.when!) === "00:00" ? "All day" : clockOf(c.when!)}
                          </span>
                          <span className="t-body-m">{c.title}</span>
                          <span className="t-small text-ink-3">{c.sub}</span>
                          {c.iv && flagOf(c.iv) && (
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
            <div className="flex flex-wrap items-center gap-5">
              {(Object.keys(KIND_STYLE) as CalendarKind[]).map((k) => (
                <span key={k} className="t-small flex items-center gap-1.5 text-ink-3">
                  <span className={"size-2 rounded-[4px] " + KIND_STYLE[k].dot} />
                  {KIND_STYLE[k].legend}
                </span>
              ))}
            </div>
          </Card>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-5 pg-xl:w-[360px]">
          {selectedIv && selectedIv.iv && (
            <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
              <p className="t-micro text-ink-3">Selected</p>
              <Link href={`/interviews/${selectedIv.iv.id}`} className="t-h2 hover:underline">
                {selectedIv.iv.candidateName}
              </Link>
              <p className="t-body-m">
                {roundWord(selectedIv)} · {dayWord(selectedIv.when!)}, {clockOf(selectedIv.when!)}
              </p>
              <p className="t-small text-ink-3">
                {selectedIv.clientName} · {selectedIv.roleTitle}. {FORMAT_MEANINGS[selectedIv.iv.format as InterviewFormat] ?? selectedIv.iv.format}
                {selectedIv.iv.interviewers.length > 0 ? ", with " + selectedIv.iv.interviewers.join(", ") : ""}.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className={"t-label inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 " + (selectedIv.iv.state === "reconfirmed" ? "bg-brand-soft text-brand" : "bg-warn-soft text-warn")}>
                  <span className={"size-1.5 rounded-[3px] " + (selectedIv.iv.state === "reconfirmed" ? "bg-brand" : "bg-warn")} />
                  {selectedIv.iv.state === "reconfirmed" ? "Client reconfirmed" : selectedIv.status?.label}
                </span>
              </div>
              <div className="flex gap-2.5 pt-1">
                {selectedIv.iv.state === "booked" && roleLink(selectedIv, "reconfirm") && (
                  <Link href={roleLink(selectedIv, "reconfirm")!} className={pillPrimary}>
                    Reconfirmed
                  </Link>
                )}
                {roleLink(selectedIv, "find-a-time") && (
                  <Link href={roleLink(selectedIv, "find-a-time")!} className={pillSecondary}>
                    Move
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
          boxed
          kicker="Calendar"
          title="Start a Discussion"
          sub="Say whose hiring it is, who it is for, and when."
          closeHref={closeHref("/calendar", sp)}
        >
          <PanelMsg />
          {/* Chips, not PillTabs: a page has one sliding tab bar, and it is Week / Table. */}
          <nav className="flex flex-wrap gap-1.5 pb-4" aria-label="Whose hiring">
            {(["external", "internal"] as const).map((k) => {
              const on = (k === "internal") === internal;
              return (
                <Link
                  key={k}
                  href={hiringHref(k)}
                  replace
                  scroll={false}
                  aria-current={on ? "true" : undefined}
                  className={"t-label rounded-full px-3.5 py-[7px] " + (on ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}
                >
                  {k === "external" ? "External (client)" : "Internal (Career141)"}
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

/**
 * The interview summary (23 Nov): every client and internal interview as a row, filterable, in the team's words.
 * 18 Dec: the team's whole Excel sheet ("CLIENT INTERVIEW SUMMERY SHEET"), column for column, read from the
 * bookings, so "what I booked today" is one screenshot or one copy into the WhatsApp group, and nobody types it twice.
 */
async function InterviewTable({
  db,
  now,
  sp,
  me,
}: {
  db: Awaited<ReturnType<typeof desk>>;
  now: number;
  sp: { client?: string; mode?: string; status?: string; from?: string; to?: string; bookedOn?: string; bookedBy?: string };
  me: { id: string; name: string };
}) {
  const roster = await taRosterPeople(db);
  const taNameOf = (id: string) => (roster.ok ? roster.data : []).find((p) => p.id === id)?.fullName.split(" ")[0] ?? null;
  const all = summaryRows(db, now, taNameOf);
  const rows = filterSummary(all, { client: sp.client, mode: sp.mode, status: sp.status, from: sp.from, to: sp.to, bookedOn: sp.bookedOn, bookedBy: sp.bookedBy });
  const today = colomboDate(now);
  const field = "rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none";
  const nameOf = (id: string | null) => db.members.find((m) => m.id === id)?.name ?? "";
  const mineToday = sp.bookedBy === me.id && sp.bookedOn === today;
  const title =
    "Interviews" +
    (sp.bookedBy || sp.bookedOn ? " booked" : "") +
    (sp.bookedBy ? " by " + nameOf(sp.bookedBy) : "") +
    (sp.bookedOn ? " on " + dayWord(Date.parse(sp.bookedOn + "T12:00:00+05:30")) : "");
  const quick = (label: string, href: string, on: boolean) => (
    <Link href={href} className={"rounded-full px-4 py-2 text-[13px] font-medium " + (on ? "bg-ink text-surface" : "bg-sunk text-ink hover:bg-rule")}>
      {label}
    </Link>
  );
  return (
    <Card className="gap-4 !p-6">
      <div className="flex flex-wrap items-center gap-2">
        {quick("Booked by me today", `/calendar?view=table&bookedBy=${me.id}&bookedOn=${today}`, mineToday)}
        {quick("Booked today", `/calendar?view=table&bookedOn=${today}`, !sp.bookedBy && sp.bookedOn === today)}
        {quick("All interviews", "/calendar?view=table", !sp.bookedBy && !sp.bookedOn)}
      </div>
      <form method="get" action="/calendar" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value="table" />
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Client</span>
          <input name="client" defaultValue={sp.client ?? ""} placeholder="Any client" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Mode</span>
          <select name="mode" defaultValue={sp.mode ?? ""} className={field}>
            <option value="">Any</option>
            {SUMMARY_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Status</span>
          <select name="status" defaultValue={sp.status ?? ""} className={field}>
            <option value="">Any</option>
            {SUMMARY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Interview from</span>
          <input type="date" name="from" defaultValue={sp.from ?? ""} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Interview to</span>
          <input type="date" name="to" defaultValue={sp.to ?? ""} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Booked on</span>
          <input type="date" name="bookedOn" defaultValue={sp.bookedOn ?? ""} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Booked by</span>
          <select name="bookedBy" defaultValue={sp.bookedBy ?? ""} className={field}>
            <option value="">Anyone</option>
            {db.members
              .filter((m) => m.active)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <button type="submit" className={pillSecondary}>
          Filter
        </button>
        <Link href="/calendar?view=table" className="t-small pb-2 text-ink-3 hover:underline">
          Clear
        </Link>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="t-body-m">
          {title} <span className="t-small text-ink-3">· {rows.length} of {all.length}</span>
        </p>
        {rows.length > 0 && (
          <CopyTableImage
            title={title}
            fileName={"interviews-" + (sp.bookedOn ?? today)}
            columns={SHEET_COLUMNS}
            rows={rows.map(sheetCells)}
            fills={rows.map((r) => {
              const flag = flagOfStatus(r.status);
              return flag ? FLAG_FILL[flag] : null;
            })}
          />
        )}
      </div>
      <DataTable
        columns={SHEET_COLUMNS.map((label) => ({ label, className: "whitespace-nowrap !text-[13px]" }))}
        rows={rows.map((r) => {
          // Rescheduled amber, Withdrew red, on the row and its chip (21 Dec, the Ops lead).
          const flag = flagOfStatus(r.status);
          return {
          key: r.id,
          href: r.href,
          className: flag ? FLAG_ROW[flag] : "",
          cells: [
            r.client,
            r.position || "—",
            r.candidate,
            r.phone || "—",
            r.email || "—",
            r.at ? dayWord(r.at) : "—",
            r.at ? clockOf(r.at) : "—",
            r.mode ?? "—",
            flag ? <StatusChip key="s" label={r.status} tone={FLAG_TONE[flag]} /> : r.status,
            r.ta || "—",
            r.round || "—",
            r.decision || "—",
            r.nextAction || "—",
            <span key="f" className="block max-w-[220px] truncate" title={r.feedback}>
              {r.feedback || "—"}
            </span>,
            r.updatedAt ? dayWord(r.updatedAt) : "—",
          ],
          };
        })}
        empty={<p className="t-body text-ink-3">No interviews match. Clear the filters, or start one with Start a Discussion.</p>}
      />
    </Card>
  );
}

import type { CalendarEventItem } from "@/lib/calendarBoard";
import { HOUR } from "@/lib/calendar";
import { saturdayAfter } from "@/lib/calendarBoard";
import { weekDays } from "@/lib/interviews";

/** Current-week, invented calendar cards for the local sample-data run. */
export function sampleCalendarItems(now: number, ownerId: string): CalendarEventItem[] {
  const weekdays = weekDays(now).days;
  const days = [...weekdays, saturdayAfter(weekdays[4].endMs, now)];
  const at = (day: number, hour: number, minute = 0) => days[day].startMs + hour * HOUR + minute * 60_000;
  const item = (
    id: string,
    kind: CalendarEventItem["kind"],
    day: number,
    hour: number,
    title: string,
    sub: string,
    minute = 0,
  ): CalendarEventItem => ({
    id: "sample_calendar_" + id,
    kind,
    ownerId,
    when: at(day, hour, minute),
    title,
    sub,
    href: "/calendar",
  });

  const items: CalendarEventItem[] = [
    item("client_1", "client", 0, 10, "Dilshan Perera", "Senior QA Lead · Meridian Tech", 30),
    item("client_2", "client", 0, 14, "Kavindi Silva", "Fin Controller · FinCorp", 30),
    item("meeting_1", "meeting", 0, 16, "Client Sync · Apex", "Shortlist review · Teams"),
    item("internal_1", "internal", 1, 11, "Internal: TA Officer", "Hiring panel · Online"),
    item("meeting_2", "meeting", 1, 15, "Requirement Call", "Lanka Cloud · Intro"),
    item("client_3", "client", 2, 14, "Final Round · Tech Lead", "Lanka Cloud · Teams"),
    item("client_4", "client", 3, 15, "Kavindi (Resched.)", "2nd Round · FinCorp"),
  ];

  const today = days.find((day) => day.isToday);
  if (today) {
    items.push({
      id: "sample_calendar_joining_today",
      kind: "joining",
      ownerId,
      when: today.startMs,
      title: "Joining day",
      sub: "S. Perera · Meridian Tech",
      href: "/calendar",
    });
  }

  return items;
}

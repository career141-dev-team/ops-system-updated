"use client";

import { useRef } from "react";
import Icon from "@/app/Icon";

export default function InterviewFilterBar({
  q,
  date,
  vacancyId,
  status,
  vacancies,
}: {
  q: string;
  date: string;
  vacancyId: string;
  status: string;
  vacancies: { id: string; title: string }[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submit = () => formRef.current?.requestSubmit();

  const pill =
    "h-9 rounded-full border border-rule bg-surface px-3.5 text-[13px] font-medium text-ink outline-none transition-colors hover:bg-sunk focus:border-brand";

  return (
    <form ref={formRef} method="get" action="/hiring" className="flex flex-wrap items-center gap-2.5">
      <input type="hidden" name="view" value="interviews" />
      <label className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-ink-3">
          <Icon name="search" size={15} />
        </span>
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, vacancy..."
          className="h-9 w-[210px] rounded-full border border-rule bg-surface pl-9 pr-3.5 text-[13px] text-ink placeholder:text-ink-3 outline-none focus:border-brand sm:w-[240px]"
        />
      </label>

      <select name="date" defaultValue={date} onChange={submit} aria-label="Date filter" className={pill}>
        <option value="this_week">Date: This Week</option>
        <option value="today">Date: Today</option>
        <option value="upcoming">Date: Upcoming</option>
        <option value="past">Date: Past</option>
        <option value="all">Date: All</option>
      </select>

      <select name="vacancy" defaultValue={vacancyId} onChange={submit} aria-label="Vacancy filter" className={pill}>
        <option value="">Vacancy: All</option>
        {vacancies.map((v) => (
          <option key={v.id} value={v.id}>
            Vacancy: {v.title}
          </option>
        ))}
      </select>

      <select name="status" defaultValue={status} onChange={submit} aria-label="Status filter" className={pill}>
        <option value="all">Status: All</option>
        <option value="scheduled">Status: Scheduled</option>
        <option value="completed">Status: Completed</option>
        <option value="not_attended">Status: Not Attended</option>
        <option value="withdrawn">Status: Withdrawn</option>
      </select>
    </form>
  );
}

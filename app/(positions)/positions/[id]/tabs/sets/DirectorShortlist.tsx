import Link from "next/link";

import Icon from "@/app/Icon";
import { pullTaShortlistAction } from "@/app/actions/positions";
import { Avatar, Card, EmptyState, pillPrimary } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
import { noticeInWords, taCvHref } from "@/lib/positionCandidates";

import type { TabProps } from "../ctx";
import { chipBtn } from "./shared";

/**
 * The Director's shortlist from the TA System (17 Dec, owner): the people the Director chose on
 * the TA opening this position is connected to, with how to reach them and their CV. Read from TA
 * each time; nothing here is kept, so a person who moves on in TA leaves this list.
 */
export default function DirectorShortlist({ c }: Pick<TabProps, "c">) {
  const { position, taShortlist, taShortlistProblem, taStandIn, mayManage } = c;
  const path = `/positions/${position.id}`;

  if (!position.openingTaId) {
    return (
      <Card title="Director's shortlist" sub="From the TA System">
        <EmptyState title="Not connected to the TA System" icon="file">
          Paste the TA Opening ID under{" "}
          <Link href={panelHref(path, { view: "sets" }, "edit-position", "ta")} scroll={false} className="text-brand hover:underline">
            Edit → Connect to the TA System
          </Link>{" "}
          to see who the Director shortlisted.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title="Director's shortlist" sub={"From the TA System · " + taShortlist.length + (taShortlist.length === 1 ? " person" : " people")}>
      {mayManage && !taStandIn && !taShortlistProblem && (
        <form action={pullTaShortlistAction} className="mb-3 flex flex-wrap items-center gap-3">
          <input type="hidden" name="positionId" value={position.id} />
          <input type="hidden" name="back" value={path + "?view=sets"} />
          <button type="submit" className={pillPrimary}>
            Get shortlisted candidates and CVs from TA
          </button>
          <span className="t-small text-ink-3">Brings in the sets, people and CVs TA already holds for this opening, and keeps them here. Safe to press again.</span>
        </form>
      )}
      {taShortlistProblem ? (
        <p className="t-small text-warn">Could not read the TA System: {taShortlistProblem}</p>
      ) : taShortlist.length === 0 ? (
        <p className="t-small text-ink-3">Nobody is on the Director&apos;s shortlist in the TA System for this opening yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {taShortlist.map((s) => {
            const name = s.candidateName.trim() || "Name not on record";
            const facts = [
              s.candidateTitle,
              s.candidateExperience !== null ? s.candidateExperience + " yrs" : null,
              s.expectedSalary !== null ? "Expects " + s.expectedSalary.toLocaleString("en-US") : null,
              s.noticePeriodDays !== null ? "Notice " + noticeInWords(s.noticePeriodDays) : s.noticePeriodText ? "Notice " + s.noticePeriodText : null,
            ].filter(Boolean);
            const contact = [s.candidateEmail, s.candidatePhone].filter(Boolean).join(" · ");
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3.5">
                <Avatar name={name} size="40" tone="neutral" />
                <div className="flex min-w-[200px] flex-1 flex-col">
                  <Link href={`${path}/candidates/${encodeURIComponent(s.id)}`} className="t-body-m hover:underline">
                    {name}
                  </Link>
                  <span className="t-small text-ink-3">{facts.join(" · ") || "No details in TA yet"}</span>
                  <span className="t-small text-ink-2">{contact || "No contact details in TA"}</span>
                </div>
                {s.hasCv ? (
                  <a href={taCvHref(position.id, s.id)} target="_blank" rel="noreferrer" className={chipBtn}>
                    <Icon name="file" size={14} /> CV
                  </a>
                ) : (
                  <span className="t-small text-warn">No CV in TA</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

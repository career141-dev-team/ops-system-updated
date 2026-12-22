import Link from "next/link";

import { shareConsolidatedMailAction } from "@/app/actions/submissions";
import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import { Card, StatusChip, panelInput, pillPrimary } from "@/app/ui/figma";
import type { OpsSubmissionRevision } from "@/data/types";
import { CONSOLIDATED_COLUMNS, consolidatedDefaults, consolidatedMailSubject, consolidateSetCandidates } from "@/lib/consolidatedMail";
import { closeHref, panelHref } from "@/lib/panel";
import { shortDay } from "@/lib/setsBoard";

import type { TabProps } from "../ctx";

const HEAD = CONSOLIDATED_COLUMNS;
const cell = "px-2 py-2 align-top";

/** What the client reads, as a table: the same eight columns on the way out and in the history (Pic 16, 15 Dec). */
function MailTable({ rows }: { rows: { name: string; cells: React.ReactNode[] }[] }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-rule">
      <table className="t-small w-full min-w-[900px] text-left">
        <thead className="bg-sunk">
          <tr>
            {HEAD.map((h) => (
              <th key={h} className="px-2 py-2 font-medium uppercase text-ink-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {rows.map((r, i) => (
            <tr key={r.name + i}>
              <td className={cell}>{i + 1}</td>
              <td className={cell + " font-medium"}>{r.name}</td>
              {r.cells.map((x, j) => (
                <td key={j} className={cell}>
                  {x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Share Consolidated Mail, as a drawer: pick the sets, fill the eight columns the client reads, and draft it for a
 * person to approve. The people ticked in the table choose which sets start ticked here.
 * shortcut: the draft takes every person of a ticked set (the action reads sets, not people); narrow it per person when the action does.
 */
export function ConsolidatedMailPanel({ c, sp }: TabProps) {
  const { db, position, itsSets } = c;
  const path = `/positions/${position.id}`;
  const live = itsSets.filter((s) => s.state !== "withdrawn");
  const picked = ([] as string[]).concat(sp.pick ?? []);
  const startOn = (s: (typeof live)[number]) => picked.length === 0 || s.candidates.some((x) => picked.includes(x.applicationTaId));
  const people = consolidateSetCandidates(live).candidates;
  // Each box starts with what the set already holds (21 Dec, D6), so the eight columns fill from the Sets table.
  const field = (name: string, placeholder: string, value: string) => (
    <input name={name} placeholder={placeholder} defaultValue={value} className={panelInput + " !py-1.5 !text-[13px]"} aria-label={placeholder} />
  );
  return (
    <PopupBox title="Share Consolidated Mail" sub={position.title} closeHref={closeHref(path, sp)} wide>
      {live.length === 0 ? (
        <p className="t-body text-ink-3">There is no set to share yet.</p>
      ) : (
        <form action={shareConsolidatedMailAction} className="flex flex-col gap-4">
          <input type="hidden" name="positionId" value={position.id} />
          <p className="t-small text-ink-3">
            Combine the sets you tick into one email to the client: every CV attached and one table of the people. A person reads it before it goes. Notes are
            what the client reads, so never copy our internal interview notes into them.
          </p>
          <div className="flex flex-wrap gap-2">
            {live.map((s) => (
              <label key={s.id} className="t-small inline-flex cursor-pointer items-center gap-2 rounded-full bg-sunk px-3.5 py-1.5">
                <input type="checkbox" name="setIds" value={s.id} defaultChecked={startOn(s)} className="accent-ink" />
                Set {s.setNumber} · {s.candidates.length} CVs · {s.state}
              </label>
            ))}
          </div>
          <MailTable
            rows={people.map((p) => {
              const d = consolidatedDefaults(p);
              return {
                name: p.name,
                cells: [
                  field("notice_" + p.applicationTaId, "Notice", d.notice),
                  field("notes_" + p.applicationTaId, "Notes the client will read", d.notes),
                  field("company_" + p.applicationTaId, "Current company", d.company),
                  field("designation_" + p.applicationTaId, "Current designation", d.designation),
                  field("currentRem_" + p.applicationTaId, "Current remuneration", d.currentRem),
                  field("expectedRem_" + p.applicationTaId, "Expected remuneration", d.expectedRem),
                ],
              };
            })}
          />
          <p className="t-small text-ink-3">
            Subject: {consolidatedMailSubject(c.clientName, position.title)}. Every column except Notes must be filled for each person in a ticked set; nothing
            is drafted with a blank.
          </p>
          <div className="flex flex-col gap-1.5">
            <span className="t-micro text-ink-3">ATTACHMENTS</span>
            <ul className="t-small flex flex-wrap gap-2">
              {people.map((p) => (
                <li key={p.applicationTaId} className="inline-flex items-center gap-1.5 rounded-full bg-sunk px-3 py-1">
                  <Icon name="file" size={12} />
                  {p.fileId ? (db.files.find((f) => f.id === p.fileId)?.name ?? p.name + " CV") : p.name + ": no CV"}
                </li>
              ))}
            </ul>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="t-small text-ink-3">Words above the table</span>
            <input name="introText" defaultValue="Enclosed is as requested." className={panelInput} />
          </label>
          <button type="submit" className={pillPrimary + " self-start"}>
            Draft Consolidated Mail
          </button>
        </form>
      )}
    </PopupBox>
  );
}

/** Every mail shared so far, each opening to the table and the CVs exactly as they went. */
export function SubmissionHistory({ c, revisions }: { c: TabProps["c"]; revisions: OpsSubmissionRevision[] }) {
  const path = `/positions/${c.position.id}`;
  if (revisions.length === 0) return null;
  return (
    <Card title="Submission history" sub="Each consolidated mail as it was drafted. It cannot be changed afterwards.">
      <div className="flex flex-col divide-y divide-rule">
        {revisions.map((rev) => (
          <div key={rev.id} className="t-small flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <span className="t-body-m text-ink">Revision #{rev.revisionNumber}</span>
              <span className="text-ink-3">
                {" "}
                · {rev.rows.length} candidate{rev.rows.length === 1 ? "" : "s"} · {shortDay(rev.createdAt)}
              </span>
              <p className="truncate text-ink-3">{rev.subject}</p>
            </div>
            <Link scroll={false} href={panelHref(path, { view: "sets" }, "submission", rev.id)} className="text-brand hover:underline">
              View the mail and CVs
            </Link>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function SubmissionPanel({ c, sp, revisions }: TabProps & { revisions: OpsSubmissionRevision[] }) {
  const path = `/positions/${c.position.id}`;
  const rev = revisions.find((r) => r.id === sp.on);
  if (!rev) return null;
  return (
    <PopupBox
      title={`Revision #${rev.revisionNumber}`}
      sub={rev.subject}
      closeHref={closeHref(path, sp)}
      right={<StatusChip label={shortDay(rev.createdAt)} tone="neutral" />}
      wide
    >
      <MailTable
        rows={rev.rows.map((r) => ({
          name: r.name,
          cells: [r.noticePeriod, r.clientSafeNotes, r.currentCompany, r.currentDesignation, r.currentRemuneration, r.expectedRemuneration].map((x) => x || "—"),
        }))}
      />
      <div className="flex flex-col gap-1.5">
        <span className="t-micro text-ink-3">CVS THAT WENT WITH IT</span>
        <ul className="t-small flex flex-wrap gap-2">
          {rev.rows.map((r) => (
            <li key={r.applicationTaId} className="inline-flex items-center gap-2 rounded-full bg-sunk px-3 py-1">
              {r.name}
              {r.cvFileId ? (
                <>
                  <a href={`/api/files/${r.cvFileId}/view`} target="_blank" rel="noreferrer" aria-label={"View the CV of " + r.name}>
                    <Icon name="eye" size={13} />
                  </a>
                  <a href={`/api/files/${r.cvFileId}`} aria-label={"Download the CV of " + r.name}>
                    <Icon name="file" size={13} />
                  </a>
                </>
              ) : (
                <span className="text-warn">no CV</span>
              )}
            </li>
          ))}
        </ul>
      </div>
      {rev.messageId && (
        <Link href={`/messages/${rev.messageId}`} className="t-small text-brand hover:underline">
          Open the draft or sent record
        </Link>
      )}
    </PopupBox>
  );
}

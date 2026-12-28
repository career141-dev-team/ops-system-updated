import { consolidatedDefaults } from "@/lib/consolidatedMail";
import Link from "next/link";
import { Fragment } from "react";

import { recheckSetMailsAction, saveSetRemarksAction, toggleExternalShortlistAction } from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import { Card, PillTabs, StatusChip, pillBrand, pillSecondary, type Tone } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
import type { OpsSubmissionRevision } from "@/data/types";
import { fileSizeWords, filterSubmissions, sharedDay, submissionRows, type SubmissionRow, type SubmissionStatus } from "@/lib/setSubmissions";

import type { TabProps } from "../ctx";

const sel = "t-label h-9 rounded-full bg-sunk px-3 text-ink outline-none";

const TONE: Record<SubmissionStatus, Tone> = { Shortlisted: "ok", Rejected: "danger", Shared: "info" };

/**
 * Sets & CV Submissions (Pic 04, 15 Dec; Asma's columns 21 Dec, D1-D8): every CV in every set of this position with
 * who shared it, when, the file, where it stands, Ops' remarks, and the doors to make a set and share a consolidated mail.
 */
export default function Submissions({ c, sp, revisions = [] }: TabProps & { revisions?: OpsSubmissionRevision[] }) {
  const { db, position, itsSets, mayManage, taShortlist, taPeopleList } = c;
  // Everyone TA has on this position (17 Dec: two TAs can share one); a row's own TA, when set, wins.
  const positionTas = [...new Set([position.primaryTaId, ...(position.team ?? []).map((t) => t.taId)].filter((x): x is string => !!x))]
    .map((id) => taPeopleList.find((p) => p.id === id)?.fullName ?? id)
    .join(", ");
  const path = `/positions/${position.id}`;
  const live = itsSets.filter((s) => s.state !== "withdrawn");
  // TA's Director shortlist who are not in a set yet join the rows as Internal (17 Dec, owner).
  // A row with no TA of its own shows the position's TA, and the TA filter reads what is shown.
  const all = submissionRows(itsSets, taShortlist, position.id).map((r) => ({ ...r, taName: r.taName || positionTas }));
  const taNames = [...new Set(all.map((r) => r.taName).filter(Boolean))].sort();
  // D7: the email each CV went out in, newest first - a consolidated mail, else the set's own sent mail.
  const mailOf = (r: SubmissionRow): string | null => {
    const rev = revisions.find((v) => v.rows.some((x) => x.applicationTaId === r.applicationTaId));
    if (rev) return panelHref(path, { view: "sets" }, "submission", rev.id);
    const sent = live.find((s) => s.id === r.setId)?.sentMessageId;
    return sent ? `/messages/${sent}` : null;
  };
  const externalSets = live.filter((s) => s.state === "sent").length;
  const count = (f: (r: SubmissionRow) => boolean) => all.filter(f).length;

  const kind = sp.kind === "internal" || sp.kind === "external" ? sp.kind : "all";
  const status = sp.status ?? "";
  const fs = sp.fs ?? "";
  const ta = sp.ta ?? "";
  const shown = filterSubmissions(all, { q: sp.q, ta, kind, status, fs });
  const keep = { view: "sets", q: sp.q, ta: sp.ta, kind: kind === "all" ? undefined : kind, status: sp.status, fs: sp.fs };
  const tab = (key: string) => {
    const p = new URLSearchParams(Object.entries({ ...keep, kind: key === "all" ? undefined : key }).filter(([, v]) => v) as [string, string][]);
    return `${path}?${p}`;
  };

  const stat = (value: number, label: string, sub?: string, tint = "") => (
    <div key={label} className={"flex min-w-[120px] flex-1 flex-col rounded-[16px] px-4 py-3 " + tint}>
      <span className="text-[28px] font-light leading-[34px]">{value}</span>
      <span className="t-small text-ink-2">{label}</span>
      {sub && <span className="t-small text-ink-3">{sub}</span>}
    </div>
  );

  const here = `${path}?${new URLSearchParams(Object.entries(keep).filter(([, v]) => v) as [string, string][])}`;
  const consolidatedFormId = "consolidated-mail-form-" + position.id;

  return (
    <Card
      title="Sets & CV Submissions"
      sub="Track all CVs shared by the TA team, including internal and external shortlists, set-wise."
      right={
        mayManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <form action={recheckSetMailsAction}>
              <input type="hidden" name="positionId" value={position.id} />
              <input type="hidden" name="back" value={here} />
              <button type="submit" className={pillSecondary + " !px-3.5 !py-2 !text-[13px]"}>
                Check inbox for sets
              </button>
            </form>
            {/* Several sets can be open at once, on any position, confirmed by TA or not (16 Dec, owner). */}
            <Link scroll={false} href={panelHref(path, { view: "sets" }, "new-set")} className={pillBrand}>
              <Icon name="plus" size={14} /> Create Set
            </Link>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-wrap gap-2 rounded-[20px] bg-sunk p-2">
        {stat(all.length, "Total CVs shared", undefined, "bg-bg-brand")}
        {stat(count((r) => !r.external), "Internal shortlist")}
        {stat(count((r) => r.external), "External shortlist", `${externalSets} ${externalSets === 1 ? "set" : "sets"}`)}
        {stat(count((r) => r.status === "Shortlisted"), "Shortlisted")}
        {stat(count((r) => r.status === "Rejected"), "Rejected")}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs
          active={kind}
          items={[
            { key: "all", label: "All CVs", count: all.length, href: tab("all") },
            { key: "internal", label: "Internal Shortlist", count: count((r) => !r.external), href: tab("internal") },
            { key: "external", label: "External Shortlist", count: count((r) => r.external), href: tab("external") },
          ]}
        />
        <span className="t-small flex items-center gap-1.5 rounded-full bg-bg-brand px-3.5 py-2 text-ink-2">
          <Icon name="alert" size={14} /> All CVs shared by every TA are retained in the complete submission history.
        </span>
      </div>

      {/* Pic 04's five filters (21 Dec, D5). The set pills became the Set dropdown: the same ?fs= link still works. */}
      <form action={path} method="get" className="flex flex-wrap items-center gap-2.5">
        <input type="hidden" name="view" value="sets" />
        <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-full bg-sunk px-3.5">
          <Icon name="find" size={15} className="text-ink-faint" />
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search candidate name" className="t-body w-full bg-transparent outline-none placeholder:text-ink-faint" />
        </label>
        <select name="ta" defaultValue={ta} aria-label="TA" className={sel}>
          <option value="">TA: All</option>
          {taNames.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select name="fs" defaultValue={fs} aria-label="Set" className={sel}>
          <option value="">Set: All</option>
          {[...live]
            .sort((a, b) => a.setNumber - b.setNumber)
            .map((s) => (
              <option key={s.id} value={String(s.setNumber)}>
                Set {s.setNumber}
              </option>
            ))}
          {all.some((r) => r.setNumber === null) && <option value="null">Not in a set yet</option>}
        </select>
        <select name="status" defaultValue={status} aria-label="CV status" className={sel}>
          <option value="">CV Status: All</option>
          <option>Shared</option>
          <option>Shortlisted</option>
          <option>Rejected</option>
        </select>
        <select name="kind" defaultValue={kind === "all" ? "" : kind} aria-label="Shortlist type" className={sel}>
          <option value="">Shortlist Type: All</option>
          <option value="internal">Internal</option>
          <option value="external">External</option>
        </select>
        <button type="submit" className={pillSecondary + " !px-4 !py-2 !text-[13px]"}>
          Apply
        </button>
      </form>

      {/* Checkboxes bind via HTML form= so each row can have its own 1-click External Shortlist action without nesting forms. */}
      <form id={consolidatedFormId} action={path} method="get" className="hidden">
        <input type="hidden" name="view" value="sets" />
        <input type="hidden" name="panel" value="consolidated-mail" />
      </form>
      <div className="flex flex-col gap-3">
        {shown.length === 0 ? (
          <p className="t-body rounded-[18px] bg-sunk px-6 py-5 text-ink-3">
            {all.length === 0 ? "No CV has been shared yet. Approved sets from opsteam@career141.com or TA appear here." : "No CV matches this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-rule">
            <table className="t-body w-full min-w-[1100px] text-left">
              <thead className="bg-sunk">
                <tr className="t-small text-ink-2">
                  <th className="w-10 px-3 py-2.5" />
                  {["Candidate name", "Shared by", "Date shared", "CV", "CV status", "Shortlist type", "Set number", "Remarks", "Action"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => (
                  <Fragment key={r.key}>
                  <tr className="align-middle">
                    <td className="px-3 py-2.5">
                      {mayManage && r.setId && (
                        <input
                          type="checkbox"
                          form={consolidatedFormId}
                          name="pick"
                          value={r.applicationTaId}
                          aria-label={"Pick " + r.name}
                          className="accent-ink"
                        />
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`${path}/candidates/${encodeURIComponent(r.applicationTaId)}`} className="font-medium text-ink hover:text-brand hover:underline">
                        {r.name}
                      </Link>
                      {sentOf(r, itsSets) && (
                        <details className="mt-0.5">
                          <summary className="t-small cursor-pointer list-none text-brand hover:underline">Details sent</summary>
                        </details>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.taName || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2">{r.sharedAt ? sharedDay(r.sharedAt) : "—"}</td>
                    <td className="px-3 py-2.5">
                      <CvCell r={r} file={r.fileId ? db.files.find((f) => f.id === r.fileId) : undefined} />
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip label={r.status} tone={TONE[r.status]} />
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.external ? "External" : "Internal"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2">{r.setNumber === null ? "—" : "Set " + r.setNumber}</td>
                    <td className="max-w-[260px] px-3 py-2.5 text-ink-2">
                      {mayManage && r.setId ? (
                        <details>
                          <summary className="cursor-pointer list-none hover:text-ink">{r.remarks || <span className="t-small text-ink-faint">Add remarks</span>}</summary>
                          <form action={saveSetRemarksAction} className="mt-1.5 flex items-center gap-1.5">
                            <input type="hidden" name="positionId" value={position.id} />
                            <input type="hidden" name="setId" value={r.setId} />
                            <input type="hidden" name="applicationTaId" value={r.applicationTaId} />
                            <input type="hidden" name="back" value={here} />
                            <input
                              name="remarks"
                              defaultValue={r.remarks}
                              maxLength={500}
                              aria-label={"Remarks on " + r.name}
                              className="t-small h-8 min-w-0 flex-1 rounded-full bg-sunk px-3 text-ink outline-none"
                            />
                            <button type="submit" className="t-small rounded-full bg-ink px-3 py-1.5 font-medium text-ink-inverse hover:opacity-90">
                              Save
                            </button>
                          </form>
                        </details>
                      ) : (
                        r.remarks || "—"
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.setId === null && <span className="t-small text-ink-3">Add to a set below</span>}
                      {mayManage && r.setId && (
                        <form action={toggleExternalShortlistAction}>
                          <input type="hidden" name="positionId" value={position.id} />
                          <input type="hidden" name="setId" value={r.setId ?? ""} />
                          <input type="hidden" name="applicationTaId" value={r.applicationTaId} />
                          <input type="hidden" name="target" value={r.external ? "internal" : "external"} />
                          <input type="hidden" name="back" value={here} />
                          <button
                            type="submit"
                            className={
                              "t-small whitespace-nowrap rounded-full px-3 py-1.5 font-medium " +
                              (r.external
                                ? "border border-rule bg-surface text-ink-2 hover:bg-sunk"
                                : "bg-ink text-ink-inverse hover:opacity-90")
                            }
                          >
                            {r.external ? "Move to Internal" : "External Shortlist"}
                          </button>
                        </form>
                      )}
                      {mailOf(r) && (
                        <Link scroll={false} href={mailOf(r)!} className="t-small mt-1 block whitespace-nowrap text-brand hover:underline">
                          View the email
                        </Link>
                      )}
                    </td>
                  </tr>
                  {/* Opens under its row when "Details sent" is pressed (the row before has an open details). */}
                  {sentOf(r, itsSets) && (
                    <tr className="hidden bg-sunk/60 [tr:has(details[open])+&]:table-row">
                      <td />
                      <td colSpan={9} className="px-3 py-3">
                        <SentDetails lines={sentOf(r, itsSets)!} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {mayManage && all.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" form={consolidatedFormId} className={pillSecondary}>
              <Icon name="mail" size={14} /> Share Consolidated Mail
            </button>
            <span className="t-small text-ink-3">Tick the people, or none to take every set.</span>
          </div>
        )}
      </div>
    </Card>
  );
}

/** The CV as Pic 04 draws it: the file's name and size, View and Download (21 Dec, D1). */
/**
 * What the email said about this candidate (21 Dec, Asma's W2 note "CVs and email details": the candidate information and
 * notes shared in the email stay viewable from Sets) - the same fields the consolidated mail fills from.
 */
function sentOf(r: SubmissionRow, sets: TabProps["c"]["itsSets"]): [string, string][] | null {
  const c = sets.find((s) => s.id === r.setId)?.candidates.find((x) => x.applicationTaId === r.applicationTaId);
  if (!c) return null;
  const d = consolidatedDefaults(c);
  const lines: [string, string][] = [
    ["Notice", d.notice],
    ["Current company", d.company],
    ["Current designation", d.designation],
    ["Current remuneration", d.currentRem],
    ["Expected remuneration", d.expectedRem],
    ["Notes", d.notes],
  ];
  return lines.some(([, v]) => v) ? lines : null;
}

function SentDetails({ lines }: { lines: [string, string][] }) {
  return (
    <dl className="t-small grid grid-cols-[repeat(5,minmax(0,1fr))] gap-x-4 gap-y-2">
      {lines.map(([k, v]) => (
        <div key={k} className={k === "Notes" ? "col-span-5" : ""}>
          <dt className="text-ink-3">{k}</dt>
          <dd className="whitespace-pre-line text-ink">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function CvCell({ r, file }: { r: SubmissionRow; file?: { name: string; size: number } }) {
  if (r.fileId) {
    const size = fileSizeWords(file?.size);
    return (
      <span className="t-small inline-flex max-w-[280px] items-center gap-2 rounded-full border border-rule px-3 py-1">
        <Icon name="file" size={13} className="shrink-0 text-danger" />
        <span className="truncate text-ink">{file?.name ?? r.name + " CV"}</span>
        {size && <span className="shrink-0 text-ink-3">({size})</span>}
        <a href={`/api/files/${r.fileId}/view`} target="_blank" rel="noreferrer" aria-label={"View the CV of " + r.name} className="shrink-0 text-ink-2 hover:text-ink">
          <Icon name="eye" size={15} />
        </a>
        <a href={`/api/files/${r.fileId}`} aria-label={"Download the CV of " + r.name} className="shrink-0 text-ink-2 hover:text-ink">
          <Icon name="send" size={15} className="rotate-180" />
        </a>
      </span>
    );
  }
  if (r.cvHref)
    return (
      <a href={r.cvHref} target="_blank" rel="noreferrer" aria-label={"View the CV of " + r.name} className="t-small inline-flex items-center gap-1.5 text-ink-2 hover:text-ink">
        <Icon name="eye" size={15} /> CV in the TA System
      </a>
    );
  return <span className="t-small text-warn">No CV</span>;
}

import Link from "next/link";

import { toggleExternalShortlistAction } from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import { Card, PillTabs, StatusChip, pillPrimary, pillSecondary, type Tone } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
import { canChangeSet } from "@/lib/setMembers";
import { filterSubmissions, submissionRows, type SubmissionRow, type SubmissionStatus } from "@/lib/setSubmissions";
import { shortDay } from "@/lib/setsBoard";

import type { TabProps } from "../ctx";

const sel = "t-label h-9 rounded-full bg-sunk px-3 text-ink outline-none";

const TONE: Record<SubmissionStatus, Tone> = { Shortlisted: "ok", Rejected: "danger", Shared: "info" };

/**
 * Sets & CV Submissions (Pic 04, 15 Dec): every CV in every set of this position with its status, and the doors to
 * make a set and to share a consolidated mail. "Shared by" and the CV's size are not recorded yet, so they are not drawn.
 */
export default function Submissions({ c, sp }: TabProps) {
  const { position, itsSets, mayManage } = c;
  const path = `/positions/${position.id}`;
  const live = itsSets.filter((s) => s.state !== "withdrawn");
  const all = submissionRows(itsSets);
  const externalSets = live.filter((s) => s.state === "sent").length;
  const count = (f: (r: SubmissionRow) => boolean) => all.filter(f).length;

  const kind = sp.kind === "internal" || sp.kind === "external" ? sp.kind : "all";
  const status = sp.status ?? "";
  const fs = sp.fs ?? "";
  const shown = filterSubmissions(all, { q: sp.q, kind, status, fs });
  const keep = { view: "sets", q: sp.q, kind: kind === "all" ? undefined : kind, status: sp.status, fs: sp.fs };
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
        // A second unbuilt set would only split the same people in two.
        mayManage && position.openingTaId && !itsSets.some((s) => canChangeSet(s.state)) ? (
          <Link scroll={false} href={panelHref(path, { view: "sets" }, "new-set")} className={pillPrimary}>
            <Icon name="plus" size={14} /> Create Set
          </Link>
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
          <Icon name="alert" size={14} /> Every CV shared is kept in the submission history.
        </span>
      </div>

      <form action={path} method="get" className="flex flex-wrap items-center gap-2.5">
        <input type="hidden" name="view" value="sets" />
        {kind !== "all" && <input type="hidden" name="kind" value={kind} />}
        <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-full bg-sunk px-3.5">
          <Icon name="find" size={15} className="text-ink-faint" />
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search candidate name" className="t-body w-full bg-transparent outline-none placeholder:text-ink-faint" />
        </label>
        <select name="fs" defaultValue={fs} aria-label="Set" className={sel}>
          <option value="">Set: All</option>
          {live.map((s) => (
            <option key={s.id} value={s.setNumber}>
              Set {s.setNumber}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} aria-label="CV status" className={sel}>
          <option value="">CV Status: All</option>
          <option>Shared</option>
          <option>Shortlisted</option>
          <option>Rejected</option>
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
            <table className="t-body w-full min-w-[960px] text-left">
              <thead className="bg-sunk">
                <tr className="t-small text-ink-2">
                  <th className="w-10 px-3 py-2.5" />
                  {["Candidate", "Current role & company", "Age / Notice", "Remuneration", "CV", "Shortlist", "Set / TA", "Action"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => (
                  <tr key={r.key} className="align-top">
                    <td className="px-3 py-2.5">
                      {mayManage && (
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
                      <Link href={`${path}/candidates/${encodeURIComponent(r.applicationTaId)}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>
                      {r.notes && (
                        <details className="mt-1">
                          <summary className="t-small cursor-pointer text-brand hover:underline">Notes</summary>
                          <p className="t-small mt-1 max-w-[260px] whitespace-pre-wrap text-ink-2">{r.notes}</p>
                        </details>
                      )}
                      {r.remarks && <p className="t-small mt-0.5 text-ink-3">{r.remarks}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {r.currentDesignation || r.currentCompany ? (
                        <div className="flex flex-col">
                          <span className="text-ink">{r.currentDesignation || "—"}</span>
                          {r.currentCompany && <span className="t-small text-ink-3">{r.currentCompany}</span>}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {r.age || r.notice ? [r.age ? `${r.age}y` : "", r.notice].filter(Boolean).join(" · ") : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {r.currentRemuneration || r.expectedRemuneration ? (
                        <div className="t-small flex flex-col">
                          {r.currentRemuneration && <span>Now: {r.currentRemuneration}</span>}
                          {r.expectedRemuneration && <span className="font-medium text-ink">Exp: {r.expectedRemuneration}</span>}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.fileId ? (
                        <span className="inline-flex items-center gap-2">
                          <a href={`/api/files/${r.fileId}/view`} target="_blank" rel="noreferrer" aria-label={"View the CV of " + r.name} className="text-ink-2 hover:text-ink">
                            <Icon name="eye" size={16} />
                          </a>
                          <a href={`/api/files/${r.fileId}`} aria-label={"Download the CV of " + r.name} className="text-ink-2 hover:text-ink">
                            <Icon name="file" size={16} />
                          </a>
                        </span>
                      ) : (
                        <span className="t-small text-warn">No CV</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip label={r.external ? "External" : "Internal"} tone={r.external ? "ok" : TONE[r.status]} />
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      <div className="flex flex-col">
                        <span>Set {r.setNumber}</span>
                        {r.taName && <span className="t-small text-ink-3">TA: {r.taName}</span>}
                        {r.at && <span className="t-small text-ink-3">{shortDay(r.at)}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {mayManage && (
                        <form action={toggleExternalShortlistAction}>
                          <input type="hidden" name="positionId" value={position.id} />
                          <input type="hidden" name="setId" value={r.setId} />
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
                    </td>
                  </tr>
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

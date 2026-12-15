import Link from "next/link";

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

      {/* The ticked rows go to the consolidated mail drawer as ?pick=… (a plain GET, so it needs no script). */}
      <form action={path} method="get" className="flex flex-col gap-3">
        <input type="hidden" name="view" value="sets" />
        <input type="hidden" name="panel" value="consolidated-mail" />
        {shown.length === 0 ? (
          <p className="t-body rounded-[18px] bg-sunk px-6 py-5 text-ink-3">
            {all.length === 0 ? "No CV has been shared yet. A set appears when the TA System says its CVs are ready." : "No CV matches this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-rule">
            <table className="t-body w-full min-w-[820px] text-left">
              <thead className="bg-sunk">
                <tr className="t-small text-ink-2">
                  <th className="w-10 px-3 py-2.5" />
                  {["Candidate name", "Date shared", "CV attachment", "CV status", "Shortlist type", "Set number", "Remarks"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => (
                  <tr key={r.key}>
                    <td className="px-3 py-2.5">
                      {mayManage && <input type="checkbox" name="pick" value={r.applicationTaId} aria-label={"Pick " + r.name} className="accent-ink" />}
                    </td>
                    <td className="px-3 py-2.5 font-medium">
                      <Link href={`${path}/candidates/${encodeURIComponent(r.applicationTaId)}`} className="hover:underline">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.at ? shortDay(r.at) : "—"}</td>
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
                      <StatusChip label={r.status} tone={TONE[r.status]} />
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.external ? "External" : "Internal"}</td>
                    <td className="px-3 py-2.5 text-ink-2">Set {r.setNumber}</td>
                    <td className="px-3 py-2.5 text-ink-2">{r.remarks || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {mayManage && all.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={pillSecondary}>
              <Icon name="mail" size={14} /> Share Consolidated Mail
            </button>
            <span className="t-small text-ink-3">Tick the people, or none to take every set.</span>
          </div>
        )}
      </form>
    </Card>
  );
}

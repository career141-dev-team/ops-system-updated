import Link from "next/link";

import { recheckSetMailsAction, toggleExternalShortlistAction } from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import { Card, PillTabs, StatusChip, pillPrimary, pillSecondary, type Tone } from "@/app/ui/figma";
import { panelHref } from "@/lib/panel";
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
  const { position, itsSets, mayManage, taShortlist, taPeopleList } = c;
  // Everyone TA has on this position (17 Dec: two TAs can share one); a row's own TA, when set, wins.
  const positionTas = [...new Set([position.primaryTaId, ...(position.team ?? []).map((t) => t.taId)].filter((x): x is string => !!x))]
    .map((id) => taPeopleList.find((p) => p.id === id)?.fullName ?? id)
    .join(", ");
  const path = `/positions/${position.id}`;
  const live = itsSets.filter((s) => s.state !== "withdrawn");
  // TA's Director shortlist who are not in a set yet join the rows as Internal (17 Dec, owner).
  const all = submissionRows(itsSets, taShortlist, position.id);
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

  const setTab = (n: string) => {
    const p = new URLSearchParams(Object.entries({ ...keep, fs: n || undefined }).filter(([, v]) => v) as [string, string][]);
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
            <Link scroll={false} href={panelHref(path, { view: "sets" }, "new-set")} className={pillPrimary}>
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
          <Icon name="alert" size={14} /> Every CV shared is kept in the submission history.
        </span>
      </div>

      {/* One set at a time, in one click (16 Dec, owner): set 1's CVs only, set 2's only. */}
      {live.length > 1 && (
        <PillTabs
          active={fs || "all"}
          items={[
            { key: "all", label: "All sets", count: all.length, href: setTab("") },
            ...[...live]
              .sort((a, b) => a.setNumber - b.setNumber)
              .map((s) => ({ key: String(s.setNumber), label: "Set " + s.setNumber, count: count((r) => r.setNumber === s.setNumber), href: setTab(String(s.setNumber)) })),
          ]}
        />
      )}

      <form action={path} method="get" className="flex flex-wrap items-center gap-2.5">
        <input type="hidden" name="view" value="sets" />
        {kind !== "all" && <input type="hidden" name="kind" value={kind} />}
        <label className="flex h-9 min-w-[220px] items-center gap-2 rounded-full bg-sunk px-3.5">
          <Icon name="find" size={15} className="text-ink-faint" />
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search candidate name" className="t-body w-full bg-transparent outline-none placeholder:text-ink-faint" />
        </label>
        {fs && <input type="hidden" name="fs" value={fs} />}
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
            <table className="t-body w-full min-w-[680px] text-left">
              <thead className="bg-sunk">
                <tr className="t-small text-ink-2">
                  <th className="w-10 px-3 py-2.5" />
                  {["Candidate", "CV", "Shortlist", "Set", "TA", "Action"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => (
                  <tr key={r.key} className="align-middle">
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
                      {r.remarks && <p className="t-small mt-0.5 text-ink-3">{r.remarks}</p>}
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
                      ) : r.cvHref ? (
                        <a href={r.cvHref} target="_blank" rel="noreferrer" aria-label={"View the CV of " + r.name} className="inline-flex text-ink-2 hover:text-ink">
                          <Icon name="eye" size={16} />
                        </a>
                      ) : (
                        <span className="t-small text-warn">No CV</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip label={r.fromTa ? "Director shortlisted" : r.external ? "External" : "Internal"} tone={r.external || r.fromTa ? "ok" : TONE[r.status]} />
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      <div className="flex flex-col">
                        <span>{r.setNumber === null ? "Not in a set yet" : "Set " + r.setNumber}</span>
                        {r.at && <span className="t-small text-ink-3">{shortDay(r.at)}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{r.taName || positionTas || "—"}</td>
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

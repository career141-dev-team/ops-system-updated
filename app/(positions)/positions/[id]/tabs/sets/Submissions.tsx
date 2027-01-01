import Link from "next/link";

import { pullTaShortlistAction } from "@/app/actions/positions";
import { recheckSetMailsAction, saveSetRemarksAction, toggleExternalShortlistAction } from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import { Card, PillTabs, StatusChip, pillBrand, pillSecondary, type Tone } from "@/app/ui/figma";
import { viewHref } from "@/lib/files";
import { panelHref } from "@/lib/panel";
import type { OpsSubmissionRevision } from "@/data/types";
import { filterHiddenTaShortlist } from "@/lib/setBulkActions";
import { canChangeSet } from "@/lib/setMembers";
import { fileSizeWords, filterSubmissions, hasSubmissionDetails, sharedDay, submissionRows, type SubmissionRow, type SubmissionStatus } from "@/lib/setSubmissions";

import type { TabProps } from "../ctx";
import SubmissionsBulkBar from "./SubmissionsBulkBar";

const sel = "t-label h-9 rounded-full bg-sunk px-3 text-ink outline-none";

const TONE: Record<SubmissionStatus, Tone> = { Shortlisted: "ok", Rejected: "danger", Shared: "info" };

/**
 * Sets & CV Submissions (Pic 04, 15 Dec; Asma's columns 21 Dec, D1-D8): every CV in every set of this position with
 * who shared it, when, the file, where it stands, Ops' remarks, and the doors to make a set and share a consolidated mail.
 */
export default function Submissions({ c, sp, revisions = [] }: TabProps & { revisions?: OpsSubmissionRevision[] }) {
  const { db, position, itsSets, mayManage, taShortlist, taShortlistProblem, taStandIn, taPeopleList } = c;
  // Everyone TA has on this position (17 Dec: two TAs can share one); a row's own TA, when set, wins.
  const positionTas = [...new Set([position.primaryTaId, ...(position.team ?? []).map((t) => t.taId)].filter((x): x is string => !!x))]
    .map((id) => taPeopleList.find((p) => p.id === id)?.fullName ?? id)
    .join(", ");
  const path = `/positions/${position.id}`;
  const live = itsSets.filter((s) => s.state !== "withdrawn");
  const openSets = live.filter((s) => canChangeSet(s.state)).sort((a, b) => a.setNumber - b.setNumber);
  const nextSetNumber = Math.max(0, ...itsSets.map((s) => s.setNumber)) + 1;
  // Exclude TA shortlist candidates explicitly removed on this position in Ops (never mutates TA).
  const visibleTaShortlist = filterHiddenTaShortlist(taShortlist, position.hiddenTaCandidateIds);
  // TA's Director shortlist who are not in a set yet join the rows as Internal (17 Dec, owner).
  // A row with no TA of its own shows the position's TA, and the TA filter reads what is shown.
  const all = submissionRows(itsSets, visibleTaShortlist, position.id, position.candidateOverrides ?? []).map((r) => ({ ...r, taName: r.taName || positionTas }));
  const otherPositions = db.positions
    .filter((p) => p.id !== position.id && p.stage !== "closed")
    .map((p) => {
      const cl = db.clients.find((x) => x.id === p.clientId)?.name ?? "Client";
      return { id: p.id, label: `${cl} – ${p.title}`, sameClient: Boolean(position.clientId && p.clientId === position.clientId) };
    })
    .sort((a, b) => Number(b.sameClient) - Number(a.sameClient) || a.label.localeCompare(b.label));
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
  const tableContainerId = "submissions-table-" + position.id;

  return (
    <Card
      title="Sets & CV Submissions (from Director Shortlist)"
      sub="All Director-shortlisted CVs and sets in one place. Tick candidates to put them into a set, move to another job, or shortlist externally."
      right={
        mayManage ? (
          <div className="flex flex-wrap items-center gap-2">
            {position.openingTaId && !taStandIn && !taShortlistProblem && (
              <form action={pullTaShortlistAction}>
                <input type="hidden" name="positionId" value={position.id} />
                <input type="hidden" name="back" value={here} />
                <button type="submit" className={pillSecondary + " !px-3.5 !py-2 !text-[13px]"}>
                  Sync from TA
                </button>
              </form>
            )}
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
      {!position.openingTaId && (
        <p className="t-small rounded-[14px] bg-sunk px-4 py-2.5 text-ink-2">
          Not connected to the TA System yet.{" "}
          <Link href={panelHref(path, { view: "sets" }, "edit-position", "ta")} scroll={false} className="font-medium text-brand hover:underline">
            Connect to TA System ›
          </Link>{" "}
          to pull Director-shortlisted CVs automatically.
        </p>
      )}
      {taShortlistProblem && (
        <p className="t-small rounded-[14px] bg-warn-soft px-4 py-2.5 text-warn">
          Could not read Director&apos;s shortlist from the TA System: {taShortlistProblem}
        </p>
      )}
      <div className="flex flex-wrap gap-2 rounded-[20px] bg-sunk p-2">
        {stat(all.length, "Total CVs shared", undefined, "bg-bg-brand")}
        {stat(count((r) => !r.external && r.status !== "Rejected"), "Internal shortlist")}
        {stat(count((r) => r.external && r.status !== "Rejected"), "External shortlist", `${externalSets} ${externalSets === 1 ? "set" : "sets"}`)}
        {stat(count((r) => r.status === "Shortlisted"), "Shortlisted")}
        {stat(count((r) => r.status === "Rejected"), "Rejected")}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs
          active={kind}
          items={[
            { key: "all", label: "All CVs", count: all.length, href: tab("all") },
            { key: "internal", label: "Internal Shortlist", count: count((r) => !r.external && r.status !== "Rejected"), href: tab("internal") },
            { key: "external", label: "External Shortlist", count: count((r) => r.external && r.status !== "Rejected"), href: tab("external") },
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
      <div id={tableContainerId} className="flex flex-col gap-3">
        {mayManage && shown.length > 0 && (
          <SubmissionsBulkBar
            containerId={tableContainerId}
            positionId={position.id}
            back={here}
            openSets={openSets.map((s) => ({ id: s.id, setNumber: s.setNumber, count: s.candidates.length }))}
            nextSetNumber={nextSetNumber}
            otherPositions={otherPositions}
            consolidatedBaseHref={`${path}?view=sets&panel=consolidated-mail`}
          />
        )}
        {shown.length === 0 ? (
          <p className="t-body rounded-[18px] bg-sunk px-6 py-5 text-ink-3">
            {all.length === 0 ? "No CV has been shared yet. Approved sets from opsteam@career141.com or TA appear here." : "No CV matches this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[18px] border border-rule">
            <table className="t-body w-full min-w-[1100px] text-left">
              <thead className="bg-sunk">
                <tr className="t-small text-ink-2">
                  <th className="w-10 px-3 py-2.5">
                    {mayManage && (
                      <input
                        type="checkbox"
                        data-sub-pick-all
                        aria-label="Select all candidates"
                        className="size-4 cursor-pointer accent-ink"
                      />
                    )}
                  </th>
                  {["Candidate name", "Shared by", "Date shared", "CV", "CV status", "Shortlist type", "Set number", "Remarks", "Action"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {shown.map((r) => {
                  const hasDetails = hasSubmissionDetails(r);
                  return (
                  <tr key={r.key} className="align-middle">
                    <td className="px-3 py-2.5">
                      {mayManage && (
                        <input
                          type="checkbox"
                          data-sub-pick
                          form={consolidatedFormId}
                          name="pick"
                          value={r.applicationTaId}
                          aria-label={"Pick " + r.name}
                          className="size-4 cursor-pointer accent-ink"
                        />
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`${path}/candidates/${encodeURIComponent(r.applicationTaId)}`} className="font-medium text-ink hover:text-brand hover:underline">
                        {r.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <Link
                          scroll={false}
                          href={panelHref(path, keep, "candidate-details", r.applicationTaId)}
                          className="t-small text-brand hover:underline"
                        >
                          {hasDetails ? "Details sent" : "Add / view details"}
                        </Link>
                        {r.linkedinUrl && (
                          <a
                            href={r.linkedinUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="t-small text-ink-3 hover:text-brand hover:underline"
                          >
                            · LinkedIn
                          </a>
                        )}
                      </div>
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
                      {r.setId === null && (
                        <span className="t-small text-ink-3">Tick checkbox to put in a set</span>
                      )}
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
                  );
                })}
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
function CvCell({ r, file }: { r: SubmissionRow; file?: { id: string; name: string; size: number; mime: string } }) {
  if (r.fileId) {
    const size = fileSizeWords(file?.size);
    const openUrl = file ? viewHref(file) : `/api/files/${r.fileId}?inline=1`;
    return (
      <span className="t-small inline-flex max-w-[280px] items-center gap-2 rounded-full border border-rule px-3 py-1">
        <Icon name="file" size={13} className="shrink-0 text-danger" />
        <span className="truncate text-ink">{file?.name ?? r.name + " CV"}</span>
        {size && <span className="shrink-0 text-ink-3">({size})</span>}
        <a href={openUrl} target="_blank" rel="noreferrer" title="View CV" aria-label={"View the CV of " + r.name} className="shrink-0 text-ink-2 hover:text-brand">
          <Icon name="eye" size={15} />
        </a>
        <a href={`/api/files/${r.fileId}`} title="Download CV" aria-label={"Download the CV of " + r.name} className="shrink-0 text-ink-2 hover:text-ink">
          <Icon name="send" size={15} className="rotate-180" />
        </a>
      </span>
    );
  }
  if (r.cvHref)
    return (
      <a href={r.cvHref} target="_blank" rel="noreferrer" title="View CV" aria-label={"View the CV of " + r.name} className="t-small inline-flex items-center gap-1.5 rounded-full border border-rule px-3 py-1 text-ink-2 hover:border-brand hover:text-brand">
        <Icon name="eye" size={15} /> View CV
      </a>
    );
  return <span className="t-small text-warn">No CV</span>;
}

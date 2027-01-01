import Link from "next/link";

import { updateSetCandidateDetailsAction } from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import { figmaField, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { mergeCandidateDetails } from "@/lib/candidateDetails";
import { viewHref } from "@/lib/files";
import { closeHref } from "@/lib/panel";
import { taCvHref } from "@/lib/positionCandidates";

import type { TabProps } from "../ctx";

/**
 * Candidate Details pop-up on the Sets & CV Submissions tab (1 Jan 2027).
 * Shows all details sent/on file (contact details, company, designation, pay, notice, notes,
 * and the clickable LinkedIn link under Notes) and lets Ops update them manually in place.
 */
export default function CandidateDetailsPopup({ c, sp }: TabProps) {
  const { db, position, itsSets, mayManage, taShortlist } = c;
  const applicationTaId = (sp.on ?? "").trim();
  if (!applicationTaId) return null;

  const path = `/positions/${position.id}`;
  const shut = closeHref(path, sp);

  const liveSets = itsSets.filter((s) => s.state !== "withdrawn");
  const setRow = liveSets.find((s) => s.candidates.some((x) => x.applicationTaId === applicationTaId)) ?? null;
  const inSet = setRow?.candidates.find((x) => x.applicationTaId === applicationTaId) ?? null;
  const taPerson = taShortlist.find((p) => p.id === applicationTaId) ?? null;
  const override = (position.candidateOverrides ?? []).find((o) => o.applicationTaId === applicationTaId) ?? null;
  const manualId = applicationTaId.startsWith("manual:") ? applicationTaId.slice("manual:".length) : applicationTaId;
  const manualRec = (position.manualCandidates ?? []).find((m) => m.id === manualId) ?? null;

  if (!inSet && !taPerson && !manualRec && !override) return null;

  const candidateName = inSet?.name || taPerson?.candidateName?.trim() || manualRec?.name || "Candidate";
  const details = mergeCandidateDetails({ inSet, override, manual: manualRec, ta: taPerson });

  const fileId = inSet?.fileId ?? manualRec?.cvFileId ?? null;
  const file = fileId ? db.files.find((f) => f.id === fileId) : undefined;
  const cvOpenHref = fileId ? (file ? viewHref(file) : `/api/files/${fileId}?inline=1`) : taPerson?.hasCv ? taCvHref(position.id, taPerson.id) : null;

  const sub = setRow
    ? `Set ${setRow.setNumber} · ${position.title}`
    : `Director Shortlist (Not in a set yet) · ${position.title}`;

  const summaryItems: [string, string][] = [
    ["Current company", details.currentCompany],
    ["Current designation", details.currentDesignation],
    ["Current remuneration", details.currentRemuneration],
    ["Expected remuneration", details.expectedRemuneration],
    ["Notice period", details.notice],
    ["Age", details.age],
    ["Nationality", details.nationality],
  ];

  return (
    <PopupBox title={candidateName} sub={sub} closeHref={shut} wide>
      <div className="flex flex-col gap-5">
        {/* Quick links */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-micro uppercase tracking-[0.5px] text-ink-3">Details sent &amp; contact information</p>
          <div className="flex flex-wrap items-center gap-2">
            {cvOpenHref && (
              <a
                href={cvOpenHref}
                target="_blank"
                rel="noreferrer"
                className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
              >
                <Icon name="eye" size={14} /> View CV
              </a>
            )}
            <Link
              href={`${path}/candidates/${encodeURIComponent(applicationTaId)}`}
              className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
            >
              Open full profile
            </Link>
          </div>
        </div>

        {/* Contact details strip */}
        <div className="grid grid-cols-1 gap-3 rounded-[18px] bg-sunk p-4 sm:grid-cols-3">
          <div className="min-w-0">
            <p className="t-micro uppercase tracking-[0.4px] text-ink-3">Email</p>
            {details.email ? (
              <a href={`mailto:${details.email}`} className="t-small mt-0.5 block truncate font-medium text-brand hover:underline">
                {details.email}
              </a>
            ) : (
              <p className="t-small mt-0.5 text-ink-faint">Not provided</p>
            )}
          </div>
          <div className="min-w-0">
            <p className="t-micro uppercase tracking-[0.4px] text-ink-3">Phone</p>
            {details.phone ? (
              <a href={`tel:${details.phone}`} className="t-small mt-0.5 block truncate font-medium text-ink hover:text-brand hover:underline">
                {details.phone}
              </a>
            ) : (
              <p className="t-small mt-0.5 text-ink-faint">Not provided</p>
            )}
          </div>
          <div className="min-w-0">
            <p className="t-micro uppercase tracking-[0.4px] text-ink-3">LinkedIn</p>
            {details.linkedinUrl ? (
              <a
                href={details.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="t-small mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-medium text-brand hover:underline"
              >
                <span className="truncate">{details.linkedinUrl.replace(/^https?:\/\/(www\.)?/i, "")}</span>
                {details.linkedinFromTaSystem && (
                  <span className="shrink-0 rounded-full bg-info-soft px-1.5 py-0.5 text-[10px] font-medium text-info">TA</span>
                )}
              </a>
            ) : (
              <p className="t-small mt-0.5 text-ink-faint">Not provided</p>
            )}
          </div>
        </div>

        {/* Submission / profile details grid */}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {summaryItems.map(([label, val]) => (
            <div key={label} className="rounded-[14px] border border-rule bg-surface px-3.5 py-2.5">
              <dt className="t-micro uppercase tracking-[0.4px] text-ink-3">{label}</dt>
              <dd className="t-small mt-1 font-medium text-ink">{val || "—"}</dd>
            </div>
          ))}
        </dl>

        {/* Notes + LinkedIn profile link directly under Notes */}
        <div className="rounded-[16px] border border-rule bg-surface px-4 py-3.5">
          <p className="t-micro uppercase tracking-[0.4px] text-ink-3">Notes</p>
          {details.notes ? (
            <p className="t-small mt-1.5 whitespace-pre-wrap leading-relaxed text-ink">{details.notes}</p>
          ) : (
            <p className="t-small mt-1 text-ink-faint">No notes recorded yet.</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-rule pt-2.5">
            <span className="t-small font-medium text-ink-2">LinkedIn profile:</span>
            {details.linkedinUrl ? (
              <a
                href={details.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="t-small break-all font-medium text-brand hover:underline"
              >
                {details.linkedinUrl}
              </a>
            ) : (
              <span className="t-small text-ink-faint">Not linked yet — add manually below.</span>
            )}
          </div>
        </div>

        {/* Manual edit form for Ops */}
        {mayManage && (
          <form action={updateSetCandidateDetailsAction} className="flex flex-col gap-3 rounded-[18px] bg-sunk p-4">
            <div className="flex flex-col gap-0.5">
              <p className="t-label font-semibold text-ink">Update candidate &amp; contact details</p>
              <p className="t-small text-ink-3">
                Manually add or update contact details, LinkedIn link, pay, notice, or notes if TA missed them.
              </p>
            </div>

            <input type="hidden" name="positionId" value={position.id} />
            <input type="hidden" name="setId" value={setRow?.id ?? ""} />
            <input type="hidden" name="applicationTaId" value={applicationTaId} />
            <input type="hidden" name="candidateName" value={candidateName} />
            <input type="hidden" name="back" value={shut} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Email
                <input
                  name="email"
                  type="email"
                  defaultValue={details.email}
                  placeholder="candidate@example.com"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Phone
                <input
                  name="phone"
                  defaultValue={details.phone}
                  placeholder="e.g. +94 77 123 4567"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2 sm:col-span-2">
                LinkedIn profile URL
                <input
                  name="linkedinUrl"
                  defaultValue={details.linkedinUrl}
                  placeholder="https://www.linkedin.com/in/candidate-name"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Current company
                <input
                  name="currentCompany"
                  defaultValue={details.currentCompany}
                  placeholder="Company name"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Current designation
                <input
                  name="currentDesignation"
                  defaultValue={details.currentDesignation}
                  placeholder="Current role title"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Current remuneration
                <input
                  name="currentRemuneration"
                  defaultValue={details.currentRemuneration}
                  placeholder="e.g. LKR 250,000"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Expected remuneration
                <input
                  name="expectedRemuneration"
                  defaultValue={details.expectedRemuneration}
                  placeholder="e.g. LKR 320,000"
                  className={figmaField}
                />
              </label>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                Notice period
                <input
                  name="notice"
                  defaultValue={details.notice}
                  placeholder="e.g. 1 Month / Immediate"
                  className={figmaField}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                  Age
                  <input name="age" defaultValue={details.age} placeholder="e.g. 38" className={figmaField} />
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">
                  Nationality
                  <input
                    name="nationality"
                    defaultValue={details.nationality}
                    placeholder="e.g. Sri Lankan"
                    className={figmaField}
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2 sm:col-span-2">
                Notes
                <textarea
                  name="notes"
                  rows={4}
                  defaultValue={details.notes}
                  placeholder="Key highlights, contact notes, LinkedIn summary…"
                  className={figmaField}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Link scroll={false} href={shut} className={pillSecondary}>
                Cancel
              </Link>
              <button type="submit" className={pillPrimary}>
                Save details
              </button>
            </div>
          </form>
        )}
      </div>
    </PopupBox>
  );
}

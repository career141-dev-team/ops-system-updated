import Link from "next/link";

import { addManualCandidate, startOpsSet } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import { panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { numberOf } from "@/data/desk";
import { listSubmissionRevisions } from "@/data/domains/submissions";
import { OWNERSHIP_WORKING_DAYS } from "@/lib/clientFeedback";
import { closeHref, panelHref } from "@/lib/panel";
import { SET_UPLOAD_LIMITS } from "@/lib/setMembers";
import { trackingForPosition } from "@/lib/setTracking";

import type { TabProps } from "./ctx";
import BuildSet from "./sets/BuildSet";
import ChaseClient from "./sets/ChaseClient";
import ClientHadCv from "./sets/ClientHadCv";
import ExportPanel from "./sets/ExportPanel";
import { ConsolidatedMailPanel, SubmissionHistory, SubmissionPanel } from "./sets/MailPanels";
import RemoveCandidate from "./RemoveCandidate";
import RecordAnswer from "./sets/RecordAnswer";
import SetTabs from "./sets/SetTabs";
import Submissions from "./sets/Submissions";
import UnreportedHire from "./sets/UnreportedHire";

/**
 * The Sets tab (Pic 04, 15 Dec): Sets & CV Submissions on top, the mails shared so far, and the card that works one
 * set at a time. Making a set, adding somebody by hand and the consolidated mail are drawers, not cards.
 */
export default async function Sets({ c, sp }: TabProps) {
  const { db, position, mayManage, itsSets, allCandidates } = c;
  const revisions = await listSubmissionRevisions(position.id, 20);
  const path = `/positions/${position.id}`;
  const windowDays = numberOf(db, "set.ownershipWorkingDays", OWNERSHIP_WORKING_DAYS);
  const tracking = trackingForPosition(db, position, allCandidates);
  const shut = closeHref(path, sp);

  return (
    <>
      <Submissions c={c} sp={sp} />
      <SubmissionHistory c={c} revisions={revisions} />
      <SetTabs c={c} sp={sp} windowDays={windowDays} summary={tracking.summary} />
      {mayManage && (
        <Link scroll={false} href={panelHref(path, { view: "sets" }, "add-manual")} className="t-small w-fit px-2 text-brand hover:underline">
          Add a candidate by hand (for when the TA link is down)
        </Link>
      )}

      {sp.panel === "new-set" && mayManage && (
        <PopupBox title="Create a set" sub={position.title} closeHref={shut}>
          <form action={startOpsSet} className="flex flex-col items-start gap-3">
            <input type="hidden" name="positionId" value={position.id} />
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-2">CVs for this set (you can add them later)</span>
              <input type="file" name="cvs" multiple accept=".pdf,.doc,.docx" className="t-small" />
              <span className="t-small text-ink-3">{SET_UPLOAD_LIMITS}</span>
            </label>
            <button type="submit" className={pillPrimary}>
              Create the set
            </button>
          </form>
        </PopupBox>
      )}
      {sp.panel === "add-manual" && mayManage && (
        <PopupBox title="Add a candidate by hand" sub="For when the TA link is down. They stay in Ops." closeHref={shut}>
          {(position.manualCandidates ?? []).length > 0 && (
            <ul className="flex flex-col divide-y divide-rule">
              {(position.manualCandidates ?? []).map((m) => (
                <li key={m.id} className="t-body flex items-center justify-between gap-2 py-2">
                  <span>
                    {m.name} <span className="text-ink-3">· added by hand, not in TA</span>
                  </span>
                  <RemoveCandidate positionId={position.id} candidateId={m.id} name={m.name} />
                </li>
              ))}
            </ul>
          )}
          <form action={addManualCandidate} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input type="hidden" name="positionId" value={position.id} />
            <input name="name" required placeholder="Full name" className={panelInput} />
            <input name="email" type="email" placeholder="Email" className={panelInput} />
            <input name="phone" placeholder="Phone" className={panelInput} />
            <select name="cvFileId" className={panelInput} defaultValue="">
              <option value="">No CV yet</option>
              {db.files.filter((f) => f.kind === "cv").map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <input name="note" placeholder="A line about them: current role, years" className={panelInput + " sm:col-span-2"} />
            <button type="submit" className={pillSecondary + " self-start"}>
              Add them
            </button>
          </form>
        </PopupBox>
      )}
      {sp.panel === "consolidated-mail" && mayManage && <ConsolidatedMailPanel c={c} sp={sp} />}
      {sp.panel === "submission" && <SubmissionPanel c={c} sp={sp} revisions={revisions} />}
      {sp.panel === "record-answer" && <RecordAnswer c={c} sp={sp} />}
      {sp.panel === "export" && <ExportPanel c={c} sp={sp} />}
      {sp.panel === "build-set" && <BuildSet c={c} sp={sp} />}
      {sp.panel === "chase-client" && <ChaseClient c={c} sp={sp} />}
      {sp.panel === "client-had-cv" && <ClientHadCv c={c} sp={sp} />}
      {sp.panel === "unreported-hire" && <UnreportedHire c={c} sp={sp} />}
    </>
  );
}

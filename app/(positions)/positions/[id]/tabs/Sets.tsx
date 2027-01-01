import Link from "next/link";

import PopupBox from "@/app/ui/PopupBox";
import { numberOf } from "@/data/desk";
import { listSubmissionRevisions } from "@/data/domains/submissions";
import { OWNERSHIP_WORKING_DAYS } from "@/lib/clientFeedback";
import { closeHref, panelHref } from "@/lib/panel";
import { putHandAddedInSet } from "@/app/actions";
import { canChangeSet } from "@/lib/setMembers";
import { trackingForPosition } from "@/lib/setTracking";

import type { TabProps } from "./ctx";
import BuildSet from "./sets/BuildSet";
import BulkCvUpload from "./sets/BulkCvUpload";
import CandidateDetailsPopup from "./sets/CandidateDetailsPopup";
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
  const liveSets = itsSets.filter((s) => s.state !== "withdrawn");
  const open = liveSets.filter((s) => canChangeSet(s.state));
  const nextSet = Math.max(0, ...itsSets.map((s) => s.setNumber)) + 1;
  const inASet = new Set(liveSets.flatMap((s) => s.candidates.map((x) => x.applicationTaId)));
  const notInASet = (position.manualCandidates ?? []).filter((m) => !inASet.has("manual:" + m.id));

  return (
    <>
      <Submissions c={c} sp={sp} revisions={revisions} />
      <SubmissionHistory c={c} revisions={revisions} />
      <SetTabs c={c} sp={sp} windowDays={windowDays} summary={tracking.summary} />
      {mayManage && (
        <Link scroll={false} href={panelHref(path, { view: "sets" }, "add-manual")} className="t-small w-fit px-2 text-brand hover:underline">
          Add candidates by hand (upload CVs)
        </Link>
      )}

      {(sp.panel === "add-manual" || sp.panel === "new-set") && mayManage && (
        <PopupBox title="Add candidates by hand" sub="Upload their CVs into a set. Each CV is read for the name, email, phone and the green CAREER141 box." closeHref={shut}>
          <BulkCvUpload
            positionId={position.id}
            sets={open.map((s) => ({ id: s.id, setNumber: s.setNumber, count: s.candidates.length }))}
            allowNew
            nextSet={nextSet}
            taPeople={c.taPeopleList.map((p) => p.fullName)}
            defaultTa={c.primaryTaPerson?.fullName ?? ""}
            startNew={sp.panel === "new-set" || open.length === 0}
          />
          {notInASet.length > 0 && (
            <div className="mt-4 flex flex-col gap-1">
              <p className="t-small text-ink-3">Added by hand earlier and not in a set, so not in All CVs yet.</p>
              <ul className="flex flex-col divide-y divide-rule">
                {notInASet.map((m) => (
                  <li key={m.id} className="t-body flex items-center justify-between gap-2 py-2">
                    <span>{m.name}</span>
                    <span className="flex items-center gap-3">
                      <form action={putHandAddedInSet}>
                        <input type="hidden" name="positionId" value={position.id} />
                        <input type="hidden" name="candidateId" value={m.id} />
                        <button type="submit" className="t-small text-brand hover:underline">
                          {open.length ? `Add to set ${Math.max(...open.map((s) => s.setNumber))}` : `Add to a new set (set ${nextSet})`}
                        </button>
                      </form>
                      <RemoveCandidate positionId={position.id} candidateId={m.id} name={m.name} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </PopupBox>
      )}
      {sp.panel === "candidate-details" && <CandidateDetailsPopup c={c} sp={sp} />}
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

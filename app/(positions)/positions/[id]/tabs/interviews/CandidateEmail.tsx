import { draftCandidateEmailAction } from "@/app/actions/interviews";
import PopupBox from "@/app/ui/PopupBox";
import { templateFor } from "@/data/desk";
import { figmaField, pillPrimary } from "@/app/ui/figma";
import { CANDIDATE_TEMPLATES, renderCandidateTemplate, type CandidateTemplateKey } from "@/lib/candidateTemplates";
import { interviewVars } from "@/lib/interviewBooking";
import type { InterviewFormat } from "@/lib/interviews";
import { closeHref } from "@/lib/panel";

import type { TabProps } from "../ctx";

/** The emails sent to a candidate after an interview (owner's templates, 16 Dec): the row menu's panel name -> template. */
export const AFTER_INTERVIEW_EMAILS: Record<string, CandidateTemplateKey> = {
  "email-thank-you": "candidate.thank_you",
  "email-not-selected": "candidate.non_selection",
  "email-offer": "candidate.offer_issued",
};

/**
 * One email to the candidate, written from the owner's template and open to change. Saving it makes a draft that a
 * person approves on the next page; the rejection needs the Ops Lead. Nothing is sent from here.
 */
export default function CandidateEmail({ c, sp }: TabProps) {
  const key = AFTER_INTERVIEW_EMAILS[sp.panel ?? ""];
  const iv = c.itsInterviews.find((x) => x.id === sp.on);
  if (!key || !iv) return null;
  const path = `/positions/${c.position.id}`;
  const spec = CANDIDATE_TEMPLATES[key];
  const manualId = iv.applicationTaId.startsWith("manual:") ? iv.applicationTaId.slice("manual:".length) : "";
  const email = (c.position.manualCandidates ?? []).find((m) => m.id === manualId)?.email ?? "";
  const { subject, body } = renderCandidateTemplate(
    key,
    interviewVars({
      candidateName: iv.candidateName,
      clientName: c.clientName,
      positionTitle: c.position.title,
      round: iv.round,
      at: iv.at,
      durationMin: 60,
      format: iv.format as InterviewFormat,
      whereOrLink: iv.whereOrLink,
      opsPersonName: c.me.name,
    }),
    templateFor(c.db, key),
  );
  return (
    <PopupBox title={spec.name} sub={`${iv.candidateName} · ${c.position.title}`} closeHref={closeHref(path, sp)} wide>
      <form action={draftCandidateEmailAction} className="flex flex-col gap-3">
        <input type="hidden" name="positionId" value={c.position.id} />
        <input type="hidden" name="interviewId" value={iv.id} />
        <input type="hidden" name="templateKey" value={key} />
        <input type="hidden" name="candidateName" value={iv.candidateName} />
        <input type="hidden" name="back" value={`${path}?view=interviews`} />
        <label className="flex flex-col gap-1 t-small text-ink-2">
          To (the candidate)
          <input name="toEmail" type="email" required defaultValue={email} placeholder="candidate@example.com" className={figmaField} />
        </label>
        <label className="flex flex-col gap-1 t-small text-ink-2">
          Subject
          <input name="subject" defaultValue={subject} className={figmaField} />
        </label>
        <label className="flex flex-col gap-1 t-small text-ink-2">
          Email
          <textarea name="body" defaultValue={body} rows={14} className={figmaField + " font-[inherit]"} />
        </label>
        <p className="t-small text-ink-3">
          Saving makes a draft; it goes to the candidate once a person approves it{spec.requiresLeadApproval ? " (this one needs the Ops Lead)" : ""}.
        </p>
        <button type="submit" className={pillPrimary + " self-start"}>
          Save the draft
        </button>
      </form>
    </PopupBox>
  );
}

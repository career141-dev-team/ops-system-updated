import { draftCandidateEmailAction } from "@/app/actions/interviews";
import { cvText } from "@/data/cvText";
import { getFileById } from "@/data/domains/files";
import { readBytes } from "@/data/fileStore";
import { readHandCv } from "@/lib/cvParse";
import PopupBox from "@/app/ui/PopupBox";
import { templateFor } from "@/data/desk";
import { figmaField, pillGhost, pillPrimary } from "@/app/ui/figma";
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

/** The candidate's address: the one typed when they were added, else the one printed on their CV ("" when neither). */
export async function addressOf(c: TabProps["c"], iv: TabProps["c"]["itsInterviews"][number]): Promise<string> {
  const manualId = iv.applicationTaId.startsWith("manual:") ? iv.applicationTaId.slice("manual:".length) : iv.applicationTaId;
  const manual = (c.position.manualCandidates ?? []).find((m) => m.id === manualId);
  if (manual?.email) return manual.email;
  const inSet = c.itsSets.flatMap((s) => s.candidates).find((x) => x.applicationTaId === iv.applicationTaId);
  const fileId = inSet?.fileId || manual?.cvFileId;
  if (!fileId) return "";
  const meta = await getFileById(fileId);
  const bytes = meta?.key ? await readBytes(meta.key) : null;
  if (!meta || !bytes) return "";
  return readHandCv((await cvText(bytes, meta.name)).text).email;
}

/**
 * One email to the candidate, written from the owner's template and open to change. Saving it makes a draft that a
 * person approves on the next page; "Send" approves it straight away, through the same outbound checks.
 */
export default async function CandidateEmail({ c, sp }: TabProps) {
  const key = AFTER_INTERVIEW_EMAILS[sp.panel ?? ""];
  const iv = c.itsInterviews.find((x) => x.id === sp.on);
  if (!key || !iv) return null;
  const path = `/positions/${c.position.id}`;
  const spec = CANDIDATE_TEMPLATES[key];
  const email = await addressOf(c, iv);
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
          Send approves and sends it now; Save as draft keeps it for later{spec.requiresLeadApproval ? " (this one needs the Ops Lead)" : ""}.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" name="intent" value="send" className={pillPrimary}>
            Send
          </button>
          <button type="submit" name="intent" value="draft" className={pillGhost}>
            Save as draft
          </button>
        </div>
      </form>
    </PopupBox>
  );
}

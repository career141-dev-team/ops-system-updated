import { dismissEnquiry, quickAdd } from "@/app/actions";
import { pillPrimary, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import type { OpsDatabase, OpsInbound } from "@/data/types";
import { enquiryDraftFrom } from "@/lib/enquiryFromMail";
import { duplicateMatch } from "@/lib/leads";

const field = "t-body h-10 w-full min-w-0 rounded-[12px] bg-surface px-3 outline-none focus:ring-2 focus:ring-ink/20";

/** "Looks like a new enquiry": the details filled in for a person to correct and save (review item 21). */
export default function EnquirySuggestion({ db, mail, here }: { db: OpsDatabase; mail: OpsInbound; here: string }) {
  const draft = enquiryDraftFrom(mail);
  const known = draft.company ? duplicateMatch(draft.company, db.clients.map((c) => ({ id: c.id, name: c.name, nameKey: c.nameKey, esaSignedAt: null }))) : null;
  const same = known?.exact?.name ?? known?.near[0]?.name;
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-info-soft p-4">
      <p className="t-body-m text-info">Looks like a new enquiry</p>
      {same && <p className="t-small text-warn">This may be {same}, who we already have. File the email there instead of making a second record.</p>}
      <details>
        <summary className={pillSecondary + " inline-flex cursor-pointer list-none"}>Make it an enquiry</summary>
        <form action={quickAdd} className="grid gap-2 pt-3 sm:grid-cols-2">
          <input type="hidden" name="kind" value="enquiry" />
          <input type="hidden" name="source" value="email" />
          <input type="hidden" name="inboundId" value={mail.id} />
          <input type="hidden" name="back" value={here} />
          <input type="hidden" name="done" value={here} />
          <input name="company" required aria-label="Company" placeholder="Company" defaultValue={draft.company} className={field} />
          <input name="contactName" aria-label="Contact name" placeholder="Contact name" defaultValue={draft.contactName} className={field} />
          <input name="contactEmail" type="email" aria-label="Email" placeholder="Email" defaultValue={draft.contactEmail} className={field} />
          <input name="contactPhone" aria-label="Phone" placeholder="Phone" defaultValue={draft.contactPhone} className={field} />
          <textarea name="notes" aria-label="Notes" rows={4} defaultValue={draft.notes} className={field + " h-auto py-2 sm:col-span-2"} />
          <div className="sm:col-span-2">
            <SubmitButton id={"enquiry-" + mail.id} className={pillPrimary}>Save the enquiry</SubmitButton>
          </div>
        </form>
      </details>
      <form action={dismissEnquiry} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="inboundId" value={mail.id} />
        <input type="hidden" name="back" value={here} />
        <input name="reason" required aria-label="Why it is not an enquiry" placeholder="Why it is not an enquiry" className={field + " max-w-[320px]"} />
        <button className={pillSecondary}>Not an enquiry</button>
      </form>
    </div>
  );
}

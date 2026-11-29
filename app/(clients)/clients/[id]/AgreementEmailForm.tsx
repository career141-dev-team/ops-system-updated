import Link from "next/link";

import { saveCoverEmail, saveDraft, writeNewMessage } from "@/app/actions";
import { panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import type { AgreementEmail } from "@/lib/agreementEmail";

/** The agreement's email, edited where it is read. What Save does depends on whether the email has gone (`email.save`). */
export default function AgreementEmailForm({
  esaId,
  email,
  mayEdit,
  back,
  fileId,
}: {
  esaId: string;
  email: AgreementEmail;
  mayEdit: boolean;
  back: string;
  fileId?: string;
}) {
  const { save } = email;
  const to = (
    <p className="text-[14px] text-ink [overflow-wrap:anywhere]">
      <span className="mr-3 text-ink-3">To</span>
      {email.to || "No email address yet"}
    </p>
  );
  if (!mayEdit) {
    return (
      <div className="flex flex-col gap-3 px-6 py-5">
        {to}
        <h3 className="t-h3 text-ink">{email.subject}</h3>
        <p className="t-body whitespace-pre-wrap text-ink">{email.body}</p>
      </div>
    );
  }
  return (
    <form action={save.kind === "cover" ? saveCoverEmail : save.kind === "draft" ? saveDraft : writeNewMessage} className="flex flex-col gap-3 px-6 py-5">
      <input type="hidden" name="back" value={back} />
      {save.kind === "cover" && (
        <>
          <input type="hidden" name="esaId" value={esaId} />
          <input type="hidden" name="returnTo" value="agreement" />
        </>
      )}
      {save.kind === "draft" && <input type="hidden" name="messageId" value={save.messageId} />}
      {save.kind === "new" && (
        <>
          <input type="hidden" name="to" value={email.to} />
          <input type="hidden" name="about" value={"esa|" + esaId} />
          {fileId && <input type="hidden" name="fileId" value={fileId} />}
        </>
      )}
      {to}
      <label className="flex flex-col gap-1">
        <span className="t-small text-ink-3">Subject</span>
        <input name="subject" required defaultValue={email.subject} className={panelInput} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="t-small text-ink-3">Message</span>
        <textarea name="body" required defaultValue={email.body} rows={16} className={panelInput + " leading-[1.55]"} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton id="save-agreement-email" className={pillPrimary}>
          {save.kind === "new" ? "Save as a new draft" : "Save the email"}
        </SubmitButton>
        {save.kind === "cover" && save.edited && (
          <SubmitButton id="reset-agreement-email" name="reset" value="1" formNoValidate className={pillSecondary}>
            Reset to the standard wording
          </SubmitButton>
        )}
        {save.kind === "draft" && (
          <Link href={"/messages/" + save.messageId} className="t-body text-info underline">
            Open the draft to approve it
          </Link>
        )}
        <span className="t-small text-ink-3">
          {save.kind === "new" ? "What already went stays as it was. The new draft is not sent until it is approved." + (fileId ? "" : " No PDF of the agreement is held, so nothing is attached.") : "Nothing is sent until a person approves it."}
        </span>
      </div>
    </form>
  );
}

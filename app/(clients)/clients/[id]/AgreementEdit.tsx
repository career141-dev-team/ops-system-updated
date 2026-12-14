import { previewAgreement, recordChangesWanted, saveClientDetails } from "@/app/actions";
import { AgreementFieldsForm } from "@/app/(clients)/leads/[id]/AgreementFieldsForm";
import { figmaLabel, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import PopupBox from "@/app/ui/PopupBox";
import { DraftDocument } from "@/app/ui/AgreementVersions";
import type { OpsClient, OpsDatabase, OpsEsa, OpsLead } from "@/data/types";
import { agreementVersions } from "@/lib/esa";
import { currentTemplate } from "@/lib/files";

/**
 * Edit, on a client's Agreement tab (29 Nov, owner): the agreement's details while they can still change, and the
 * client's own details at any time. The email is edited on the tab itself. A version that is with the client, or signed, is never edited in
 * place: asking for changes makes the next version.
 */
export default function AgreementEdit({
  db,
  client,
  lead,
  esa,
  msg,
  back,
  closeHref,
}: {
  db: OpsDatabase;
  client: OpsClient;
  lead: OpsLead;
  esa: OpsEsa;
  msg?: string;
  /** This popup's own address: every save answers inside it. */
  back: string;
  closeHref: string;
}) {
  const editable = esa.state === "draft" || esa.state === "negotiating";
  const withThem = esa.state === "sent" || esa.state === "chasing";
  const files = db.files.filter((f) => f.subjectType === "esa" && f.subjectId === esa.id);
  const newest = agreementVersions(files)[0] ?? null;
  const box = "flex flex-col gap-3 rounded-[20px] bg-sunk p-5";
  return (
    <PopupBox title="Edit the agreement" sub={`${client.name} · Version ${esa.version}`} closeHref={closeHref} wide>
      {msg && (
        <p role="status" className="rounded-[14px] bg-warn-soft px-4 py-3 text-[14px] text-ink">
          {msg}
        </p>
      )}

      {editable ? (
        <>
          <div className={box}>
            <span className={figmaLabel}>AGREEMENT DETAILS</span>
            <AgreementFieldsForm leadId={lead.id} esa={esa} returnTo="agreement" back={back} />
            {newest && <DraftDocument file={newest.file} version={newest.version} />}
            {currentTemplate(db.files, "esa_draft") && (
              <form action={previewAgreement} className="border-t border-rule pt-3">
                <input type="hidden" name="esaId" value={esa.id} />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className={pillSecondary}>
                  Make a filled draft to look at
                </button>
              </form>
            )}
          </div>
        </>
      ) : (
        <div className={box}>
          <span className={figmaLabel}>AGREEMENT DETAILS · LOCKED</span>
          <p className="t-body text-ink-2">
            {withThem
              ? "This version is with the client, so it is not edited in place. Write what has to change: the follow-up stops, the details open here, and the next version is sent."
              : "This agreement is closed to editing, so what was signed or ended stays as it was. The client's details below can still be changed."}
          </p>
          {withThem && (
            <form action={recordChangesWanted} className="flex flex-col gap-2.5">
              <input type="hidden" name="esaId" value={esa.id} />
              <input type="hidden" name="back" value={back} />
              <textarea name="what" rows={2} required aria-label="What has to change" placeholder="What has to change?" className={panelInput} />
              <button type="submit" className={pillPrimary + " self-start"}>
                Change the agreement
              </button>
            </form>
          )}
        </div>
      )}

      <form action={saveClientDetails} className={box}>
        <span className={figmaLabel}>CLIENT DETAILS</span>
        <input type="hidden" name="clientId" value={client.id} />
        <input type="hidden" name="back" value={back} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              ["name", "Client name", client.name],
              ["billingName", "Billing name", client.billingName],
              ["billingEmail", "Invoice email", client.billingEmail],
              ["groupName", "WhatsApp group", client.groupName],
            ] as const
          ).map(([name, text, value]) => (
            <label key={name} className="flex flex-col gap-1">
              <span className="t-small text-ink-3">{text}</span>
              <input name={name} defaultValue={value} className={panelInput} />
            </label>
          ))}
          {(
            [
              ["billingAddress", "Billing address", client.billingAddress ?? ""],
              ["notes", "Anything worth knowing", client.notes],
            ] as const
          ).map(([name, text, value]) => (
            <label key={name} className="flex flex-col gap-1 sm:col-span-2">
              <span className="t-small text-ink-3">{text}</span>
              <textarea name={name} rows={2} defaultValue={value} className={panelInput} />
            </label>
          ))}
        </div>
        <button type="submit" className={pillPrimary + " self-start"}>
          Save the client details
        </button>
      </form>
    </PopupBox>
  );
}

import Link from "next/link";

import {
  declineAgreement,
  draftNextChase,
  makeFinalAgreement,
  previewAgreement,
  recordAgreementCountersigned,
  recordAgreementSigned,
  recordChangesWanted,
  sendAgreement,
  startAgreement,
} from "@/app/actions";
import { AgreementFieldsForm } from "@/app/(clients)/leads/[id]/AgreementFieldsForm";
import { CoverEmailPreview } from "@/app/(clients)/leads/[id]/CoverEmailPreview";
import { AgreementVersions, DraftDocument } from "@/app/ui/AgreementVersions";
import { FieldList } from "@/app/ui/FieldList";
import { NextStepCard, figmaLabel, pillDanger, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import { agreementForLead, meetingsForLead, numberOf, templateFor } from "@/data/desk";
import type { OpsDatabase, OpsLead } from "@/data/types";
import {
  type EsaState,
  ESA_FIELDS,
  agreementVersions,
  chaseStep,
  coverEmail,
  expatMonthsOf,
  isSentDraft,
  missingFields,
  nextDraftVersion,
  whereItStands,
} from "@/lib/esa";
import { currentTemplate, safeName } from "@/lib/files";
import { REFUND_PCT } from "@/lib/guarantee";
import { existingClientOf } from "@/lib/leads";

/**
 * The agreement's work: start it, fill it, send, chase, record the signature and countersign. One component, shown
 * on the client's Agreement tab, and on the enquiry only while there is no client record yet (29 Nov, owner).
 */
export default function AgreementStep({
  db,
  lead,
  mayManage,
  viewHref,
  requirementHref,
  introHref = null,
  sendHref = null,
  now = Date.now(),
}: {
  db: OpsDatabase;
  lead: OpsLead;
  mayManage: boolean;
  /** Opens the filled document as a popup on the page this sits on. */
  viewHref: string;
  requirementHref: string;
  introHref?: string | null;
  /**
   * Set on the client page, which shows the terms and the document above this: the send and the chase open its
   * preview popup, and the terms are not listed a second time.
   */
  sendHref?: string | null;
  now?: number;
}) {
  const whenDate = (at: number) => new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const esa = agreementForLead(db, lead.id);
  const known = existingClientOf(lead, meetingsForLead(db, lead.id), esa);
  const agreementDone = esa?.state === "signed" || esa?.state === "countersigned" || known.signedOnFile;
  const coverPreview = esa ? coverEmail(templateFor(db, "esa.cover"), esa.fields, esa.mode ?? "final") : null;
  const esaMissing = esa ? missingFields(esa.fields, esa.mode ?? "final") : [];
  const esaTemplate = currentTemplate(db.files, "esa_draft");
  const nextChase = esa ? chaseStep(esa.chaseStep + 1) : null;
  // Only this agreement's copies: another client's signed file must never be pickable here (29 Nov).
  const ownFile = (f: (typeof db.files)[number]) =>
    !!esa && ((f.subjectType === "esa" && f.subjectId === esa.id) || f.id === esa.signedFileId || f.id === esa.countersignedFileId);
  const signedFiles = db.files.filter((f) => f.kind === "esa_signed" && ownFile(f));
  const countersignedFiles = db.files.filter((f) => f.kind === "esa_countersigned" && ownFile(f));
  const draftFiles = esa ? db.files.filter(ownFile) : [];
  const newestDraft = esa ? (agreementVersions(draftFiles)[0] ?? null) : null;
  // `back` returns to this step after the upload; the enquiry page sends a client on to their own page.
  const uploadHref = (kind: string) =>
    "/files?" + new URLSearchParams({ kind, subjectType: "esa", subjectId: esa?.id ?? "", back: "/leads/" + lead.id + "?step=agreement" });

  return (
    <>
      {!esa ? (
        <NextStepCard
          title="Start the Employment Services Agreement"
          clock={{ label: "Within 2h of intro call", tone: "warn", icon: "clock" }}
          body="The agreement is filled from the standard terms in Settings and the company details on this lead. Once started, review the fields and send the PDF to the client."
          byItself="Starts the 5-step follow-up and the 14-day close timer when sent."
        >
          {mayManage && (
            <form action={startAgreement} className="pt-1">
              <input type="hidden" name="leadId" value={lead.id} />
              <button type="submit" className={pillPrimary}>
                Start the agreement
              </button>
            </form>
          )}
        </NextStepCard>
      ) : esa.state === "signed" ? (
        <NextStepCard
          title="Upload the countersigned copy"
          clock={{ label: "Due today", tone: "warn", icon: "clock" }}
          body={`${esa.fields.signatoryName || lead.contactName || "The client"} signed and returned the agreement${esa.signedAt ? " on " + whenDate(esa.signedAt) : ""}, with the company seal. Once the Director countersigns, upload it here — the client gets their copy. The opening is made when the requirement is complete too.`}
          byItself="Stopped automatically when their signed copy arrived: the 5-step follow-up and the 14-day close timer."
        >
          {mayManage && (
            <form
              action={recordAgreementCountersigned}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <input type="hidden" name="esaId" value={esa.id} />
              <select
                name="fileId"
                defaultValue={countersignedFiles[0]?.id ?? ""}
                className="rounded-full bg-sunk px-4 py-2.5 text-[14px] text-ink outline-none"
              >
                <option value="">— pick countersigned PDF —</option>
                {countersignedFiles.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.name}
                  </option>
                ))}
              </select>
              <button type="submit" className={pillPrimary}>
                Record countersigned
              </button>
              <Link href={uploadHref("esa_countersigned")} className={pillSecondary}>
                Upload the countersigned file
              </Link>
              <a href="#versions-card" className="px-3 py-2 text-[14px] font-medium text-brand hover:underline">
                Return for seal / date
              </a>
            </form>
          )}
        </NextStepCard>
      ) : esa.state === "countersigned" ? (
        <NextStepCard
          title="Agreement countersigned — finish the requirement"
          clock={{ label: "Countersigned", tone: "ok", icon: "check" }}
          body="Both sides have signed the Employment Services Agreement and the client record is active. Finish the requirement; then the opening can be created and handed to TA."
        >
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href={requirementHref}
              className={pillPrimary}
            >
              Open requirement meeting
            </Link>
          </div>
        </NextStepCard>
      ) : esa.state === "sent" || esa.state === "chasing" ? (
        <NextStepCard
          title={
            isSentDraft(esa)
              ? `Draft ESA sent (v${esa.version}) — ${nextChase ? nextChase.what : "follow-up due"}`
              : `Follow up on the agreement — ${nextChase ? nextChase.what : "follow-up due"}`
          }
          clock={{
            label: esa.sentAt
              ? `Day ${Math.max(1, Math.round((now - esa.sentAt) / 86_400_000))} of 14`
              : "Waiting on client",
            tone: "warn",
            icon: "clock",
          }}
          body={
            (isSentDraft(esa)
              ? "Sent as a Draft ESA (blank signatory, designation and address print as highlighted “To be confirmed” with the draft note). A Draft cannot be marked signed — make it final to create a new version. "
              : "") + whereItStands({ ...esa, state: esa.state as EsaState }, now)
          }
          byItself="Stopped automatically if they reply. Closes after 14 days if unsigned."
        >
          {mayManage && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {/* 26 Nov (Nov 25 ops meeting): a draft cannot be signed; it is made final first. */}
              {isSentDraft(esa) ? (
                <form action={makeFinalAgreement}>
                  <input type="hidden" name="esaId" value={esa.id} />
                  <SubmitButton id="make-final" className={pillPrimary}>
                    Make the final agreement
                  </SubmitButton>
                </form>
              ) : (
                <a href="#versions-card" className={pillSecondary}>
                  Record signed copy
                </a>
              )}
              {sendHref ? (
                <Link href={sendHref} scroll={false} className={isSentDraft(esa) ? pillSecondary : pillPrimary}>
                  Follow up on the agreement
                </Link>
              ) : (
                <form action={draftNextChase}>
                  <input type="hidden" name="esaId" value={esa.id} />
                  <button type="submit" className={isSentDraft(esa) ? pillSecondary : pillPrimary}>
                    Approve &amp; send
                  </button>
                </form>
              )}
              <a href="#versions-card" className="px-3 py-2 text-[14px] font-medium text-brand hover:underline">
                They want changes
              </a>
            </div>
          )}
        </NextStepCard>
      ) : esa.state === "draft" ? (
        <NextStepCard
          title={esa.mode === "draft" ? `Draft ESA ready to review (v${esa.version})` : `Final ESA ready to review (v${esa.version})`}
          clock={{ label: "Within 2h of intro call", tone: "warn", icon: "clock" }}
          body={
            esa.mode === "draft"
              ? "Draft mode: signatory name, designation and address may stay blank (printed as highlighted “To be confirmed” with the draft note). A Draft cannot be marked signed. " + (sendHref ? "Press Edit above to review the details" : "Review the details below") + ", check the PDF, and send when ready."
              : esaMissing.length > 0
                ? `Final mode: still blank — ${esaMissing.map((f) => f.label.toLowerCase()).join(", ")}. ${sendHref ? "Press Edit above to fill them in" : "Fill in the details below"} before sending.`
                : "Final mode: every required detail is filled. " + (sendHref ? "Press Edit above to" : "Save to") + " generate the Finalized ESA document, check the cover email, and send to the client."
          }
          byItself="Sending starts the 5-step follow-up and the 14-day close timer."
        >
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {mayManage && sendHref && (
              <Link href={sendHref} scroll={false} className={pillPrimary}>
                Send the ESA
              </Link>
            )}
            {mayManage && !sendHref && (
              <form action={sendAgreement}>
                <input type="hidden" name="esaId" value={esa.id} />
                <input type="hidden" name="returnTo" value="agreement" />
                <SubmitButton id="send-esa-agreement" className={pillPrimary}>
                  Send the ESA
                </SubmitButton>
              </form>
            )}
            {introHref && (
              <Link href={introHref} className={pillSecondary}>
                Open on intro call
              </Link>
            )}
          </div>
        </NextStepCard>
      ) : (
        <NextStepCard
          title={`Agree the changes and send version ${esa.version + 1}`}
          clock={{ label: "Within 2h of intro call", tone: "warn", icon: "clock" }}
          body={
            esaMissing.length > 0
              ? `Still blank: ${esaMissing.map((f) => f.label.toLowerCase()).join(", ")}. ${sendHref ? "Press Edit above to fill them in" : "Fill the terms below before sending"} — a draft never goes out with placeholders.`
              : (sendHref ? "Press Edit above to update" : "Update") + " the Draft / Final choice and fields, review the new version and cover email, then send the next version."
          }
          byItself="Sending starts the 5-step follow-up and the 14-day close timer again."
        >
          {mayManage && sendHref && (
            <Link href={sendHref} scroll={false} className={pillPrimary + " self-start"}>
              {`Send version ${esa.version + 1}`}
            </Link>
          )}
          {mayManage && !sendHref && (
            <form action={sendAgreement} className="pt-1">
              <input type="hidden" name="esaId" value={esa.id} />
              <SubmitButton id="send-esa-again" className={pillPrimary}>
                {`Send version ${esa.version + 1}`}
              </SubmitButton>
            </form>
          )}
        </NextStepCard>
      )}

      {/* On the client page these two are in the Edit popup. */}
      {!sendHref && esa && mayManage && !agreementDone && (esa.state === "draft" || esa.state === "negotiating") && (
        <div id="agreement-details" className="flex scroll-mt-6 flex-col gap-4 rounded-[24px] bg-sunk px-6 py-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <span className={figmaLabel}>AGREEMENT DETAILS &amp; DRAFT / FINAL</span>
              <p className="text-[13px] text-ink-soft">
                Choose Draft or Final, update the company, signatory and terms, then save to generate the next version.
              </p>
            </div>
            <Link
              href={viewHref}
              scroll={false}
              className={pillSecondary}
            >
              View filled agreement
            </Link>
          </div>
          <AgreementFieldsForm leadId={lead.id} esa={esa} returnTo="agreement" />
          <div className="flex flex-col gap-2.5 border-t border-rule pt-3">
            {!esaTemplate ? (
              <p className="text-[12.5px] text-ink-soft">
                Note: Upload the master Word template on{" "}
                <Link href="/files?kind=esa_draft" className="text-brand underline">
                  Files
                </Link>{" "}
                as &ldquo;Agreement, drafted&rdquo; before generating the PDF.
              </p>
            ) : (
              <>
                {newestDraft && <DraftDocument file={newestDraft.file} version={newestDraft.version} />}
                <form action={previewAgreement} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="esaId" value={esa.id} />
                  <button type="submit" className={pillSecondary + " self-start"}>
                    Make a filled draft to look at
                  </button>
                  <span className="text-[12.5px] text-ink-soft">
                    Fills the template with the saved fields, the way the send would. Nothing is sent.
                  </span>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {!sendHref && mayManage && esa && (esa.state === "draft" || esa.state === "negotiating") && (
        <CoverEmailPreview
          esaId={esa.id}
          to={String(esa.fields.signatoryEmail ?? "").trim()}
          attachment={"Agreement - " + safeName(String(esa.fields.companyName ?? "client")) + " - v" + nextDraftVersion(draftFiles) + ".pdf"}
          email={coverPreview!}
          edited={!!(esa.fields.coverSubject && esa.fields.coverBody)}
          returnTo="agreement"
        />
      )}

      {/* Two-column TERMS + VERSIONS cards (Figma 1:699) */}
      <div className={"grid grid-cols-1 gap-4" + (sendHref && !agreementDone ? "" : " pg-lg:grid-cols-2")}>
        {/* Left card: TERMS (Figma 1:700) */}
        {(!sendHref || agreementDone) && (
        <div
          id="terms-card"
          className="flex flex-col gap-3.5 rounded-[24px] bg-sunk px-6 py-[22px]"
        >
          {!sendHref && (
          <>
          <span className={figmaLabel}>TERMS</span>
          <div className="flex flex-col">
            <div className="flex items-center justify-between py-2.5 text-[14px]">
              <span className="text-ink-soft">Fee</span>
              <span className="font-medium text-ink">
                {esa?.fields.feeMonths || "1"} month(s) {esa?.fields.feeBasis || "gross"} salary · paid within{" "}
                {esa?.fields.paymentDays || "30"} days
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-rule py-2.5 text-[14px]">
              <span className="text-ink-soft">Guarantee</span>
              <span className="font-medium text-ink">
                {esa?.fields.guaranteeDays || "90"} days
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-rule py-2.5 text-[14px]">
              <span className="text-ink-soft">Replacement</span>
              <span className="font-medium text-ink">
                {esa?.fields.replacementWorkingDays || "60"} working days ·{" "}
                {esa?.fields.refundPct || numberOf(db, "refund.pct", REFUND_PCT)}% refund if unfilled
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-rule py-2.5 text-[14px]">
              <span className="text-ink-soft">Inactive after</span>
              <span className="font-medium text-ink">12 months without an opening</span>
            </div>
          </div>
          </>
          )}

          {esa && agreementDone && (
            <div className="flex flex-col gap-3 border-t border-rule pt-3">
              <span className={figmaLabel}>THE AGREEMENT DETAILS</span>
              <FieldList items={ESA_FIELDS.map((f) => ({ label: f.label, value: f.key === "expatFeeMonths" ? String(expatMonthsOf(esa.fields)) : esa.fields[f.key] }))} />
            </div>
          )}
        </div>
        )}

        {/* Right card: VERSIONS (Figma 1:719) */}
        <div
          id="versions-card"
          className="flex flex-col gap-3.5 rounded-[24px] bg-sunk px-6 py-[22px]"
        >
          <span className={figmaLabel}>VERSIONS</span>
          <div className="flex flex-col">
            {esa ? (
              <AgreementVersions esa={esa} files={draftFiles} />
            ) : (
              <p className="text-[14px] text-ink-soft">Nothing drafted yet.</p>
            )}
            {esa?.reason && (
              <div className="flex items-center justify-between border-t border-rule py-2.5 text-[14px]">
                <span className="font-medium text-ink">Changes asked for</span>
                <span className="text-ink-soft">{esa.reason}</span>
              </div>
            )}
          </div>

          {esa &&
            (esa.state === "sent" || esa.state === "chasing") &&
            mayManage && (
              <div className="flex flex-col gap-3 border-t border-rule pt-3">
                {isSentDraft(esa) ? (
                  <p className="rounded-[12px] bg-warn-soft px-3.5 py-2.5 text-[13px] text-warn">
                    This version was sent as a Draft ESA and cannot be marked signed. Use &ldquo;Make the final agreement&rdquo; above to create a new Final version.
                  </p>
                ) : (
                  <details open>
                    <summary className="cursor-pointer text-[13px] font-medium text-brand hover:underline">
                      Record signed copy from client
                    </summary>
                    <form
                      action={recordAgreementSigned}
                      className="mt-2.5 flex flex-col gap-2.5"
                    >
                      <input type="hidden" name="esaId" value={esa.id} />
                      <select
                        name="fileId"
                        defaultValue={signedFiles[0]?.id ?? ""}
                        className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                      >
                        <option value="">— pick the uploaded signed file —</option>
                        {signedFiles.map((file) => (
                          <option key={file.id} value={file.id}>
                            {file.name}
                          </option>
                        ))}
                      </select>
                      <Link href={uploadHref("esa_signed")} className="t-small self-start text-brand underline">
                        Upload their signed file
                      </Link>
                      <label className="flex items-start gap-2 text-[13px] text-ink">
                        <input type="checkbox" name="checked" className="mt-1" />
                        <span>I have looked at it: signed, dated and sealed</span>
                      </label>
                      <button type="submit" className={pillPrimary + " self-start"}>
                        It is signed
                      </button>
                    </form>
                  </details>
                )}

                <details>
                  <summary className="cursor-pointer text-[13px] font-medium text-ink-soft hover:text-ink">
                    They want changes before signing
                  </summary>
                  <form
                    action={recordChangesWanted}
                    className="mt-2.5 flex flex-col gap-2.5"
                  >
                    <input type="hidden" name="esaId" value={esa.id} />
                    <textarea
                      name="what"
                      rows={2}
                      placeholder="What changes did they ask for?"
                      className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                    />
                    <button type="submit" className={pillSecondary + " self-start"}>
                      They want changes
                    </button>
                  </form>
                </details>

                <details>
                  <summary className="cursor-pointer text-[13px] font-medium text-danger hover:underline">
                    Decline agreement
                  </summary>
                  <form
                    action={declineAgreement}
                    className="mt-2.5 flex flex-col gap-2.5"
                  >
                    <input type="hidden" name="esaId" value={esa.id} />
                    <input
                      name="reason"
                      placeholder="Why will they not sign?"
                      className="rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none"
                    />
                    <button type="submit" className={pillDanger + " self-start"}>
                      No agreement
                    </button>
                  </form>
                </details>
              </div>
            )}
        </div>
      </div>
    </>
  );
}

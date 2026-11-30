import { changeEmailRecipient } from "@/app/actions";
import { PanelField, panelInput, pillDanger, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { OpsDatabase } from "@/data/types";
import { RECIPIENTS_KEY, readRecipients } from "@/lib/emailRecipients";
import { refusal } from "@/lib/roles";

/** Settings > Email Recipients (30 Nov): who of ours is also written to when a client is added. */
export default function EmailRecipients({ db, mayEdit }: { db: OpsDatabase; mayEdit: boolean }) {
  const list = readRecipients(db.settings.find((s) => s.key === RECIPIENTS_KEY)?.value);
  const card = "rounded-[28px] bg-surface px-7 py-[26px] shadow-card";
  const row = "grid items-end gap-3.5 md:grid-cols-[1fr_1fr_1.4fr_auto]";
  const fields = (
    [
      ["name", "Name", "text", "Nimal Perera"],
      ["designation", "Designation", "text", "Ops Lead"],
      ["email", "Email", "email", "nimal@career141.com"],
    ] as const
  ).map(([key, label, type, placeholder]) => (
    <PanelField key={key} label={label}>
      <input name={key} type={type} required placeholder={placeholder} className={panelInput} />
    </PanelField>
  ));

  return (
    <>
      <section className={card + " flex flex-col gap-4"}>
        {list.length === 0 && <p className="t-small text-ink-3">Nobody is on the list. Only the contact and the person adding the client are written to.</p>}
        {list.map((r, i) => (
          <div key={r.email} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4 first:border-t-0 first:pt-0">
            <p className="grid min-w-0 flex-1 gap-x-4 [overflow-wrap:anywhere] md:grid-cols-[1fr_1fr_1.4fr]">
              <span className="t-body-m">{r.name}</span>
              <span className="t-body text-ink-3">{r.designation}</span>
              <span className="t-body">{r.email}</span>
            </p>
            {mayEdit && (
              <>
                <button type="button" popoverTarget={"remove-" + i} aria-label={"Remove " + r.name} className={pillSecondary}>
                  Remove
                </button>
                {/* The browser's own popover: opens, closes on Escape or a click outside, with no script. */}
                <div popover="auto" id={"remove-" + i} role="dialog" aria-label="Confirm removal" className="m-auto w-[min(360px,calc(100vw-32px))] rounded-[20px] border border-rule bg-surface p-6 shadow-float backdrop:bg-veil">
                  <p className="t-body-m text-danger">Are you confirming the removal?</p>
                  <p className="t-small pt-1 text-ink-3 [overflow-wrap:anywhere]">
                    {r.name} · {r.email}
                  </p>
                  <form action={changeEmailRecipient} className="flex justify-end gap-2 pt-4">
                    <button type="button" popoverTarget={"remove-" + i} popoverTargetAction="hide" className={pillSecondary}>
                      Cancel
                    </button>
                    <button type="submit" name="remove" value={r.email} className={pillDanger}>
                      Yes, remove
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        ))}

        {mayEdit ? (
          <details className="group border-t border-rule pt-4">
            <summary className={pillSecondary + " w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>+ Add recipient</summary>
            <form action={changeEmailRecipient} className={row + " pt-4"}>
              {fields}
              <button type="submit" className={pillPrimary}>
                Add
              </button>
            </form>
          </details>
        ) : (
          <p className="t-small text-ink-3">{refusal("client.manage")}</p>
        )}
      </section>
    </>
  );
}

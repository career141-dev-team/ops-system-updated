import { redirect } from "next/navigation";

import { changeEmailRecipient } from "@/app/actions";
import { PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { desk } from "@/data/desk";
import { RECIPIENTS_KEY, readRecipients, type EmailRecipient } from "@/lib/emailRecipients";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/** Settings > Email recipients (30 Nov): who of ours is also written to when a client is added. */
export default async function RecipientsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const { msg } = await searchParams;
  const mayEdit = can(member, "client.manage");
  const db = await desk();
  const list = readRecipients(db.settings.find((s) => s.key === RECIPIENTS_KEY)?.value);
  const card = "rounded-[28px] bg-surface px-7 py-[26px] shadow-card";
  const row = "grid items-end gap-3.5 md:grid-cols-[1fr_1fr_1.4fr_auto]";
  const fields = (r?: EmailRecipient) =>
    (
      [
        ["name", "Name", "text", "Nimal Perera"],
        ["designation", "Designation", "text", "Ops Lead"],
        ["email", "Email", "email", "nimal@career141.com"],
      ] as const
    ).map(([key, label, type, placeholder]) => (
      <PanelField key={key} label={label}>
        <input name={key} type={type} required defaultValue={r?.[key]} placeholder={placeholder} className={panelInput} />
      </PanelField>
    ));

  return (
    <div className="flex flex-col gap-[22px]">
      <div className="flex flex-col gap-1.5 p-1">
        <h1 className="t-display">Email recipients</h1>
        <p className="t-small text-ink-3">When a client is added, the welcome email goes to their contact, to the person who added them, and to everyone here.</p>
      </div>

      {msg && (
        <p role="status" className="t-small rounded-[18px] bg-sunk px-4 py-3">
          {msg}
        </p>
      )}

      <section className={card + " flex flex-col gap-4"}>
        {list.length === 0 && <p className="t-small text-ink-3">Nobody is on the list. Only the contact and the person adding the client are written to.</p>}
        {list.map((r) =>
          mayEdit ? (
            <form key={r.email} action={changeEmailRecipient} className={row + " border-t border-rule pt-4 first:border-t-0 first:pt-0"}>
              <input type="hidden" name="was" value={r.email} />
              {fields(r)}
              <div className="flex gap-2">
                <button type="submit" className={pillSecondary}>
                  Save
                </button>
                <button type="submit" name="remove" value="1" formNoValidate aria-label={"Remove " + r.name} className={pillSecondary}>
                  Remove
                </button>
              </div>
            </form>
          ) : (
            <p key={r.email} className="t-body flex flex-wrap gap-x-4 border-t border-rule pt-3 first:border-t-0 first:pt-0">
              <span className="t-body-m">{r.name}</span>
              <span className="text-ink-3">{r.designation}</span>
              <span>{r.email}</span>
            </p>
          ),
        )}

        {mayEdit ? (
          <details className="group border-t border-rule pt-4">
            <summary className={pillSecondary + " w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>+ Add recipient</summary>
            <form action={changeEmailRecipient} className={row + " pt-4"}>
              {fields()}
              <button type="submit" className={pillPrimary}>
                Add
              </button>
            </form>
          </details>
        ) : (
          <p className="t-small text-ink-3">{refusal("client.manage")}</p>
        )}
      </section>
    </div>
  );
}

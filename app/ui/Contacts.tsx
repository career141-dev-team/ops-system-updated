import { editContact, saveContact } from "@/app/actions";
import { figmaField, figmaLabel, pillSecondary } from "@/app/ui/figma";
import RemoveContact from "@/app/ui/RemoveContact";
import type { ContactRow } from "@/lib/contacts";

/**
 * Who we write to at a client, or for one position only (17 Nov). Edited in
 * place: a list, a remove link on each row, and one row to add another.
 */
export function Contacts({
  scope,
  id,
  contacts,
  mayManage,
  heading,
  hint,
  back,
}: {
  scope: "client" | "position";
  id: string;
  contacts: ContactRow[];
  mayManage: boolean;
  heading: string;
  hint: string;
  /** Where the three forms answer, when the list is not on its own page (the Clients card popup). */
  back?: string;
}) {
  const backField = back && <input type="hidden" name="back" value={back} />;
  return (
    // In the Clients popup (it passes `back`) the box is white, shaded on all four sides (1 Dec).
    <div className={"flex flex-col gap-3 rounded-[24px] px-6 py-5 " + (back ? "bg-surface shadow-[0_0_10px_rgb(15_23_31/0.1),0_2px_8px_rgb(15_23_31/0.07)]" : "bg-sunk")}>
      <div className="flex flex-col gap-0.5">
        <span className={figmaLabel}>{heading}</span>
        <p className="text-[13px] text-ink-soft">{hint}</p>
      </div>
      {contacts.length === 0 ? (
        <p className="text-[14px] text-ink-soft">Nobody yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {contacts.map((c) => (
            <li key={c.email} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[14px]">
              <span className="text-ink">
                {c.name} <span className="text-ink-soft">{c.designation ? "· " + c.designation + " " : ""}· {c.email}{c.phone ? " · " + c.phone : ""}{c.role ? " · " + c.role : ""}</span>
                {c.linkedinUrl && (
                  <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="ml-2 text-brand hover:underline">
                    LinkedIn
                  </a>
                )}
              </span>
              {mayManage && (
                <details className="w-full">
                  <summary className="cursor-pointer text-[13px] text-brand hover:underline">Edit</summary>
                  <form action={editContact} className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-[1fr_1.3fr_1fr_110px_auto]">
                    {backField}
                    <input type="hidden" name="scope" value={scope} />
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="oldEmail" value={c.email} />
                    <input name="name" required defaultValue={c.name} className={figmaField} />
                    <input type="email" name="email" required defaultValue={c.email} className={figmaField} />
                    <input name="phone" defaultValue={c.phone} className={figmaField} />
                    <input name="role" aria-label="Sends" defaultValue={c.role} className={figmaField} />
                    <input name="designation" aria-label="Job title" placeholder="Job title" defaultValue={c.designation} className={figmaField} />
                    <input name="linkedinUrl" type="url" aria-label="LinkedIn link" placeholder="LinkedIn link" defaultValue={c.linkedinUrl} className={figmaField} />
                    <button type="submit" className={pillSecondary}>
                      Save
                    </button>
                  </form>
                </details>
              )}
              {mayManage && <RemoveContact scope={scope} id={id} email={c.email} name={c.name} back={back} />}
            </li>
          ))}
        </ul>
      )}
      {mayManage && (
        <form key={contacts.map((c) => c.email).join()} action={saveContact} className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-[1fr_1.3fr_1fr_110px_auto]">
          {backField}
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="id" value={id} />
          <input name="name" required placeholder="Name" className={figmaField} />
          <input type="email" name="email" required placeholder="email@client.com" className={figmaField} />
          <input name="phone" placeholder="Phone" className={figmaField} />
          <input name="role" aria-label="Sends" placeholder="hr" defaultValue={scope === "client" ? "hr" : "other"} className={figmaField} />
          <input name="designation" aria-label="Job title" placeholder="Job title" className={figmaField} />
          <input name="linkedinUrl" type="url" aria-label="LinkedIn link" placeholder="LinkedIn link" className={figmaField} />
          <button type="submit" className={pillSecondary}>
            Add
          </button>
        </form>
      )}
    </div>
  );
}

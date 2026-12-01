import { editPosition } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import { figmaField, figmaLabel, pillPrimary } from "@/app/ui/figma";
import type { OpsPosition } from "@/data/types";
import { PRIORITIES } from "@/lib/priority";
import { requirementLocked, type RequirementFields } from "@/lib/requirements";
import { can, refusal } from "@/lib/roles";
import type { OpsMember } from "@/data/types";

const box = "flex flex-col gap-3.5 rounded-[20px] bg-surface p-5 shadow-[0_0_10px_rgb(15_23_31/0.1),0_2px_8px_rgb(15_23_31/0.07)]";

function Field({ label, name, value, locked, wide }: { label: string; name: string; value: string; locked?: boolean; wide?: boolean }) {
  return (
    <label className={"flex flex-col gap-1.5" + (wide ? " sm:col-span-2" : "")}>
      <span className="t-small text-ink-3">{label}</span>
      <input name={name} defaultValue={value} disabled={locked} className={figmaField + (locked ? " cursor-not-allowed !text-ink-3" : "")} />
    </label>
  );
}

/** Edit, from the position's menu (owner, 1 Dec): its name and terms. The people are changed from the card's circles. */
export default function EditPosition({
  position,
  fields,
  me,
  msg,
  back,
  done,
  closeHref,
}: {
  position: OpsPosition;
  fields: RequirementFields;
  me: OpsMember;
  msg?: string;
  /** Where a refusal answers: this popup. */
  back: string;
  /** Where a save lands: the page, the popup closed. */
  done: string;
  closeHref: string;
}) {
  const locked = requirementLocked(fields);
  return (
    <PopupBox title="Edit position" sub={position.title} closeHref={closeHref}>
      {msg && (
        <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
          {msg}
        </p>
      )}
      {!can(me, "client.manage") ? (
        <p className="t-body text-ink-3">{refusal("client.manage")}</p>
      ) : (
        <form action={editPosition} className="flex flex-col gap-5">
          <input type="hidden" name="positionId" value={position.id} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="after" value={done} />
          <div className={box}>
            <span className={figmaLabel}>THE POSITION{locked ? " · LOCKED" : ""}</span>
            {locked && <p className="t-small text-ink-3">The requirement is complete and locked. It is shown as agreed; a change goes through the client.</p>}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Position name" name="title" value={locked ? position.title : (fields.title || position.title)} locked={locked} wide />
              <Field label="Location" name="locations" value={fields.locations ?? ""} locked={locked} />
              <Field label="How many" name="headcount" value={fields.headcount ?? ""} locked={locked} />
              <Field label="Package" name="salary" value={fields.salary ?? ""} locked={locked} wide />
            </div>
          </div>
          <div className={box}>
            <span className={figmaLabel}>VALUE AND PRIORITY</span>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <Field label="Monthly salary" name="salaryMonthly" value={position.salaryMonthly ? String(position.salaryMonthly) : ""} />
              <Field label="Currency" name="currency" value={position.salaryCurrency || (position.salaryMonthly ? "" : "LKR")} />
              <label className="flex flex-col gap-1.5">
                <span className="t-small text-ink-3">Priority</span>
                <select name="priority" defaultValue={position.priority ?? ""} className={figmaField}>
                  <option value="">None</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <button type="submit" className={pillPrimary + " self-start"}>
            Save changes
          </button>
        </form>
      )}
    </PopupBox>
  );
}

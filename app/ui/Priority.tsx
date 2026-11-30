import { setPositionPriority } from "@/app/actions";
import { PRIORITIES, type Priority } from "@/lib/priority";

/** The owner's colours (30 Nov), copied from their picture. */
const COLOUR: Record<Priority, string> = {
  P1: "bg-[#7f1d1d] text-white",
  P2: "bg-[#df2e2e] text-white",
  P3: "bg-[#f97316] text-white",
  P4: "bg-[#fdba74] text-[#7c2d12]",
  P5: "bg-[#fde047] text-[#78350f]",
};

const CHIP = "t-small rounded-full px-3 py-1 font-semibold ";
const chipColour = (p: Priority | "") => (p ? COLOUR[p] : "bg-sunk text-ink-2");

/** The priority on a card: press it, pick another, saved where you stand. */
export function PriorityMenu({ positionId, title, value, canEdit }: { positionId: string; title: string; value: Priority | ""; canEdit: boolean }) {
  const text = value || "No priority";
  if (!canEdit) return <span className={CHIP + chipColour(value)}>{text}</span>;
  return (
    // Keyed on the value so the menu is closed again once the new one is saved.
    <details key={value} name="priority-menu" className="relative">
      <summary aria-label={`Priority of ${title}: ${value || "not set"}. Change it`} className={CHIP + chipColour(value) + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>
        {text} <span aria-hidden="true">▾</span>
      </summary>
      <form action={setPositionPriority} className="absolute left-0 top-9 z-20 flex w-36 flex-col gap-1 rounded-[14px] border border-rule bg-surface p-1.5 shadow-float">
        <input type="hidden" name="positionId" value={positionId} />
        <input type="hidden" name="stay" value="1" />
        {PRIORITIES.map((p) => (
          <button key={p} type="submit" name="priority" value={p} aria-current={p === value || undefined} className={"t-label rounded-[10px] px-3 py-1.5 text-left hover:opacity-85 " + COLOUR[p] + (p === value ? " ring-2 ring-ink" : "")}>
            {p}
          </button>
        ))}
      </form>
    </details>
  );
}

/** The same colours as a choice inside a form. */
export function PriorityChoice() {
  return (
    <div role="radiogroup" aria-label="Priority" className="flex flex-wrap gap-2">
      {(["", ...PRIORITIES] as const).map((p) => (
        <label key={p} className="cursor-pointer">
          <input type="radio" name="priority" value={p} defaultChecked={p === ""} className="peer sr-only" />
          <span className={CHIP + "block ring-offset-2 peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 " + chipColour(p)}>{p || "Not set"}</span>
        </label>
      ))}
    </div>
  );
}

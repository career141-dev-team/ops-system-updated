import { PLACEMENTS } from "@/lib/taskPlacement";

/** The status, date and "waiting on" of a new task, the same on every form that makes one (owner, 15 Dec). */
export default function TaskPlacementFields({ inputClass }: { inputClass: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className="t-small text-ink-3">Status</span>
        <select name="placement" defaultValue="today" className={inputClass}>
          {PLACEMENTS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="t-small text-ink-3">Due (optional, Colombo). A future date goes to Later.</span>
        <input type="datetime-local" name="dueAt" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 md:col-span-2">
        <span className="t-small text-ink-3">Waiting for whom or what (only for Waiting for)</span>
        <input name="waitingOn" placeholder="Client message, Lead approval…" className={inputClass} />
      </label>
    </div>
  );
}

import { setOpeningPeople, setPositionBackup, setPositionOwner, setPositionTeam } from "@/app/actions";
import { Avatar, figmaField, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { OpsMember, OpsPosition } from "@/data/types";
import { backupsOf } from "@/lib/positionPeople";
import { can, isOperationalOps, refusal } from "@/lib/roles";

/**
 * Who is on a position, changed from its card's circles (owner, 1 Dec): one Main Ops, which only the ops lead
 * changes; any number of backups, by the same people; the TAs, by any Ops person. Each form answers at `back`.
 */

type Common = { position: OpsPosition; me: OpsMember; members: OpsMember[]; back: string };

const box = "flex flex-col gap-3 rounded-[20px] bg-surface p-5 shadow-[0_0_10px_rgb(15_23_31/0.1),0_2px_8px_rgb(15_23_31/0.07)]";
const ops = (members: OpsMember[]) => members.filter(isOperationalOps);

const Hidden = ({ position, back }: { position: OpsPosition; back: string }) => (
  <>
    <input type="hidden" name="positionId" value={position.id} />
    <input type="hidden" name="back" value={back} />
  </>
);

function Person({ name, color, note, children }: { name: string; color?: string | null; note?: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <Avatar name={name} color={color} size="32" />
      <span className="t-body-m">{name}</span>
      {note && <span className="t-small text-ink-3">{note}</span>}
      {children && <span className="ml-auto flex flex-wrap items-center gap-2">{children}</span>}
    </li>
  );
}

/** A choice, the reason where one is kept, and the button. */
function Pick({ name, label, options, button, reason }: { name: string; label: string; options: { id: string; name: string }[]; button: string; reason?: string }) {
  return (
    <>
      <select name={name} required defaultValue="" aria-label={label} className={figmaField + " !w-auto min-w-[180px] flex-1"}>
        <option value="" disabled>
          {label}
        </option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      {reason && <input name="reason" required minLength={4} placeholder={reason} aria-label="Reason" className={figmaField + " !w-auto min-w-[200px] flex-1"} />}
      <button type="submit" className={pillPrimary}>
        {button}
      </button>
    </>
  );
}

export function MainOpsForms({ position, me, members, back }: Common) {
  const main = members.find((m) => m.id === position.ownerId);
  return (
    <div className={box}>
      <ul>{main ? <Person name={main.name} color={main.color} note="Main Ops" /> : <li className="t-body text-ink-3">Nobody yet.</li>}</ul>
      {can(me, "task.reassign") ? (
        <form key={position.ownerId} action={setPositionOwner} className="flex flex-wrap items-center gap-2.5 border-t border-rule pt-4">
          <Hidden position={position} back={back} />
          <Pick name="handlerId" label="Change Main Ops to" options={ops(members).filter((m) => m.id !== position.ownerId)} reason="Why is it changing?" button="Change" />
        </form>
      ) : (
        <p className="t-small text-ink-3">{refusal("task.reassign")}</p>
      )}
    </div>
  );
}

export function BackupOpsForms({ position, me, members, back }: Common) {
  const list = backupsOf(position);
  const may = can(me, "task.reassign");
  const free = ops(members).filter((m) => m.id !== position.ownerId && !list.includes(m.id));
  return (
    <div className={box}>
      {list.length === 0 ? (
        <p className="t-body text-ink-3">No backup yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {list.map((id) => {
            const bm = members.find((m) => m.id === id);
            return (
            <Person key={id} name={bm?.name ?? id} color={bm?.color}>
              {may && (
                <form action={setPositionBackup} className="flex flex-wrap items-center gap-2">
                  <Hidden position={position} back={back} />
                  <input type="hidden" name="op" value="remove" />
                  <input type="hidden" name="backupId" value={id} />
                  <input name="reason" required minLength={4} placeholder="Why remove them?" aria-label="Reason" className={figmaField + " !w-[200px] !py-1.5 !text-[14px]"} />
                  <button type="submit" className={pillSecondary}>
                    Remove
                  </button>
                </form>
              )}
            </Person>
            );
          })}
        </ul>
      )}
      {may && free.length === 0 ? (
        <p className="t-small text-ink-3">Everybody who can be a backup already is one.</p>
      ) : may ? (
        // Keyed by the list, so the row empties once somebody has been added.
        <form key={list.join()} action={setPositionBackup} className="flex flex-wrap items-center gap-2.5 border-t border-rule pt-4">
          <Hidden position={position} back={back} />
          <input type="hidden" name="op" value="add" />
          <Pick name="backupId" label="Add a backup" options={free} reason="Why are they the backup?" button="Add" />
        </form>
      ) : (
        <p className="t-small text-ink-3">{refusal("task.reassign")}</p>
      )}
    </div>
  );
}

export function TaForms({ position, me, back, taName, tas }: Omit<Common, "members"> & { taName: (id: string) => string; tas: { id: string; name: string }[] }) {
  const may = can(me, "client.manage");
  const primary = position.primaryTaId;
  const team = (position.team ?? []).map((t) => t.taId).filter((id) => id !== primary);
  const free = tas.filter((t) => t.id !== primary && !team.includes(t.id));
  return (
    <div className={box}>
      {!primary && team.length === 0 ? (
        <p className="t-body text-ink-3">No TA yet. The first one added is the Primary TA.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-rule">
          {primary && <Person name={taName(primary)} note="Primary TA" />}
          {team.map((id) => (
            <Person key={id} name={taName(id)}>
              {may && (
                <>
                  <form action={setPositionTeam}>
                    <Hidden position={position} back={back} />
                    <input type="hidden" name="primaryTaId" value={id} />
                    <button type="submit" className={pillSecondary}>
                      Make primary
                    </button>
                  </form>
                  <form action={setOpeningPeople}>
                    <Hidden position={position} back={back} />
                    <input type="hidden" name="op" value="remove" />
                    <input type="hidden" name="taId" value={id} />
                    <button type="submit" className={pillSecondary}>
                      Remove
                    </button>
                  </form>
                </>
              )}
            </Person>
          ))}
        </ul>
      )}
      {!may ? (
        <p className="t-small text-ink-3">{refusal("client.manage")}</p>
      ) : free.length === 0 ? (
        <p className="t-small text-ink-3">{tas.length ? "Every TA is on this position." : "The TA System did not give us a list of TAs."}</p>
      ) : (
        <form key={[primary, ...team].join()} action={setOpeningPeople} className="flex flex-wrap items-center gap-2.5 border-t border-rule pt-4">
          <Hidden position={position} back={back} />
          <input type="hidden" name="op" value="add" />
          <Pick name="taId" label="Add a TA" options={free} button="Add" />
        </form>
      )}
    </div>
  );
}

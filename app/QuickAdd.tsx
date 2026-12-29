"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { quickAdd } from "@/app/actions";
import { createTaskAction } from "@/app/actions/tasks";
import TaskPlacementFields from "@/app/ui/TaskPlacementFields";
import Icon, { type IconName } from "@/app/Icon";
import { panelInput } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import Popover from "@/app/ui/Popover";
import { LEAD_SOURCES, SOURCE_MEANINGS } from "@/lib/leads";
import { closeHref, panelHref } from "@/lib/panel";

/**
 * Add, from anywhere (v6 frame G3, 19 Nov; first made 7 Nov, UX order 5).
 *
 * The round black + opens a card of what can be added. The three that save on the spot - a note,
 * a call note and an enquiry - open a state panel (`?panel=add-note`, `add-call`, `add-enquiry`)
 * drawn by <AddPanel> in the layout, so they work from any page. They post to the same
 * `quickAdd` action as before, which sends you back to the page you were on with the
 * three-second line. The rest are links to where that thing is added.
 *
 * The browser refuses an empty required field before anything is sent; the server's own rules
 * stand behind it, and a refusal comes back as the same three-second line.
 */
export default function QuickAdd({ phone = false }: { phone?: boolean }) {
  const path = usePathname() ?? "/";
  const params = useSearchParams();
  const open = (name: string) => panelHref(path, params, name);

  const items: ({ icon: IconName; what: string; href: string } | "line")[] = [
    { icon: "check", what: "New task (Assign to team)", href: open("add-task") },
    { icon: "inbox", what: "New client / enquiry", href: open("add-enquiry") },
    { icon: "briefcase", what: "New position", href: "/positions" },
    { icon: "calendar", what: "Book Teams interview", href: "/calendar" },
    { icon: "chat", what: "Upload WhatsApp chat (.txt/.zip)", href: "/mail?view=whatsapp" },
    "line",
    { icon: "pen", what: "Note", href: open("add-note") },
    { icon: "phone", what: "Call note", href: open("add-call") },
    { icon: "file", what: "File", href: "/files" },
    { icon: "user", what: "Candidate", href: "/candidates/add" },
    { icon: "building", what: "Vacancy (internal)", href: "/hiring" },
  ];

  return (
    <Popover
      label="Quick Create — add a task, enquiry, position, interview and more"
      width={360}
      above={phone}
      triggerClass={
        phone
          ? "flex flex-1 cursor-pointer flex-col items-center gap-[3px] text-ink-3"
          : "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sunk text-ink transition-colors hover:bg-shell active:scale-[0.96]"
      }
      trigger={
        phone ? (
          <>
            <Icon name="plus" size={22} />
            <span className="t-micro !normal-case">Add</span>
          </>
        ) : (
          <Icon name="plus" size={16} />
        )
      }
    >
      <div className="flex flex-col gap-0.5 p-3.5">
        <div className="px-2 pb-2">
          <p className="t-body-m text-ink">Quick Create</p>
          <p className="t-small text-ink-3">Global actions accessible from every page</p>
        </div>
        <div className="mb-1 h-px bg-rule" />
        {items.map((one, i) =>
          one === "line" ? (
            <div key={i} className="px-2 py-1.5">
              <div className="h-px bg-rule" />
            </div>
          ) : (
            <Link key={one.what} href={one.href} scroll={false} className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-sunk">
              <Icon name={one.icon} size={16} className="shrink-0 text-ink-2" />
              <span className="flex-1">{one.what}</span>
            </Link>
          ),
        )}
      </div>
    </Popover>
  );
}

const field = panelInput;
const label = "t-small text-ink-3";
const save = "t-body-m inline-flex w-fit cursor-pointer items-center rounded-full bg-ink px-5 py-[11px] text-ink-inverse active:scale-[0.98]";

/**
 * The three Add panels, for the layout to draw: it reads `?panel=` and shows one of `add-note`,
 * `add-call`, `add-enquiry`, or nothing. Pages never use these names, so they keep their own.
 */
export function AddPanel({
  clients,
  members = [],
  canAssign = false,
}: {
  clients: { id: string; name: string }[];
  members?: { id: string; name: string; role: string }[];
  canAssign?: boolean;
}) {
  const path = usePathname() ?? "/";
  const params = useSearchParams();
  const which = params.get("panel");
  if (which !== "add-note" && which !== "add-call" && which !== "add-enquiry" && which !== "add-task") return null;
  const close = closeHref(path, params);
  const contextClient = which === "add-call" ? clients.find((client) => client.id === params.get("on")) ?? null : null;

  if (which === "add-task") {
    return (
      <Panel
        kicker="Add"
        closeHref={close}
        title={canAssign ? "Assign or create a task" : "Add a personal task"}
        sub={
          canAssign
            ? "Delegate a task to an Ops team member with priority, deadline and optional lead approval."
            : "Add a personal task or self-reminder to your own workload."
        }
        boxed
      >
        <PanelMsg />
        <form action={createTaskAction} className="flex flex-col">
          <input type="hidden" name="back" value={close} />
          <PanelSection title="Task">
            <label className="flex flex-col gap-1.5">
              <span className={label}>Title *</span>
              <input name="title" required placeholder="Follow up on client shortlist feedback" className={field} />
            </label>
            {/* One or more people, one task each (OPS-02), like the note. */}
            {canAssign && members.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className={label}>Assign to</span>
                <p className="t-small text-ink-3">Nobody ticked keeps it for you. Each person ticked gets their own task.</p>
                {members.map((m) => (
                  <label key={m.id} className="flex cursor-pointer items-center gap-2.5">
                    <input type="checkbox" name="for" value={m.id} className="size-4 accent-ink" />
                    <span className="t-body text-ink">
                      {m.name} <span className="text-ink-3">· {m.role}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={label}>Priority</span>
                <select name="priority" defaultValue="P3" className={field}>
                  <option value="P1">P1 · Urgent</option>
                  <option value="P2">P2 · High</option>
                  <option value="P3">P3 · Normal</option>
                  <option value="P4">P4 · Low</option>
                  <option value="P5">P5 · Later</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={label}>Estimated minutes</span>
                <input type="number" name="estimatedMinutes" min={5} max={480} placeholder="30" className={field} />
              </label>
            </div>
            <TaskPlacementFields inputClass={field} />
            <label className="flex flex-col gap-1.5">
              <span className={label}>{canAssign ? "Instructions / notes" : "Notes"}</span>
              <textarea name="instructions" rows={3} placeholder="Details, context or next step..." className={field} />
            </label>
            {canAssign ? (
              <label className="flex cursor-pointer items-center gap-2.5 pt-1">
                <input type="checkbox" name="requiresApproval" className="size-4 accent-ink" />
                <span className="t-body text-ink">Requires my approval before completion</span>
              </label>
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className={label}>Visibility</span>
                <select name="scope" defaultValue="team" className={field}>
                  <option value="team">Shared work task (can be added to Daily Plan)</option>
                  <option value="personal">Private personal note (visible only to me)</option>
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1.5">
              <span className={label}>Screenshots, saved emails (.eml, .msg) or documents. 25 MB at most.</span>
              <input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.eml,.msg" className="t-small" />
            </label>
            <button type="submit" className={save}>
              {canAssign ? "Create / assign task" : "Add task"}
            </button>
          </PanelSection>
        </form>
      </Panel>
    );
  }

  const about = (
    <label className="flex flex-col gap-1.5">
      <span className={label}>Which client (optional)</span>
      <input name="about" list="quick-clients" className={field} />
    </label>
  );

  const title = which === "add-note" ? "A note" : which === "add-call" ? "A call note" : "An enquiry";
  const sub =
    which === "add-note"
      ? canAssign ? "It becomes a task, due tomorrow morning, for you or the people you tick." : "It becomes a task for you, due tomorrow morning."
      : which === "add-call"
        ? "Write down a call you made or took."
        : "A company that has asked about us. The two checks wait on its page.";

  return (
    <Panel kicker="Add" closeHref={close} title={title} sub={sub} boxed>
      <PanelMsg />
      <datalist id="quick-clients">
        {clients.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <form action={quickAdd} className="flex flex-col">
        <PanelBack id={"quick-" + which} done={close} />
        {which === "add-note" && (
          <>
            <input type="hidden" name="kind" value="note" />
            <PanelSection title="The note">
              <label className="flex flex-col gap-1.5">
                <span className={label}>The note (the first line is the title)</span>
                <textarea name="text" required rows={5} className={field} />
              </label>
            </PanelSection>
            {canAssign && members.length > 0 && (
              <PanelSection title="For">
                <p className="t-small text-ink-3">Nobody ticked keeps it for you. Each person ticked gets their own task.</p>
                {members.map((m) => (
                  <label key={m.id} className="flex cursor-pointer items-center gap-2.5">
                    <input type="checkbox" name="for" value={m.id} className="size-4 accent-ink" />
                    <span className="t-body text-ink">
                      {m.name} <span className="text-ink-3">· {m.role}</span>
                    </span>
                  </label>
                ))}
              </PanelSection>
            )}
            <PanelSection title="What it is about">
              {about}
              <button type="submit" className={save}>Keep it</button>
              {canAssign && (
                <Link href={panelHref(path, params, "add-task")} scroll={false} className="t-small self-start text-ink-2 underline">
                  Assign this as a task instead
                </Link>
              )}
            </PanelSection>
          </>
        )}
        {which === "add-call" && (
          <>
            <input type="hidden" name="kind" value="call" />
            <PanelSection title="Who">
              <label className="flex flex-col gap-1.5">
                <span className={label}>Their number</span>
                <input name="to" required placeholder="077 123 4567" className={field} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={label}>Who you spoke to</span>
                <input name="spokeTo" required className={field} />
              </label>
              {contextClient ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <span className={label}>Client</span>
                    <span className="t-body-m">{contextClient.name}</span>
                  </div>
                  <input type="hidden" name="clientId" value={contextClient.id} />
                </>
              ) : about}
            </PanelSection>
            <PanelSection title="What was said">
              <label className="flex flex-col gap-1.5">
                <span className={label}>What was said</span>
                <textarea name="outcome" required rows={4} className={field} />
              </label>
              <button type="submit" className={save}>Write it down</button>
            </PanelSection>
          </>
        )}
        {which === "add-enquiry" && (
          <>
            <input type="hidden" name="kind" value="enquiry" />
            <PanelSection title="The company">
              <label className="flex flex-col gap-1.5">
                <span className={label}>The company</span>
                {/* Our clients, narrowed as you type; a company we do not have yet is simply typed. */}
                <input name="company" required list="quick-clients" autoComplete="off" className={field} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={label}>Who rang</span>
                <input name="contactName" className={field} />
              </label>
            </PanelSection>
            <PanelSection title="How to reach them">
              <label className="flex flex-col gap-1.5">
                <span className={label}>Their number</span>
                <input name="contactPhone" className={field} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={label}>Or their email</span>
                <input name="contactEmail" className={field} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={label}>Where it came from</span>
                <select name="source" defaultValue="call" className={field}>
                  {LEAD_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {SOURCE_MEANINGS[s]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={save}>Save the enquiry</button>
            </PanelSection>
          </>
        )}
      </form>
    </Panel>
  );
}

"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { KeepFields } from "@/app/ui/KeepFields";
import { panelHref } from "@/lib/panel";

/**
 * Inside a panel's form: a refused save comes back to this panel, still open, with the text kept
 * (2 Dec, the owner: refusals on the live site threw whole forms away).
 *
 * `back` is the panel's own address. `done` is where a save that worked goes (the page with the
 * panel shut); leave it out when the action always lands somewhere of its own, or the buttons say.
 */
export function PanelBack({ id, done }: { id: string; done?: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const here = panelHref(path, new URLSearchParams(params.toString()), params.get("panel") ?? "", params.get("on") ?? undefined);
  return (
    <>
      <input type="hidden" name="back" value={here} />
      {done && <input type="hidden" name="done" value={done} />}
      <KeepFields id={id} />
    </>
  );
}

/** Why the save was refused, said inside the panel and brought into view. */
export function PanelMsg() {
  const msg = useSearchParams().get("msg");
  return msg ? (
    <p ref={(el) => el?.scrollIntoView({ block: "nearest" })} role="alert" className="t-small mb-4 rounded-[14px] bg-warn-soft px-4 py-3">
      {msg}
    </p>
  ) : null;
}

import LeaverPanel from "@/app/ui/LeaverPanel";
import { closeHref } from "@/lib/panel";

import type { TabProps } from "./ctx";
import HoldPanel from "./overview/HoldPanel";
import NotPracticalPanel from "./overview/NotPracticalPanel";
import OverviewCards from "./overview/Cards";
import JdPanel from "./overview/JdPanel";

/**
 * The role's overview (15 Dec, owner): the cards of Pic 08 and 09, each with its own "..." to edit. The "where
 * each person is now" board is gone: the pipeline card's numbers say it, and the Sets, Interviews and Offer tabs
 * list the people.
 */
export default function Overview({ c, sp }: TabProps) {
  const path = `/positions/${c.position.id}`;
  const leaver =
    sp.panel === "record-leaver" ? c.db.guarantees.find((g) => g.id === sp.on && c.itsPlacements.some((p) => p.id === g.placementId)) : undefined;

  return (
    <>
      <OverviewCards c={c} />

      {sp.panel === "hold-close-reopen" && <HoldPanel c={c} sp={sp} />}
      {sp.panel === "not-practical" && <NotPracticalPanel c={c} sp={sp} />}
      {sp.panel === "jd" && <JdPanel c={c} sp={sp} />}
      {leaver && (
        <LeaverPanel
          g={leaver}
          clientName={c.clientName}
          positionTitle={c.position.title}
          contact={c.client?.contacts?.[0]}
          closeHref={closeHref(path, sp)}
          back={`${path}?view=overview`}
          mayManage={c.mayManage}
        />
      )}
    </>
  );
}

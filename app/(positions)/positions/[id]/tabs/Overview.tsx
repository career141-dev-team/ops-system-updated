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
  return (
    <>
      <OverviewCards c={c} />

      {sp.panel === "hold-close-reopen" && <HoldPanel c={c} sp={sp} />}
      {sp.panel === "not-practical" && <NotPracticalPanel c={c} sp={sp} />}
      {sp.panel === "jd" && <JdPanel c={c} sp={sp} />}
    </>
  );
}
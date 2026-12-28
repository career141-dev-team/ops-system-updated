import { addToOfferAndJoiningAction } from "@/app/actions/positions";
import { PanelField, panelInput } from "@/app/ui/figma";

import type { TabProps } from "../ctx";
import ActionPanel from "./PanelKit";

/** "+ Add to Offer and Joining" (18 Dec): somebody offered a job, put on the tab by hand. Ops only; TA is not told. */
export default function AddOffer({ c, closeHref }: { c: TabProps["c"]; closeHref: string }) {
  const placed = new Set(c.itsPlacements.map((p) => p.candidateName.toLowerCase()));
  const names = [...new Set(c.allCandidates.filter((x) => x.level !== "out").map((x) => x.name))].filter((n) => !placed.has(n.toLowerCase()));
  return (
    <ActionPanel
      kicker="Add to Offer and Joining"
      title="Add to Offer and Joining"
      sub={`${c.clientName} > ${c.position.title}`}
      closeHref={closeHref}
      why={["The client chose this person and an offer is going out, or has gone", "They appear here as Offered, and move along as the offer letter, details and joining day are recorded"]}
      people={[]}
      hidden={{ positionId: c.position.id }}
      next="They are added as offered and waiting to join. The TA System is not told: it does not know this placement, so a placement TA makes later is a separate row."
      action={addToOfferAndJoiningAction}
    >
      <PanelField label="Candidate">
        <input name="candidateName" required list="offer-candidates" placeholder="Start typing a name from this position" className={panelInput} />
        <datalist id="offer-candidates">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </PanelField>
      <PanelField label="Monthly package">
        <input name="salary" inputMode="numeric" placeholder="300000" className={panelInput} />
      </PanelField>
      <PanelField label="Currency">
        <input name="currency" defaultValue="LKR" maxLength={3} className={panelInput} />
      </PanelField>
      <PanelField label="Expected joining day">
        <input type="date" name="joinDate" className={panelInput} />
      </PanelField>
    </ActionPanel>
  );
}

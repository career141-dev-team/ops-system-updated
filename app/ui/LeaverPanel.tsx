import { recordLeaver } from "@/app/actions";
import { PanelField, panelInput } from "@/app/ui/figma";
import { colomboDate } from "@/lib/calendar";
import { REFUND_PCT, REPLACEMENT_WORKING_DAYS } from "@/lib/guarantee";
import { guaranteeDay } from "@/lib/offerBoard";

import ActionPanel from "../(positions)/positions/[id]/tabs/offer/PanelKit";
import ReasonField from "../(positions)/positions/[id]/tabs/offer/ReasonField";
import { shortDay } from "../(positions)/positions/[id]/tabs/offer/panels";

const DAY = 86_400_000;

/** Record a leaver: the same drawer from the position's Overview (Ops) and from the Accounts tracker (15 Dec). */
export default function LeaverPanel({
  g,
  clientName,
  positionTitle,
  contact,
  closeHref,
  back,
  mayManage,
}: {
  g: { id: string; candidateName: string; startsAt: number; endsAt: number; feePaidAt: number | null };
  clientName: string;
  positionTitle: string;
  contact?: { name: string; role?: string | null; phone?: string | null; email?: string | null };
  closeHref: string;
  back: string;
  mayManage: boolean;
}) {
  const now = Date.now();
  const total = Math.max(1, Math.round((g.endsAt - g.startsAt) / DAY));
  const first = g.candidateName.split(" ")[0];
  return (
    <ActionPanel
      kicker="Record a leaver"
      title={`${g.candidateName} is leaving ${clientName}`}
      sub={`${clientName} > ${positionTitle} > Joined ${shortDay(g.startsAt)} > Guarantee day ${guaranteeDay(g as never, now, total)} of ${total}`}
      closeHref={closeHref}
      why={[
        `${first} joined on ${shortDay(g.startsAt)} and the guarantee runs ${total} days, to ${shortDay(g.endsAt)}`,
        g.feePaidAt ? "The fee is paid in full, so a replacement or a refund is owed" : "The fee is not paid in full, so the guarantee does not apply and nothing is replaced or refunded",
        `A replacement search has ${REPLACEMENT_WORKING_DAYS} working days; a refund is ${REFUND_PCT}% and only the Director of Operations decides it`,
      ]}
      people={contact ? [{ name: contact.name, detail: [contact.role, clientName, contact.phone].filter(Boolean).join(" · "), phone: contact.phone ?? undefined, email: contact.email ?? undefined }] : []}
      askTitle={`What to ask ${(contact?.name ?? clientName).split(" ")[0]}`}
      ask="What is their last day? Why are they leaving? Do you want a replacement search?"
      hidden={{ guaranteeId: g.id, back }}
      next={`A replacement search opens with the same TA and the ${REPLACEMENT_WORKING_DAYS} working day clock starts on the day they left. If nobody is placed by then, the ${REFUND_PCT}% refund goes to the Director to decide. The TA is told either way.`}
      action={recordLeaver}
      blocked={!mayManage ? "Only a client manager can record a leaver." : undefined}
    >
      <PanelField label="Leaving date">
        <input type="date" name="leftAt" required defaultValue={colomboDate(now)} max={colomboDate(now)} className={panelInput} />
      </PanelField>
      <ReasonField
        label="Reason"
        who={["The client", "The candidate", "Found by us"]}
        whoLabel="Who told us"
        chips={["Resigned", "Client ended it", "Did not fit the role", "Better offer", "Personal or family", "Other"]}
        placeholder="If Other, write it here"
      />
    </ActionPanel>
  );
}

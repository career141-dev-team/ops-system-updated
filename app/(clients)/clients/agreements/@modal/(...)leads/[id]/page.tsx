import BoardPopup from "../../../../../BoardPopup";
import LeadPage from "../../../../../leads/[id]/page";

/** A To send card with no client record yet: the enquiry's own page, over the Agreements board (owner, 30 Nov). */
export default function AgreementLeadPopup(props: Parameters<typeof LeadPage>[0]) {
  return (
    <BoardPopup label="Agreement" closeHref="/clients/agreements">
      <LeadPage {...props} />
    </BoardPopup>
  );
}

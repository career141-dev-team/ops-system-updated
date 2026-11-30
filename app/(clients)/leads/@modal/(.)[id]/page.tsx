import BoardPopup from "../../../BoardPopup";
import OnlyOverBoard from "../../../OnlyOverBoard";
import LeadPage from "../../[id]/page";

/**
 * An enquiry clicked on the board opens over it, blurred behind (owner, 30 Nov). It is the enquiry's own page,
 * at its own address, so its steps and forms work unchanged; a reload or a link from elsewhere gets the full page.
 */
export default async function LeadPopup(props: Parameters<typeof LeadPage>[0]) {
  // `/leads/new` matches `[id]` too, when its own form answers back.
  if ((await props.params).id === "new") return <OnlyOverBoard />;
  return (
    <BoardPopup label="Enquiry" closeHref="/leads">
      <LeadPage {...props} />
    </BoardPopup>
  );
}

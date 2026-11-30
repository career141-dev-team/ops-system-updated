import BoardPopup from "../../../../../BoardPopup";
import ClientPage from "../../../../[id]/page";

/**
 * A To send card of a client: the client's Agreement tab over the board (owner, 30 Nov). Its links and saves
 * are the client page's own, so using one leaves the popup for that page.
 */
export default function AgreementClientPopup({ params }: { params: Promise<{ id: string }> }) {
  return (
    <BoardPopup label="Agreement" closeHref="/clients/agreements">
      {/* Room above for the close button; the client page has no card of its own. */}
      <div className="client-popup-body px-7 pb-7 pt-[76px]">
        <ClientPage params={params} searchParams={Promise.resolve({ view: "agreement" })} />
      </div>
    </BoardPopup>
  );
}

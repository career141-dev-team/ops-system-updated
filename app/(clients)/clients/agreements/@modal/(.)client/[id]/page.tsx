import BoardPopup from "../../../../../BoardPopup";
import ClientPage from "../../../../[id]/page";

/**
 * A client's card: the client's Agreement tab over the board (owner, 30 Nov). Its links and saves
 * are the client page's own, so using one leaves the popup for that page. `locked`: a countersigned agreement is
 * only read here (owner, 30 Nov).
 */
export default function AgreementClientPopup({ params }: { params: Promise<{ id: string }> }) {
  return (
    <BoardPopup label="Agreement" closeHref="/clients/agreements">
      {/* Room above for the close button; the client page has no card of its own. */}
      <div className="client-popup-body px-7 pb-7 pt-[76px]">
        <ClientPage params={params} searchParams={Promise.resolve({ view: "agreement", locked: "1" })} />
      </div>
    </BoardPopup>
  );
}

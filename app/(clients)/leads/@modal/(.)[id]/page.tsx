import Link from "next/link";

import Icon from "@/app/Icon";
import PanelOpen from "@/app/ui/PanelOpen";
import LeadPage from "../../[id]/page";
import OnlyOverBoard from "../../OnlyOverBoard";

/**
 * An enquiry clicked on the board opens over it, blurred behind (owner, 30 Nov). It is the enquiry's own page,
 * at its own address, so its steps and forms work unchanged; a reload or a link from elsewhere gets the full page.
 */
export default async function LeadPopup(props: Parameters<typeof LeadPage>[0]) {
  // `/leads/new` matches `[id]` too, when its own form answers back.
  if ((await props.params).id === "new") return <OnlyOverBoard />;
  return (
    <dialog open aria-label="Enquiry" className="send-modal popup-box lead-popup">
      <OnlyOverBoard />
      <PanelOpen closeHref="/leads" />
      <Link href="/leads" scroll={false} replace aria-label="Close" className="absolute right-5 top-5 z-30 flex size-10 items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk">
        <Icon name="x" size={18} />
      </Link>
      <div className="lead-popup-body max-h-[calc(100dvh-48px)] overflow-y-auto">
        <LeadPage {...props} />
      </div>
    </dialog>
  );
}

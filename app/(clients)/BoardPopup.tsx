import Link from "next/link";

import Icon from "@/app/Icon";
import PanelOpen from "@/app/ui/PanelOpen";
import OnlyOverBoard from "./OnlyOverBoard";

/** A whole page drawn over the board it was opened from, the board blurred behind (30 Nov). */
export default function BoardPopup({ label, closeHref, children }: { label: string; closeHref: string; children: React.ReactNode }) {
  return (
    <dialog open aria-label={label} className="send-modal popup-box lead-popup">
      <OnlyOverBoard />
      <PanelOpen closeHref={closeHref} />
      <Link href={closeHref} scroll={false} replace aria-label="Close" className="absolute right-5 top-5 z-30 flex size-10 items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk">
        <Icon name="x" size={18} />
      </Link>
      <div className="lead-popup-body max-h-[calc(100dvh-48px)] overflow-y-auto">{children}</div>
    </dialog>
  );
}

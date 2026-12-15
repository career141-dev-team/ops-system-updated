import Link from "next/link";

import { approvePositionJd } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import { StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { closeHref, panelHref } from "@/lib/panel";
import { briefText } from "@/lib/requirements";

import type { TabProps } from "../ctx";
import { dayMonth } from "../shared/fmt";

/** The job description of a position, read in full from its card (15 Dec). Changing it is the Edit popup. */
export default function JdPanel({ c, sp }: TabProps) {
  const { position, requirement, mayManage } = c;
  const path = `/positions/${position.id}`;
  const text = requirement ? briefText(requirement.fields) : "";
  return (
    <PopupBox
      title="Job description"
      sub={position.title}
      closeHref={closeHref(path, sp)}
      right={<StatusChip label={position.jdApprovedAt ? "Approved" : "Waiting for approval"} tone={position.jdApprovedAt ? "ok" : "warn"} />}
      wide
    >
      {text ? (
        <pre className="t-body whitespace-pre-wrap font-sans text-ink-2">{text}</pre>
      ) : (
        <p className="t-body text-ink-3">No job description is written yet. Add the requirement first.</p>
      )}
      <p className="t-small text-ink-3">
        {position.jdApprovedAt ? `Approved ${dayMonth(position.jdApprovedAt)}: advertising is open.` : "Advertising opens once the JD is approved."}
      </p>
      {mayManage && (
        <div className="flex flex-wrap gap-2.5">
          {requirement && !position.jdApprovedAt && (
            <form action={approvePositionJd}>
              <input type="hidden" name="positionId" value={position.id} />
              <input type="hidden" name="back" value={panelHref(path, { view: "overview" }, "jd")} />
              <button type="submit" className={pillPrimary}>
                Approve the JD
              </button>
            </form>
          )}
          <Link href={panelHref(path, { view: "overview" }, "edit-position", "requirement")} scroll={false} className={pillSecondary}>
            Edit the description
          </Link>
        </div>
      )}
    </PopupBox>
  );
}

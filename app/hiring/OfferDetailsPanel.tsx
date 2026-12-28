import Link from "next/link";

import { decideHiringApplicant } from "@/app/actions";
import { Avatar, ChoiceGroup, PanelField, panelInput, pillPrimary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import {
  OFFER_STATUS_LABEL,
  formatOfferDate,
  type HiringOfferRow,
} from "@/lib/hiringOffers";

export default function OfferDetailsPanel({
  row,
  closeHref,
  mayManage,
}: {
  row: HiringOfferRow;
  closeHref: string;
  mayManage: boolean;
}) {
  const closed = row.stage === "hired" || row.stage === "declined" || row.stage === "rejected";
  const decisionOptions =
    row.stage === "offered"
      ? [
          { value: "accept", label: "Accept (Hire)" },
          { value: "hold", label: "Hold / Negotiation" },
          { value: "decline", label: "Decline" },
          { value: "reject", label: "Reject" },
        ]
      : [
          { value: "offer", label: "Make Offer" },
          { value: "accept", label: "Accept (Hire)" },
          { value: "hold", label: "Hold / Negotiation" },
          { value: "decline", label: "Decline" },
        ];

  return (
    <Panel
      step
      kicker="Offers & Hires"
      title={row.name}
      sub={`${row.vacancyTitle} · ${OFFER_STATUS_LABEL[row.status]}`}
      closeHref={closeHref}
    >
      <PanelMsg />
      <PanelSection title="Offer summary">
        <div className="flex items-center gap-3">
          <Avatar name={row.name} size="40" />
          <div className="min-w-0 flex-1">
            <p className="t-body-m">{row.name}</p>
            <p className="t-small text-ink-3">
              {row.vacancyTitle} · {row.detail}
            </p>
          </div>
          <Link
            href={`/hiring/${row.vacancyId}`}
            className="t-label rounded-full border border-rule bg-surface px-3 py-1.5 hover:bg-sunk"
          >
            Open vacancy
          </Link>
        </div>
        <dl className="grid grid-cols-2 gap-3 pt-2 text-[13px]">
          <div>
            <dt className="t-small text-ink-3">Offer Date</dt>
            <dd className="text-ink">{formatOfferDate(row.offerDate)}</dd>
          </div>
          <div>
            <dt className="t-small text-ink-3">Package (LKR)</dt>
            <dd className="text-ink">{row.packageText || "—"}</dd>
          </div>
          <div>
            <dt className="t-small text-ink-3">Expected Join</dt>
            <dd className="text-ink">{row.expectedJoin || "—"}</dd>
          </div>
          <div>
            <dt className="t-small text-ink-3">Contact</dt>
            <dd className="text-ink">{row.phone || row.email || "—"}</dd>
          </div>
        </dl>
      </PanelSection>

      {mayManage && !closed && (
        <form action={decideHiringApplicant}>
          <input type="hidden" name="vacancyId" value={row.vacancyId} />
          <input type="hidden" name="applicantId" value={row.id} />
          <PanelBack id={`hiring-offer-${row.id}`} done={closeHref} />
          <PanelSection title="Update offer status">
            <PanelField label="Decision">
              <ChoiceGroup name="decision" label="Decision" required options={decisionOptions} />
            </PanelField>
            <PanelField label="Package (LKR)">
              <input
                name="salary"
                defaultValue={row.rawSalary ?? ""}
                placeholder="e.g. 180,000"
                className={panelInput}
              />
            </PanelField>
            <PanelField label="Expected Join Date">
              <input
                name="start"
                defaultValue={row.expectedJoin ?? ""}
                placeholder="e.g. 15 Jan 2027"
                className={panelInput}
              />
            </PanelField>
            <PanelField label="Reason (required for Decline / Reject)">
              <textarea
                name="reason"
                className={panelInput + " min-h-[72px]"}
                placeholder="Reason if declining or rejecting"
              />
            </PanelField>
          </PanelSection>
          <PanelSection title="What happens next">
            <p className="t-body text-ink-2">
              Accepting moves {row.name} to Hires and increments the vacancy&apos;s filled count.
            </p>
            <div>
              <button type="submit" className={pillPrimary}>
                Save decision
              </button>
            </div>
          </PanelSection>
        </form>
      )}
    </Panel>
  );
}

import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, EmptyState } from "@/app/ui/figma";
import {
  OFFER_STATUS_LABEL,
  formatOfferDate,
  type HiringOfferRow,
  type OfferBucket,
  type OfferStatus,
} from "@/lib/hiringOffers";
import { panelHref } from "@/lib/panel";

const STATUS_BADGE: Record<OfferStatus, string> = {
  shortlisted: "bg-info-soft text-info",
  offer_sent: "bg-warn-soft text-warn",
  negotiation: "bg-warn-soft text-warn",
  accepted: "bg-bg-ok text-success",
  hired: "bg-bg-ok text-success",
  declined: "bg-bg-danger text-danger",
};

export default function OffersHiresTab({
  rows,
  counts,
  bucket,
  dueToday,
  sp,
}: {
  rows: HiringOfferRow[];
  counts: { offers: number; hires: number; declined: number };
  bucket: OfferBucket;
  dueToday: number;
  sp: Record<string, string | string[] | undefined>;
}) {
  const basePath = "/hiring";
  const subTabs: { key: OfferBucket; label: string; count: number }[] = [
    { key: "offers", label: "Offers", count: counts.offers },
    { key: "hires", label: "Hires", count: counts.hires },
    { key: "declined", label: "Declined", count: counts.declined },
  ];

  return (
    <Card className="gap-4 !p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold leading-7 tracking-[-0.02em] text-ink">
          Offers &amp; Hires
        </h2>
        <Link
          href={panelHref(basePath, sp, "followups")}
          scroll={false}
          className="inline-flex items-center gap-2 rounded-full bg-bg-danger/70 px-4 py-2 text-[13px] font-medium text-danger transition-colors hover:bg-bg-danger"
        >
          <Icon name="bell" size={15} />
          <span>Follow-up Reminders</span>
          <span className="font-semibold">{dueToday} Due Today</span>
        </Link>
      </div>

      <nav className="flex flex-wrap items-center gap-2" aria-label="Offers and hires status">
        {subTabs.map((t) => {
          const active = t.key === bucket;
          const href = t.key === "offers" ? "/hiring?view=offers" : `/hiring?view=offers&bucket=${t.key}`;
          return (
            <Link
              key={t.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "border-b-2 border-brand px-3 py-1.5 text-[13px] font-semibold text-brand"
                  : "rounded-full bg-sunk px-3.5 py-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-shell"
              }
            >
              {t.label} ({t.count})
            </Link>
          );
        })}
      </nav>

      {rows.length === 0 ? (
        <EmptyState icon="briefcase" title={`No ${bucket} yet`}>
          {bucket === "offers"
            ? "Shortlisted or offered candidates will appear here once they pass interviews."
            : bucket === "hires"
              ? "Candidates who accept an offer will appear here."
              : "Candidates who decline an offer will appear here."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule text-[12px] font-medium text-ink-2">
                <th scope="col" className="w-12 py-3 pl-2 pr-3">No.</th>
                <th scope="col" className="px-3 py-3">Name</th>
                <th scope="col" className="px-3 py-3">Vacancy</th>
                <th scope="col" className="px-3 py-3">Offer Date</th>
                <th scope="col" className="px-3 py-3">Package (LKR)</th>
                <th scope="col" className="px-3 py-3">Status</th>
                <th scope="col" className="px-3 py-3">Expected Join</th>
                <th scope="col" className="py-3 pl-3 pr-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-[13px]">
              {rows.map((row, idx) => (
                <tr key={row.id} className="transition-colors hover:bg-sunk/40">
                  <td className="py-3.5 pl-2 pr-3 text-ink-2">
                    {String(idx + 1).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-3.5 font-semibold text-ink">
                    {row.name}
                  </td>
                  <td className="px-3 py-3.5 text-ink-2">
                    <Link href={`/hiring/${row.vacancyId}`} className="hover:underline">
                      {row.vacancyTitle}
                    </Link>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">
                    {formatOfferDate(row.offerDate)}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink">
                    {row.packageText || "—"}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    <span
                      className={
                        "inline-flex items-center rounded-full px-3 py-1 text-[12px] font-medium " +
                        STATUS_BADGE[row.status]
                      }
                    >
                      {OFFER_STATUS_LABEL[row.status]}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">
                    {row.expectedJoin || "—"}
                  </td>
                  <td className="py-3.5 pl-3 pr-2 text-right whitespace-nowrap">
                    <Link
                      href={panelHref(basePath, sp, "offer-details", row.id)}
                      scroll={false}
                      className="inline-flex h-8 items-center rounded-full bg-sunk px-4 text-[12px] font-medium text-ink transition-colors hover:bg-shell"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

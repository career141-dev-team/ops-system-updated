import Link from "next/link";

import { Card, EmptyState } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { ACTIVITY, CATEGORY_ACTIVITY } from "@/lib/activityKinds";
import type { ActionCategory } from "@/lib/myWorkView";
import { dayShort } from "@/lib/myWorkView";

/**
 * Clickable Reminders & Follow-ups and Pending Actions lists (14 Dec, P3).
 * - 1 match: clicking the row opens the task directly.
 * - Multiple matches: opens all matches (earliest deadline first) in a 680px ?panel=category drawer.
 * - Opening never triggers any mutation or sends anything.
 */
export function ActionCategoryCard({
  title,
  sub,
  categories,
  panelHrefFor,
}: {
  title: string;
  sub: string;
  categories: ActionCategory[];
  panelHrefFor: (key: string) => string;
}) {
  return (
    <Card title={title} sub={sub}>
      {categories.length === 0 ? (
        <EmptyState icon="check" title="Nothing pending here.">
          All items in this section are clear.
        </EmptyState>
      ) : (
        <div className="flex flex-col divide-y divide-rule">
          {categories.map((cat) => {
            const href = cat.items.length === 1 ? cat.items[0].href : panelHrefFor(cat.key);
            const hasOverdue = cat.items.some((i) => i.overdue);
            return (
              <Link
                key={cat.key}
                href={href}
                scroll={cat.items.length === 1}
                className="-mx-2 flex items-center justify-between gap-3 rounded-[12px] px-2 py-3 transition-colors hover:bg-sunk"
              >
                <div className="min-w-0 flex-1">
                  <p className="t-body-m flex items-center gap-2 text-ink">
                    <span aria-hidden="true" className={"size-2 shrink-0 rounded-full " + ACTIVITY[CATEGORY_ACTIVITY[cat.key] ?? "task"].dot} />
                    <span className="truncate">{cat.label}</span>
                  </p>
                  <p className="t-small truncate text-ink-3">
                    {cat.items.length === 1
                      ? `${cat.items[0].title} · ${cat.items[0].context}`
                      : `Next due ${dayShort(cat.items[0].dueAt)} · Click to inspect all ${cat.items.length}`}
                  </p>
                </div>
                <span
                  className={
                    "shrink-0 rounded-full px-3 py-1 text-[12px] font-medium " +
                    (hasOverdue ? "bg-danger/12 text-danger" : "bg-sunk text-ink")
                  }
                >
                  {cat.items.length}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/** 680px drawer listing every matching task for a clicked category. */
export function CategoryListDrawer({
  category,
  closeHref,
  showOwner = false,
}: {
  category: ActionCategory | null;
  closeHref: string;
  showOwner?: boolean;
}) {
  if (!category) return null;
  return (
    <Panel kicker="Ops Drawer · ?panel=category" kickerTone="warn" title={`${category.label} (${category.items.length} due)`} sub="Filtered list opened directly from Reminders & Follow-ups card" closeHref={closeHref} boxed>
      <PanelSection title="Matching work">
        <div className="flex flex-col divide-y divide-rule">
          {category.items.map((item) => (
            <div
              key={item.id}
              className="-mx-2 flex items-center justify-between gap-3 rounded-[12px] px-2 py-3 hover:bg-sunk"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="t-body-m text-ink">{item.title}</span>
                  <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-2">{item.priority}</span>
                  {item.approvalState === "pending" && (
                    <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-medium text-warn">Waiting for lead</span>
                  )}
                </div>
                <p className="t-small mt-0.5 text-ink-3">
                  {item.context}
                  {showOwner ? ` · ${item.ownerName}` : ""}
                  {item.waitingOn ? ` · Waiting on: ${item.waitingOn}` : ""}
                  {" · "}
                  <span className={item.overdue ? "font-medium text-danger" : ""}>
                    {item.overdue ? "Overdue " : "Due "}
                    {dayShort(item.dueAt)}
                  </span>
                </p>
              </div>
              <Link
                href={item.href}
                className="shrink-0 rounded-full bg-sunk px-3.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:bg-rule"
              >
                Open ›
              </Link>
            </div>
          ))}
        </div>
      </PanelSection>
    </Panel>
  );
}

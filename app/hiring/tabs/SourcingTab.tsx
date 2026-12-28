import Link from "next/link";

import { Card, EmptyState } from "@/app/ui/figma";
import { dayWord } from "@/lib/calendarBoard";
import { summaryOf, type ScoopBatch } from "@/lib/scoop";

/**
 * Sourcing tab — wraps the existing ScoopsList so nothing regresses while Ryan expands it in his branch.
 */
export default function SourcingTab({
  batches,
  people,
}: {
  batches: ScoopBatch[];
  people: Parameters<typeof summaryOf>[1];
}) {
  if (batches.length === 0) {
    return (
      <Card>
        <EmptyState icon="inbox" title="No Scoop yet">
          &ldquo;Add a Scoop&rdquo; reads many CVs at once. A Scoop sent to the Scoop mailbox comes in by itself once mail reading is switched on.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {batches.map((b) => {
        const s = summaryOf(b, people);
        return (
          <Card key={b.id} className="gap-3 !p-6">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="t-h2">
                {b.source === "whatsapp" ? "CVs sent on WhatsApp" : b.source === "mail" ? b.subject || "A Scoop by email" : "CVs added by hand"}
              </h2>
              <span className="t-small text-ink-3">
                {dayWord(b.at)} · {b.source === "whatsapp" ? "from WhatsApp" : b.source === "mail" ? "from " + (b.from || "email") : "uploaded"}
                {b.complete ? "" : " · still being read"}
              </span>
            </div>
            <ul className="flex flex-col gap-1">
              {s.lines.map((l) => (
                <li key={l} className="t-body text-ink-2">
                  {l}
                </li>
              ))}
            </ul>
            {(b.duplicates.length > 0 || b.unreadable.length > 0) && (
              <details>
                <summary className="t-label cursor-pointer text-brand hover:underline">
                  Files to look at ({b.duplicates.length + b.unreadable.length})
                </summary>
                <ul className="mt-2 flex flex-col gap-1">
                  {b.duplicates.map((d) => (
                    <li key={"d" + d.name} className="t-small text-ink-3">
                      {d.name}: {d.of}
                    </li>
                  ))}
                  {b.unreadable.map((u) => (
                    <li key={"u" + u.name} className="t-small text-warn">
                      {u.name}: {u.why}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <Link href="/hiring?tab=candidates" className="t-label w-fit text-brand hover:underline">
              See the people in Candidates
            </Link>
          </Card>
        );
      })}
    </div>
  );
}

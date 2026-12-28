import { Card, EmptyState } from "@/app/ui/figma";

/** Placeholder for Ryan's branch (Offers & Hires tab). */
export default function OffersTab() {
  return (
    <Card>
      <EmptyState icon="check" title="Offers &amp; Hires tab coming in Ryan's branch">
        This tab is managed separately. Active offers and hires remain available inside each vacancy page.
      </EmptyState>
    </Card>
  );
}

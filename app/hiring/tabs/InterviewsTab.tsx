import { Card, EmptyState } from "@/app/ui/figma";

/**
 * Placeholder for Ryan's branch (Interviews tab).
 * Team feedback for Ryan: each interview row must include Name, Contact, Email,
 * Schedule time, Status, Attended / Not attended, and Reschedule / Withdrawal.
 */
export default function InterviewsTab() {
  return (
    <Card>
      <EmptyState icon="calendar" title="Interviews tab coming in Ryan's branch">
        Planned columns: Name, Contact, Email, Schedule time, Status, Attended / Not attended, and Reschedule / Withdrawal.
      </EmptyState>
    </Card>
  );
}

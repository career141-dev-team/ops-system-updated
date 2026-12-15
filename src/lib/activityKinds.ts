/**
 * One colour for each type of activity, the same wherever it is listed (review item 5). Urgency is said by the
 * words beside it, so amber stays for "needs you" and no type uses it.
 */
import type { OpsTask } from "@/data/types";

import type { DraftKind } from "./messages";

export type ActivityKind = "followup" | "message" | "call" | "meeting" | "agreement" | "invoice" | "task";

export const ACTIVITY: Record<ActivityKind, { label: string; chip: string; dot: string }> = {
  followup: { label: "Follow up", chip: "bg-followup-soft text-followup", dot: "bg-followup" },
  message: { label: "Message", chip: "bg-info-soft text-info", dot: "bg-info" },
  call: { label: "Call", chip: "bg-meet-soft text-meet", dot: "bg-meet" },
  meeting: { label: "Interview", chip: "bg-meet-soft text-meet", dot: "bg-meet" },
  agreement: { label: "Agreement", chip: "bg-violet-soft text-violet", dot: "bg-violet" },
  invoice: { label: "Invoice", chip: "bg-bg-brand text-brand", dot: "bg-brand" },
  task: { label: "Task", chip: "bg-shell text-ink-2", dot: "bg-ink-3" },
};

export const DRAFT_ACTIVITY: Record<DraftKind, ActivityKind> = { chases: "followup", candidates: "message", agreements: "agreement", invoices: "invoice" };

export function activityOfTask(t: Pick<OpsTask, "kind" | "title" | "subjectType" | "followUp">): ActivityKind {
  if (t.followUp) return "followup";
  if (t.kind === "call") return "call";
  if (t.subjectType === "esa") return "agreement";
  if (t.subjectType === "invoice") return "invoice";
  if (t.subjectType === "interview") return "meeting";
  return /follow[- ]?up|chase/i.test(t.title) ? "followup" : "task";
}

/** The dot beside each category on Today. */
export const CATEGORY_ACTIVITY: Record<string, ActivityKind> = {
  follow_ups: "followup",
  interview_confirm: "meeting",
  joining_followups: "followup",
  manual_reminders: "task",
  cv_submissions: "message",
  agreements_docs: "agreement",
  awaiting_approval: "task",
  approaching_deadlines: "task",
};

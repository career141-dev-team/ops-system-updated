/**
 * The activity type and status word of a history line (Pic 07, 15 Dec), read off the audit action's dotted name.
 * One place, so the table, its filter and the export call a thing the same thing.
 */
export const HISTORY_TYPES = [
  "Position creation",
  "Status change",
  "CV submission",
  "Shortlist change",
  "Interview booking",
  "Interview reschedule",
  "Withdrawal approval",
  "Requirement change",
  "Assignment & transfer",
  "Offer & joining update",
  "Message",
  "Call",
  "Other",
] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number];

// First match wins, so the narrow rules sit above the broad ones.
const RULES: [RegExp, HistoryType][] = [
  [/withdraw|candidateOut|^approval\./i, "Withdrawal approval"],
  [/^interview\.(rebook|resched|moved)/i, "Interview reschedule"],
  [/^(interview|reference)\./, "Interview booking"],
  [/^clientSet\.(ready|reviewed|sent|received)$|^applicant\./i, "CV submission"],
  [/^clientSet\./i, "Shortlist change"],
  [/^(position\.(handedOver|created|openingConfirmed)|requirement\.handedOver|vacancy\.created|lead\.handedOver)$/, "Position creation"],
  [/^requirement\.|^position\.(edited|jdApproved|linkedIn|received|requirementLinked|salary)/, "Requirement change"],
  [/teamSet|peopleChanged|owner|backup|handler|position\.ta/i, "Assignment & transfer"],
  [/^(placement|guarantee|invoice)\./, "Offer & joining update"],
  [/^(hold|close)\.|^position\./, "Status change"],
  [/^(message|inbound|dispatch)\./, "Message"],
];

export const historyType = (action: string): HistoryType => RULES.find(([re]) => re.test(action))?.[1] ?? "Other";

const STATUS: Record<string, string> = {
  sent: "Sent",
  booked: "Booked",
  clientBooked: "Booked",
  reconfirmed: "Confirmed",
  created: "Created",
  started: "Started",
  requested: "Requested",
  approved: "Approved",
  closed: "Closed",
  completed: "Completed",
  joined: "Joined",
  cancelled: "Cancelled",
  lifted: "Lifted",
  failed: "Failed",
  blocked: "Blocked",
};

/** A short word for the Status column; "Recorded" when the action says nothing more. */
export const historyStatus = (action: string): string => STATUS[action.split(".")[1] ?? ""] ?? "Recorded";

/** The colours a history line may carry; the same words as the design kit's tones. */
export type HistoryTone = "ok" | "warn" | "danger" | "violet" | "info" | "neutral";

/**
 * The colour of a history line (D22, Asma 18 Dec: "use distinct colours"): the timeline dot, the type chip and the
 * Status chip all take it, so a line reads at a glance. Completed/Approved/Booked/Accepted green, Rescheduled amber,
 * Withdrawal red, Updated violet, Set shared/Submitted blue. A cancelled step is red whatever its type.
 */
const TONE: Record<HistoryType, HistoryTone> = {
  "Position creation": "ok",
  "Status change": "ok",
  "Interview booking": "ok",
  "Offer & joining update": "ok",
  "Interview reschedule": "warn",
  "Withdrawal approval": "danger",
  "Requirement change": "violet",
  "Assignment & transfer": "violet",
  "CV submission": "info",
  "Shortlist change": "info",
  Message: "neutral",
  Call: "neutral",
  Other: "neutral",
};

export const historyTone = (type: HistoryType, status?: string): HistoryTone => (status === "Cancelled" ? "danger" : TONE[type]);

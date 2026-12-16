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
  [/^requirement\.|^position\.(edited|jdApproved|linkedIn|received)/, "Requirement change"],
  [/teamSet|peopleChanged|owner|backup|handler|position\.ta/i, "Assignment & transfer"],
  [/^(placement|guarantee|invoice)\./, "Offer & joining update"],
  [/^(hold|close)\.|^position\./, "Status change"],
  [/^(message|inbound)\./, "Message"],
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
};

/** A short word for the Status column; "Recorded" when the action says nothing more. */
export const historyStatus = (action: string): string => STATUS[action.split(".")[1] ?? ""] ?? "Recorded";

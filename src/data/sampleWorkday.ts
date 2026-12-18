/**
 * Workday examples for the staged desk (18 Dec): so the laptop and the demo show every My work card the Ops
 * lead asked for, not only when somebody happens to create one. Added to the rows the sample already spread
 * over every ops owner and lead; ids start "smp_", so "remove the sample" takes them out with the rest.
 *
 *   - each owner: one interview on their position moved by somebody else  -> "Interviews moved by someone else"
 *   - one removal request waiting for a Lead                             -> Lead "Decisions awaiting me"
 *   - one rejection (M5) draft only a Lead may send                       -> Lead "Decisions awaiting me"
 * Thank-you emails need no example: the staged desk already has interviews attended this week.
 */
import type { OpsApproval, OpsInterview, OpsMember, OpsMessage, OpsPosition } from "@/data/types";

const LIVE = new Set(["booked", "agreed", "reconfirmed"]);
const DAY = 86_400_000;

export function sampleWorkday(
  rows: { interviews: OpsInterview[]; positions: OpsPosition[] },
  members: OpsMember[],
  now: number,
): { approvals: OpsApproval[]; messages: OpsMessage[] } {
  const ops = members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const ownerOf = new Map(rows.positions.map((p) => [p.id, p.ownerId]));
  const live = rows.interviews.filter((i) => LIVE.has(i.state) && i.at !== null && i.at > now && i.positionId && ownerOf.get(i.positionId));
  const used = new Set<string>();

  // Moved by someone else: one per owner, moved two days later by the next ops person.
  for (const owner of ops) {
    const iv = live.find((i) => ownerOf.get(i.positionId!) === owner.id && !used.has(i.id));
    const mover = ops.find((m) => m.id !== owner.id);
    if (!iv || !mover) continue;
    used.add(iv.id);
    iv.reschedules = [...(iv.reschedules ?? []), { from: iv.at! - 2 * DAY, to: iv.at!, by: mover.id, at: now - 2 * 3_600_000, reason: "Client asked for a later day" }];
  }

  const approvals: OpsApproval[] = [];
  const removal = live.find((i) => !used.has(i.id));
  if (removal) {
    used.add(removal.id);
    approvals.push({
      id: "smp_apr_withdrawal",
      kind: "withdrawal",
      subjectType: "interview",
      subjectId: removal.id,
      version: 1,
      requesterId: ownerOf.get(removal.positionId!)!,
      reviewerId: null,
      state: "pending",
      reason: "Accepted another offer",
      note: "Candidate withdrawal requested for " + removal.candidateName + ". Outreach paused pending Ops Lead decision.",
      createdAt: now - 3_600_000,
      decidedAt: null,
    });
  }

  const messages: OpsMessage[] = [];
  const rejected = rows.interviews.find((i) => i.state === "attended" && i.positionId && ownerOf.get(i.positionId) && !used.has(i.id));
  if (rejected) {
    const position = rows.positions.find((p) => p.id === rejected.positionId);
    const owner = members.find((m) => m.id === ownerOf.get(rejected.positionId!));
    messages.push({
      id: "smp_msg_rejection",
      channel: "email",
      to: ["candidate@example.com"],
      subject: "Update on Your Application – " + (position?.title ?? "the role"),
      body:
        "Dear " + rejected.candidateName + ",\n\nThank you for taking the time to attend the interview. After careful consideration, the client has decided to move forward with another candidate for this position.\n\nWe will keep your profile for future opportunities.\n\nKind regards,\n" +
        (owner?.name ?? "Career 141") + "\nCareer 141",
      templateKey: "candidate.non_selection",
      state: "draft",
      subjectType: "interview",
      subjectId: rejected.id,
      attachmentFileIds: [],
      createdBy: owner?.id ?? null,
      approvedBy: null,
      approvedAt: null,
      sentAt: null,
      providerMessageId: null,
      note: null,
      createdAt: now - 1_800_000,
    } as unknown as OpsMessage);
  }
  return { approvals, messages };
}

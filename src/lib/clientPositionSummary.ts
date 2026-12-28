/**
 * Where each position of a client stands — replaces the manual Excel client summary sheet
 * (Ops lead 25 Nov; expanded 16 Dec Ops meeting, Workstream 5, docs/37-OPS-MEETING-16-DEC.md Section E).
 *
 * Pure: nothing here reads a database or sends anything. Fills itself automatically from
 * `clientSets`, `interviews`, and `placements`.
 */
import type { OpsDatabase, OpsPosition } from "@/data/types";
import { countItems, type CountKind } from "@/lib/positionCounts";
import { isCandidateExternallyShortlisted } from "@/lib/setSubmissions";
import { setCounts } from "@/lib/setTracking";
import { openingKey } from "@/lib/setMembers";

export interface PositionSummary {
  setsSent: number;
  shortlisted: number;
  interviews: number;
  offered: number;
  joined: number;
}

export interface SetSummaryRow {
  setId: string;
  setNumber: number;
  state: string;
  sentAt: number | null;
  cvCount: number;
  pickedCount: number;
  answeredCount: number;
  taName: string | null;
  unreviewed: boolean;
}

export interface ShortlistSummaryPerson {
  applicationTaId: string;
  name: string;
  setNumber: number;
  taName: string | null;
  outcome: string;
  rejectionReason: string | null;
}

export interface InterviewSummaryRow {
  interviewId: string;
  candidateName: string;
  round: number;
  at: number | null;
  state: string;
  attended: boolean;
  decision: string | null;
  reason: string | null;
}

export interface ClientPositionDetailSummary extends PositionSummary {
  sets: SetSummaryRow[];
  unreviewedSetNumbers: number[];
  /** e.g. "Client has not reviewed set 2 and 3" — null when every sent set has been reviewed. */
  notReviewedLine: string | null;
  internalShortlist: ShortlistSummaryPerson[];
  externalShortlist: ShortlistSummaryPerson[];
  interviewsList: InterviewSummaryRow[];
  taNames: string[];
  ratio: { sent: number; picked: number; label: string };
}

/**
 * Every number but shortlisted is `countItems`, so this page and the positions table cannot disagree
 * (interviews is 1st + 2nd + Final; dropouts are counted apart there). Shortlisted is the people the client
 * said yes to, across the sets that went.
 */
export function positionSummary(db: OpsDatabase, position: Pick<OpsPosition, "id" | "openingTaId">): PositionSummary {
  const n = (k: CountKind) => countItems(db, position.id, k).length;
  const sets = db.clientSets.filter((s) => s.openingTaId === openingKey(position));
  return {
    setsSent: sets.filter((s) => s.state === "sent").length,
    shortlisted: setCounts(sets).reduce((sum, c) => sum + c.shortlisted, 0),
    interviews: n("i1") + n("i2") + n("ifinal"),
    offered: n("offered"),
    joined: n("joined"),
  };
}

/** Formats [2, 3, 4] as "Client has not reviewed set 2, 3 and 4". */
export function formatNotReviewedLine(setNumbers: number[]): string | null {
  if (setNumbers.length === 0) return null;
  const sorted = [...new Set(setNumbers)].sort((a, b) => a - b);
  if (sorted.length === 1) return `Client has not reviewed set ${sorted[0]}`;
  const head = sorted.slice(0, -1).join(", ");
  const last = sorted[sorted.length - 1];
  return `Client has not reviewed set ${head} and ${last}`;
}

/**
 * Full automatic client-summary block for one position (Workstream 5):
 * per-set breakdown, unreviewed-set push line, internal & external shortlists with TA,
 * interviews & outcomes, TA(s), and sent-vs-picked ratio.
 */
export function clientPositionDetailSummary(
  db: OpsDatabase,
  position: Pick<OpsPosition, "id" | "openingTaId" | "primaryTaId" | "team">,
  taNameOf: (taId: string) => string | null = (id) => id,
): ClientPositionDetailSummary {
  const base = positionSummary(db, position);
  const rawSets = position.openingTaId
    ? db.clientSets
        .filter((s) => s.openingTaId === position.openingTaId && s.state !== "withdrawn")
        .sort((a, b) => a.setNumber - b.setNumber)
    : [];

  const posInterviews = db.interviews
    .filter((iv) => (position.openingTaId && iv.openingTaId === position.openingTaId) || iv.positionId === position.id)
    .sort((a, b) => a.round - b.round || (a.at ?? 0) - (b.at ?? 0));

  const posPlacements = db.placements.filter(
    (pl) => (position.openingTaId && pl.openingTaId === position.openingTaId) || pl.positionId === position.id,
  );

  // Collect TA names who worked on the position
  const taSet = new Set<string>();
  const addTa = (name: string | null | undefined) => {
    const clean = (name ?? "").trim();
    if (clean) taSet.add(clean);
  };
  if (position.primaryTaId) addTa(taNameOf(position.primaryTaId));
  for (const entry of position.team ?? []) addTa(taNameOf(entry.taId));

  const primaryTaDisplay = position.primaryTaId ? taNameOf(position.primaryTaId) : null;

  const sets: SetSummaryRow[] = [];
  const sentAppIds = new Set<string>();
  const pickedAppIds = new Set<string>();
  const internalMap = new Map<string, ShortlistSummaryPerson>();
  const externalMap = new Map<string, ShortlistSummaryPerson>();

  const outcomeFor = (
    applicationTaId: string,
    candDecision: string | null | undefined,
    candReason: string | null | undefined,
  ): { outcome: string; rejectionReason: string | null } => {
    const placement = posPlacements.find((pl) => pl.applicationTaId === applicationTaId);
    if (placement) {
      if (placement.state === "joined") return { outcome: "Joined", rejectionReason: null };
      if (placement.state === "placed") return { outcome: "Offer", rejectionReason: null };
      if (placement.state === "no_show") return { outcome: "Did not join", rejectionReason: placement.reason ?? null };
      if (placement.state === "cancelled") return { outcome: "Lost before joining", rejectionReason: placement.reason ?? null };
    }
    const candIvs = posInterviews.filter((iv) => iv.applicationTaId === applicationTaId);
    const latestIv = candIvs[candIvs.length - 1];
    if (latestIv) {
      if (latestIv.decision === "offer") return { outcome: "Offer", rejectionReason: null };
      if (latestIv.decision === "next_round") return { outcome: "Shortlisted for next round", rejectionReason: null };
      if (latestIv.decision === "rejected") {
        return { outcome: "Rejected", rejectionReason: latestIv.decisionReason ?? null };
      }
      if (latestIv.state === "withdrew") return { outcome: "Withdrew", rejectionReason: latestIv.decisionReason ?? null };
      if (latestIv.state === "attended") return { outcome: `Round ${latestIv.round} attended`, rejectionReason: null };
      return { outcome: `Round ${latestIv.round} (${latestIv.state})`, rejectionReason: null };
    }
    if (candDecision === "rejected") {
      return { outcome: "Rejected", rejectionReason: candReason ?? null };
    }
    return { outcome: "Pending", rejectionReason: null };
  };

  for (const s of rawSets) {
    const setTa = s.sentByTa?.trim() || primaryTaDisplay;
    if (setTa) addTa(setTa);

    let pickedCount = 0;
    let answeredCount = 0;
    for (const c of s.candidates) {
      const isExt = isCandidateExternallyShortlisted(c);
      if (s.state === "sent") sentAppIds.add(c.applicationTaId);
      if (isExt) {
        pickedCount++;
        pickedAppIds.add(c.applicationTaId);
      }
      if (c.decision) answeredCount++;

      const { outcome, rejectionReason } = outcomeFor(c.applicationTaId, c.decision, c.decisionReason);
      const person: ShortlistSummaryPerson = {
        applicationTaId: c.applicationTaId,
        name: c.name,
        setNumber: s.setNumber,
        taName: setTa,
        outcome,
        rejectionReason,
      };
      internalMap.set(c.applicationTaId, person);
      if (isExt) externalMap.set(c.applicationTaId, person);
    }

    const unreviewed = s.state === "sent" && pickedCount === 0 && answeredCount === 0;
    sets.push({
      setId: s.id,
      setNumber: s.setNumber,
      state: s.state,
      sentAt: s.sentAt ?? s.receivedAt ?? s.createdAt,
      cvCount: s.candidates.length,
      pickedCount,
      answeredCount,
      taName: setTa,
      unreviewed,
    });
  }

  const unreviewedSetNumbers = sets.filter((s) => s.unreviewed).map((s) => s.setNumber);
  const interviewsList: InterviewSummaryRow[] = posInterviews.map((iv) => ({
    interviewId: iv.id,
    candidateName: iv.candidateName,
    round: iv.round,
    at: iv.at,
    state: iv.state,
    attended: iv.state === "attended",
    decision: iv.decision ?? null,
    reason: iv.decisionReason ?? null,
  }));

  const sentCount = sentAppIds.size;
  const pickedCount = pickedAppIds.size;

  return {
    ...base,
    sets,
    unreviewedSetNumbers,
    notReviewedLine: formatNotReviewedLine(unreviewedSetNumbers),
    internalShortlist: [...internalMap.values()],
    externalShortlist: [...externalMap.values()],
    interviewsList,
    taNames: [...taSet],
    ratio: {
      sent: sentCount,
      picked: pickedCount,
      label: `${sentCount} sent, ${pickedCount} picked`,
    },
  };
}

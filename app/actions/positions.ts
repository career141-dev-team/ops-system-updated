"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { addHandPlacement, desk, linkTaOpening, patchPosition, positionIn, pullTaShortlist } from "@/data/desk";
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { BOARD_STAGES } from "@/lib/positionMetrics";
import { liveOnOffer, readNewOffer } from "@/lib/offerBoard";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function withMsg(href: string, msg: string): string {
  const safe = href.startsWith("/") && !href.startsWith("//") ? href : "/positions";
  const sep = safe.includes("?") ? "&" : "?";
  return safe + sep + "msg=" + encodeURIComponent(msg);
}

function parseColomboDate(raw: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 9, 0, 0) - COLOMBO_OFFSET_MS;
}

/**
 * Mark an individual job order / position as "Not practical" without closing sibling orders
 * or the company's enquiry (14 Dec, P2 — A7).
 */
export async function markOrderImpracticalAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions/" + positionId);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 4) redirect(withMsg(back, "Write a short reason why this order is not practical."));

  const revisitRaw = String(formData.get("revisitAt") ?? "").trim();
  const revisitAt = revisitRaw ? parseColomboDate(revisitRaw) : null;

  const db = await desk();
  const pos = positionIn(db, positionId);
  if (!pos) redirect(withMsg("/positions", "That position is gone."));

  const now = Date.now();
  await patchPosition(
    positionId,
    {
      stage: "closed",
      closedAt: now,
      orderOutcome: "impractical",
      impracticalReason: reason,
      impracticalAt: now,
      revisitAt,
    },
    member.id,
    "position.impractical",
    reason,
  );

  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  redirect(
    withMsg(
      "/positions/" + positionId,
      "Marked as Not practical. Other roles for this client stay open.",
    ),
  );
}

/**
 * Record or backdate the actual "Job order received on" date for a position (14 Dec, P2 — A4).
 * Keeps receivedAt separate from createdAt and handedOverAt.
 */
export async function updateOrderReceivedDateAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions/" + positionId);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const dateRaw = String(formData.get("receivedAt") ?? "").trim();
  const receivedAt = parseColomboDate(dateRaw);
  if (!receivedAt) redirect(withMsg(back, "Pick a valid order received date."));

  await patchPosition(
    positionId,
    { receivedAt },
    member.id,
    "position.received_date",
    "Order received on " + dateRaw,
  );

  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  redirect(withMsg(back, "Job order received date saved (" + dateRaw + ")."));
}

/**
 * Connect a position to its TA opening by the id copied from the ⋮ beside TA's Pipeline
 * tab (17 Dec, owner). Then the position shows the Director's shortlist from TA.
 */
export async function linkTaOpeningAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions/" + positionId);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const why = await linkTaOpening(positionId, String(formData.get("openingTaId") ?? ""), member.id);
  if (why) redirect(withMsg(back, why));

  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  redirect(withMsg(back, "Connected to the TA System. The Director's shortlist shows on the Sets tab."));
}

/**
 * "Get the shortlisted people from the TA System" (17 Dec, owner): brings the sets, people and CVs TA
 * already holds for the connected opening into Ops, and keeps them in the database.
 */
export async function pullTaShortlistAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions/" + positionId);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const r = await pullTaShortlist(positionId, member.id);
  if (!r.ok) redirect(withMsg(back, r.why ?? "Could not get the people from the TA System."));

  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  const bits = [
    r.setsAdded ? r.setsAdded + (r.setsAdded === 1 ? " set" : " sets") + " added" : "no new sets",
    r.peopleAdded ? r.peopleAdded + (r.peopleAdded === 1 ? " person" : " people") + " added" : "no new people",
    r.cvsKept + (r.cvsKept === 1 ? " CV" : " CVs") + " kept",
  ];
  redirect(withMsg(back, "From the TA System: " + bits.join(", ") + (r.cvsMissing ? ". " + r.cvsMissing + " have no CV in TA yet or could not be fetched; press again to retry." : ".")));
}

/**
 * Move a position to another of the six stages from its card (16 Dec, owner). "auto" hands it back to the records.
 * Ops only: nothing is sent and the TA System is not told. On hold and Lost need a reason: nothing closes without one.
 */
export async function setPositionStageAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions");
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const picked = String(formData.get("stage") ?? "");
  const stage = BOARD_STAGES.find((k) => k === picked) ?? null;
  if (!stage && picked !== "auto") redirect(withMsg(back, "Pick a stage."));
  const reason = String(formData.get("reason") ?? "").trim();
  if ((stage === "hold" || stage === "lost") && reason.length < 4) redirect(withMsg(back, "Write why, then save: On hold and Lost need a reason."));

  // The sheets keep the day of each hold, placement and loss; the other stages have none.
  const dated = stage === "hold" || stage === "placed" || stage === "lost";
  const on = String(formData.get("on") ?? "").trim();
  const at = !dated ? null : on ? parseColomboDate(on) : Date.now();
  if (dated && (at === null || at > Date.now() + 86_400_000)) redirect(withMsg(back, "Pick the day it happened; it cannot be in the future."));

  const db = await desk();
  if (!positionIn(db, positionId)) redirect(withMsg("/positions", "That position is gone."));
  await patchPosition(positionId, { boardStage: stage, boardStageAt: at }, member.id, "position.boardStage", reason || null);

  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  redirect(withMsg(back, "Stage saved."));
}

/**
 * "Add to Offer and Joining" (18 Dec, the Ops lead): somebody put on the tab by hand, offered and waiting to join.
 * Ops only: TA is not told, because it does not know this placement.
 */
export async function addToOfferAndJoiningAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const here = "/positions/" + positionId + "?view=offer";
  const back = String(formData.get("back") ?? here);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const read = readNewOffer({ name: String(formData.get("candidateName") ?? ""), salary: String(formData.get("salary") ?? ""), joinDate: String(formData.get("joinDate") ?? "") });
  if ("problem" in read) redirect(withMsg(back, read.problem));
  const { offer } = read as Extract<typeof read, { offer: unknown }>;

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect(withMsg("/positions", "That position is gone."));
  // 21 Dec: one person, one placement - refuse a second entry for somebody already on this tab.
  const onIt = liveOnOffer(db.placements, positionId, offer.name);
  if (onIt) redirect(withMsg(back, onIt.candidateName + " is already on Offer and Joining for this position."));
  const same = (position as NonNullable<typeof position>).manualCandidates?.find((m) => m.name.toLowerCase() === offer.name.toLowerCase());
  const placed = await addHandPlacement(
    positionId,
    {
      name: offer.name,
      applicationTaId: same ? "manual:" + same.id : null,
      salary: offer.salary,
      currency: String(formData.get("currency") ?? "LKR").trim().toUpperCase().slice(0, 3) || "LKR",
      joinDate: offer.joinDate ? parseColomboDate(offer.joinDate) : null,
    },
    member.id,
  );
  if (!placed) redirect(withMsg(back, "Could not add them. Try again."));

  revalidatePath("/placements");
  revalidatePath("/positions/" + positionId);
  redirect(withMsg(String(formData.get("done") ?? here) + "&on=" + (placed as NonNullable<typeof placed>).id, offer.name + " is on Offer and Joining. TA has not been told: only the TA System can place them there."));
}

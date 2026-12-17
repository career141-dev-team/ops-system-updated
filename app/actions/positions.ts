"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { desk, patchPosition, positionIn } from "@/data/desk";
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { BOARD_STAGES } from "@/lib/positionMetrics";
import { readOpeningId } from "@/lib/positionEdit";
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

/** Link a position to its TA opening by the pipeline ID, or clear the link (17 Dec, Ops lead). Ops only: nothing is sent to TA. */
export async function linkPositionToTaAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = String(formData.get("back") ?? "/positions/" + positionId);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  if (!positionIn(db, positionId)) redirect(withMsg("/positions", "That position is gone."));
  const raw = String(formData.get("openingTaId") ?? "");
  const other = db.positions.find((p) => p.id !== positionId && p.openingTaId && p.openingTaId === raw.trim());
  const read = readOpeningId(raw, other ? other.title : null);
  if ("problem" in read) redirect(withMsg(back, read.problem));
  const { openingTaId } = read as { openingTaId: string | null };

  await patchPosition(positionId, { openingTaId }, member.id, "position.taLinked", openingTaId ?? "link cleared");
  revalidatePath("/positions");
  revalidatePath("/positions/" + positionId);
  redirect(withMsg(back, openingTaId ? "Linked to the TA System." : "Link cleared. Upload candidates by hand."));
}

"use server";

/**
 * The Ops lead's own Offer and Joining writes (21 Dec, review items D17-D21): acceptance date, her two checklists,
 * the pre-joining follow-up and the joining confirmations. All of it lives on `placement.offerJoining`; nothing
 * here touches the fields invoicing reads, and nothing is sent to anybody.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { desk, patchPlacement, placementIn } from "@/data/desk";
import type { OfferJoining, OpsPlacement } from "@/data/types";
import { safeBack, withMsg } from "@/lib/back";
import { readAcceptanceDate, readFollowUp, toggleTick } from "@/lib/offerJoining";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const done = (said: string, after: string) => after + (after.includes("?") ? "&" : "?") + "did=" + encodeURIComponent(said) + "&at=" + Date.now();

/** The person, the placement and where to land, or a redirect that says why not. */
async function start(formData: FormData): Promise<{ by: string; pl: OpsPlacement; back: string }> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = safeBack(formData.get("back"), "/positions");
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));
  const pl = placementIn(await desk(), field(formData, "placementId"));
  if (!pl) redirect(withMsg(back, "That placement is gone."));
  return { by: member.id, pl, back };
}

async function save(pl: OpsPlacement, by: string, change: Partial<OfferJoining>, what: string, said: string, back: string): Promise<never> {
  await patchPlacement(pl.id, { offerJoining: { ...(pl.offerJoining ?? {}), ...change } }, by, what, said);
  if (pl.positionId) revalidatePath("/positions/" + pl.positionId);
  redirect(done(said, back));
}

export async function saveAcceptanceDate(formData: FormData): Promise<void> {
  const { by, pl, back } = await start(formData);
  const read = readAcceptanceDate(field(formData, "acceptedAt"));
  if ("problem" in read) redirect(withMsg(back, read.problem));
  await save(pl, by, { acceptedAt: read.at }, "placement.acceptanceDate", "Acceptance date saved.", back);
}

export async function tickOfferCheck(formData: FormData): Promise<void> {
  const { by, pl, back } = await start(formData);
  const key = field(formData, "key");
  const ticks = toggleTick(pl.offerJoining?.ticks, key);
  await save(pl, by, { ticks }, "placement.checklist", ticks.includes(key) ? "Ticked." : "Unticked.", back);
}

export async function recordFollowUp(formData: FormData): Promise<void> {
  const { by, pl, back } = await start(formData);
  const read = readFollowUp({ outcome: field(formData, "outcome"), notes: field(formData, "notes") });
  if ("problem" in read) redirect(withMsg(back, read.problem));
  const followUps = [...(pl.offerJoining?.followUps ?? []), { ...read.followUp, at: Date.now(), by }];
  await save(pl, by, { followUps }, "placement.followUp", "Follow-up recorded: " + read.followUp.outcome + ".", back);
}

/** The Joined card's Edit panel: both confirmations and the remarks. */
export async function saveJoiningConfirmation(formData: FormData): Promise<void> {
  const { by, pl, back } = await start(formData);
  const remarks = field(formData, "remarks");
  if (remarks.length > 1000) redirect(withMsg(back, "Keep the joining remarks under 1,000 characters."));
  const shut = safeBack(formData.get("done"), back);
  await save(
    pl,
    by,
    { candidateConfirmed: formData.get("candidateConfirmed") === "yes", clientConfirmed: formData.get("clientConfirmed") === "yes", remarks },
    "placement.joiningConfirmed",
    "Joining details saved.",
    shut,
  );
}

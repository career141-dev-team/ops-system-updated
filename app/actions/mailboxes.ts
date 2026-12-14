"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { desk, patchMember } from "@/data/desk";
import { normaliseMailboxAddress } from "@/lib/outlookIntake";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function safeMailBack(raw: FormDataEntryValue | null): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  return s.startsWith("/mail") ? s : "/mail";
}

function withMsg(back: string, msg: string): string {
  const sep = back.includes("?") ? "&" : "?";
  return `${back}${sep}msg=${encodeURIComponent(msg)}`;
}

/** Add or remove an extra tracked mailbox on the signed-in Ops member's record (14 Dec, Phase 3). */
export async function updateTrackedMailboxesAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = safeMailBack(formData.get("back"));
  if (!can(member, "inbox.read")) redirect(withMsg(back, "You do not have permission to manage tracked mailboxes."));

  const mode = String(formData.get("mode") ?? "add");
  const rawAddress = String(formData.get("address") ?? "");
  const clean = normaliseMailboxAddress(rawAddress);
  if (!clean) {
    redirect(withMsg(back, "Enter a valid email address to track (for example, name@career141.com)."));
  }

  const db = await desk();
  const row = db.members.find((m) => m.id === member.id);
  const current = (row?.trackedMailboxes ?? []).map((a) => a.toLowerCase());

  let next: string[];
  let message: string;
  if (mode !== "remove" && !can(member, "settings.manage")) {
    redirect(withMsg(back, "Only an ops lead or admin can track another mailbox."));
  }
  if (mode === "remove") {
    next = current.filter((a) => a !== clean);
    message = `Stopped tracking ${clean}.`;
  } else {
    if (clean === member.email.toLowerCase()) {
      redirect(withMsg(back, `${clean} is already your own mailbox.`));
    }
    if (current.includes(clean)) {
      redirect(withMsg(back, `${clean} is already in your tracked mailboxes.`));
    }
    if (current.length >= 15) {
      redirect(withMsg(back, "You can track up to 15 extra mailboxes at a time."));
    }
    next = [...current, clean];
    message = `Now tracking ${clean} in your inbox.`;
  }

  await patchMember(
    member.id,
    { trackedMailboxes: next },
    member.id,
    mode === "remove" ? "member.mailbox.remove" : "member.mailbox.add",
    clean,
  );
  revalidatePath("/mail");
  const target = mode === "add" ? `/mail?box=${encodeURIComponent(clean)}` : "/mail";
  redirect(withMsg(target, message));
}

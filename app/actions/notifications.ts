"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { markAllNotificationsRead, markNotificationRead } from "@/data/domains/notifications";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  if (!can(member, "inbox.read") && !can(member, "report.read")) redirect("/?msg=" + encodeURIComponent(refusal("inbox.read")));
  const id = String(formData.get("notificationId") ?? "");
  if (id) await markNotificationRead(id, member.id);
  revalidatePath("/notifications");
  revalidatePath("/");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  if (!can(member, "inbox.read") && !can(member, "report.read")) redirect("/?msg=" + encodeURIComponent(refusal("inbox.read")));
  await markAllNotificationsRead(member.id);
  revalidatePath("/notifications");
  revalidatePath("/");
}

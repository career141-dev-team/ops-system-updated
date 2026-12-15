import { notFound, redirect } from "next/navigation";

import { desk } from "@/data/desk";
import { leadIn } from "@/data/desk";
import { leadTarget } from "@/lib/leadTarget";
import { currentMember } from "@/lib/session";

/**
 * A link or a button that names an enquiry lands on the board it belongs to, with the small form for its step
 * open. There is no enquiry page any more (15 Dec, owner).
 */
export default async function LeadAddress({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await currentMember())) redirect("/sign-in");
  const { id } = await params;
  const db = await desk();
  if (!leadIn(db, id)) notFound();
  redirect(leadTarget(db, id, await searchParams));
}

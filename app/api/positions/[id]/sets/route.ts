import { NextResponse } from "next/server";

import { desk, positionIn, startSetByHand } from "@/data/desk";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

/**
 * A new, empty set on a position, numbered after the ones it has (16 Dec, owner): the upload popup makes it when
 * "A new set" is picked, then sends the CVs to it. A position TA has not confirmed gets one too (openingKey).
 */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const member = await currentMember();
  if (!member) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  if (!can(member, "client.manage")) return NextResponse.json({ ok: false, error: refusal("client.manage") }, { status: 403 });
  const { id } = await context.params;
  const position = positionIn(await desk(), id);
  if (!position) return NextResponse.json({ ok: false, error: "That position is gone." }, { status: 404 });
  const set = await startSetByHand(position, member.id);
  return NextResponse.json({ ok: true, id: set.id, setNumber: set.setNumber });
}

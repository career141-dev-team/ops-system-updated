import { desk, positionIn } from "@/data/desk";
import { currentMember } from "@/lib/session";
import { shortlist, taCv } from "@/lib/ta";

/**
 * A Director-shortlisted person's CV, opened from a position linked to a TA
 * opening (17 Dec). TA's R2 keys never come here: our server asks TA with the
 * Ops key and passes the bytes on, so the key never reaches a browser.
 *
 * Only someone on TA's shortlist of *this* position's opening, so Ops can never
 * be used as a door to any CV in TA by guessing an id.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; applicationId: string }> },
): Promise<Response> {
  const member = await currentMember();
  if (!member) return new Response("Sign in first.", { status: 401 });

  const { id, applicationId } = await params;
  const position = positionIn(await desk(), id);
  if (!position) return new Response("There is no such position.", { status: 404 });
  if (!position.openingTaId) return new Response("This position is not connected to a TA opening yet.", { status: 404 });

  const list = await shortlist(position.openingTaId);
  if (!list.ok) return new Response(list.reason, { status: 502 });
  if (!list.data.applications.some((a) => a.id === applicationId && a.hasCv)) {
    return new Response("That person is not on the Director's shortlist for this position, or has no CV.", { status: 404 });
  }

  const file = await taCv(applicationId);
  if (!file.ok) return new Response(file.reason, { status: 502 });
  return new Response(new Uint8Array(file.data.bytes), {
    headers: {
      "Content-Type": file.data.mime,
      "Content-Disposition": "inline",
      // A candidate's CV: never cached anywhere but the person's own screen.
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

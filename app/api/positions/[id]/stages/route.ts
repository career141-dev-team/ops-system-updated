import { desk, positionIn } from "@/data/desk";
import { candidatesForPosition, taApplicationsFor } from "@/lib/positionCandidates";
import { currentMember } from "@/lib/session";
import { setRows, stageRowsCsv, stageRowsWithout, trackingForPosition } from "@/lib/setTracking";
import { openingKey } from "@/lib/setMembers";

/**
 * Where each candidate stands on one position, as a CSV (Ops lead, 25 Nov). `?skip=id,id` leaves out the rows
 * a person took off the list before downloading. Signed-in people only, like the set zip: it holds no money.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const member = await currentMember();
  if (!member) return new Response("Sign in first.", { status: 401 });

  const { id } = await params;
  const db = await desk();
  const position = positionIn(db, id);
  if (!position) return new Response("There is no such position.", { status: 404 });

  const skip = new Set((new URL(request.url).searchParams.get("skip") ?? "").split(",").filter(Boolean));
  const sets = db.clientSets.filter((s) => s.openingTaId === openingKey(position));
  const candidates = candidatesForPosition(db, position, sets, await taApplicationsFor(position.openingTaId));
  // `?set=2` or `?set=all`: everybody in that set, or in every set, sent or not (30 Nov).
  const asked = new URL(request.url).searchParams.get("set");
  const which = asked === "all" ? "all" : asked ? Number(asked) : null;
  const rows = which === null ? trackingForPosition(db, position, candidates).rows : setRows(db, position, candidates, which);
  const suffix = which === null ? "candidates" : which === "all" ? "all_sets" : "set_" + (Number.isInteger(which) ? which : "unknown");
  const name = (position.title.replace(/[^A-Za-z0-9]+/g, "_") || "Position") + "_" + suffix + ".csv";
  return new Response(stageRowsCsv(stageRowsWithout(rows, skip)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

import { desk } from "@/data/desk";
import { verifyPlannerOpsAuth } from "@/lib/plannerApi";

export const dynamic = "force-dynamic";

/** OPS-R8: Completed Ops replies / team notes after timestamp (extended with opsPlannerMessages in writes PR). */
export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const afterMs = Number(new URL(request.url).searchParams.get("after") ?? 0) || 0;
  const db = await desk();
  const memberById = new Map(db.members.map((m) => [m.id, m]));
  const items = db.tasks
    .filter((t) => t.state === "done" && (t.doneAt ?? 0) > afterMs && Boolean(t.outcome))
    .map((t) => ({
      messageId: t.id,
      openingTaId: t.subjectType === "position" ? t.subjectId : null,
      opsClientId: t.subjectType === "client" ? t.subjectId : null,
      opsSetId: t.subjectType === "clientSet" ? t.subjectId : null,
      opsInterviewId: t.subjectType === "interview" ? t.subjectId : null,
      fromOpsMemberId: t.doneBy ?? t.assigneeId,
      fromName: memberById.get(t.doneBy ?? t.assigneeId)?.name ?? "Ops",
      text: t.outcome ?? "",
      createdAt: t.doneAt ?? t.createdAt,
    }));
  return Response.json(items, { headers: { "Cache-Control": "no-store" } });
}

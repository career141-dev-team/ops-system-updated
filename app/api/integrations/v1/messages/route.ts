import { desk } from "@/data/desk";
import { verifyPlannerOpsAuth } from "@/lib/plannerApi";
import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { recordMessageFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

/** OPS-R8: Completed Ops replies / team notes + opsPlannerMessages after timestamp. */
export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const afterMs = Number(new URL(request.url).searchParams.get("after") ?? 0) || 0;
  const db = await desk();
  const memberById = new Map(db.members.map((m) => [m.id, m]));
  const taskItems = db.tasks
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
  const directItems = (db.plannerMessages ?? [])
    .filter((m) => m.createdAt > afterMs)
    .map((m) => ({
      messageId: m.id,
      openingTaId: m.openingTaId,
      opsClientId: null,
      opsSetId: null,
      opsInterviewId: null,
      fromOpsMemberId: m.toOpsUserId,
      fromName: m.fromName,
      text: m.text,
      createdAt: m.createdAt,
    }));
  const items = [...taskItems, ...directItems].sort((a, b) => a.createdAt - b.createdAt);
  return Response.json(items, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  return handlePlannerWrite(request, "messages", recordMessageFromPlanner);
}

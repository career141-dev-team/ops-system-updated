import { desk } from "@/data/desk";
import { projectOpsEvents, verifyPlannerOpsAuth } from "@/lib/plannerApi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const params = new URL(request.url).searchParams;
  const afterMs = Number(params.get("after") ?? 0) || 0;
  const limit = Number(params.get("limit") ?? 200) || 200;
  const db = await desk();
  return Response.json(projectOpsEvents(db, afterMs, limit), {
    headers: { "Cache-Control": "no-store" },
  });
}

import { desk } from "@/data/desk";
import { projectOpsPeople, verifyPlannerOpsAuth } from "@/lib/plannerApi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const db = await desk();
  return Response.json(projectOpsPeople(db), { headers: { "Cache-Control": "no-store" } });
}

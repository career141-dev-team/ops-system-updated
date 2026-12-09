import { desk } from "@/data/desk";
import { projectOpsClientSets, verifyPlannerOpsAuth } from "@/lib/plannerApi";
import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { receiveClientSetFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const params = new URL(request.url).searchParams;
  const openingTaId = params.get("openingTaId") || undefined;
  const updatedAfter = Number(params.get("updatedAfter") ?? 0) || 0;
  const db = await desk();
  return Response.json(projectOpsClientSets(db, openingTaId, updatedAfter), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  return handlePlannerWrite(request, "client-sets", receiveClientSetFromPlanner);
}

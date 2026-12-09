import { desk } from "@/data/desk";
import { projectOpsClients, verifyPlannerOpsAuth } from "@/lib/plannerApi";
import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { upsertClientFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const updatedAfter = Number(new URL(request.url).searchParams.get("updatedAfter") ?? 0) || 0;
  const db = await desk();
  return Response.json(projectOpsClients(db, updatedAfter), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  return handlePlannerWrite(request, "clients", upsertClientFromPlanner);
}

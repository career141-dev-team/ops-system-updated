import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { applySetCorrectionFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ opsSetId: string }> }) {
  const { opsSetId } = await ctx.params;
  return handlePlannerWrite(request, `client-sets/${opsSetId}/correction`, (db, body) =>
    applySetCorrectionFromPlanner(db, opsSetId, body),
  );
}

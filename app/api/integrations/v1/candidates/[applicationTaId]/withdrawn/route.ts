import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { markCandidateWithdrawnFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ applicationTaId: string }> }) {
  const { applicationTaId } = await ctx.params;
  return handlePlannerWrite(request, `candidates/${applicationTaId}/withdrawn`, (db, body) =>
    markCandidateWithdrawnFromPlanner(db, applicationTaId, body),
  );
}

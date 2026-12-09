import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { syncPositionFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ openingTaId: string }> }) {
  const { openingTaId } = await ctx.params;
  return handlePlannerWrite(request, `positions/${openingTaId}/sync`, (db, body) =>
    syncPositionFromPlanner(db, openingTaId, body),
  );
}

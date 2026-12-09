import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { createChaseRequestFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handlePlannerWrite(request, "requests/chase", createChaseRequestFromPlanner);
}

import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { createInterviewRequestFromPlanner } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handlePlannerWrite(request, "requests/interview", createInterviewRequestFromPlanner);
}

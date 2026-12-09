import { desk } from "@/data/desk";
import { projectOpsOffersAndPlacements, verifyPlannerOpsAuth } from "@/lib/plannerApi";
import { handlePlannerWrite } from "@/lib/plannerWriteRoute";
import { confirmOpsPlacement, recordOpsOffer } from "@/lib/plannerWrites";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = verifyPlannerOpsAuth(request.headers.get("authorization"));
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const updatedAfter = Number(new URL(request.url).searchParams.get("updatedAfter") ?? 0) || 0;
  const db = await desk();
  return Response.json(projectOpsOffersAndPlacements(db, updatedAfter), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  return handlePlannerWrite(request, "offers-and-placements", (db, body) => {
    if (body.kind === "placement") {
      return confirmOpsPlacement(db, {
        openingTaId: String(body.openingTaId ?? ""),
        applicationTaId: String(body.applicationTaId ?? ""),
        candidateName: String(body.candidateName ?? "Candidate"),
        placedSalary: Number(body.placedSalary ?? 0),
        currency: String(body.currency ?? "LKR"),
        joinDateMs: Number(body.joinDateMs ?? Date.now()),
        feePercent: typeof body.feePercent === "number" ? body.feePercent : null,
        flatFee: typeof body.flatFee === "number" ? body.flatFee : null,
      }) as unknown as Record<string, unknown>;
    }
    return recordOpsOffer(db, {
      offerId: typeof body.offerId === "string" ? body.offerId : undefined,
      openingTaId: String(body.openingTaId ?? ""),
      applicationTaId: String(body.applicationTaId ?? ""),
      candidateName: String(body.candidateName ?? "Candidate"),
      offeredSalary: Number(body.offeredSalary ?? 0),
      currency: String(body.currency ?? "LKR"),
      salaryBasis: body.salaryBasis === "annual" ? "annual" : "monthly",
      packageText: typeof body.packageText === "string" ? body.packageText : "",
      dueAt: typeof body.dueAt === "number" ? body.dueAt : null,
      status:
        body.status === "accepted" || body.status === "declined" || body.status === "withdrawn"
          ? body.status
          : "pending",
      declineReason: typeof body.declineReason === "string" ? body.declineReason : null,
    }) as unknown as Record<string, unknown>;
  });
}

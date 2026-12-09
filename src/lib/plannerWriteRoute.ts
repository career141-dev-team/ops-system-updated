import { desk } from "@/data/desk";
import { authorizePlannerWrite, withIdempotency } from "@/lib/plannerWrites";
import type { OpsDatabase } from "@/data/types";

export async function handlePlannerWrite(
  request: Request,
  pathLabel: string,
  fn: (db: OpsDatabase, body: Record<string, unknown>) => Record<string, unknown>,
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const auth = authorizePlannerWrite(request, body);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const db = await desk();
    const result = withIdempotency(db, pathLabel, auth.idempotencyKey, () => fn(db, body!));
    return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Write refused by Ops System" },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }
}

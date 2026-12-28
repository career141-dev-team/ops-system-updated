import { NextRequest, NextResponse } from "next/server";

import { desk } from "@/data/desk";
import { hiringView } from "@/lib/hiring";
import { hiringSample } from "@/lib/hiringSample";
import { applicantRows, applicantsToCsv, filterApplicants } from "@/lib/hiringTable";
import { currentMember } from "@/lib/session";

/**
 * Authenticated CSV export for Internal Hiring Candidates tab (28 Dec).
 * Reuses the exact same filter logic as the UI and neutralizes spreadsheet formulas.
 */
export async function GET(req: NextRequest) {
  const me = await currentMember();
  if (!me) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const db = await desk();
  const now = Date.now();
  const view = hiringView(db, process.env.OPS_DEV_SIGNIN === "on" ? hiringSample(now) : null);
  const sp = req.nextUrl.searchParams;
  const rows = applicantRows(view, now);
  const filtered = filterApplicants(rows, {
    vacancyId: sp.get("vacancy") ?? "",
    stage: sp.get("stage") ?? "",
    q: sp.get("q") ?? "",
    focus: sp.get("focus") ?? "",
  });

  const csv = applicantsToCsv(filtered);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="internal-hiring-candidates.csv"',
      "Cache-Control": "no-store",
    },
  });
}

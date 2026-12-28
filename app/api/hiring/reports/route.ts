import { desk } from "@/data/desk";
import { hiringView } from "@/lib/hiring";
import { hiringSample } from "@/lib/hiringSample";
import {
  buildHiringReport,
  hiringReportCsv,
  resolveHiringReportPeriod,
} from "@/lib/hiringReports";
import { currentMember } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const me = await currentMember();
  if (!me) return new Response("Sign in first.", { status: 401 });

  const db = await desk();
  const now = Date.now();
  const period = resolveHiringReportPeriod(new URL(request.url).searchParams.get("period"));
  const view = hiringView(db, process.env.OPS_DEV_SIGNIN === "on" ? hiringSample(now) : null);
  const csv = hiringReportCsv(buildHiringReport(view, now, period));

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="internal-hiring-report-${period}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

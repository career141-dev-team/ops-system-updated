import { desk, member as memberIn, positionIn } from "@/data/desk";
import { getAuditBySubject } from "@/data/domains/files";
import { historyType } from "@/lib/historyType";
import { historyCsv } from "@/lib/positionMetrics";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { subjectsOfPosition, timeline } from "@/lib/timeline";

/**
 * Formula-safe CSV export of Position History (14 Dec, P2 — A10/T1).
 * Uses targeted getAuditBySubject so Convex exports are never capped at 50 rows.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const me = await currentMember();
  if (!me) return new Response("Sign in first.", { status: 401 });
  if (!can(me, "report.read") && !can(me, "client.manage")) {
    return new Response("Your role does not permit exporting position history.", { status: 403 });
  }

  const { id } = await params;
  const db = await desk();
  const position = positionIn(db, id);
  if (!position) return new Response("Position not found.", { status: 404 });

  const url = new URL(request.url);
  const show = url.searchParams.get("show") ?? "";
  const type = url.searchParams.get("type") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const fromDate = (url.searchParams.get("from") ?? "").trim();
  const toDate = (url.searchParams.get("to") ?? "").trim();
  const fromMs = /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? Date.parse(fromDate + "T00:00:00+05:30") : null;
  const toMs = /^\d{4}-\d{2}-\d{2}$/.test(toDate) ? Date.parse(toDate + "T23:59:59+05:30") : null;

  const targetedAudit = await getAuditBySubject("position", position.id, 500);
  const seen = new Set(db.audit.map((a) => a.id));
  const merged = { ...db, audit: [...db.audit, ...targetedAudit.filter((a) => !seen.has(a.id))] };
  const subjects = subjectsOfPosition(db, position);
  const entries = timeline(merged, subjects, (who) => (who ? (memberIn(db, who)?.name ?? null) : null));
  const kindOf = (about: string) => (about === "a message" || about === "a reply" ? "message" : about === "a file" ? "file" : "change");

  const rows = [
    ...entries.map((e) => ({ at: e.at, kind: kindOf(e.about), type: historyType(e.action), said: e.said, by: e.by ?? "System", status: "recorded" })),
    ...db.calls
      .filter((x) => x.subjectId && subjects.has(x.subjectId))
      .map((x) => ({
        at: x.at,
        kind: "call",
        type: "Call",
        said: `Called ${x.toName}${x.outcome ? ". " + x.outcome : ""}`,
        by: memberIn(db, x.by)?.name ?? "Ops",
        status: "logged",
      })),
  ]
    .filter((r) => !show || show === "all" || (show === "messages" ? r.kind === "message" : show === "changes" ? r.kind === "change" : show === "files" ? r.kind === "file" : show === "calls" ? r.kind === "call" : true))
    .filter((r) => !type || r.type === type)
    .filter((r) => !q || (r.said + " " + r.by + " " + r.kind).toLowerCase().includes(q))
    .filter((r) => (fromMs === null || r.at >= fromMs) && (toMs === null || r.at <= toMs))
    .sort((a, b) => b.at - a.at);

  const csv = historyCsv(rows);
  const safeSlug = position.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "position";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug}-history.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

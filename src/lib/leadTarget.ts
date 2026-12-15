/**
 * Where an enquiry's address leads (15 Dec, owner): the board it belongs to, with the small form for its step
 * open. Every button still returns to `/leads/<id>`, so this one rule replaces the old five-tab page.
 */
import type { OpsDatabase } from "@/data/types";
import { enquiryColumn } from "@/lib/clientsBoard";

export function leadTarget(db: OpsDatabase, leadId: string, sp: Record<string, string | undefined>): string {
  const lead = db.leads.find((l) => l.id === leadId);
  if (!lead) return "/leads";
  const esa = db.agreements.filter((a) => a.leadId === leadId).sort((a, b) => b.version - a.version)[0] ?? null;
  const intro = db.meetings.filter((m) => m.leadId === leadId && m.kind === "intro");
  const client = db.clients.find((c) => c.leadId === leadId);
  // `?step=` or the older `?view=`: the step a link asks for.
  const asked = sp.step ?? sp.view;

  const keep = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) if (value && key !== "step" && key !== "view" && key !== "panel") keep.set(key, value);
  const to = (path: string, panel: string | null) => {
    if (panel) {
      keep.set("panel", panel);
      keep.set("on", leadId);
    }
    const query = keep.toString();
    return query ? path + "?" + query : path;
  };

  const sent = !!esa && esa.state !== "draft";
  const agreement = () => {
    if (client) {
      keep.set("view", "agreement");
      return to("/clients/" + client.id, null);
    }
    return sent ? to("/clients/agreements", "lead-agreement") : to("/leads", "send-agreement");
  };

  if (sp.panel === "esa-view") return to("/leads", "esa-view");
  if (asked === "requirement") return to("/leads", "lead-requirement");
  if (asked === "opening") return to("/leads", "lead-opening");
  if (asked === "agreement") return agreement();
  if (lead.state.startsWith("closed") || lead.state === "declined_industry") return to("/leads", "lead-record");
  if (asked === "enquiry" || asked === "decline" || (lead.industryFlagged && !lead.industryConfirmedBy)) return to("/leads", "check-enquiry");
  // A booked call still has to be marked, even once the agreement has gone.
  if (asked === "intro" && intro.some((m) => m.state === "booked")) return to("/leads", "intro-call");
  if (sent) return agreement();
  // The call is done: the agreement form opens over the board, client record or not (15 Dec, owner).
  if (intro.some((m) => m.state === "held")) return to("/leads", "send-agreement");
  if (asked === "intro" || intro.length > 0) return to("/leads", "intro-call");
  if (client) return to("/clients/" + client.id, null);
  // Still in the New column: the checks come before the call.
  if (enquiryColumn(lead, intro, esa?.state ?? null) === "new") return to("/leads", "check-enquiry");
  return to("/leads", "intro-call");
}

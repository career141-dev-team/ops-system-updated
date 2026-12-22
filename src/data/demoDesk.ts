import { loadOpeningsSample } from "@/data/desk";
import { putBytes } from "@/data/fileStore";
import { keyFor, safeName, sha256 } from "@/lib/files";
import { repo } from "@/data/store";
import { colomboDate } from "@/lib/calendar";
import { demoDay, type DemoPlace } from "@/lib/demoDay";
import { dayBounds } from "@/lib/myWorkView";

/** Fills an empty demo store with the staged desk once; a store that already has it is left alone (deploy/demo). */
export async function loadDemoDesk(): Promise<void> {
  const members = repo.all().members;
  const owner = members.find((m) => m.role === "ops_owner") ?? members[0];
  if (!owner) return console.error("[demo] no people in the store, so the demo desk was not loaded");
  const done = await loadOpeningsSample(owner.id);
  console.log("[demo] " + (done.ok ? "demo desk loaded" : done.why));
  if (done.ok) {
    await giveSampleCvsFiles(owner.id);
    addSampleMailWithAttachments();
  }
  loadDemoDay();
  // The site stays up for days; each new Colombo day gets its own plans and tasks (checked hourly).
  setInterval(loadDemoDay, 3_600_000).unref?.();
}

/** Two more invented Ops people, so the Team plans cards show a real team (21 Dec). */
const EXTRA_PEOPLE = [
  { name: "Sample Ops owner 2", email: "owner2@example.test" },
  { name: "Sample Ops owner 3", email: "owner3@example.test" },
];

/** Today's plans and Lead-assigned work (src/lib/demoDay.ts), once per day: a day that already has a plan is left alone. */
export function loadDemoDay(now = Date.now()): void {
  if (repo.dayPlansByDate(colomboDate(now)).length) return;
  let db = repo.all();
  const lead = db.members.find((m) => m.role === "ops_lead" && m.active);
  if (!lead) return console.error("[demo] no Ops lead, so today's demo day was not loaded");
  for (const p of EXTRA_PEOPLE) {
    if (!db.members.some((m) => m.email === p.email)) repo.addMember({ ...p, role: "ops_owner", active: true, taUserId: null }, lead.id);
  }
  db = repo.all();
  const owners = db.members.filter((m) => m.role === "ops_owner" && m.active).map((m) => m.id);
  const places: DemoPlace[] = db.positions
    .filter((p) => p.clientId)
    .map((p) => ({ role: p.title, client: db.clients.find((c) => c.id === p.clientId)?.name ?? "the client", positionId: p.id, clientId: p.clientId }));
  const { tasks, plans } = demoDay(now, lead.id, owners, places);

  const idOf = new Map<string, string>();
  for (const { key, ...t } of tasks) idOf.set(key, repo.addManagedTask(t, t.createdBy ?? lead.id).id);
  for (const p of plans) {
    const items = p.keys.flatMap((k, i) => (idOf.has(k) ? [{ taskId: idOf.get(k)!, planned: true, order: i + 1, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" }] : []));
    const sent = p.state !== "draft";
    const eod = p.eod ? { submittedAt: now, completedIds: [], pendingIds: [], carriedForwardIds: items.map((i) => i.taskId), followUpsCompleted: 2, blockers: "", remarks: "Reference check moved to tomorrow." } : null;
    repo.upsertDayPlan(
      p.memberId,
      p.date,
      {
        state: p.state,
        items,
        submittedAt: sent ? now : null,
        reviewedBy: p.state === "approved" || p.state === "revision_required" ? lead.id : null,
        reviewedAt: p.state === "approved" || p.state === "revision_required" ? now : null,
        approvedAt: p.state === "approved" ? now : null,
        reviewComment: p.reviewComment,
        eod,
      },
      p.memberId,
      "dayPlan.demo",
      null,
    );
  }

  // Two interviews moved onto today, so "Today's interviews" is not empty.
  const { start } = dayBounds(now);
  db.interviews
    .filter((i) => (i.state === "booked" || i.state === "reconfirmed") && i.at !== null && i.at > now)
    .slice(0, 2)
    .forEach((i, n) => repo.patchInterview(i.id, { at: start + (n ? 16 : 14.5) * 3_600_000 }, lead.id, "interview.demo_today"));
  console.log(`[demo] demo day loaded: ${tasks.length} tasks, ${plans.length} plans`);
}

const SAMPLE_TAS = ["Sample TA Nadee", "Sample TA Ruvini", "Sample TA Kasun"];

/** A one-page PDF that says what it is, so the sample sets show a CV file with a name and size (21 Dec). */
function samplePdf(title: string): Uint8Array {
  const text = title.replace(/[()\\]/g, "");
  const body = `BT /F1 18 Tf 72 760 Td (${text}) Tj 0 -28 Td /F1 11 Tf (Invented sample CV for the Ops preview. Not a real person.) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const at: number[] = [];
  objs.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

/** Every sample set candidate without a CV file gets one, once, when the sample desk is first loaded. */
async function giveSampleCvsFiles(by: string): Promise<void> {
  const db = repo.all();
  for (const set of db.clientSets) {
    if (!set.candidates.some((c) => !c.fileId || !c.phone || !c.email || !c.notice)) continue;
    const position = db.positions.find((p) => p.openingTaId === set.openingTaId);
    // Different TAs on different sets, so "Shared by" shows who sent which CV (invented names).
    const ta = SAMPLE_TAS[set.setNumber % SAMPLE_TAS.length];
    const candidates = [];
    for (const [n, c0] of set.candidates.entries()) {
      // Invented contact details, so the Interview sheet's CONTACT and EMAIL columns are filled on the preview.
      const slug = c0.name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "");
      const c = {
        ...c0,
        taName: ta,
        phone: c0.phone || `+94 77 100 ${String(1000 + ((set.setNumber * 37 + n * 11) % 9000)).slice(-4)}`,
        email: c0.email || `${slug}@example.test`,
        notice: c0.notice || ["Immediate", "1 month", "2 months", "3 months"][n % 4],
        currentCompany: c0.currentCompany || "Sample Company",
        currentDesignation: c0.currentDesignation || set.role,
        currentRemuneration: c0.currentRemuneration || `LKR ${200 + n * 25},000`,
        expectedRemuneration: c0.expectedRemuneration || `LKR ${250 + n * 25},000`,
        notes: c0.notes || `› Total experience - ${5 + ((n * 3) % 9)} yr\n› Currently at ${c0.currentCompany || "Sample Company"}\n› Led a team of ${3 + (n % 6)}`,
      };
      if (c.fileId) {
        candidates.push(c);
        continue;
      }
      const name = safeName(`CV - ${c.name}.pdf`);
      const bytes = samplePdf(`${c.name} - ${set.role}`);
      const key = keyFor("cv", "clientSet", set.openingTaId, name);
      await putBytes(key, bytes, "application/pdf");
      const file = repo.addFile({ kind: "cv", key, name, size: bytes.byteLength, mime: "application/pdf", sha256: sha256(bytes), subjectType: "position", subjectId: position?.id ?? null, madeFrom: null, uploadedBy: by });
      candidates.push({ ...c, fileId: file.id, problem: null });
    }
    repo.patchClientSet(set.id, { candidates, sentByTa: ta }, by, "clientSet.demo_cvs");
  }
}

/**
 * One invented client email carrying CVs, so the Inbox shows its attachment links (21 Dec, Task 9). The preview has
 * no Microsoft connection, so opening one says the file comes from Outlook; on the live system it opens.
 */
function addSampleMailWithAttachments(): void {
  const db = repo.all();
  const base = db.inbound.find((m) => m.channel === "email" && m.direction !== "out" && m.clientId);
  if (!base) return;
  const { id: _id, readState: _r, ...rest } = base;
  repo.recordInbound({
    ...rest,
    providerId: "smp_mail_with_cvs",
    subject: "CVs for the next round",
    body: "Hello, please find the two CVs we discussed attached. Could you check their notice periods? Thank you.",
    attachments: ["CV - Sample Candidate A.pdf", "CV - Sample Candidate B.docx"],
    receivedAt: Date.now() - 2 * 3_600_000,
  });
}

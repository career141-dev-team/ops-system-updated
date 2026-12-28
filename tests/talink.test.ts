/**
 * Connecting a position to its TA opening by the id copied from TA's Pipeline ⋮ (17 Dec, owner), and
 * the Director's shortlist it then shows. Invented data on the JSON store, against the stand-in TA.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { OPS_OPENING } from "@/lib/setMembers";

async function freshDesk() {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-talink-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  process.env.OPS_DEV_SIGNIN = "on"; // the stand-in is only believed where people pick their name (src/lib/ta.ts)
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();
  const client = repo.addClient({ leadId: null, taClientId: "ta_c1", name: "SAMPLE CLIENT", nameKey: "sample client", stage: "active", billingName: "", billingEmail: "", billingAddress: "", groupName: "", notes: "", reason: null, ownerId: "m_owner" });
  const position = (title: string, clientTaId = "ta_c1") =>
    repo.addPosition({ requirementId: null, clientId: client.id, clientTaId, openingTaId: null, title, stage: "handed_over", primaryTaId: null, hundredPercentDay: null, taStatus: null, jdApprovedAt: null, linkedInUrl: null, linkedInPostedAt: null, depthStage: null, shortlistedTotal: null, pendingCount: null, depthCheckedAt: null, handedOverAt: Date.now(), closedAt: null, ownerId: "m_owner" });
  return { repo, desk, position };
}

// The stand-in TA answers any opening id with "Head of finance" for client ta_c1.
const TA_ID = "ta_j1_opening_x";

test("pasting the TA Opening ID: refused when wrong, connected when right, and Ops sets follow", async () => {
  const { desk, position } = await freshDesk();
  const p = position("Head of finance");

  assert.match((await desk.linkTaOpening(p.id, "  ", null)) ?? "", /Paste the TA Opening ID/);
  assert.match((await desk.linkTaOpening(p.id, "not an id!", null)) ?? "", /not a TA Opening ID/);

  const other = position("Someone else's role", "ta_c9");
  assert.match((await desk.linkTaOpening(other.id, TA_ID, null)) ?? "", /different client/);

  const set = await desk.startSetByHand(p, "m_owner", Date.now());
  assert.equal(set.openingTaId, OPS_OPENING + p.id);

  assert.equal(await desk.linkTaOpening(p.id, " " + TA_ID + " ", "m_owner"), null);
  const db = await desk.desk();
  const linked = desk.positionIn(db, p.id)!;
  assert.equal(linked.openingTaId, TA_ID, "trimmed and saved");
  assert.equal(linked.stage, "searching", "no longer waiting for TA");
  assert.deepEqual(db.clientSets.map((s) => s.openingTaId), [TA_ID], "a set made before moves onto TA's opening");

  assert.equal(await desk.linkTaOpening(p.id, TA_ID, null), null, "the same paste twice is fine");
  const third = position("Another role");
  assert.match((await desk.linkTaOpening(third.id, TA_ID, null)) ?? "", /already connected to "Head of finance"/);
  assert.equal(await desk.linkTaOpening(p.id, "ta_j2_opening_y", null), null, "a connected position may be pointed at another opening");
  assert.equal((await desk.positionIn(await desk.desk(), p.id))?.openingTaId, "ta_j2_opening_y");
  assert.deepEqual((await desk.desk()).clientSets.map((s) => s.openingTaId), ["ta_j2_opening_y"], "its sets follow");
});

test("a pasted ID withdraws the queued 'open this job' write, so TA never gets a second job", async () => {
  const { desk, position } = await freshDesk();
  const p = position("Head of finance");
  const other = position("Finance manager");
  const create = (id: string) => desk.queueTaWrite("/integrations/v1/openings", { clientId: "ta_c1", title: "x", opsPositionId: id }, { type: "position", id });
  await create(p.id);
  await create(other.id);
  await desk.queueTaWrite("/integrations/v1/openings/ta_j9/status", { status: "open", reason: "x" }, { type: "position", id: p.id });

  assert.equal(await desk.linkTaOpening(p.id, TA_ID, "m_owner"), null);
  const db = await desk.desk();
  const left = db.outbox.map((o) => [o.path, o.subjectId]);
  assert.deepEqual(
    left.filter(([path]) => path === "/integrations/v1/openings"),
    [["/integrations/v1/openings", other.id]],
    "only this position's create is withdrawn",
  );
  assert.ok(left.some(([path]) => String(path).endsWith("/status")), "its other writes stay");
  assert.ok(db.audit.some((a) => a.action === "outbox.withdrawn" && a.actorId === "m_owner"), "and the withdrawal is recorded");
});

test("TA's opening.created no longer guesses between two waiting positions for one client", async () => {
  const { desk, position } = await freshDesk();
  const a = position("Head of finance");
  const b = position("Finance manager");
  assert.equal(await desk.takeOpeningCreated({ openingId: "ta_j1", clientId: "ta_c1", title: "Finance manager" }), null);
  const db = await desk.desk();
  assert.equal(desk.positionIn(db, a.id)?.openingTaId, null);
  assert.equal(desk.positionIn(db, b.id)?.openingTaId, null);
  assert.ok(db.tasks.some((t) => t.title.startsWith("Paste the TA Opening ID")), "a person is asked to paste it");
});

test("the Director's shortlist fills the candidate rows with TA's details and a CV link", async () => {
  const { candidatesForPosition, noticeInWords, taShortlistFor } = await import("@/lib/positionCandidates");
  const { desk, position } = await freshDesk();
  const p = position("Head of finance");
  await desk.linkTaOpening(p.id, TA_ID, null);
  const linked = desk.positionIn(await desk.desk(), p.id)!;

  const read = await taShortlistFor(linked.openingTaId);
  assert.equal(read.problem, null);
  assert.deepEqual(read.people, [], "the stand-in invents nobody");
  // The stand-in no longer makes up a person (17 Dec), so the test brings its own.
  const list = [{ id: "ta_dev_p1", candidateId: "cand_p1", candidateName: "Test Person", candidateEmail: "p1@example.test", candidatePhone: null, candidateTitle: "Manager", candidateExperience: 5, currentSalary: 150000, expectedSalary: 200000, noticePeriodDays: 30, noticePeriodText: null, shortlistedAt: 1, hasCv: true, cvPath: null }];
  const rows = candidatesForPosition(await desk.desk(), linked, [], [], list);
  const row = rows.find((r) => r.applicationTaId === list[0].id)!;
  assert.equal(row.statusLabel, "Director shortlisted");
  assert.equal(row.level, "internal");
  assert.match(row.contactSummary, /@example\.test/);
  assert.equal(row.noticeWeeks, "30 days");
  assert.equal(row.cvHref, "/api/positions/" + encodeURIComponent(p.id) + "/ta-cv/" + encodeURIComponent(list[0].id));

  // A person whose notice was only said in words ("1 month", no day count) still shows it.
  const wordsOnly = candidatesForPosition(await desk.desk(), linked, [], [], [{ ...list[0], noticePeriodDays: null, noticePeriodText: "1 month" }]);
  assert.equal(wordsOnly.find((r) => r.applicationTaId === list[0].id)!.noticeWeeks, "1 month");
  assert.deepEqual(await taShortlistFor(null), { people: [], problem: null }, "nothing for a position not connected");
  assert.deepEqual([noticeInWords(null), noticeInWords(0), noticeInWords(14), noticeInWords(7), noticeInWords(10)], ["", "Immediate", "2 weeks", "1 week", "10 days"]);
});

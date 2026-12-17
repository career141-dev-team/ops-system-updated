/**
 * Getting a connected position's sets, people and CVs from the TA System (17 Dec, owner).
 * Invented data: the pure plan first, then the whole pull on the JSON store against the stand-in TA.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { candidateFromShortlist, fillBlanks, planPull, roundAlreadySent, type PullSet } from "@/lib/taPull";
import type { TaClientSet, TaShortlistPerson } from "@/lib/ta";

const person = (id: string, over: Partial<TaShortlistPerson> = {}): TaShortlistPerson => ({
  id, candidateId: "c_" + id, candidateName: "Person " + id, candidateEmail: id + "@example.test", candidatePhone: "0770000000",
  candidateTitle: "Manager", candidateExperience: 12, currentSalary: 300000, expectedSalary: 400000, noticePeriodDays: 30,
  shortlistedAt: 1, hasCv: true, cvPath: null, ...over,
});
const round = (id: string, n: number, apps: string[], sentAt: number | null = null): TaClientSet => ({
  id, setNumber: n, openingId: "o1", applicationIds: apps, applications: apps.map((a) => ({ id: a, name: "Person " + a, preparedCv: true })),
  dispatch: "ready", status: "ready", sentAt, receivedAt: null,
});
const heldSet = (id: string, taRoundId: string, n: number, apps: string[]): PullSet => ({
  id, taRoundId, setNumber: n, state: "ready", candidates: apps.map((a) => ({ applicationTaId: a, name: "Person " + a, fileId: null, problem: null })),
});

test("a round we lack is new; one we hold only gains the people we lack; shortlisted people in no round are loose", () => {
  const plan = planPull({
    sets: [heldSet("s1", "r1", 1, ["a1"])],
    rounds: [round("r1", 1, ["a1", "a2"]), round("r2", 2, ["a3"])],
    shortlist: [person("a1"), person("a3"), person("a9")],
  });
  assert.deepEqual(plan.newRounds.map((r) => r.id), ["r2"]);
  assert.deepEqual(plan.additions.map((a) => [a.setId, a.people.map((p) => p.applicationTaId)]), [["s1", ["a2"]]]);
  assert.deepEqual(plan.loose.map((p) => p.id), ["a9"]);
});

test("pressing again with everything held plans nothing", () => {
  const plan = planPull({
    sets: [heldSet("s1", "r1", 1, ["a1", "a2"]), heldSet("s9", "ops:x:2", 2, ["a9"])],
    rounds: [round("r1", 1, ["a1", "a2"])],
    shortlist: [person("a1"), person("a9")],
  });
  assert.deepEqual([plan.newRounds.length, plan.additions.length, plan.loose.length], [0, 0, 0]);
});

test("a round TA already sent is history", () => {
  assert.equal(roundAlreadySent(round("r", 1, [], 1700000000000)), true);
  assert.equal(roundAlreadySent(round("r", 1, [])), false);
});

test("TA's details fill blanks and never overwrite what a person typed", () => {
  const row = { ...candidateFromShortlist(person("a1")), email: "", expectedRemuneration: "typed by us" };
  const from = { email: "a1@example.test", expectedRemuneration: "400,000" };
  const next = fillBlanks(row, from);
  assert.equal(next.email, "a1@example.test");
  assert.equal(next.expectedRemuneration, "typed by us");
  assert.equal(fillBlanks(next, from), next, "nothing to fill returns the same row");
});

test("a person with no CV in TA says so", () => {
  assert.match(candidateFromShortlist(person("a1", { hasCv: false })).problem ?? "", /no CV/);
  assert.equal(candidateFromShortlist(person("a1")).problem, null);
});

async function freshDesk(devSignin: string) {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-tapull-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  process.env.OPS_DEV_SIGNIN = devSignin;
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();
  const client = repo.addClient({ leadId: null, taClientId: "ta_c1", name: "SAMPLE CLIENT", nameKey: "sample client", stage: "active", billingName: "", billingEmail: "", billingAddress: "", groupName: "", notes: "", reason: null, ownerId: "m_owner" });
  const p = repo.addPosition({ requirementId: null, clientId: client.id, clientTaId: "ta_c1", openingTaId: null, title: "Head of finance", stage: "handed_over", primaryTaId: null, hundredPercentDay: null, taStatus: null, jdApprovedAt: null, linkedInUrl: null, linkedInPostedAt: null, depthStage: null, shortlistedTotal: null, pendingCount: null, depthCheckedAt: null, handedOverAt: Date.now(), closedAt: null, ownerId: "m_owner" });
  return { desk, p };
}

test("the pull brings TA's round, its people and their CVs into the database, once", async () => {
  const { desk, p } = await freshDesk("on");
  assert.equal(await desk.linkTaOpening(p.id, "ta_j1_opening_x", null), null);

  const r = await desk.pullTaShortlist(p.id, "m_owner");
  assert.equal(r.ok, true, r.why ?? "");
  const sets = (await desk.desk()).clientSets.filter((s) => s.openingTaId === "ta_j1_opening_x");
  assert.equal(sets.length, 1, "TA's round 1 is the only set");
  const set = sets.find((s) => s.setNumber === 1)!;
  assert.equal(set.candidates.length, 6, "all six of TA's round 1");
  assert.equal(set.candidates.filter((c) => c.fileId).length, 5, "five CVs kept as our own files");
  assert.equal(set.candidates.find((c) => c.applicationTaId === "ta_a6")?.fileId, null);
  assert.equal(r.cvsKept, 5);
  assert.equal((await desk.desk()).files.filter((f) => f.subjectId === set.id).length, 5);

  const again = await desk.pullTaShortlist(p.id, "m_owner");
  assert.equal(again.ok, true);
  assert.equal(again.setsAdded + again.peopleAdded + again.cvsKept, 0, "a second press adds nothing");
  assert.equal((await desk.desk()).clientSets.filter((s) => s.openingTaId === "ta_j1_opening_x").length, sets.length);
});

test("not connected, or reading a stand-in on a real site: refused, nothing saved", async () => {
  const a = await freshDesk("on");
  assert.match((await a.desk.pullTaShortlist(a.p.id, "m_owner")).why ?? "", /Connect this position/);
  const b = await freshDesk("");
  assert.equal(await b.desk.linkTaOpening(b.p.id, "ta_j1_opening_x", null), null);
  const r = await b.desk.pullTaShortlist(b.p.id, "m_owner");
  assert.equal(r.ok, false);
  assert.match(r.why ?? "", /stand-in TA System/);
  assert.equal((await b.desk.desk()).clientSets.length, 0);
  const { taShortlistFor } = await import("@/lib/positionCandidates");
  assert.deepEqual((await taShortlistFor("ta_j1_opening_x")).people, []);
});

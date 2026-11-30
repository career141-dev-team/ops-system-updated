import assert from "node:assert/strict";
import test from "node:test";

import { setRows } from "@/lib/setTracking";
import { candidateNationality, canChangeSet, nameFromCvFile, nationalityWords, planCvUpload, placeTaRound, roundForTa, unknownToTa } from "@/lib/setMembers";

const set = (taRoundId: string, setNumber: number, state = "ready") => ({ taRoundId, setNumber, state });

test("a round from TA is never lost to a set Ops made, and arriving twice changes nothing", () => {
  // No Ops set: the number is the set, as before.
  assert.equal(placeTaRound([set("r1", 1)], "r1b", 1).kind, "known");
  assert.deepEqual(placeTaRound([set("r1", 1)], "r2", 2), { kind: "new", setNumber: 2 });
  // An unsent Ops set of that number takes TA's people.
  assert.equal(placeTaRound([set("r1", 1, "sent"), set("ops:p:2", 2)], "r2", 2).kind, "fill");
  // A sent one is history: TA's round takes the next number, and later rounds keep moving up.
  const sent = [set("r1", 1, "sent"), set("ops:p:2", 2, "sent")];
  assert.deepEqual(placeTaRound(sent, "r2", 2), { kind: "new", setNumber: 3 });
  const after = [...sent, set("r2", 3)];
  assert.equal(placeTaRound(after, "r2", 2).kind, "known");
  assert.deepEqual(placeTaRound(after, "r3", 3), { kind: "new", setNumber: 4 });
});

test("TA is not told about people or rounds it did not make", () => {
  assert.ok(unknownToTa("/integrations/v1/interviews", { applicationId: "manual:m1" }));
  assert.ok(unknownToTa("/integrations/v1/applications/manual:m1/client-decision", {}));
  assert.ok(unknownToTa("/integrations/v1/client-sets/ops:p1:2/sent", {}));
  assert.ok(!unknownToTa("/integrations/v1/applications/ta_a1/client-decision", { roundId: "r1" }));
  assert.ok(canChangeSet("reviewing") && !canChangeSet("sent") && !canChangeSet("withdrawn"));
});

test("nationality is only what was typed or confirmed", () => {
  assert.equal(nationalityWords(""), "Not recorded");
  assert.equal(nationalityWords("sri lankan"), "Sri Lankan");
  assert.equal(nationalityWords("Indian"), "Foreign · Indian");
  const db = {
    placements: [{ positionId: "p", applicationTaId: "a", state: "placed", nationality: "Nepali" }],
    clientSets: [{ openingTaId: "o", candidates: [{ applicationTaId: "a", nationality: "Indian" }, { applicationTaId: "b", nationality: "Sri Lankan" }] }],
  } as never;
  const position = { id: "p", openingTaId: "o" };
  assert.deepEqual(candidateNationality(db, position, "a"), { nationality: "Nepali", confirmed: true });
  assert.deepEqual(candidateNationality(db, position, "b"), { nationality: "Sri Lankan", confirmed: false });
  assert.deepEqual(candidateNationality(db, position, "c"), { nationality: "", confirmed: false });
});

test("a set's rows take in a set not sent yet, with nationality; 'all' leaves out a pulled-back set", () => {
  assert.equal(roundForTa({ taRoundId: "ops:p:2" }), null);
  assert.equal(roundForTa({ taRoundId: "r1" }), "r1");
  const one = (id: string, setNumber: number, state: string, who: string, nationality?: string) => ({ id, setNumber, state, openingTaId: "o", candidates: [{ applicationTaId: who, name: who, nationality }] });
  const db = { placements: [], interviews: [], clientSets: [one("s1", 1, "sent", "a", "Indian"), one("s2", 2, "ready", "b"), one("s3", 3, "withdrawn", "c")] } as never;
  const position = { id: "p", openingTaId: "o" } as never;
  assert.deepEqual(setRows(db, position, [], 2).map((r) => [r.name, r.setNumber, r.nationality, r.feedback]), [["b", 2, "Not recorded", "—"]]);
  assert.deepEqual(setRows(db, position, [], "all").map((r) => [r.name, r.nationality]), [["a", "Foreign · Indian"], ["b", "Not recorded"]]);
});

test("many CVs: named from the file, and none added twice or dropped unsaid", () => {
  assert.equal(nameFromCvFile("nimal_perera-CV (2).pdf"), "Nimal Perera");
  assert.equal(nameFromCvFile("Resume - Asha de Silva 2026.docx"), "Asha de Silva");
  assert.equal(nameFromCvFile("CV.pdf"), "CV");
  const file = (name: string, hash: string, problem: string | null = null) => ({ name, hash, problem });
  const plan = planCvUpload(
    [file("Kamal Silva.pdf", "h1"), file("kamal_silva_cv.docx", "h2"), file("Other.pdf", "h1"), file("old.pdf", "h9"), file("Sunil Fernando.pdf", "h3"), file("bad.exe", "h4", "Not a PDF or Word file.")],
    { names: ["Sunil Fernando"], hashes: ["h9"] },
  );
  assert.deepEqual(plan.add.map((f) => f.person), ["Kamal Silva"]);
  assert.equal(plan.skipped.length, 5);
});

import { strict as assert } from "node:assert";
import { guaranteeColumn, handTwin, isHandPlacement, liveOnOffer, offerColumn, offerStage, readNewOffer } from "@/lib/offerBoard";

const day = 86_400_000;
const p = { id: "p", candidateName: "A B", state: "placed", joinDate: 5 * day, joinedAt: null, monthlySalary: 100, offerLetterFileRef: "f" };
assert.equal(offerColumn({ ...p, joinDate: null }, true), "offer");
assert.equal(offerColumn(p, false), "missing");
assert.equal(offerColumn({ ...p, monthlySalary: null }, true), "missing");
assert.equal(offerColumn(p, true), "joining");
assert.equal(offerColumn({ ...p, state: "joined" }, true), "joined");
assert.equal(offerColumn({ ...p, state: "no_show" }, true), "didNotJoin");
assert.equal(offerColumn({ ...p, state: "cancelled" }, true), null);
assert.equal(offerStage({ ...p, joinDate: null, offerLetterFileRef: null }, true), 1);
assert.equal(offerStage({ ...p, joinDate: null }, true), 2);
assert.equal(offerStage(p, false), 3);
assert.equal(offerStage({ ...p, offerLetterFileRef: null }, false), 1, "no signed letter, not accepted");
assert.equal(offerStage(p, true), 4);
assert.equal(offerStage({ ...p, state: "joined" }, true), 5);
assert.equal(offerStage({ ...p, state: "no_show" }, true), 0);
const g = { id: "g", state: "running", startsAt: 0, endsAt: 90 * day };
assert.equal(guaranteeColumn(g, 10 * day), "in");
assert.equal(guaranteeColumn(g, 80 * day), "call");
assert.equal(guaranteeColumn({ ...g, state: "replacing" }, day), "leaver");
assert.equal(guaranteeColumn({ ...g, state: "ended_clean" }, day), "ended");
console.log("ok");

// 18 Dec: "Add to Offer and Joining" by hand.
assert.deepEqual(readNewOffer({ name: " Ann Perera ", salary: "300,000", joinDate: "2027-01-20" }), { offer: { name: "Ann Perera", salary: 300000, joinDate: "2027-01-20" } });
assert.deepEqual(readNewOffer({ name: "Ann Perera", salary: "", joinDate: "" }), { offer: { name: "Ann Perera", salary: null, joinDate: null } });
assert.ok("problem" in readNewOffer({ name: "A", salary: "", joinDate: "" }));
assert.ok("problem" in readNewOffer({ name: "Ann Perera", salary: "lots", joinDate: "" }));
assert.ok("problem" in readNewOffer({ name: "Ann Perera", salary: "", joinDate: "20/01/2027" }));
assert.equal(isHandPlacement("hand:abc"), true);
assert.equal(isHandPlacement("ta_p1"), false);

// 21 Dec: one person, one placement - a hand entry and TA's later placement are the same person.
const rows = [
  { placementTaId: "hand:x1", positionId: "pos1", candidateName: "Ann  Perera", state: "placed" },
  { placementTaId: "ta_p9", positionId: "pos1", candidateName: "Ben Silva", state: "no_show" },
];
assert.equal(handTwin(rows, "pos1", "ann perera")?.placementTaId, "hand:x1");
assert.equal(handTwin(rows, "pos2", "Ann Perera"), null, "another position is another placement");
assert.equal(handTwin(rows, null, "Ann Perera"), null);
assert.equal(handTwin(rows, "pos1", "Ben Silva"), null, "only hand placements are taken over");
assert.equal(liveOnOffer(rows, "pos1", " ANN PERERA ")?.placementTaId, "hand:x1");
assert.equal(liveOnOffer(rows, "pos1", "Ben Silva"), null, "a no-show may be added again");
console.log("ok hand twin");

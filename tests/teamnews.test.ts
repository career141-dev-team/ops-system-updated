import assert from "node:assert/strict";
import test from "node:test";

import { seed } from "../src/data/seed";
import { filterNews, followFrom, teamNewsView } from "../src/lib/inboxChannels";
import { canDeleteTeamNote, isRepeatTeamNote } from "../src/lib/panelActions";

test("teamNewsView merges real team notes and milestone audit rows newest first", () => {
  const now = Date.now();
  const db = seed(now);
  db.teamNotes = [
    { id: "tn_1", authorId: "m_owner", body: "Serendib Foods confirmed Round 2.", createdAt: now - 1000 },
  ];
  db.audit = [
    { id: "au_1", at: now - 5000, actorId: "m_lead", action: "esa.signed", subjectType: "esa", subjectId: "esa_1", before: "sent", after: "signed", reason: "Signed by MD" },
    { id: "au_2", at: now - 2000, actorId: "m_lead", action: "setting.changed", subjectType: "setting", subjectId: "k", before: "1", after: "2", reason: "Not a milestone" },
  ];

  const feed = teamNewsView(db);
  assert.equal(feed.length, 2);
  assert.equal(feed[0]!.id, "tn_1");
  assert.equal(feed[0]!.kind, "Note");
  assert.equal(feed[1]!.id, "au_1");
  assert.equal(feed[1]!.kind, "Signed");
});

test("isRepeatTeamNote catches the same author and text inside ten minutes only", () => {
  const now = 1_000_000_000;
  const notes = [{ authorId: "a", body: "Hello team", createdAt: now - 300_000 }];
  assert.equal(isRepeatTeamNote(notes, "a", " Hello team ", now), true);
  assert.equal(isRepeatTeamNote(notes, "b", "Hello team", now), false);
  assert.equal(isRepeatTeamNote(notes, "a", "Different", now), false);
  assert.equal(isRepeatTeamNote(notes, "a", "Hello team", now + 600_000), false);
});

test("canDeleteTeamNote lets only the author delete", () => {
  assert.equal(canDeleteTeamNote({ authorId: "a" }, "a"), true);
  assert.equal(canDeleteTeamNote({ authorId: "a" }, "b"), false);
  assert.equal(canDeleteTeamNote(undefined, "a"), false);
});

test("Follow filters: my clients keeps notes and my events, placements keeps offers and joining", () => {
  const items = [
    { id: "n", kind: "Note", tone: "info" as const, by: "A", at: 3, text: "note", about: null, href: null, authorId: "other" },
    { id: "m", kind: "Signed", tone: "good" as const, by: "A", at: 2, text: "mine", about: null, href: null, ownerIds: ["me"] },
    { id: "o", kind: "Joined", tone: "good" as const, by: "A", at: 1, text: "theirs", about: null, href: null, ownerIds: ["other"] },
  ];
  assert.deepEqual(filterNews(items, "mine", "me").map((i) => i.id), ["n", "m"]);
  assert.deepEqual(filterNews(items, "placements", "me").map((i) => i.id), ["o"]);
  assert.equal(filterNews(items, "all", "me").length, 3);
  assert.equal(followFrom("nonsense"), "mine");
});

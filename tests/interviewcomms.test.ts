import assert from "node:assert/strict";
import test from "node:test";

import {
  buildClientGroupScheduleText,
  buildFeedbackGroupShortlistText,
  buildInterviewGroupPostText,
  confirmedOnly,
} from "@/lib/interviewComms";

test("only an interview whose invite went is in a confirmed schedule", () => {
  const all = ["slots", "agreed", "booked", "reconfirmed", "attended", "no_show", "cancelled", "withdrew"].map((state) => ({ state }));
  assert.deepEqual(confirmedOnly(all).map((i) => i.state), ["booked", "reconfirmed", "attended"]);
  const none = { clientName: "Northwind", positionTitle: "Head of Finance", taName: null, rows: [] };
  assert.match(buildClientGroupScheduleText(none), /No confirmed interviews yet/);
  assert.match(buildInterviewGroupPostText(none), /No confirmed interviews yet/);
});

test("interviewComms builds ready-to-paste texts for all three WhatsApp groups", () => {
  const at = Date.parse("2026-12-18T05:00:00Z"); // 10:30 LKT
  const rows = [{ candidateName: "Kasun Fernando", round: 1, at, format: "online", whereOrLink: "https://teams.test/1" }];

  const clientText = buildClientGroupScheduleText({ clientName: "Northwind", positionTitle: "Head of Finance", rows });
  assert.ok(clientText.includes("*NORTHWIND — Head of Finance*"));
  assert.ok(clientText.includes("Kasun Fernando"));
  assert.ok(clientText.includes("https://teams.test/1"));

  const ivText = buildInterviewGroupPostText({ clientName: "Northwind", positionTitle: "Head of Finance", taName: "Nadeesha", rows });
  assert.ok(ivText.includes("@Nadeesha"));
  assert.ok(ivText.includes("Above is the confirmed schedule."));

  const fbText = buildFeedbackGroupShortlistText({
    clientName: "Northwind",
    positionTitle: "Head of Finance",
    round: 2,
    candidateNames: ["Kasun Fernando", "Ruwan Silva"],
  });
  assert.ok(fbText.includes("2nd Interview"));
  assert.ok(fbText.includes("Ruwan Silva"));
});

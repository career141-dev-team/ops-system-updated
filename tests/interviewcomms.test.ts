import assert from "node:assert/strict";
import test from "node:test";

import {
  buildClientGroupScheduleText,
  buildFeedbackGroupShortlistText,
  buildInterviewGroupPostText,
} from "@/lib/interviewComms";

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

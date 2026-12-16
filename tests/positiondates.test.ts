import assert from "node:assert/strict";
import test from "node:test";

import { positionDates } from "@/lib/positionDates";

const DAY = 86_400_000;
const base = { handedOverAt: 10 * DAY, createdAt: 11 * DAY, stage: "handed_over" };

test("a carried-over row never shows the import's times as real dates", () => {
  assert.deepEqual(positionDates({ ...base, sourceRef: "mongo:JO-1" }, [], false, 50 * DAY), { created: null, placed: null, days: null });
  assert.equal(positionDates({ ...base, sourceRef: "mongo:JO-1", receivedAt: 20 * DAY }, [], false, 50 * DAY).days, 30);
});

test("days open stop on the day it was placed or lost", () => {
  const picked = positionDates({ ...base, boardStage: "placed", boardStageAt: 40 * DAY }, [], true, 90 * DAY);
  assert.deepEqual(picked, { created: 10 * DAY, placed: 40 * DAY, days: 30 });
  assert.equal(positionDates({ ...base, boardStage: "lost", boardStageAt: 15 * DAY }, [], false, 90 * DAY).days, 5);
});

test("a closed role with no known end date has no day count", () => {
  assert.equal(positionDates({ ...base, sourceRef: "mongo:JO-2", stage: "closed", receivedAt: 20 * DAY }, [], false, 90 * DAY).days, null);
});

test("with no picked date, the day the offer was taken is the placed date", () => {
  const pl = [{ state: "joined", createdAt: 31 * DAY }];
  assert.equal(positionDates(base, pl, true, 90 * DAY).placed, 31 * DAY);
  assert.equal(positionDates(base, pl, false, 90 * DAY).placed, null);
});

import assert from "node:assert/strict";
import test from "node:test";

import {
  countOfferBuckets,
  deriveOfferStatus,
  filterHiringOffers,
  formatOfferDate,
  formatPackageLkr,
  hiringOfferRows,
  resolveOfferBucket,
} from "@/lib/hiringOffers";
import { hiringSample } from "@/lib/hiringSample";

// Monday 28 Dec 2026, 09:00 Colombo (03:30 UTC)
const now = Date.UTC(2026, 11, 28, 3, 30);

test("resolveOfferBucket defaults to offers and accepts hires/declined", () => {
  assert.equal(resolveOfferBucket(undefined), "offers");
  assert.equal(resolveOfferBucket("offers"), "offers");
  assert.equal(resolveOfferBucket("hires"), "hires");
  assert.equal(resolveOfferBucket("declined"), "declined");
  assert.equal(resolveOfferBucket("other"), "offers");
});

test("deriveOfferStatus classifies offers, negotiation, hired, declined, and excludes interview withdrawals", () => {
  assert.deepEqual(
    deriveOfferStatus({ id: "1", name: "A", source: "X", phone: null, stage: "offered", since: now, detail: "Offer sent" }),
    { status: "offer_sent", bucket: "offers" },
  );
  assert.deepEqual(
    deriveOfferStatus({ id: "2", name: "B", source: "X", phone: null, stage: "offered", since: now, detail: "Negotiation" }),
    { status: "negotiation", bucket: "offers" },
  );
  assert.deepEqual(
    deriveOfferStatus({ id: "3", name: "C", source: "X", phone: null, stage: "hired", since: now, detail: "Accepted" }),
    { status: "hired", bucket: "hires" },
  );
  assert.deepEqual(
    deriveOfferStatus({ id: "4", name: "D", source: "X", phone: null, stage: "declined", since: now, detail: "Declined offer" }),
    { status: "declined", bucket: "declined" },
  );
  assert.equal(
    deriveOfferStatus({
      id: "5",
      name: "E",
      source: "X",
      phone: null,
      stage: "declined",
      since: now,
      detail: "Withdrawn",
      rejectedAtStage: "interview",
      interviewStatus: "withdrawn",
    }),
    null,
  );
});

test("hiringOfferRows, countOfferBuckets, and filterHiringOffers work on sample data", () => {
  const view = hiringSample(now);
  const rows = hiringOfferRows(view);
  const counts = countOfferBuckets(rows);
  assert.ok(counts.offers >= 2);
  assert.ok(counts.hires >= 1);
  assert.ok(counts.declined >= 1);
  assert.equal(filterHiringOffers(rows, "offers").length, counts.offers);
  assert.equal(filterHiringOffers(rows, "hires").length, counts.hires);
  assert.equal(filterHiringOffers(rows, "declined").length, counts.declined);
  // Interview withdrawal should not appear in declined offers
  assert.ok(!rows.some((r) => r.name === "Nadeesha Fernando"));
});

test("formatOfferDate and formatPackageLkr format values cleanly", () => {
  // 20 Dec 2026, 10:00 AM Colombo
  assert.equal(formatOfferDate(Date.UTC(2026, 11, 20, 4, 30)), "20 Dec 2026");
  assert.equal(formatOfferDate(null), "—");
  assert.equal(formatPackageLkr("LKR 180,000 a month"), "180,000");
  assert.equal(formatPackageLkr("150,000"), "150,000");
  assert.equal(formatPackageLkr(""), "—");
});

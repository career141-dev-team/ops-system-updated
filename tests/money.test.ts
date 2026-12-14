/**
 * From the placement to the money (15, Phase 6).
 *
 * This is the file that decides what a client is asked to pay, so the sums
 * are checked rather than trusted: the fee off the agreement's own rule, the
 * late charge compounded as the document words it, and nothing at all on an
 * invoice disputed in good faith.
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  DUE_DAYS,
  LATE_PCT_PER_MONTH,
  NO_SHOW_CHOICES,
  PLACEMENT_MEANINGS,
  WRITE_OFF_DAYS,
  balanceOf,
  dueOn,
  feeAmount,
  feeInWords,
  invoiceInWords,
  invoiceLines,
  invoiceNumber,
  joinClocks,
  lateCharge,
  missingPlacementFields,
  money,
  monthsLate,
  nineAmOn,
  paidSoFar,
  paymentDate,
  placementInWords,
  problemWithDojChange,
  problemWithNoShow,
  problemWithSalarySplit,
  problemWithNoShowChoice,
  problemWithPayment,
  problemWithWriteOff,
} from "@/lib/money";

const DAY = 86_400_000;
// Monday 9 November 2026, 10:00 Colombo.
const MONDAY = Date.UTC(2026, 10, 9, 4, 30);

test("a placement with no package cannot be invoiced, and says what is missing", () => {
  assert.deepEqual(
    missingPlacementFields({ monthlySalary: 450_000, offerLetterFileRef: "ta_f1", joinDate: MONDAY }),
    [],
  );
  const missing = missingPlacementFields({ monthlySalary: null, offerLetterFileRef: null, joinDate: null });
  assert.deepEqual(missing, ["the agreed package", "the signed offer letter", "the joining day"]);
  // A zero package is as useless as none: an invoice for nothing is worse.
  assert.deepEqual(
    missingPlacementFields({ monthlySalary: 0, offerLetterFileRef: "ta_f1", joinDate: MONDAY }),
    ["the agreed package"],
  );
});

test("the joining clocks are fourteen days out, the day before, and the morning itself", () => {
  const clocks = joinClocks(MONDAY, MONDAY - 30 * DAY);
  assert.deepEqual(
    clocks.map((c) => c.kind),
    ["doj.remind.fortnight", "doj.remind.day", "doj.join"],
  );
  // Nine in the morning Colombo is 03:30 UTC.
  assert.equal(clocks[2].dueAt, Date.UTC(2026, 10, 9, 3, 30));
  assert.equal(clocks[0].dueAt, Date.UTC(2026, 9, 26, 3, 30));
  assert.equal(nineAmOn(MONDAY, -1), Date.UTC(2026, 10, 8, 3, 30));

  // A placement taken three days before the joining day gets the two clocks
  // that are still ahead, not a reminder that fires at once.
  const late = joinClocks(MONDAY, MONDAY - 3 * DAY);
  assert.deepEqual(
    late.map((c) => c.kind),
    ["doj.remind.day", "doj.join"],
  );
  assert.deepEqual(joinClocks(MONDAY, MONDAY + DAY), []);
});

test("moving a joining day needs a reason, because a day that slips twice matters", () => {
  assert.equal(problemWithDojChange(MONDAY, "The client's own start date moved.", MONDAY - 10 * DAY), null);
  assert.match(problemWithDojChange(NaN, "whatever") ?? "", /new joining day/i);
  assert.match(problemWithDojChange(MONDAY, "x", MONDAY - DAY) ?? "", /Write why/i);
  assert.match(problemWithDojChange(MONDAY - 30 * DAY, "late", MONDAY) ?? "", /long gone/i);
});

test("the fee is the agreement's rule times the package", () => {
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "gross" }, 450_000), 450_000);
  assert.equal(feeAmount({ feeMonths: 2, feeBasis: "gross" }, 450_000), 900_000);
  // A rule with no months is one month, never nothing.
  assert.equal(feeAmount({ feeMonths: 0, feeBasis: "gross" }, 450_000), 450_000);
  assert.match(feeInWords({ feeMonths: 1, feeBasis: "gross" }), /one month of gross salary/);
  assert.match(feeInWords({ feeMonths: 2, feeBasis: "basic" }), /2 months of basic salary/);
});

test("the invoice number is the series, the year, and a number that only goes up", () => {
  assert.equal(invoiceNumber("C141", 0, MONDAY), "C141-2026-0001");
  assert.equal(invoiceNumber("C141", 41, MONDAY), "C141-2026-0042");
  assert.equal(invoiceNumber("", 0, MONDAY), "C141-2026-0001", "a series is never empty");
});

test("due thirty days from the first working day, not from the invoice", () => {
  const joined = MONDAY;
  assert.equal(dueOn(joined), joined + 30 * DAY);
  assert.equal(dueOn(joined, 45), joined + 45 * DAY);
  assert.equal(DUE_DAYS, 30);
  assert.equal(monthsLate(joined, joined), 0);
  assert.equal(monthsLate(joined, joined + 29 * DAY), 0, "part of a month does not count");
  assert.equal(monthsLate(joined, joined + 31 * DAY), 1);
  assert.equal(monthsLate(joined, joined + 65 * DAY), 2);
});

test("pending is 5% a month compounded, and nothing at all when disputed", () => {
  assert.equal(LATE_PCT_PER_MONTH, 5);
  // Compounded: the second month's 5% is on the first month's total.
  assert.equal(lateCharge(100_000, 1), 5000);
  assert.equal(lateCharge(100_000, 2), 10_250);
  assert.equal(lateCharge(100_000, 3), 15_762.5);
  // The number is a setting.
  assert.equal(lateCharge(100_000, 2, 1), 2010);
  // Simple, if the owner ever switches it back.
  assert.equal(lateCharge(100_000, 2, 1, false), 2000);
  // The agreement's own exception.
  assert.equal(lateCharge(100_000, 6, 1, true, true), 0, "disputed in good faith");
  assert.equal(lateCharge(100_000, 0), 0);
  assert.equal(lateCharge(0, 5), 0);
});

test("what is owed is the fee plus the charge less what came in", () => {
  const invoice = { amount: 450_000, lateCharge: 4500, payments: [{ amount: 200_000 }] };
  assert.equal(paidSoFar(invoice), 200_000);
  assert.equal(balanceOf(invoice), 254_500);
  assert.equal(balanceOf({ amount: 100, lateCharge: 0, payments: [{ amount: 100 }] }), 0);
});

test("a payment has to be real money against something still owed", () => {
  assert.equal(problemWithPayment(100_000, 450_000), null);
  assert.match(problemWithPayment(0, 450_000) ?? "", /How much/i);
  assert.match(problemWithPayment(-5, 450_000) ?? "", /How much/i);
  assert.match(problemWithPayment(100, 0) ?? "", /Nothing is owed/i);
  // A digit too many is the usual mistake, and an overpaid invoice is worse
  // than one waiting for a correction.
  assert.match(problemWithPayment(4_500_000, 450_000) ?? "", /more than/i);
  // Paying the balance exactly is fine, and so is a rounding penny.
  assert.equal(problemWithPayment(450_000, 450_000), null);
  assert.equal(problemWithPayment(450_000.4, 450_000), null);
});

test("a fee is not written off before ninety days, unless a director says so", () => {
  const due = MONDAY;
  assert.match(problemWithWriteOff(due, "", MONDAY + 200 * DAY) ?? "", /Write why/i);
  assert.match(problemWithWriteOff(due, "They have gone under.", MONDAY + 10 * DAY) ?? "", /not written off before 90/);
  assert.equal(problemWithWriteOff(due, "They have gone under.", MONDAY + 95 * DAY), null);
  assert.equal(WRITE_OFF_DAYS, 90);
});

test("a no-show needs what happened, and the client's choice", () => {
  assert.match(problemWithNoShow("") ?? "", /what happened/i);
  assert.equal(problemWithNoShow("Took another offer the week before."), null);
  assert.equal(problemWithNoShowChoice("replace"), null);
  assert.equal(problemWithNoShowChoice("stop"), null);
  assert.match(problemWithNoShowChoice("maybe") ?? "", /replacement, or to stop/i);
  assert.deepEqual(Object.keys(NO_SHOW_CHOICES).sort(), ["replace", "stop"]);
});

test("the invoice reads as an invoice, with only the lines that are true", () => {
  const lines = invoiceLines({
    number: "C141-2026-0001",
    candidateName: "SAMPLE CANDIDATE FOUR",
    positionTitle: "Head of finance",
    clientName: "SAMPLE CLIENT (PVT) LTD",
    feeWords: "one month of gross salary",
    monthlySalary: 450_000,
    amount: 450_000,
    lateCharge: 0,
    payments: [],
    joinedAt: MONDAY,
    dueAt: MONDAY + 30 * DAY,
    currency: "LKR",
  });
  assert.match(lines, /Invoice C141-2026-0001/);
  assert.match(lines, /SAMPLE CLIENT \(PVT\) LTD/);
  assert.match(lines, /Head of finance - SAMPLE CANDIDATE FOUR/);
  assert.match(lines, /LKR 450,000\.00/);
  assert.match(lines, /Payable by: 2026-12-09/);
  // No late line and no received line when there is neither.
  assert.doesNotMatch(lines, /Late payment charge/);
  assert.doesNotMatch(lines, /Received/);

  const chased = invoiceLines({
    number: "C141-2026-0001",
    candidateName: "SAMPLE CANDIDATE FOUR",
    positionTitle: "Head of finance",
    clientName: "SAMPLE CLIENT",
    feeWords: "one month of gross salary",
    monthlySalary: 450_000,
    amount: 450_000,
    lateCharge: 4500,
    payments: [{ amount: 200_000, paidAt: MONDAY }],
    joinedAt: MONDAY,
    dueAt: MONDAY + 30 * DAY,
    currency: "LKR",
  });
  assert.match(chased, /Late payment charge: LKR 4,500\.00/);
  assert.match(chased, /Received: LKR 200,000\.00/);
  assert.match(chased, /Due: LKR 254,500\.00/);
  assert.equal(money(1234.5), "LKR 1,234.50");
});

test("the lines about a placement and an invoice say where they stand", () => {
  const placement = { state: "placed", joinDate: MONDAY, joinedAt: null, isReplacementOf: null };
  assert.match(placementInWords(placement, MONDAY - 3 * DAY), new RegExp(PLACEMENT_MEANINGS.placed));
  assert.match(placementInWords(placement, MONDAY - 3 * DAY), /joins in 3 days/);
  assert.match(placementInWords(placement, MONDAY + DAY), /did they turn up/i);
  assert.match(
    placementInWords({ ...placement, state: "joined", joinedAt: MONDAY }, MONDAY + DAY),
    /joined 2026-11-09/,
  );
  assert.match(
    placementInWords({ ...placement, isReplacementOf: "plc_1" }, MONDAY - DAY),
    /nothing is invoiced/,
  );

  const invoice = {
    number: "C141-2026-0001",
    state: "sent",
    amount: 450_000,
    lateCharge: 0,
    payments: [],
    dueAt: MONDAY,
    currency: "LKR",
  };
  assert.match(invoiceInWords(invoice, MONDAY - 5 * DAY), /due in 5 days/);
  // The number is not in the line: every screen shows it as the link beside.
  assert.doesNotMatch(invoiceInWords(invoice, MONDAY), /C141/);
  // A draft owes nothing yet; it says what it will be and when.
  const draft = invoiceInWords({ ...invoice, state: "draft" }, MONDAY - 5 * DAY);
  assert.doesNotMatch(draft, /owed/);
  assert.match(draft, /LKR 450,000\.00/);
  assert.match(draft, /payable by 2026-11-09/);
  assert.match(invoiceInWords(invoice, MONDAY + 3 * DAY), /3 days late/);
  assert.match(invoiceInWords({ ...invoice, state: "paid", payments: [{ amount: 450_000 }] }, MONDAY), /collected/);
});

test("a placement event becomes a placement, a notice and the three clocks", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-money-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();

  const now = Date.now() - 10 * DAY;
  const client = repo.addClient({
    leadId: null,
    taClientId: "ta_c1",
    name: "SAMPLE CLIENT",
    nameKey: "sample client",
    stage: "active",
    billingName: "SAMPLE CLIENT (PVT) LTD",
    billingEmail: "finance@example.test",
    billingAddress: "1 Test Road, Colombo 03",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: "m_owner",
  });
  repo.addPosition({
    requirementId: null,
    clientId: client.id,
    clientTaId: "ta_c1",
    openingTaId: "ta_j1",
    title: "Head of finance",
    stage: "searching",
    primaryTaId: "ta_u2",
    hundredPercentDay: null,
    taStatus: "open",
    jdApprovedAt: null,
    linkedInUrl: null,
    linkedInPostedAt: null,
    depthStage: null,
    shortlistedTotal: null,
    pendingCount: null,
    depthCheckedAt: null,
    handedOverAt: now,
    closedAt: null,
    ownerId: "m_owner",
  });

  const placement = await desk.takePlacement({ placementId: "ta_p1" }, now);
  assert(placement, "a placement was taken");
  assert.equal(placement.candidateName, "SAMPLE CANDIDATE FOUR");
  assert.equal(placement.monthlySalary, 450_000);
  assert.equal(placement.state, "placed");
  assert.equal(placement.clientId, client.id, "joined to our own client record");
  // No signed agreement in this test, so the standard rule is used.
  assert.equal(placement.feeMonths, 1);

  // The same-day notice, internal so it needs nobody's approval.
  const notice = repo.all().messages.find((m) => m.templateKey === "placement.notice");
  assert.equal(notice?.channel, "internal");
  assert.match(notice?.body ?? "", /450,000/);

  const clocks = repo.liveTimers().filter((t) => t.subjectId === placement.id);
  assert.deepEqual(
    clocks.map((c) => c.kind).sort(),
    ["doj.join", "doj.remind.day", "doj.remind.fortnight"],
  );

  // The same event twice is one placement.
  const again = await desk.takePlacement({ placementId: "ta_p1" }, now + 1000);
  assert.equal(again?.id, placement.id);
  assert.equal(repo.all().placements.length, 1);

  // Joining drafts the fee at once, due thirty days from the first day.
  const joined = await desk.markPlacementJoined(placement.id, "m_owner", now);
  assert.equal(joined.ok, true);
  const invoice = repo.all().invoices[0];
  assert(invoice, "the fee is drafted");
  assert.equal(invoice.amount, 450_000);
  assert.equal(invoice.state, "draft", "accounts reads it before it goes");
  assert.equal(invoice.dueAt, now + 30 * DAY);
  assert.match(invoice.number, /^C141-\d{4}-0001$/);
  assert.equal(repo.liveTimers().filter((t) => t.subjectId === placement.id).length, 0, "the joining clocks stop");

  // Invoicing twice is refused, which is the thing that would really cost us.
  const twice = await desk.draftFeeInvoice(placement.id, "m_owner", now);
  assert.equal(twice.ok, false);
  assert.match(twice.what, /already been invoiced/i);
  assert.equal(repo.all().invoices.length, 1);
});

test("the follow-up recomputes the charge, asks accounts, and sets the next month", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-money2-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();

  const now = Date.now() - 10 * DAY;
  const client = repo.addClient({
    leadId: null,
    taClientId: "ta_c1",
    name: "SAMPLE CLIENT",
    nameKey: "sample client",
    stage: "active",
    billingName: "SAMPLE CLIENT (PVT) LTD",
    billingEmail: "finance@example.test",
    billingAddress: "1 Test Road, Colombo 03",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: "m_owner",
  });
  const invoice = repo.addInvoice({
    number: "C141-2026-0007",
    kind: "fee",
    about: null,
    setId: null,
    againstInvoiceId: null,
    placementId: null,
    clientId: client.id,
    state: "sent",
    amount: 450_000,
    currency: "LKR",
    lateCharge: 0,
    lateMonths: 0,
    disputed: false,
    disputedReason: null,
    payments: [],
    sentAt: now - 70 * DAY,
    sentMessageId: null,
    dueAt: now - 65 * DAY,
    paidAt: null,
    writtenOffAt: null,
    reason: null,
    ownerId: "m_accounts",
  });

  const chased = await desk.chaseThePayment(invoice.id, now);
  assert.equal(chased.ok, true);
  const saved = repo.invoiceIn(invoice.id);
  assert.equal(saved?.lateMonths, 2);
  // Two months at 5%, compounded, on 450,000.
  assert.equal(saved?.lateCharge, 46_125);

  const draft = repo.all().messages.find((m) => m.templateKey === "invoice.chase");
  assert.deepEqual(draft?.to, ["finance@example.test"]);
  assert.equal(draft?.state, "draft", "nothing reaches a client unapproved");
  assert.match(draft?.body ?? "", /496,125\.00/, "the amount owed includes the charge");

  // The next chase is a month away, and goes on until it is paid.
  const next = repo.liveTimers().find((t) => t.kind === "invoice.chase");
  assert.equal(next?.dueAt, now + 30 * DAY);

  // At sixty-five days nobody is asked to write it off: ninety is the rule,
  // and a fee written off early is a fee nobody chased.
  assert.equal(repo.all().tasks.some((t) => t.title.startsWith("Write off")), false);

  // Past ninety days, the question is asked - of the Director, not accounts.
  await desk.chaseThePayment(invoice.id, now + 30 * DAY);
  const asked = repo.all().tasks.find((t) => t.title.startsWith("Write off"));
  assert.match(asked?.title ?? "", /C141-2026-0007/);
  assert.equal(asked?.assigneeId, "m_dirops", "the Director decides, not accounts");

  // A disputed invoice carries no charge at all, which is the agreement.
  repo.patchInvoice(invoice.id, { disputed: true, disputedReason: "They query the package." }, "m_accounts", "invoice.disputed", null);
  await desk.chaseThePayment(invoice.id, now + DAY);
  assert.equal(repo.invoiceIn(invoice.id)?.lateCharge, 0);
});

test("the fee follows the agreement's basis, with allowances (16 Nov)", () => {
  const split = { basicSalary: 300_000, allowances: 150_000 };
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "basic" }, 450_000, split), 300_000);
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "gross" }, 450_000, split), 450_000);
  assert.equal(feeAmount({ feeMonths: 2, feeBasis: "basic" }, 450_000, split), 600_000);
  // Gross is basic plus allowances, even when monthlySalary disagrees: the split is the corrected truth.
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "gross" }, 400_000, split), 450_000);
  // Split unknown: the salary as TA gave it, never a guess.
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "basic" }, 450_000, { basicSalary: null, allowances: 0 }), 450_000);
  assert.equal(feeAmount({ feeMonths: 1, feeBasis: "basic" }, 450_000), 450_000);
});

test("correcting the split needs numbers and a reason", () => {
  assert.equal(problemWithSalarySplit(300_000, 150_000, "Offer letter says so"), null);
  assert.match(problemWithSalarySplit(0, 0, "Offer letter says so") ?? "", /basic/i);
  assert.match(problemWithSalarySplit(300_000, -1, "Offer letter says so") ?? "", /negative/i);
  assert.match(problemWithSalarySplit(300_000, 0, " ") ?? "", /why/i);
});

test("a fee invoice is not drafted for a client with no billing address (16 Nov)", async () => {
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  const now = Date.now() - 10 * DAY;
  const bare = repo.addClient({
    leadId: null,
    taClientId: "ta_c9",
    name: "NO ADDRESS CLIENT",
    nameKey: "no address client",
    stage: "active",
    billingName: "NO ADDRESS (PVT) LTD",
    billingEmail: "finance@bare.test",
    billingAddress: "",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: "m_owner",
  });
  const placement = repo.addPlacement({
    placementTaId: "ta_p9",
    applicationTaId: "ta_a9",
    openingTaId: "ta_j9",
    positionId: null,
    clientId: bare.id,
    candidateName: "SAMPLE CANDIDATE NINE",
    state: "joined",
    monthlySalary: 100_000,
    basicSalary: 80_000,
    allowances: 20_000,
    package: "",
    currency: "LKR",
    offerLetterFileRef: "f_offer",
    joinDate: now,
    joinedAt: now,
    dojHistory: [],
    feeMonths: 1,
    feeBasis: "basic",
    isReplacementOf: null,
    invoiceId: null,
    reason: null,
    noShowChoice: null,
    ownerId: "m_owner",
  });
  const refused = await desk.draftFeeInvoice(placement.id, "m_owner", now);
  assert.equal(refused.ok, false);
  assert.match(refused.what, /billing address/);

  repo.patchClient(bare.id, { billingAddress: "2 Test Lane, Kandy" }, "m_owner", "client.detailsSaved");
  const ok = await desk.draftFeeInvoice(placement.id, "m_owner", now);
  assert.equal(ok.ok, true);
  const invoice = repo.all().invoices.find((i) => i.placementId === placement.id);
  assert.equal(invoice?.amount, 80_000, "fee on basic, not gross");
  assert.equal(invoice?.dueAt, now + 30 * DAY, "due from the joined day, not the sent day");
});

import { moneyCompact, moneyWhole } from "@/lib/money";
test("a tile's amount: whole rupees, and compact totals", () => {
  assert.equal(moneyWhole(412_500), "LKR 412,500");
  assert.equal(moneyWhole(412_500.5), "LKR 412,500.50");
  assert.equal(moneyCompact(2_100_000), "LKR 2.1m");
  assert.equal(moneyCompact(2_000_000), "LKR 2m");
  assert.equal(moneyCompact(640_000), "LKR 640k");
  assert.equal(moneyCompact(0), "LKR 0");
});

test("the day the money arrived comes from the form: blank is today, a past day is kept, a future day is refused", () => {
  const now = Date.parse("2026-11-17T10:00:00+05:30");
  assert.deepEqual(paymentDate("", now), { at: now, problem: null });
  assert.deepEqual(paymentDate("2026-11-17", now), { at: now, problem: null }, "today is now, never a later midday");
  const past = paymentDate("2026-11-10", now);
  assert.equal(past.problem, null);
  assert.equal(past.at, Date.parse("2026-11-10T12:00:00+05:30"));
  assert.match(paymentDate("2026-11-18", now).problem ?? "", /not come yet/);
  assert.match(paymentDate("17/11/2026", now).problem ?? "", /Pick the day/);
  assert.match(paymentDate("2026-13-45", now).problem ?? "", /Pick the day/);
});

test("only an invoice the client has, and owes on, takes a payment (18 Nov)", async () => {
  const { problemWithPaymentOn } = await import("@/lib/money");
  assert.match(problemWithPaymentOn("draft") ?? "", /Send it first/);
  assert.match(problemWithPaymentOn("paid") ?? "", /paid already/);
  assert.match(problemWithPaymentOn("written_off") ?? "", /written off/);
  assert.match(problemWithPaymentOn("credit_note") ?? "", /credit note/);
  assert.equal(problemWithPaymentOn("sent"), null);
  assert.equal(problemWithPaymentOn("partly_paid"), null);
});

test("expat nationality sets the expat fee, and blockers gate sending (26 Nov)", async () => {
  const {
    daysUntilDue,
    feeMonthsFor,
    invoiceBlockers,
    invoiceReminderClocks,
    isExpat,
    problemWithTestimonial,
  } = await import("@/lib/money");

  assert.equal(isExpat("Sri Lankan"), false);
  assert.equal(isExpat("sri lanka"), false);
  assert.equal(isExpat(""), false);
  assert.equal(isExpat(undefined), false);
  assert.equal(isExpat("Indian"), true);
  assert.equal(isExpat("Pakistani"), true);
  for (const local of ["Sri-Lankan", "Sri Lankan.", "Sinhala", "SL", "sri lankan citizen", "SRI LANKAN"]) {
    assert.equal(isExpat(local), false, local);
  }
  assert.equal(isExpat("Maldivian"), true);

  assert.equal(feeMonthsFor({ feeMonths: 1, expatFeeMonths: 2, nationality: "Sri Lankan" }), 1);
  assert.equal(feeMonthsFor({ feeMonths: 1, expatFeeMonths: 2, nationality: "Indian" }), 2);
  assert.equal(feeMonthsFor({ feeMonths: 1, expatFeeMonths: 3, nationality: "British" }), 3);
  assert.equal(feeMonthsFor({ feeMonths: 1, nationality: "Indian" }), 2, "defaults to twice the fee when agreement predates expatFeeMonths");
  assert.equal(feeMonthsFor({ feeMonths: 2, nationality: "Indian" }), 4);
  assert.equal(feeMonthsFor({ feeMonths: 2, expatFeeMonths: 2, nationality: "Indian" }), 2, "a stored value is kept");

  assert.deepEqual(invoiceBlockers(null), []);
  assert.deepEqual(invoiceBlockers({}), ["nationality not confirmed", "payment details not received"]);
  assert.deepEqual(
    invoiceBlockers({ nationality: "Indian", nationalityConfirmedAt: MONDAY }),
    ["payment details not received"],
  );
  assert.deepEqual(
    invoiceBlockers({
      nationality: "Indian",
      nationalityConfirmedAt: MONDAY,
      paymentDetails: { offeredSalary: 500_000, receivedAt: MONDAY, by: "m_accounts" },
    }),
    [],
  );

  // Weekly reminders at +7, +14, +21 days; any falling on/after dueAt are skipped.
  const all3 = invoiceReminderClocks(MONDAY, MONDAY + 30 * DAY);
  assert.deepEqual(
    all3.map((r) => ({ kind: r.kind, week: r.week, days: (r.dueAt - MONDAY) / DAY })),
    [
      { kind: "invoice.remind", week: 1, days: 7 },
      { kind: "invoice.remind", week: 2, days: 14 },
      { kind: "invoice.remind", week: 3, days: 21 },
    ],
  );
  const shortWindow = invoiceReminderClocks(MONDAY, MONDAY + 14 * DAY);
  assert.deepEqual(shortWindow.map((r) => r.week), [1], "week 2 and 3 fall on/after due date and are skipped");

  assert.equal(daysUntilDue(MONDAY + 5 * DAY, MONDAY), 5);
  assert.equal(daysUntilDue(MONDAY, MONDAY), 0);
  assert.equal(daysUntilDue(MONDAY - 3 * DAY, MONDAY), -3);
  assert.equal(daysUntilDue(null, MONDAY), null);

  assert.equal(problemWithTestimonial("candidate", "LinkedIn"), null);
  assert.equal(problemWithTestimonial("client", "Google"), null);
  assert.match(problemWithTestimonial("other", "LinkedIn") ?? "", /candidate or the client/i);
  assert.match(problemWithTestimonial("client", "") ?? "", /channel/i);
});

test("join creates testimonial task, uses agreement paymentDays and expat fee, and reminders increment and stop on reply (26 Nov)", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-money-pr3-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();

  const now = MONDAY;
  const lead = repo.addLead({
    company: "EXPAT CLIENT",
    nameKey: "expat client",
    contactName: "Finance Lead",
    contactEmail: "finance@expat.test",
    contactPhone: "",
    source: "website",
    industry: "Tech",
    website: "",
    notes: "",
    industryFlagged: false,
    industryBecause: null,
    industryConfirmedBy: null,
    state: "requirement",
    reason: null,
    doNotInvite: false,
    clientTaId: "ta_c_exp",
    ownerId: "m_owner",
    createdBy: "m_owner",
  });
  repo.addAgreement({
    leadId: lead.id,
    clientTaId: "ta_c_exp",
    state: "signed",
    version: 1,
    fields: { companyName: "EXPAT CLIENT", feeMonths: "1", expatFeeMonths: "2", feeBasis: "gross", paymentDays: "45" },
    draftFileId: null,
    sentAt: now - 10 * DAY,
    sentMessageId: null,
    chaseStep: 0,
    expiresAt: null,
    signedAt: now - 5 * DAY,
    signedFileId: "f_s",
    countersignedAt: null,
    countersignedFileId: null,
    reason: null,
    ownerId: "m_owner",
  });
  const client = repo.addClient({
    leadId: lead.id,
    taClientId: "ta_c_exp",
    name: "EXPAT CLIENT",
    nameKey: "expat client",
    stage: "active",
    billingName: "EXPAT CLIENT (PVT) LTD",
    billingEmail: "finance@expat.test",
    billingAddress: "10 Test Road, Colombo 03",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: "m_owner",
  });
  repo.addPosition({
    requirementId: null,
    clientId: client.id,
    clientTaId: "ta_c_exp",
    openingTaId: "ta_j_exp",
    title: "VP Engineering",
    stage: "searching",
    primaryTaId: "ta_u2",
    hundredPercentDay: null,
    taStatus: "open",
    jdApprovedAt: null,
    linkedInUrl: null,
    linkedInPostedAt: null,
    depthStage: null,
    shortlistedTotal: null,
    pendingCount: null,
    depthCheckedAt: null,
    handedOverAt: now,
    closedAt: null,
    ownerId: "m_owner",
  });

  const placement = await desk.takePlacementFrom(
    "ta_p_exp",
    {
      id: "ta_p_exp",
      applicationId: "ta_a_exp",
      openingId: "ta_j_exp",
      clientId: "ta_c_exp",
      candidateName: "RAJ KUMAR",
      placedSalary: 500_000,
      currency: "LKR",
      salaryBasis: "gross",
      package: "500,000 gross",
      offerLetterFileId: "f_offer",
      joinDateMs: now,
      joinConfirmedAt: null,
      fellThroughAt: null,
      fellThroughReason: null,
    },
    now,
  );
  assert(placement);
  assert.equal(placement.paymentDays, 45, "paymentDays copied from signed agreement");
  assert.equal(placement.expatFeeMonths, 2);

  // Confirm expat nationality before join: fee should be 2 months.
  repo.patchPlacement(
    placement.id,
    { nationality: "Indian", nationalityConfirmedBy: "m_owner", nationalityConfirmedAt: now },
    "m_owner",
    "placement.nationalityConfirmed",
    "Indian",
  );

  const joined = await desk.markPlacementJoined(placement.id, "m_owner", now);
  assert.equal(joined.ok, true);
  const updated = repo.placementIn(placement.id)!;
  assert.deepEqual(updated.testimonial, { candidate: "pending", client: "pending" });
  const testimonialTask = repo.all().tasks.find((t) => t.kind === "record" && t.subjectId === placement.id && /testimonial/i.test(t.title));
  assert(testimonialTask, "mandatory testimonial task created on join");

  const invoice = repo.all().invoices.find((i) => i.placementId === placement.id)!;
  assert.equal(invoice.amount, 1_000_000, "expat gets 2 months");
  assert.equal(invoice.dueAt, now + 45 * DAY, "due date uses agreement paymentDays (clause 5.4)");

  // Send and fire a week-1 reminder.
  repo.patchInvoice(invoice.id, { state: "sent", sentAt: now }, "m_accounts", "invoice.sent", null);
  await desk.startTimer({
    kind: "invoice.remind",
    subjectType: "invoice",
    subjectId: invoice.id,
    startsAt: now,
    dueAt: now + 7 * DAY,
    warnAt: null,
    ownerId: invoice.ownerId,
    payload: { label: invoice.number, week: "1" },
  });
  const rem = await desk.remindAboutInvoice(invoice.id, 1, now + 7 * DAY);
  assert.equal(rem.ok, true);
  assert.equal(repo.invoiceIn(invoice.id)?.remindersSent, 1);
  assert(repo.all().messages.some((m) => m.templateKey === "invoice.remind" && m.subjectId === invoice.id && m.state === "draft"));

  // A reminder past due date is skipped.
  const skipped = await desk.remindAboutInvoice(invoice.id, 3, now + 46 * DAY);
  assert.equal(skipped.ok, false);

  // A client reply cancels pending invoice.remind timers.
  await desk.startTimer({
    kind: "invoice.remind",
    subjectType: "invoice",
    subjectId: invoice.id,
    startsAt: now,
    dueAt: now + 14 * DAY,
    warnAt: null,
    ownerId: invoice.ownerId,
    payload: { label: invoice.number, week: "2" },
  });
  const stopped = await desk.recordReply("invoice", invoice.id, "m_accounts");
  assert(stopped >= 1, "reply stops pending invoice reminders");
});

test("26 Nov (PR 3 review): the first follow-up of a pending-sent invoice is a week after sending", async () => {
  const { firstChaseAt, splitFromPaymentDetails } = await import("@/lib/money");
  const D = 86_400_000;
  assert.equal(firstChaseAt(1000 * D, 900 * D), 1000 * D);
  assert.equal(firstChaseAt(800 * D, 900 * D), 907 * D);

  const ok = (r: ReturnType<typeof splitFromPaymentDetails>) => (r.ok ? [r.basicSalary, r.allowances] : r.what);
  assert.deepEqual(ok(splitFromPaymentDetails(200000, 150000, {}, "basic")), [150000, 50000]);
  assert.match(String(ok(splitFromPaymentDetails(200000, 250000, {}, "basic"))), /cannot be more/);
  assert.deepEqual(ok(splitFromPaymentDetails(200000, null, { basicSalary: 150000, allowances: 50000 }, "basic")), [150000, 50000]);
  assert.match(String(ok(splitFromPaymentDetails(210000, null, { basicSalary: 150000, allowances: 50000 }, "basic"))), /bills on basic salary/);
  assert.match(String(ok(splitFromPaymentDetails(200000, null, {}, "basic"))), /bills on basic salary/);
  assert.deepEqual(ok(splitFromPaymentDetails(210000, null, { basicSalary: 150000, allowances: 50000 }, "gross")), [210000, 0]);
});

test("26 Nov (PR 3 review): the nationality choice is explicit", async () => {
  const { nationalityFromChoice: f } = await import("@/lib/money");
  assert.deepEqual(f("local", "whatever"), { ok: true, nationality: "Sri Lankan" });
  assert.deepEqual(f("expat", " Indian "), { ok: true, nationality: "Indian" });
  assert.equal(f("expat", "").ok, false);
  assert.equal(f("expat", "Sri-Lankan").ok, false);
  assert.equal(f("", "Indian").ok, false);
});

test("a reply skips one monthly follow-up, but the late charge and the write-off go on (26 Nov)", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-money-reply-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  const { referenceFor } = await import("@/lib/mailMatch");
  repo.reset();

  const now = Date.now() - 10 * DAY;
  const client = repo.addClient({
    leadId: null, taClientId: "ta_c1", name: "SAMPLE CLIENT", nameKey: "sample client", stage: "active", billingName: "SAMPLE CLIENT",
    billingEmail: "finance@example.test", billingAddress: "1 Test Road", groupName: "", notes: "", reason: null, ownerId: "m_owner",
  });
  const invoice = repo.addInvoice({
    number: "C141-2026-0008", kind: "fee", about: null, setId: null, againstInvoiceId: null, placementId: null, clientId: client.id,
    state: "sent", amount: 450_000, currency: "LKR", lateCharge: 0, lateMonths: 0, disputed: false, disputedReason: null, payments: [],
    sentAt: now - 95 * DAY, sentMessageId: null, dueAt: now - 65 * DAY, paidAt: null, writtenOffAt: null, reason: null, ownerId: "m_accounts",
  });
  const drafts = () => repo.all().messages.filter((m) => m.templateKey === "invoice.chase").length;

  await desk.chaseThePayment(invoice.id, now);
  assert.equal(drafts(), 1);
  await desk.takeInbound(
    [{ providerId: "<paying@client>", from: "finance@example.test", fromName: "Finance", subject: "RE: Invoice " + referenceFor("invoice", invoice.id), body: "Next week.", receivedAt: now + DAY, inReplyTo: null, mailbox: "ops@career141.test" }],
    "m_owner",
    now + DAY,
  );
  assert.equal(repo.liveTimers().filter((t) => t.kind === "invoice.chase").length, 1, "the monthly clock keeps running");

  await desk.chaseThePayment(invoice.id, now + 30 * DAY);
  assert.equal(drafts(), 1, "nothing is drafted to a client who has just replied");
  assert.equal(repo.invoiceIn(invoice.id)?.lateMonths, 3, "the charge is still recomputed");
  assert.ok(repo.all().tasks.some((t) => t.title.startsWith("Write off")), "the write-off is still raised");
  assert.ok(repo.liveTimers().some((t) => t.kind === "invoice.chase" && t.dueAt === now + 60 * DAY));

  await desk.chaseThePayment(invoice.id, now + 60 * DAY);
  assert.equal(drafts(), 2, "one run is skipped, then the following up resumes");
});

test("a reply before the due date does not hold back the first overdue follow-up (26 Nov)", async () => {
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  const { referenceFor } = await import("@/lib/mailMatch");
  repo.reset();
  const now = Date.now() - 10 * DAY;
  const invoice = repo.addInvoice({
    number: "C141-2026-0009", kind: "fee", about: null, setId: null, againstInvoiceId: null, placementId: null, clientId: null,
    state: "sent", amount: 100_000, currency: "LKR", lateCharge: 0, lateMonths: 0, disputed: false, disputedReason: null, payments: [],
    sentAt: now - 31 * DAY, sentMessageId: null, dueAt: now - DAY, paidAt: null, writtenOffAt: null, reason: null, ownerId: "m_accounts",
  });
  await desk.takeInbound(
    [{ providerId: "<early@client>", from: "finance@example.test", fromName: "Finance", subject: "RE: Invoice " + referenceFor("invoice", invoice.id), body: "Noted.", receivedAt: now - 10 * DAY, inReplyTo: null, mailbox: "ops@career141.test" }],
    "m_owner",
    now - 10 * DAY,
  );
  await desk.chaseThePayment(invoice.id, now);
  assert.equal(repo.all().messages.filter((m) => m.templateKey === "invoice.chase" && m.subjectId === invoice.id).length, 1);
});

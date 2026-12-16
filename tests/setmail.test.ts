import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parseSetSubject } from "@/lib/mailMatch";
import {
  DEFAULT_SET_APPROVERS,
  GRAPH_BODY_LIMIT,
  isSetMailBox,
  matchAttachmentToCandidate,
  matchSetPosition,
  parseSetMailThread,
  selectApprovedCandidates,
} from "@/lib/setMail";

const SAMPLE_HTML_THREAD = `
<div><p>Dear Nadeesha</p><p>All Shortlisted</p><p>Thank You</p></div>
<hr/>
<div>On 15 Dec 2026, at 5:22 PM, Nadeesha Perera &lt;nadeesha@career141.com&gt; wrote:</div>
<p>Please find the attached Shortlisted CV for the above-mentioned position</p>
<table>
  <tr><th>NO</th><th>NAME</th><th>AGE</th><th>NOTICE</th><th>NOTES</th><th>CURRENT COMPANY</th><th>CURRENT DESIGNATION</th><th>CURRENT REMUNERATION</th><th>EXPECTED REMUNERATION</th></tr>
  <tr><td>1</td><td>Kasun Fernando</td><td>47</td><td>2 months</td><td>Total experience 21 yr</td><td>Riverbank Apparel</td><td>Head of Operations</td><td>8000 USD</td><td>10000 USD</td></tr>
  <tr><td>2</td><td>Ruwan Silva</td><td>47</td><td>1 Month</td><td>Total experience 19 yr</td><td>Hillside Knits</td><td>GM - Operations</td><td>LKR 600K</td><td>5000 USD</td></tr>
</table>
<table>
  <tr><th>DATE</th><th>ASSIGNEE</th><th>100% / FOLLOW UP</th><th>SETS</th></tr>
  <tr><td>15 Dec</td><td>Nadeesha</td><td>100%</td><td>2 · 3 CVs</td></tr>
</table>
`;

test("houseSubject reads location, claimedCount, revision and flags ambiguous extra dashes", () => {
  const s1 = parseSetSubject("SET 1 - NORTHWIND - HEAD OF FINANCE - COLOMBO - 1 CV");
  assert.deepEqual(s1, {
    client: "NORTHWIND",
    position: "HEAD OF FINANCE",
    setNumber: 1,
    location: "COLOMBO",
    claimedCount: 1,
    revision: 1,
    ambiguous: false,
  });

  const s5 = parseSetSubject("RE: REVISED - SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 3 CVs");
  assert.equal(s5?.setNumber, 2);
  assert.equal(s5?.revision, 2);
  assert.equal(s5?.location, "BANGLADESH");
  assert.equal(s5?.claimedCount, 3);
  assert.equal(s5?.ambiguous, false);

  const s7 = parseSetSubject("SET 4 - ACME - GM - OPERATIONS - KANDY - 2 CVs");
  assert.equal(s7?.ambiguous, true);
  assert.equal(s7?.setNumber, 4);
});

test("isSetMailBox only accepts opsteam@career141.com", () => {
  assert.equal(isSetMailBox("opsteam@career141.com"), true);
  assert.equal(isSetMailBox("OPSTEAM@CAREER141.COM "), true);
  assert.equal(isSetMailBox("someone@career141.com"), false);
  assert.equal(isSetMailBox("interviews@career141.com"), false);
});

test("parseSetMailThread approves only from joborders@ or shamra@, extracts HTML table and warns on count mismatch", () => {
  const parsed = parseSetMailThread(
    {
      from: "shamra@career141.com",
      subject: "RE: SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 2 CVs",
      body: SAMPLE_HTML_THREAD,
      attachments: ["Kasun Fernando CV.pdf", "Ruwan Silva CV.pdf"],
    },
    DEFAULT_SET_APPROVERS,
  );
  assert.equal(parsed.approval.kind, "approved_all");
  assert.equal(parsed.candidates.length, 2);
  assert.equal(parsed.candidates[0].name, "Kasun Fernando");
  assert.equal(parsed.candidates[0].currentCompany, "Riverbank Apparel");
  assert.equal(parsed.candidates[0].expectedRemuneration, "10000 USD");
  assert.equal(parsed.candidates[0].attachmentName, "Kasun Fernando CV.pdf");
  assert.equal(parsed.sentByTa, "Nadeesha");
  assert.equal(parsed.incomplete, false);
  assert.ok(parsed.warnings.some((w) => w.includes("Tracker row says 3 CVs")));

  // Unauthorized sender never approves a set.
  const unauth = parseSetMailThread(
    {
      from: "nadeesha@career141.com",
      subject: "SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 2 CVs",
      body: SAMPLE_HTML_THREAD,
    },
    DEFAULT_SET_APPROVERS,
  );
  assert.equal(unauth.approval.kind, "waiting");
});

test("parseSetMailThread detects partial picks and 20,000-character truncation", () => {
  const partial = parseSetMailThread({
    from: "joborders@career141.com",
    subject: "RE: SET 1 - NORTHWIND - HEAD OF FINANCE - 2 CVs",
    body: "Dear TA,\nShortlisted: 1 only. Drop 2.\n\nOn 15 Dec, TA <ta@career141.com> wrote:\nNO | NAME | AGE\n1 | Kasun | 40\n2 | Ruwan | 42",
  });
  assert.equal(partial.approval.kind, "partial_suggestion");
  if (partial.approval.kind === "partial_suggestion") {
    assert.deepEqual(partial.approval.suggestedNumbers, [1]);
    assert.deepEqual(partial.approval.droppedNumbers, [2]);
  }

  const cut = parseSetMailThread({
    from: "shamra@career141.com",
    subject: "RE: SET 1 - NORTHWIND - HEAD OF FINANCE - 2 CVs",
    body: "All Shortlisted\n" + "x".repeat(GRAPH_BODY_LIMIT),
  });
  assert.equal(cut.incomplete, true);
  assert.ok(cut.warnings.some((w) => w.includes("20,000")));
});

test("matchSetPosition matches via shortCodes and disambiguates by location, never guessing", () => {
  const clients = [{ id: "c1", name: "Blueknit Apparel", shortCodes: ["BLKT"] }];
  const positions = [
    { id: "p1", clientId: "c1", title: "General Manager Operations", stage: "open", requirementId: "r1" },
    { id: "p2", clientId: "c1", title: "General Manager Operations", stage: "open", requirementId: "r2" },
  ];
  const requirements = [
    { id: "r1", fields: { locations: "Bangladesh" } },
    { id: "r2", fields: { locations: "Colombo, Sri Lanka" } },
  ];

  const byLoc = matchSetPosition({
    subject: parseSetSubject("SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 4 CVs"),
    clients,
    positions,
    requirements,
  });
  assert.equal(byLoc.matched, true);
  assert.equal(byLoc.positionId, "p1");

  const noLoc = matchSetPosition({
    subject: parseSetSubject("SET 2 - BLKT - GENERAL MANAGER OPERATIONS - 4 CVs"),
    clients,
    positions,
    requirements,
  });
  assert.equal(noLoc.matched, false);
  assert.ok(noLoc.reason.includes("Multiple open"));
});

test("matchAttachmentToCandidate matches unambiguous names and refuses ambiguity", () => {
  assert.equal(
    matchAttachmentToCandidate("Kasun Fernando", ["Kasun Fernando CV.pdf", "Ruwan Silva CV.pdf"]),
    "Kasun Fernando CV.pdf",
  );
  assert.equal(
    matchAttachmentToCandidate("Kasun", ["Kasun Fernando.pdf", "Kasun Perera.pdf"]),
    null,
  );
});

test("takeInbound ingests approved set mail ONLY from opsteam@career141.com and creates the position set", async () => {
  // Its own store: sets left by an earlier run would be found again.
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-setmail-"));
  const { addClient, addPosition, desk, patchClientSet, takeInbound } = await import("@/data/desk");
  const db0 = await desk();
  const client = await addClient({
    leadId: null,
    taClientId: "ta_c_blkt",
    name: "Blueknit Apparel",
    nameKey: "blueknitapparel",
    shortCodes: ["BLKT"],
    stage: "active",
    billingName: "Blueknit Apparel",
    billingEmail: "accounts@blueknit.test",
    billingAddress: "Colombo",
    groupName: "Blueknit Hiring",
    notes: "",
    reason: null,
    ownerId: db0.members[0].id,
  });
  const pos = await addPosition({
    requirementId: null,
    clientId: client.id,
    clientTaId: "ta_c_blkt",
    openingTaId: "ta_open_blkt_gm",
    title: "General Manager Operations",
    stage: "open",
    primaryTaId: null,
    hundredPercentDay: null,
    taStatus: null,
    jdApprovedAt: null,
    linkedInUrl: null,
    linkedInPostedAt: null,
    depthStage: null,
    shortlistedTotal: null,
    pendingCount: null,
    depthCheckedAt: null,
    handedOverAt: Date.now(),
    closedAt: null,
    ownerId: db0.members[0].id,
  });

  // 1) Wrong mailbox (not opsteam@career141.com) -> must NOT create a set.
  await takeInbound(
    [
      {
        mailbox: "someone@career141.com",
        providerId: "msg_wrong_box",
        from: "shamra@career141.com",
        fromName: "Shamra",
        receivedAt: Date.now(),
        subject: "RE: SET 2 - BLKT - GENERAL MANAGER OPERATIONS - 2 CVs",
        body: SAMPLE_HTML_THREAD,
        inReplyTo: null,
      },
    ],
    db0.members[0].id,
  );
  assert.equal((await desk()).clientSets.filter((s) => s.openingTaId === pos.openingTaId).length, 0);

  const mine = async () => (await desk()).clientSets.filter((s) => s.openingTaId === pos.openingTaId);
  const mail = (providerId: string, from: string, body: string, attachments?: string[]) => ({
    mailbox: "opsteam@career141.com",
    providerId,
    from,
    fromName: from.split("@")[0],
    receivedAt: Date.now(),
    subject: "SET 2 - BLKT - GENERAL MANAGER OPERATIONS - 2 CVs",
    body,
    inReplyTo: null,
    conversationId: "thread-1",
    ...(attachments ? { attachments } : {}),
  });

  // 2) The TA's own mail: held until somebody allowed to approves it.
  const taTable = SAMPLE_HTML_THREAD.slice(SAMPLE_HTML_THREAD.indexOf("<p>Please find"));
  await takeInbound([mail("msg_ta", "nadeesha@career141.com", taTable, ["Kasun Fernando CV.pdf", "Ruwan Silva CV.pdf"])], db0.members[0].id);
  assert.equal((await mine()).length, 0);
  assert.equal((await desk()).inbound.find((x) => x.providerId === "msg_ta")?.setMailMeta?.status, "waiting");

  // 3) The approval is a short reply with no table and no files: both come from the TA's mail.
  await takeInbound([mail("msg_ok", "shamra@career141.com", "<div>All Shortlisted</div>")], db0.members[0].id);
  const [set] = await mine();
  assert.equal(set.setNumber, 2);
  assert.equal(set.taRoundId.startsWith("ops:mail:"), true, "an Ops set, so TA is never written about it");
  assert.equal(set.approvedByMail, "shamra@career141.com");
  assert.deepEqual(set.mailWarnings?.filter((w) => w.includes("not in this inbox")), []);
  assert.equal(set.candidates.length, 2);
  assert.equal(set.candidates[0].currentCompany, "Riverbank Apparel");
  assert.equal(set.candidates[0].applicationTaId.startsWith("manual:mail-"), true);
  const people = (await desk()).positions.find((p) => p.id === pos.id)?.manualCandidates ?? [];
  assert.equal(people.length, 2);

  // 4) Once it has gone to the client, a later mail leaves it alone.
  await patchClientSet(set.id, { state: "sent", candidates: set.candidates.slice(0, 1) }, db0.members[0].id, "test.sent", "test");
  await takeInbound([mail("msg_again", "joborders@career141.com", "<div>All Shortlisted</div>")], db0.members[0].id);
  assert.equal((await mine())[0].candidates.length, 1);
  assert.equal((await desk()).inbound.find((x) => x.providerId === "msg_again")?.setMailMeta?.status, "needs_filing");
});

test("TA is never written about somebody who came from a set mail", async () => {
  const { unknownToTa } = await import("@/lib/setMembers");
  assert.equal(unknownToTa("/integrations/v1/interviews", { applicationId: "manual:mail-abc" }), true);
  assert.equal(unknownToTa("/integrations/v1/interviews/manual:mail-abc/attendance", {}), true);
});

test("recheckWaitingSetMails backfills an approved set email that arrived before the position was created", async () => {
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-setmail-backfill-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_SET_MAILBOX = "opsteam@career141.com";
  const { repo } = await import("@/data/store");
  const { addClient, addPosition, desk, recheckWaitingSetMails, takeInbound } = await import("@/data/desk");
  repo.reset();
  const db0 = await desk();
  const actor = db0.members[0].id;

  const client = await addClient(
    {
      leadId: null,
      taClientId: "ta_ckdl",
      name: "CKDL",
      nameKey: "ckdl",
      shortCodes: ["CKDL"],
      stage: "active",
      billingName: "CKDL",
      billingEmail: "hr@ckdl.test",
      billingAddress: "Colombo",
      groupName: "",
      notes: "",
      reason: null,
      ownerId: actor,
    },
  );

  // 1) TA sends set mail + joborders@ approves BEFORE the position exists.
  const taTable = SAMPLE_HTML_THREAD.slice(SAMPLE_HTML_THREAD.indexOf("<p>Please find"));
  const now = Date.now();
  await takeInbound(
    [
      {
        providerId: "m_ta_early",
        mailbox: "opsteam@career141.com",
        from: "sanduni@career141.com",
        fromName: "Sanduni",
        to: ["opsteam@career141.com"],
        subject: "SET 2 – CKDL – GENERAL MANAGER OPERATIONS – BANGLADESH – 2 CVs",
        body: taTable,
        receivedAt: now - 3_600_000,
        inReplyTo: null,
        conversationId: "conv_ckdl_2",
        attachments: ["Kasun Fernando CV.pdf", "Ruwan Silva CV.pdf"],
      },
      {
        providerId: "m_ok_early",
        mailbox: "opsteam@career141.com",
        from: "joborders@career141.com",
        fromName: "job orders",
        to: ["sanduni@career141.com"],
        subject: "Re: SET 2 – CKDL – GENERAL MANAGER OPERATIONS – BANGLADESH – 2 CVs",
        body: "<div>Dear Sanduni<br/>All Shortlisted</div>",
        receivedAt: now - 1_800_000,
        inReplyTo: "m_ta_early",
        conversationId: "conv_ckdl_2",
        attachments: [],
      },
    ],
    actor,
    now,
  );
  // Waiting because position does not exist yet
  assert.equal((await desk()).inbound.find((x) => x.providerId === "m_ok_early")?.setMailMeta?.status, "needs_filing");

  // 2) Position is created later with TA opening confirmed.
  const pos = await addPosition(
    {
      requirementId: null,
      clientId: client.id,
      clientTaId: "ta_ckdl",
      openingTaId: "ta_open_ckdl_gm",
      title: "GENERAL MANAGER OPERATIONS",
      stage: "searching",
      primaryTaId: null,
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
      ownerId: actor,
    },
  );

  // 3) Re-check inbox picks up the earlier approved mail and creates Set 2 with all candidates!
  const res = await recheckWaitingSetMails(actor, now);
  assert.equal(res.filed, 1);
  const sets = (await desk()).clientSets.filter((s) => s.openingTaId === pos.openingTaId);
  assert.equal(sets.length, 1);
  assert.equal(sets[0].setNumber, 2);
  assert.equal(sets[0].candidates.length, 2);
});

test("parseSetMailThread strips signature, tolerates Shortlsited typo, and matches candidate name in partial approval", () => {
  const realReply = `
<div>
  <p>Dear Sanduni</p>
  <p>Tharindu Shortlsited</p>
  <p>Thank You<br/>Best Regards,</p>
  <p>Azeemusham Ansarideen<br/>Director Strategic Recruitment</p>
  <p>L : #35/1, Stubbs Place, Dr. Lester James Peries Mawatha,Sri Lanka</p>
</div>
<hr/>
<div>On 16 Dec 2026, at 12:10 PM, Sanduni Abesekara &lt;Sanduni@career141.com&gt; wrote:</div>
<table>
  <tr><th>NO</th><th>NAME</th><th>AGE</th><th>NOTICE</th><th>NOTES</th><th>CURRENT COMPANY</th><th>CURRENT DESIGNATION</th><th>CURRENT REMUNERATION</th><th>EXPECTED REMUNERATION</th></tr>
  <tr><td>1</td><td>Salinda Pathirana</td><td>39</td><td>1.5 Month</td><td>Total Experience - 18yr</td><td>JK Garments (Pvt) Ltd</td><td>General Manager - Merchandising &amp; Marketing</td><td>LKR 1 Million ( Gross )</td><td>7000 USD</td></tr>
  <tr><td>2</td><td>Tharindu Perera</td><td>37</td><td>1 Month</td><td>Total Experience - 14yr</td><td>Apex Textiles</td><td>Head of Marketing</td><td>LKR 850K</td><td>6000 USD</td></tr>
</table>`;

  const parsed = parseSetMailThread({
    from: "joborders@career141.com",
    subject: "RE: SET 1 - DOREEN - GM MARKETING - 2 CVs",
    body: realReply,
    attachments: ["Salinda Pathirana CV.pdf", "Tharindu Perera CV.pdf"],
  });
  assert.equal(parsed.approval.kind, "partial_suggestion");
  if (parsed.approval.kind === "partial_suggestion") {
    assert.equal(parsed.approval.line, "Tharindu Shortlsited");
    assert.deepEqual(parsed.approval.suggestedNumbers, [2]);
    assert.deepEqual(parsed.approval.droppedNumbers, []);
  }
  const { selected, excluded } = selectApprovedCandidates(parsed.candidates, parsed.approval);
  assert.deepEqual(selected.map((c) => c.name), ["Tharindu Perera"]);
  assert.deepEqual(excluded.map((c) => c.name), ["Salinda Pathirana"]);

  // "All shortlisted except Salinda" should also select only Tharindu.
  const exceptParsed = parseSetMailThread({
    from: "joborders@career141.com",
    subject: "RE: SET 1 - DOREEN - GM MARKETING - 2 CVs",
    body: realReply.replace("Tharindu Shortlsited", "All shortlisted except Salinda"),
  });
  assert.equal(exceptParsed.approval.kind, "partial_suggestion");
  const exceptRes = selectApprovedCandidates(exceptParsed.candidates, exceptParsed.approval);
  assert.deepEqual(exceptRes.selected.map((c) => c.name), ["Tharindu Perera"]);
  assert.deepEqual(exceptRes.excluded.map((c) => c.name), ["Salinda Pathirana"]);
});

test("takeInbound auto-creates a draft set with only the approved candidate(s) on partial approval (Option A)", async () => {
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-setmail-partial-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_SET_MAILBOX = "opsteam@career141.com";
  const { repo } = await import("@/data/store");
  const { addClient, addPosition, desk, takeInbound } = await import("@/data/desk");
  repo.reset();
  const db0 = await desk();
  const actor = db0.members[0].id;

  const client = await addClient({
    leadId: null,
    taClientId: "ta_doreen",
    name: "Doreen",
    nameKey: "doreen",
    shortCodes: ["DOREEN"],
    stage: "active",
    billingName: "Doreen",
    billingEmail: "hr@doreen.test",
    billingAddress: "Colombo",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: actor,
  });
  const pos = await addPosition({
    requirementId: null,
    clientId: client.id,
    clientTaId: "ta_doreen",
    openingTaId: "ta_open_doreen_gm",
    title: "GM MARKETING",
    stage: "searching",
    primaryTaId: null,
    hundredPercentDay: null,
    taStatus: "open",
    jdApprovedAt: null,
    linkedInUrl: null,
    linkedInPostedAt: null,
    depthStage: null,
    shortlistedTotal: null,
    pendingCount: null,
    depthCheckedAt: null,
    handedOverAt: Date.now(),
    closedAt: null,
    ownerId: actor,
  });

  const taBody = `<table>
    <tr><th>NO</th><th>NAME</th><th>AGE</th><th>NOTICE</th><th>CURRENT COMPANY</th></tr>
    <tr><td>1</td><td>Salinda Pathirana</td><td>39</td><td>1.5 Month</td><td>JK Garments</td></tr>
    <tr><td>2</td><td>Tharindu Perera</td><td>37</td><td>1 Month</td><td>Apex Textiles</td></tr>
  </table>`;
  const now = Date.now();
  await takeInbound(
    [
      {
        providerId: "m_doreen_ta",
        mailbox: "opsteam@career141.com",
        from: "sanduni@career141.com",
        fromName: "Sanduni",
        to: ["opsteam@career141.com"],
        subject: "SET 1 - DOREEN - GM MARKETING - 2 CVs",
        body: taBody,
        receivedAt: now - 60_000,
        inReplyTo: null,
        conversationId: "conv_doreen_1",
        attachments: ["Salinda Pathirana CV.pdf", "Tharindu Perera CV.pdf"],
      },
      {
        providerId: "m_doreen_ok",
        mailbox: "opsteam@career141.com",
        from: "joborders@career141.com",
        fromName: "job orders",
        to: ["sanduni@career141.com"],
        subject: "RE: SET 1 - DOREEN - GM MARKETING - 2 CVs",
        body: "<div><p>Dear Sanduni</p><p>Tharindu Shortlsited</p><p>Thank You<br/>Best Regards,</p><p>Azeemusham Ansarideen</p><p>L : #35/1, Stubbs Place</p></div>",
        receivedAt: now,
        inReplyTo: "m_doreen_ta",
        conversationId: "conv_doreen_1",
        attachments: [],
      },
    ],
    actor,
    now,
  );

  const sets = (await desk()).clientSets.filter((s) => s.openingTaId === pos.openingTaId);
  assert.equal(sets.length, 1);
  assert.equal(sets[0].setNumber, 1);
  assert.deepEqual(
    sets[0].candidates.map((c) => c.name),
    ["Tharindu Perera"],
  );
  assert.ok(sets[0].mailWarnings?.some((w) => w.includes("Approved in part") && w.includes("Salinda Pathirana")));
});

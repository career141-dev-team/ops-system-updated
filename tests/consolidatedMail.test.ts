/**
 * Phase 5 verification: Share Consolidated Mail, HTML escaping, >3 MB Graph upload sessions (T5),
 * and immutable opsSubmissionRevisions archive (14 Dec, P5).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { repo } from "@/data/store";
import {
  CONSOLIDATED_COLUMNS,
  consolidatedDefaults,
  consolidatedMailSubject,
  consolidateSetCandidates,
  escapeHtml,
  problemWithConsolidatedMail, problemWithRowDetails,
  renderConsolidatedHtmlTable,
} from "@/lib/consolidatedMail";
import {
  attachFileViaUploadSession,
  MAX_TOTAL_PAYLOAD_BYTES,
  problemWithEmailPayload,
} from "@/lib/senders";

test("P5 HTML escaping blocks XSS in candidate names, companies, and notes", () => {
  const escaped = escapeHtml(`<script>alert("x")</script> & 'quoted'`);
  assert.equal(escaped, "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;quoted&#39;");

  const rendered = renderConsolidatedHtmlTable(
    [
      {
        applicationTaId: "app_1",
        name: "Nimal <script>Perera</script>",
        noticePeriod: "1 month",
        clientSafeNotes: "Strong & tested",
        currentCompany: `Acme "Tech"`,
        currentDesignation: "Lead Engineer",
        currentRemuneration: "LKR 450,000",
        expectedRemuneration: "LKR 550,000",
        cvFileId: "f_1",
        cvSha256: "abc123",
        sourceSetNumber: 1,
      },
    ],
    {
      clientName: "Lanka Solar",
      roleTitle: "Head of Engineering",
      contactName: "Ms. Silva",
      senderName: "Chathuta",
    },
  );
  assert.doesNotMatch(rendered.html, /<script>/i);
  assert.match(rendered.html, /Nimal &lt;script&gt;Perera&lt;\/script&gt;/);
  assert.match(rendered.html, /<table /);
  assert.match(rendered.text, /1\. Nimal <script>Perera<\/script>/);
});

test("P5 consolidates across 3+ sets, deduplicates by applicationTaId, and enforces agreement + min CVs", () => {
  const mk = (id: string, name: string, fileId: string | null = "f_" + id) => ({
    applicationTaId: id,
    name,
    fileId,
    problem: null,
    internalInterview: { by: "m1", at: 1, outcome: "pass" as const, notes: "good" },
  });

  const merged = consolidateSetCandidates([
    { setNumber: 1, candidates: [mk("a1", "Alice"), mk("a2", "Bob")] },
    { setNumber: 2, candidates: [mk("a2", "Bob Updated"), mk("a3", "Carol"), mk("a4", "Dan")] },
    { setNumber: 3, candidates: [mk("a5", "Eve")] },
  ]);

  assert.equal(merged.duplicateCount, 1);
  assert.equal(merged.candidates.length, 5);
  assert.equal(merged.candidates.find((c) => c.applicationTaId === "a2")?.name, "Bob Updated");
  assert.equal(consolidatedMailSubject("Acme Corp", "CTO"), "ACME CORP > CTO > CONSOLIDATED MAIL");

  // Unsigned agreement blocks consolidated mail (F2)
  assert.notEqual(
    problemWithConsolidatedMail({
      selectedSetCount: 3,
      candidates: merged.candidates,
      to: ["hr@acme.example"],
      agreementSigned: false,
    }),
    null,
  );
  // Signed agreement + 5 valid CVs passes
  assert.equal(
    problemWithConsolidatedMail({
      selectedSetCount: 3,
      candidates: merged.candidates,
      to: ["hr@acme.example"],
      minimum: 5,
      requireInternalInterview: true,
      agreementSigned: true,
    }),
    null,
  );
});

test("T5 payload preflight blocks >25 MB total payload, empty files, and invalid common CC", () => {
  assert.match(
    problemWithEmailPayload({
      to: ["hr@acme.example"],
      commonCc: "not-an-email",
    }) ?? "",
    /common CC/i,
  );
  assert.match(
    problemWithEmailPayload({
      to: ["hr@acme.example"],
      attachments: [{ name: "empty.pdf", bytes: new Uint8Array(0) }],
    }) ?? "",
    /empty/i,
  );
  assert.match(
    problemWithEmailPayload(
      {
        to: ["hr@acme.example"],
        attachments: [{ name: "huge.pdf", bytes: new Uint8Array(100) }],
      },
      50,
    ) ?? "",
    /exceed/i,
  );
  assert.equal(
    problemWithEmailPayload(
      {
        to: ["hr@acme.example"],
        commonCc: "opsteam@career141.com",
        attachments: [{ name: "cv.pdf", bytes: new Uint8Array(1024) }],
      },
      MAX_TOTAL_PAYLOAD_BYTES,
    ),
    null,
  );
});

test("T5 attachFileViaUploadSession creates a Graph upload session and uploads chunks with Content-Range", async () => {
  const calls: { url: string; method: string; range?: string }[] = [];
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url: u, method, range: headers["content-range"] });
    if (u.endsWith("/createUploadSession")) {
      return new Response(JSON.stringify({ uploadUrl: "https://upload.example.test/session-1" }), { status: 201 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 201 });
  }) as unknown as typeof fetch;

  const bytes = new Uint8Array(25);
  const res = await attachFileViaUploadSession(
    "https://graph.microsoft.com/v1.0/users/ops%40career141.com",
    "draft_123",
    { name: "portfolio.pdf", mime: "application/pdf", bytes },
    { authorization: "Bearer test", "content-type": "application/json" },
    AbortSignal.timeout(5000),
    mockFetch,
    10, // 3 chunks: 0-9, 10-19, 20-24
  );
  assert.equal(res.ok, true);
  assert.equal(calls.length, 4);
  assert.equal(calls[0]?.method, "POST");
  assert.match(calls[0]?.url ?? "", /\/createUploadSession$/);
  assert.equal(calls[1]?.range, "bytes 0-9/25");
  assert.equal(calls[2]?.range, "bytes 10-19/25");
  assert.equal(calls[3]?.range, "bytes 20-24/25");
});

test("P5 immutable submission revisions persist and read back per position", () => {
  repo.reset();
  const created = repo.createSubmissionRevision(
    {
      positionId: "pos_test_1",
      clientId: "cli_test_1",
      revisionNumber: 1,
      setIds: ["set_1", "set_2", "set_3"],
      subject: "ACME > CTO > CONSOLIDATED MAIL",
      to: ["hr@acme.example"],
      cc: [],
      htmlSnapshot: "<table></table>",
      textSnapshot: "1. Alice",
      rows: [
        {
          applicationTaId: "app_1",
          name: "Alice",
          noticePeriod: "1 month",
          clientSafeNotes: "Strong",
          currentCompany: "TechCo",
          currentDesignation: "VP Eng",
          currentRemuneration: "LKR 500k",
          expectedRemuneration: "LKR 600k",
          cvFileId: "f_1",
          cvSha256: "deadbeef",
          sourceSetNumber: 1,
        },
      ],
      messageId: "msg_1",
      createdBy: "m_1",
    },
    "m_1",
  );
  assert.ok(created.id);
  const list = repo.submissionRevisionsByPosition("pos_test_1");
  assert.equal(list.length, 1);
  assert.equal(list[0]?.rows[0]?.cvSha256, "deadbeef");
});

test("a combined email is refused while a column would go out blank", () => {
  const row = { name: "Nimal", noticePeriod: "1 month", currentCompany: "Acme", currentDesignation: "Lead", currentRemuneration: "LKR 1", expectedRemuneration: "LKR 2" };
  assert.equal(problemWithRowDetails([row]), null);
  assert.equal(problemWithRowDetails([{ ...row, currentCompany: " ", expectedRemuneration: "" }]), "Fill in the current company, expected pay for Nimal.");
});

// 21 Dec (Asma, D6): the eight columns, each in its own cell, filled from what the set already holds.
test("the consolidated mail has Asma's eight columns in order, none merged", () => {
  const rendered = renderConsolidatedHtmlTable(
    [
      {
        applicationTaId: "app_1",
        name: "Sample One",
        noticePeriod: "1 month",
        clientSafeNotes: "",
        currentCompany: "Sample Co",
        currentDesignation: "Lead",
        currentRemuneration: "LKR 1",
        expectedRemuneration: "LKR 2",
        cvFileId: "f_1",
        cvSha256: null,
        sourceSetNumber: 1,
      },
    ],
    { clientName: "Sample Client", roleTitle: "Lead", contactName: "", senderName: "Sample Sender" },
  );
  const heads = [...rendered.html.matchAll(/<th [^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(heads, [...CONSOLIDATED_COLUMNS]);
  const cells = [...rendered.html.matchAll(/<td [^>]*>(.*?)<\/td>/g)].map((m) => m[1]);
  assert.deepEqual(cells, ["1", "<strong>Sample One</strong>", "1 month", "—", "Sample Co", "Lead", "LKR 1", "LKR 2"]);
  assert.match(rendered.text, /1\. Sample One \| NOTICE: 1 month \| NOTES: — \| CURRENT COMPANY: Sample Co/);
  assert.equal(consolidatedMailSubject("Sample Client", "Lead"), "SAMPLE CLIENT > LEAD > CONSOLIDATED MAIL");
});

test("the mail's boxes start with what the set holds, trimmed, blank when nothing is known", () => {
  assert.deepEqual(
    consolidatedDefaults({ notice: " 1 month ", notes: "Strong", currentCompany: "Sample Co", currentDesignation: "Lead", currentRemuneration: "LKR 1", expectedRemuneration: "LKR 2" }),
    { notice: "1 month", notes: "Strong", company: "Sample Co", designation: "Lead", currentRem: "LKR 1", expectedRem: "LKR 2" },
  );
  assert.deepEqual(consolidatedDefaults({}), { notice: "", notes: "", company: "", designation: "", currentRem: "", expectedRem: "" });
});

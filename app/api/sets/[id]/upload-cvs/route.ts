import { NextResponse } from "next/server";

import { cvText } from "@/data/cvText";
import { addFile, clientSetIn, desk, patchClientSet, patchPosition } from "@/data/desk";
import { putBytes } from "@/data/fileStore";
import { nationalityOf, readCv } from "@/lib/cvParse";
import { mimeFor, safeName, setCvKey, sha256 } from "@/lib/files";
import { problemWithCv, problemWithCvBytes } from "@/lib/hiring";
import { candidatesForPosition, taApplicationsFor } from "@/lib/positionCandidates";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { canChangeSet, MAX_SET_CVS, planCvUpload } from "@/lib/setMembers";

/**
 * Chunked bulk CV upload endpoint for manual sets (16 Dec — supports 50–100 CVs per set).
 *
 * Accepts one batch of PDF/DOC/DOCX files + `extractRelevant` ("1" | "0"):
 * - When `extractRelevant === "1"`: runs fast, zero-AI local extraction (`cvText` + `readCv`)
 *   for relevant contact/nationality fields when readable, never failing on scanned PDFs.
 * - When `extractRelevant === "0"`: skips extraction completely (fast mode for 50+ CVs);
 *   names come from filenames and Ops can edit any missing detail inside the candidate profile.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const member = await currentMember();
  if (!member) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  if (!can(member, "client.manage")) {
    return NextResponse.json({ ok: false, error: refusal("client.manage") }, { status: 403 });
  }

  const { id: setId } = await context.params;
  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) return NextResponse.json({ ok: false, error: "That set could not be found." }, { status: 404 });
  if (!canChangeSet(set.state)) {
    return NextResponse.json(
      { ok: false, error: "That set has already been sent; it is kept as the record of what the client received." },
      { status: 400 },
    );
  }

  const position = db.positions.find((p) => p.openingTaId === set.openingTaId);
  if (!position) {
    return NextResponse.json({ ok: false, error: "The position for this set could not be found." }, { status: 404 });
  }

  const formData = await request.formData();
  const extractRelevant = String(formData.get("extractRelevant") ?? "0") === "1";
  const uploads = formData
    .getAll("cvs")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (uploads.length === 0) {
    return NextResponse.json({ ok: false, error: "Choose at least one PDF or Word CV." }, { status: 400 });
  }
  if (set.candidates.length + uploads.length > MAX_SET_CVS) {
    return NextResponse.json(
      { ok: false, error: `A set can hold up to ${MAX_SET_CVS} CVs (this set already has ${set.candidates.length}).` },
      { status: 400 },
    );
  }

  const sets = db.clientSets.filter((s) => s.openingTaId === set.openingTaId);
  const people = candidatesForPosition(db, position, sets, await taApplicationsFor(position.openingTaId));
  const kept = new Set([
    ...sets.flatMap((s) => s.candidates.map((c) => c.fileId)),
    ...(position.manualCandidates ?? []).map((m) => m.cvFileId),
  ]);

  const files = await Promise.all(
    uploads.map(async (f) => {
      const bytes = new Uint8Array(await f.arrayBuffer());
      return {
        name: f.name,
        bytes,
        hash: sha256(bytes),
        problem: problemWithCv(f) ?? problemWithCvBytes(bytes),
      };
    }),
  );

  const plan = planCvUpload(files, {
    names: people.map((p) => p.name),
    hashes: db.files.filter((f) => kept.has(f.id)).map((f) => f.sha256),
  });
  const skipped = [...plan.skipped];

  const manual = [...(position.manualCandidates ?? [])];
  const candidates = [...set.candidates];
  const stamp = Date.now().toString(36);
  let extractedCount = 0;

  for (const [i, file] of plan.add.entries()) {
    try {
      let personName = file.person;
      let email = "";
      let phone = "";
      let nationality = "";
      let currentDesignation = "";

      if (extractRelevant) {
        try {
          const { text } = await cvText(file.bytes, file.name);
          if (text && text.trim().length >= 40) {
            const parsed = readCv(text);
            if (parsed.fields.email) email = parsed.fields.email;
            if (parsed.fields.phone) phone = parsed.fields.phone;
            if (parsed.fields.targetPosition) currentDesignation = parsed.fields.targetPosition;
            const nat = nationalityOf(text);
            if (nat) nationality = nat;
            if (parsed.fields.name && parsed.fields.name.length >= 3 && personName.length < 3) {
              personName = parsed.fields.name;
            }
            if (email || phone || nationality || currentDesignation) extractedCount++;
          }
        } catch {
          // Scanned or unreadable CV never blocks upload; missing details can be edited in the profile.
        }
      }

      const fileName = safeName(personName + " - " + file.name);
      const key = setCvKey(position, set.setNumber, fileName, Date.now() + i);
      const mime = mimeFor(file.name);
      await putBytes(key, file.bytes, mime);
      const row = await addFile({
        kind: "cv",
        key,
        name: fileName,
        size: file.bytes.byteLength,
        mime,
        sha256: file.hash,
        subjectType: "clientSet",
        subjectId: set.id,
        madeFrom: null,
        uploadedBy: member.id,
      });
      const id = "mc_" + stamp + "_" + i;
      manual.push({
        id,
        name: personName,
        email,
        phone,
        note: "",
        cvFileId: row.id,
        addedBy: member.id,
        at: Date.now(),
      });
      candidates.push({
        applicationTaId: "manual:" + id,
        name: personName,
        fileId: row.id,
        problem: null,
        shortlistStage: "internal",
        ...(nationality ? { nationality } : {}),
        ...(currentDesignation ? { currentDesignation } : {}),
      });
    } catch (error) {
      console.error("Batch CV upload failed for", file.name, error);
      skipped.push({ name: file.name, why: "the file store would not keep it" });
    }
  }

  const added = candidates.length - set.candidates.length;
  if (added > 0) {
    await patchPosition(position.id, { manualCandidates: manual }, member.id, "position.candidateAddedByHand", added + " from CVs");
    await patchClientSet(set.id, { candidates }, member.id, "clientSet.candidateAdded", added + " CVs uploaded");
  }

  return NextResponse.json({
    ok: true,
    added,
    extractedCount,
    skipped,
    totalInSet: candidates.length,
  });
}

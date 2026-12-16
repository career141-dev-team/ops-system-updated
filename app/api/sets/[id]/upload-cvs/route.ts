import { NextResponse } from "next/server";

import { cvText } from "@/data/cvText";
import { addFile, clientSetIn, desk, patchClientSet, patchPosition } from "@/data/desk";
import { putBytes } from "@/data/fileStore";
import { boxToSetFields, nationalityOf, readHandCv } from "@/lib/cvParse";
import { mimeFor, safeName, setCvKey, sha256 } from "@/lib/files";
import { problemWithCv, problemWithCvBytes } from "@/lib/hiring";
import { candidatesForPosition, taApplicationsFor } from "@/lib/positionCandidates";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { canChangeSet, looksLikeName, MAX_SET_CVS, openingKey, planCvUpload } from "@/lib/setMembers";

/**
 * Chunked bulk CV upload endpoint for manual sets (16 Dec — supports 50–100 CVs per set).
 *
 * Accepts one batch of PDF/DOC/DOCX files and `ta` (the TA person working on the position). Every CV is read
 * (no AI): the name, email and phone from its own text, and the green CAREER141 box's details into the set row.
 * A scanned CV has no text, so its name comes from the file name and the rest is typed on the candidate's page.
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

  const position = db.positions.find((p) => openingKey(p) === set.openingTaId);
  if (!position) {
    return NextResponse.json({ ok: false, error: "The position for this set could not be found." }, { status: 404 });
  }

  const formData = await request.formData();
  const ta = String(formData.get("ta") ?? "").trim().slice(0, 80);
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
  // A name read from a CV can be somebody already here even when the file name was not.
  const taken = new Set(people.map((p) => p.name.toLowerCase()));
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
      let fromBox: ReturnType<typeof boxToSetFields> = {};
      try {
        const { text } = await cvText(file.bytes, file.name);
        const read = readHandCv(text);
        if (!read.scanned) {
          // The CV's own name when it reads as one; else the file's, which a person can correct on the set.
          if (looksLikeName(read.name)) personName = read.name;
          email = read.email;
          phone = read.phone;
          nationality = nationalityOf(text);
          fromBox = boxToSetFields(read.box);
          extractedCount++;
        }
      } catch {
        // A CV that cannot be read is still kept; its details are typed on the candidate's page.
      }
      if (taken.has(personName.toLowerCase())) {
        skipped.push({ name: file.name, why: personName + " is already on this position" });
        continue;
      }
      taken.add(personName.toLowerCase());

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
        ...fromBox,
        ...(ta ? { taName: ta } : {}),
      });
    } catch (error) {
      console.error("Batch CV upload failed for", file.name, error);
      skipped.push({ name: file.name, why: "the file store would not keep it" });
    }
  }

  const added = candidates.length - set.candidates.length;
  if (added > 0) {
    await patchPosition(position.id, { manualCandidates: manual }, member.id, "position.candidateAddedByHand", added + " from CVs");
    await patchClientSet(set.id, { candidates, ...(ta && !set.sentByTa ? { sentByTa: ta } : {}) }, member.id, "clientSet.candidateAdded", added + " CVs uploaded");
  }

  return NextResponse.json({
    ok: true,
    added,
    extractedCount,
    skipped,
    totalInSet: candidates.length,
  });
}

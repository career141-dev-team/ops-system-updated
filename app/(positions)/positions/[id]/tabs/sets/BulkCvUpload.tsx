"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { panelInput, pillPrimary } from "@/app/ui/figma";
import { batchFilesForUpload, MAX_SET_CVS, SET_UPLOAD_LIMITS } from "@/lib/setMembers";

/**
 * Uploads CVs into a set (16 Dec, owner): pick the files, the set (one not sent, or a new one) and the TA person
 * working on the position. Every CV is read on the server: name, email, phone and the green CAREER141 box.
 * Large selections go in sequential batches (<= 8 files / <= 15 MB each) so no request passes the 26 MB limit.
 */
export default function BulkCvUpload({
  positionId,
  sets,
  allowNew,
  nextSet,
  taPeople,
  defaultTa,
  startNew = false,
}: {
  positionId: string;
  /** The sets it may go into: not sent, not withdrawn. */
  sets: { id: string; setNumber: number; count: number }[];
  allowNew: boolean;
  nextSet: number;
  taPeople: string[];
  defaultTa: string;
  /** Open with "A new set" chosen (the Create Set button). */
  startNew?: boolean;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [setChoice, setSetChoice] = useState(startNew && allowNew ? "new" : (sets[0]?.id ?? "new"));
  const [ta, setTa] = useState(defaultTa);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; setNumber: number | null; skipped: { name: string; why: string }[]; error?: string } | null>(null);

  const chosen = sets.find((s) => s.id === setChoice) ?? null;
  const remaining = Math.max(0, MAX_SET_CVS - (chosen?.count ?? 0));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files.length || busy) return;
    if (files.length > remaining) {
      setResult({ added: 0, setNumber: chosen?.setNumber ?? null, skipped: [], error: `You chose ${files.length} files, but the set has room for ${remaining} more (at most ${MAX_SET_CVS}).` });
      return;
    }
    setBusy(true);
    setResult(null);
    let added = 0;
    const skipped: { name: string; why: string }[] = [];
    let setId = chosen?.id ?? null;
    let setNumber = chosen?.setNumber ?? null;
    try {
      if (!setId) {
        setProgress("Making the new set…");
        const made = (await (await fetch(`/api/positions/${encodeURIComponent(positionId)}/sets`, { method: "POST" })).json()) as { ok?: boolean; id?: string; setNumber?: number; error?: string };
        if (!made.ok || !made.id) {
          setResult({ added: 0, setNumber: null, skipped: [], error: made.error ?? "The new set could not be made." });
          return;
        }
        [setId, setNumber] = [made.id, made.setNumber ?? null];
      }
      const batches = batchFilesForUpload(files);
      let processed = 0;
      for (const [i, batch] of batches.entries()) {
        setProgress(`Reading and saving batch ${i + 1} of ${batches.length} (${processed} of ${files.length} CVs)…`);
        const fd = new FormData();
        fd.set("ta", ta);
        for (const f of batch) fd.append("cvs", f);
        const res = await fetch(`/api/sets/${encodeURIComponent(setId)}/upload-cvs`, { method: "POST", body: fd });
        const data = (await res.json()) as { ok?: boolean; added?: number; skipped?: { name: string; why: string }[]; error?: string };
        if (!res.ok || !data.ok) {
          setResult({ added, setNumber, skipped, error: data.error ?? `Batch ${i + 1} could not be saved (${res.status}). The batches before it were saved.` });
          return;
        }
        added += data.added ?? 0;
        skipped.push(...(data.skipped ?? []));
        processed += batch.length;
      }
      setFiles([]);
      setResult({ added, setNumber, skipped });
      // Straight to the set, where the CVs now are.
      router.push(`/positions/${encodeURIComponent(positionId)}?view=sets&set=${setNumber ?? ""}`);
    } catch {
      setResult({ added, setNumber, skipped, error: "The connection dropped while uploading. The batches already sent were saved." });
    } finally {
      setBusy(false);
      setProgress(null);
      router.refresh();
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="t-small text-ink-2">CVs {files.length > 0 ? `(${files.length} chosen)` : ""}</span>
        <input type="file" multiple required accept=".pdf,.doc,.docx" disabled={busy} onChange={(e) => (setFiles(e.target.files ? Array.from(e.target.files) : []), setResult(null))} className="t-small" />
        <span className="t-small text-ink-3">{SET_UPLOAD_LIMITS} Each CV is read for the name, email, phone and the green CAREER141 box.</span>
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-2">Set</span>
          <select value={setChoice} onChange={(e) => setSetChoice(e.target.value)} disabled={busy} className={panelInput}>
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                Set {s.setNumber} ({s.count} CV{s.count === 1 ? "" : "s"})
              </option>
            ))}
            {allowNew && <option value="new">A new set (set {nextSet})</option>}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-2">TA person on this position</span>
          {/* Typed as well as picked: with the TA link down the list is empty, and that is when CVs come by hand. */}
          <input value={ta} onChange={(e) => setTa(e.target.value)} disabled={busy} list={"ta-people-" + positionId} maxLength={80} placeholder="Pick or type a name" className={panelInput} />
          <datalist id={"ta-people-" + positionId}>
            {[...new Set([defaultTa, ...taPeople].filter(Boolean))].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
      </div>
      <button type="submit" disabled={busy || files.length === 0} className={pillPrimary + " self-start" + (busy || files.length === 0 ? " opacity-50" : "")}>
        {busy ? "Uploading…" : files.length ? `Upload ${files.length} CV${files.length === 1 ? "" : "s"}` : "Upload CVs"}
      </button>
      {progress && (
        <p role="status" className="t-small rounded-[12px] bg-sunk px-3 py-2 text-ink">
          {progress}
        </p>
      )}
      {result && (
        <div role="status" className={"t-small rounded-[12px] px-3 py-2 " + (result.error ? "bg-danger/10 text-danger" : "bg-brand-tint text-ink")}>
          <p>{result.error ?? `Added ${result.added} CV${result.added === 1 ? "" : "s"} to set ${result.setNumber}. Check each one: the details are read from the CV.`}</p>
          {result.skipped.length > 0 && (
            <p className="mt-1 text-ink-2">
              Not added: {result.skipped.slice(0, 5).map((s) => `${s.name} (${s.why})`).join("; ")}
              {result.skipped.length > 5 ? `, and ${result.skipped.length - 5} more` : ""}
            </p>
          )}
        </div>
      )}
    </form>
  );
}

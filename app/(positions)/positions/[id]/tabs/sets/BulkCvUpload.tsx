"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { pillPrimary } from "@/app/ui/figma";
import { batchFilesForUpload, MAX_SET_CVS, SET_UPLOAD_LIMITS } from "@/lib/setMembers";

/**
 * Client-side batched CV uploader for manual sets (16 Dec — supports 50–100 CVs per set).
 * Splits large selections into safe sequential batches (<= 8 files / <= 15 MB each) so uploads
 * never hit the 26 MB request limit, with optional fast local extraction for relevant details.
 */
export default function BulkCvUpload({
  setId,
  setNumber,
  currentCount,
}: {
  setId: string;
  setNumber: number;
  currentCount: number;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [extractRelevant, setExtractRelevant] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; skipped: { name: string; why: string }[]; error?: string } | null>(null);

  const remaining = Math.max(0, MAX_SET_CVS - currentCount);

  const onPick = (list: FileList | null) => {
    const picked = list ? Array.from(list) : [];
    setFiles(picked);
    setResult(null);
    // Fast mode by default for large sets (>15 CVs) so 50+ CVs upload in seconds without heavy parsing.
    setExtractRelevant(picked.length > 0 && picked.length <= 15);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files.length || busy) return;
    if (files.length > remaining) {
      setResult({
        added: 0,
        skipped: [],
        error: `You selected ${files.length} files, but this set has room for ${remaining} more (max ${MAX_SET_CVS}).`,
      });
      return;
    }

    setBusy(true);
    setResult(null);
    const batches = batchFilesForUpload(files);
    let totalAdded = 0;
    const allSkipped: { name: string; why: string }[] = [];
    let processed = 0;

    try {
      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        setProgress(
          `Uploading batch ${i + 1} of ${batches.length} (${processed} / ${files.length} CVs)…`,
        );
        const fd = new FormData();
        fd.set("extractRelevant", extractRelevant ? "1" : "0");
        for (const f of batch) fd.append("cvs", f);

        const res = await fetch(`/api/sets/${encodeURIComponent(setId)}/upload-cvs`, {
          method: "POST",
          body: fd,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          added?: number;
          skipped?: { name: string; why: string }[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setResult({
            added: totalAdded,
            skipped: allSkipped,
            error: data.error ?? `Upload failed on batch ${i + 1} (${res.status}).`,
          });
          setBusy(false);
          setProgress(null);
          if (totalAdded > 0) router.refresh();
          return;
        }
        totalAdded += data.added ?? 0;
        if (Array.isArray(data.skipped)) allSkipped.push(...data.skipped);
        processed += batch.length;
      }

      setFiles([]);
      setResult({ added: totalAdded, skipped: allSkipped });
      router.refresh();
    } catch {
      setResult({
        added: totalAdded,
        skipped: allSkipped,
        error: "Network error while uploading CVs. Any completed batches were saved.",
      });
      if (totalAdded > 0) router.refresh();
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-[18px] border border-rule px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="t-small font-medium text-ink">
            Upload CVs to Set {setNumber} {files.length > 0 ? `(${files.length} selected)` : ""}
          </span>
          <input
            type="file"
            multiple
            accept=".pdf,.doc,.docx"
            disabled={busy}
            onChange={(e) => onPick(e.target.files)}
            className="t-small"
          />
          <span className="t-small text-ink-3">{SET_UPLOAD_LIMITS}</span>
        </label>
        <button type="submit" disabled={busy || files.length === 0} className={pillPrimary + (busy || files.length === 0 ? " opacity-50" : "")}>
          {busy ? "Uploading…" : files.length > 0 ? `Upload ${files.length} CV${files.length === 1 ? "" : "s"}` : "Upload"}
        </button>
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 t-small text-ink-2">
        <input
          type="checkbox"
          checked={extractRelevant}
          disabled={busy}
          onChange={(e) => setExtractRelevant(e.target.checked)}
          className="accent-ink"
        />
        <span>
          Extract basic details (email, phone, role, nationality) from CVs — auto-off above 15 CVs for speed; missing details can always be edited in the candidate profile
        </span>
      </label>

      {progress && (
        <p role="status" className="t-small rounded-[12px] bg-sunk px-3 py-2 text-ink">
          {progress}
        </p>
      )}

      {result && (
        <div className={"t-small rounded-[12px] px-3 py-2 " + (result.error ? "bg-danger/10 text-danger" : "bg-brand-tint text-ink")}>
          {result.error ? (
            <p>{result.error}</p>
          ) : (
            <p>
              Added {result.added} CV{result.added === 1 ? "" : "s"} to Set {setNumber}. Click any candidate to view or edit their details.
            </p>
          )}
          {result.skipped.length > 0 && (
            <p className="mt-1 text-ink-2">
              Skipped {result.skipped.length}: {result.skipped.slice(0, 5).map((s) => `${s.name} (${s.why})`).join("; ")}
              {result.skipped.length > 5 ? ` +${result.skipped.length - 5} more` : ""}
            </p>
          )}
        </div>
      )}
    </form>
  );
}

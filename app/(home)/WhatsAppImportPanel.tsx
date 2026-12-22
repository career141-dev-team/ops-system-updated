import Link from "next/link";

import {
  analyseWhatsAppImportAction,
  applyWhatsAppFindingAction,
  confirmWhatsAppShortlistAction,
  purgeWhatsAppImportAction,
  uploadWhatsAppExportAction,
} from "@/app/actions/whatsappImports";
import FilePicker from "@/app/ui/FilePicker";
import { Card, EmptyState, panelInput, pillGhost, pillPrimary } from "@/app/ui/figma";
import type { OpsClient, OpsClientSet, OpsPosition, OpsWhatsAppImport } from "@/data/types";
import { CHAT_KINDS, chatKindLabel, TEXT_ONLY_LINE } from "@/lib/whatsappChatKind";
import { buildInternalCandidatePool, matchShortNamesToInternalShortlist } from "@/lib/whatsappMatcher";

const STATUS_BADGE: Record<OpsWhatsAppImport["status"], string> = {
  previewed: "bg-info/15 text-info",
  analysing: "bg-warn/15 text-warn",
  reviewed: "bg-brand/15 text-brand",
  failed: "bg-danger/12 text-danger",
  purged: "bg-sunk text-ink-3",
};

/**
 * Upload-only WhatsApp chat export & AI evidence review workspace (14 Dec, Phase 4 — P4b).
 * Never connects to live WhatsApp; all suggestions require human review before creating tasks.
 */
export function WhatsAppImportPanel({
  imports,
  selectedId,
  clients,
  positions,
  clientSets = [],
  aiKeyReady,
  baseHref = "/mail?view=whatsapp",
}: {
  imports: OpsWhatsAppImport[];
  selectedId: string | null;
  clients: OpsClient[];
  positions: OpsPosition[];
  clientSets?: OpsClientSet[];
  aiKeyReady: boolean;
  baseHref?: string;
}) {
  const active = (selectedId ? imports.find((i) => i.id === selectedId) : imports[0]) ?? null;
  const candidatePool = active
    ? buildInternalCandidatePool(
        { positions, clientSets },
        { clientId: active.clientId, positionId: active.positionId },
      )
    : [];

  return (
    <div className="flex flex-col gap-5">
      <Card
        title="Upload WhatsApp chat export (.txt or .zip)"
        sub="Upload-only: export a chat without media from WhatsApp, upload it in the box for its group, preview parsed messages, and review cited AI suggestions before any task is created."
        right={
          <span className="rounded-full bg-sunk px-3 py-1 text-[12px] font-medium text-ink-2">
            Upload-only · No live WhatsApp
          </span>
        }
      >
        <p className="rounded-[12px] bg-warn/10 px-3.5 py-2.5 t-small text-warn">{TEXT_ONLY_LINE}</p>
        {/* Two boxes (21 Dec, Asma): an internal instruction and a client's query are never mixed. */}
        <div className="grid gap-4 pg-lg:grid-cols-2">
          {CHAT_KINDS.map(({ kind, title }) => (
            <form key={kind} action={uploadWhatsAppExportAction} className="grid gap-3 rounded-[16px] border border-rule p-4 md:grid-cols-2">
              <input type="hidden" name="back" value={baseHref} />
              <input type="hidden" name="chatKind" value={kind} />
              <p className="t-body-m text-ink md:col-span-2">{title}</p>
              <label className="flex flex-col gap-1 md:col-span-2">
                <span className="t-small text-ink-3">WhatsApp export file (.txt or .zip, max 25 MB) *</span>
                <FilePicker name="file" accept=".txt,.zip" required />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Chat label</span>
                <input name="chatLabel" placeholder={kind === "internal" ? "e.g. Ops team group" : "e.g. Sample Client - Hiring Group"} className={panelInput} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Export timezone (used for &ldquo;tomorrow&rdquo;)</span>
                <input name="timezone" defaultValue="Asia/Colombo" className={panelInput} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Linked client (optional)</span>
                <select name="clientId" defaultValue="" className={panelInput}>
                  <option value="">None</option>
                  {clients.slice(0, 50).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Linked position (optional)</span>
                <select name="positionId" defaultValue="" className={panelInput}>
                  <option value="">None</option>
                  {positions.slice(0, 50).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="md:col-span-2 pt-1">
                <button type="submit" className={pillPrimary}>
                  Upload &amp; preview chat
                </button>
              </div>
            </form>
          ))}
        </div>
      </Card>

      <div className="grid items-start gap-5 pg-lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Previous uploads list */}
        <Card title="Uploaded chats" sub={`${imports.length} recent export(s)`}>
          {imports.length === 0 ? (
            <EmptyState icon="file" title="No chats uploaded yet.">
              Upload a WhatsApp .txt or .zip export above to preview and analyse it.
            </EmptyState>
          ) : (
            <div className="flex flex-col divide-y divide-rule">
              {imports.map((imp) => {
                const pending = imp.findings.filter((f) => f.decision === "pending").length;
                const isSelected = active?.id === imp.id;
                return (
                  <Link
                    key={imp.id}
                    href={`${baseHref}&import=${imp.id}`}
                    className={
                      "-mx-2 flex flex-col gap-1 rounded-[12px] px-2.5 py-3 hover:bg-sunk " +
                      (isSelected ? "bg-sunk" : "")
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="t-body-m truncate text-ink">{imp.chatLabel}</span>
                      <span className={"shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium " + STATUS_BADGE[imp.status]}>
                        {imp.status}
                      </span>
                    </div>
                    <p className="t-small text-ink-3">
                      {chatKindLabel(imp.chatKind)} · {imp.messageCount} msgs · {imp.senders.length} senders
                      {pending > 0 ? ` · ${pending} to review` : ""}
                    </p>
                    {imp.lastMessageAt && <p className="t-small text-ink-3">Last msg: {imp.lastMessageAt}</p>}
                  </Link>
                );
              })}
            </div>
          )}
        </Card>

        {/* Active upload preview & AI findings review */}
        {active ? (
          <div className="flex flex-col gap-5">
            <Card
              title={active.chatLabel}
              sub={`${chatKindLabel(active.chatKind)} · ${active.fileName} · ${active.messageCount} messages · ${active.timezone}`}
              right={
                <span className={"rounded-full px-3 py-1 text-[12px] font-medium " + STATUS_BADGE[active.status]}>
                  {active.status}
                </span>
              }
            >
              <div className="flex flex-wrap gap-3 text-[12px] text-ink-3">
                <span>
                  Period: <strong className="text-ink">{active.firstMessageAt ?? "—"} → {active.lastMessageAt ?? "—"}</strong>
                </span>
                <span>
                  Participants: <strong className="text-ink">{active.senders.join(", ") || "None detected"}</strong>
                </span>
                {active.omittedMediaCount > 0 && (
                  <span>
                    Omitted media: <strong className="text-ink">{active.omittedMediaCount}</strong>
                  </span>
                )}
              </div>

              {active.parseWarnings.length > 0 && (
                <div className="rounded-[12px] bg-warn/10 px-3.5 py-2.5 text-[12px] text-warn">
                  {active.parseWarnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              {active.summary && (
                <div className="rounded-[14px] bg-sunk px-4 py-3 text-[13px] text-ink">
                  <p className="t-small font-medium text-ink-3">
                    AI Summary {active.modelUsed ? `(${active.modelUsed})` : ""} · {active.chunksDone}/{active.chunksTotal} chunk(s)
                  </p>
                  <p className="mt-1">{active.summary}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {active.status !== "purged" && (
                  <form action={analyseWhatsAppImportAction}>
                    <input type="hidden" name="importId" value={active.id} />
                    <input type="hidden" name="back" value={baseHref} />
                    <button type="submit" disabled={!aiKeyReady} className={pillPrimary + (!aiKeyReady ? " opacity-50" : "")}>
                      {active.status === "reviewed" ? "Re-run AI analysis" : "Analyse with AI"}
                    </button>
                  </form>
                )}
                {active.status !== "purged" && (
                  <form action={purgeWhatsAppImportAction}>
                    <input type="hidden" name="importId" value={active.id} />
                    <input type="hidden" name="back" value={baseHref} />
                    <button type="submit" className={pillGhost}>
                      Purge raw file
                    </button>
                  </form>
                )}
                {!aiKeyReady && (
                  <span className="t-small text-ink-3">No AI model key configured on this machine; preview stays available.</span>
                )}
              </div>
            </Card>

            <Card
              title={`Evidence-backed findings (${active.findings.length})`}
              sub="Every proposal cites the exact chat message. Nothing changes in Ops until you confirm."
            >
              {active.findings.length === 0 ? (
                <p className="t-small text-ink-3">
                  {active.status === "previewed"
                    ? "Click Analyse with AI above to extract commitments, interview changes, CV feedback and blockers."
                    : "No actionable findings to review."}
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-rule">
                  {active.findings.map((f) => (
                    <div key={f.id} className="flex flex-col gap-2.5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
                            {f.category.replace(/_/g, " ")}
                          </span>
                          <span className="t-body-m text-ink">{f.title}</span>
                          <span className="rounded-full bg-info/15 px-2 py-0.5 text-[11px] font-medium text-info">
                            {f.confidence}
                          </span>
                        </div>
                        <span className="t-small text-ink-3">
                          {f.decision === "confirmed" ? "Task created" : f.decision === "dismissed" ? "Dismissed" : "Pending review"}
                        </span>
                      </div>

                      <p className="t-small text-ink-2">{f.proposedAction}</p>

                      {/* Side-by-side exact cited evidence */}
                      <blockquote className="rounded-[12px] border-l-2 border-ink/30 bg-sunk/70 px-3.5 py-2 text-[12px] text-ink-2">
                        <span className="font-medium text-ink">{f.speaker}</span> · {f.localTime}: &ldquo;{f.excerpt}&rdquo;
                      </blockquote>

                      {f.uncertainty && <p className="t-small text-warn">Uncertainty: {f.uncertainty}</p>}

                      {f.decision === "pending" ? (
                        <div className="flex flex-col gap-2.5 pt-1">
                          {f.category === "client_shortlist" && (f.candidateNames?.length ?? 0) > 0 && candidatePool.length > 0 && (
                            <form
                              action={confirmWhatsAppShortlistAction}
                              className="flex flex-col gap-2.5 rounded-[14px] border border-brand/25 bg-brand-tint/40 p-3.5"
                            >
                              <input type="hidden" name="importId" value={active.id} />
                              <input type="hidden" name="findingId" value={f.id} />
                              <input type="hidden" name="back" value={baseHref} />
                              <input type="hidden" name="interviewDate" value={f.interviewDate ?? ""} />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="t-micro text-brand">
                                  SHORTLIST NAME MATCHING · {f.round ? `ROUND ${f.round}` : "INTERVIEW"}
                                  {f.interviewDate ? ` · ${f.interviewDate}` : ""}
                                </span>
                                <span className="t-small text-ink-3">Due today (calling happens today)</span>
                              </div>
                              <div className="flex flex-col gap-2">
                                {matchShortNamesToInternalShortlist(f.candidateNames ?? [], candidatePool).map((m) => (
                                  <div key={m.query} className="flex flex-wrap items-center gap-2 rounded-[10px] bg-surface px-3 py-2 t-small">
                                    <span className="font-medium text-ink">&ldquo;{m.query}&rdquo; →</span>
                                    {m.status === "exact" ? (
                                      <>
                                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink">
                                          <input
                                            type="checkbox"
                                            name="pick"
                                            value={`${m.match.positionId}|${m.match.setId}|${m.match.applicationTaId}`}
                                            defaultChecked
                                            className="accent-ink"
                                          />
                                          <strong>{m.match.fullName}</strong>
                                          <span className="text-ink-3">
                                            (SET {m.match.setNumber} · {m.match.positionTitle})
                                          </span>
                                        </label>
                                        {m.match.fileId && (
                                          <a
                                            href={`/api/files/${m.match.fileId}/view`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-brand hover:underline"
                                          >
                                            Open CV
                                          </a>
                                        )}
                                        {m.match.phone && (
                                          <a
                                            href={`tel:${m.match.phone.replace(/\s+/g, "")}`}
                                            className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink hover:underline"
                                          >
                                            Call {m.match.phone}
                                          </a>
                                        )}
                                      </>
                                    ) : (
                                      <>
                                        <span className="text-warn">
                                          {m.status === "ambiguous" ? "Multiple matches — pick one:" : "Not found — pick manually:"}
                                        </span>
                                        <select name="pick" defaultValue="" className={panelInput + " !w-auto !py-1 !text-[12px]"}>
                                          <option value="">Skip</option>
                                          {(m.status === "ambiguous" ? m.options : candidatePool).map((opt) => (
                                            <option
                                              key={`${opt.positionId}|${opt.setId}|${opt.applicationTaId}`}
                                              value={`${opt.positionId}|${opt.setId}|${opt.applicationTaId}`}
                                            >
                                              {opt.fullName} (SET {opt.setNumber} · {opt.positionTitle})
                                            </option>
                                          ))}
                                        </select>
                                      </>
                                    )}
                                  </div>
                                ))}
                              </div>
                              <div>
                                <button type="submit" className={pillPrimary + " !py-1.5 !text-[12px]"}>
                                  Mark externally shortlisted &amp; create Schedule interviews task
                                </button>
                              </div>
                            </form>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <form action={applyWhatsAppFindingAction} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="importId" value={active.id} />
                              <input type="hidden" name="findingId" value={f.id} />
                              <input type="hidden" name="decision" value="confirmed" />
                              <input type="hidden" name="back" value={baseHref} />
                              <input name="title" defaultValue={f.title} className={panelInput + " !w-[240px] !py-1.5 !text-[12px]"} />
                              <input type="date" name="dueDate" defaultValue={f.dueDate ?? ""} className={panelInput + " !w-[136px] !py-1.5 !text-[12px]"} />
                              <button type="submit" className={pillPrimary + " !py-1.5 !text-[12px]"}>
                                Create task
                              </button>
                            </form>
                            <form action={applyWhatsAppFindingAction} className="flex items-center gap-2">
                              <input type="hidden" name="importId" value={active.id} />
                              <input type="hidden" name="findingId" value={f.id} />
                              <input type="hidden" name="decision" value="dismissed" />
                              <input type="hidden" name="back" value={baseHref} />
                              <input name="reason" placeholder="Dismiss reason" className={panelInput + " !w-[150px] !py-1.5 !text-[12px]"} />
                              <button type="submit" className={pillGhost + " !py-1.5 !text-[12px]"}>
                                Dismiss
                              </button>
                            </form>
                          </div>
                        </div>
                      ) : f.resultingTaskId ? (
                        <Link href={`/tasks/${f.resultingTaskId}`} className="t-small text-brand underline">
                          Open created task →
                        </Link>
                      ) : (
                        f.dismissReason && <p className="t-small text-ink-3">Dismissed: {f.dismissReason}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : (
          <Card title="Preview & AI Review">
            <EmptyState icon="sparkle" title="Select or upload a WhatsApp export">
              Upload a .txt or .zip chat export to preview messages and run read-only AI extraction.
            </EmptyState>
          </Card>
        )}
      </div>
    </div>
  );
}

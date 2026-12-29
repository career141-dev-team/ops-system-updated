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
  uploadKind = null,
  clients,
  positions,
  clientSets = [],
  aiKeyReady,
  baseHref = "/mail?view=whatsapp",
}: {
  imports: OpsWhatsAppImport[];
  selectedId: string | null;
  uploadKind?: "internal" | "client" | null;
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
  const internalFindings = imports
    .filter((imp) => imp.chatKind === "internal")
    .flatMap((imp) => imp.findings.map((f) => ({ imp, f })));
  const clientFindings = imports
    .filter((imp) => imp.chatKind === "client")
    .flatMap((imp) => imp.findings.map((f) => ({ imp, f })));

  const statusPill = (f: OpsWhatsAppImport["findings"][number]) => {
    if (f.decision === "confirmed") return { cls: "bg-bg-brand text-brand", label: "Added to tasks" };
    if (f.decision === "dismissed") return { cls: "bg-sunk text-ink-3", label: "Dismissed" };
    if (f.category === "interview" || f.category === "withdrawal") return { cls: "bg-danger-soft text-danger", label: "Needs action" };
    return { cls: "bg-warn-soft text-warn", label: "Ready to review" };
  };

  const renderColumn = (
    kind: "internal" | "client",
    title: string,
    sub: string,
    tone: "violet" | "info",
    items: { imp: OpsWhatsAppImport; f: OpsWhatsAppImport["findings"][number] }[],
  ) => {
    const iconCls = tone === "violet" ? "bg-violet-soft text-violet" : "bg-info-soft text-info";
    const badgeCls = tone === "violet" ? "bg-violet-soft text-violet" : "bg-info-soft text-info";
    return (
      <section className="flex min-w-0 flex-col rounded-[22px] border border-card-line bg-surface p-5 shadow-card">
        <div className="flex items-start justify-between gap-3 pb-4">
          <div className="flex items-start gap-3">
            <span className={"flex size-9 shrink-0 items-center justify-center rounded-[10px] " + iconCls}>↑</span>
            <div>
              <h2 className="text-[15.5px] font-medium text-ink">{title}</h2>
              <p className="text-[12px] text-ink-3">{sub}</p>
            </div>
          </div>
          <span className={"shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium tabular-nums " + badgeCls}>
            {items.length} extracted
          </span>
        </div>
        {items.length === 0 ? (
          <div className="rounded-[16px] bg-sunk/60 px-4 py-6 text-center">
            <p className="t-small text-ink-3">No extracted tasks in {title.toLowerCase()} yet.</p>
            <Link
              href={`${baseHref}&upload=${kind}#wa-upload`}
              scroll={false}
              className="mt-3 inline-flex rounded-full bg-surface px-4 py-1.5 text-[12px] font-medium text-ink shadow-xs hover:bg-sunk"
            >
              Upload {kind === "internal" ? "Internal" : "Client"} Chat
            </Link>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-rule">
            {items.map(({ imp, f }) => {
              const st = statusPill(f);
              return (
                <div key={imp.id + "-" + f.id} className="flex flex-col gap-2 py-4 first:pt-2 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-ink-3">
                      <span className="rounded-full bg-sunk px-2.5 py-0.5 font-medium text-ink-2">{imp.fileName}</span>
                      <span>{imp.lastMessageAt ? `Uploaded ${imp.lastMessageAt}` : chatKindLabel(imp.chatKind)}</span>
                    </div>
                    <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium " + st.cls}>
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                      {st.label}
                    </span>
                  </div>
                  <p className="text-[14px] font-medium leading-5 text-ink">{f.title}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[12px] text-ink-3">
                      {f.resultingTaskId ? "Added to tasks" : `Suggested due: ${f.dueDate ?? f.localTime ?? "Today"}`}
                    </span>
                    {f.decision === "pending" ? (
                      <div className="flex items-center gap-2">
                        <form action={applyWhatsAppFindingAction}>
                          <input type="hidden" name="importId" value={imp.id} />
                          <input type="hidden" name="findingId" value={f.id} />
                          <input type="hidden" name="decision" value="dismissed" />
                          <input type="hidden" name="back" value={baseHref} />
                          <button type="submit" className="cursor-pointer rounded-full bg-sunk px-3.5 py-1.5 text-[12px] font-medium text-ink-2 hover:bg-rule hover:text-ink">
                            Dismiss
                          </button>
                        </form>
                        <form action={applyWhatsAppFindingAction}>
                          <input type="hidden" name="importId" value={imp.id} />
                          <input type="hidden" name="findingId" value={f.id} />
                          <input type="hidden" name="decision" value="confirmed" />
                          <input type="hidden" name="back" value={baseHref} />
                          <input type="hidden" name="title" value={f.title} />
                          {f.dueDate && <input type="hidden" name="dueDate" value={f.dueDate} />}
                          <button type="submit" className="cursor-pointer rounded-full bg-brand px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-brand-strong">
                            + Add to my tasks
                          </button>
                        </form>
                      </div>
                    ) : f.resultingTaskId ? (
                      <Link href={`/tasks/${f.resultingTaskId}`} className="text-[12px] font-medium text-brand hover:underline">
                        Open task ›
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div id="wa-upload" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-brand/25 bg-bg-brand/60 px-5 py-4">
        <div className="flex items-center gap-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-surface text-brand shadow-xs">
            ↑
          </span>
          <div>
            <p className="t-body-m text-ink">Drop exported WhatsApp chat (.txt or .zip) to extract suggested tasks</p>
            <p className="t-small text-ink-2">Choose Internal or Client channel below so internal commands and client queries are never mixed. Ops reviews &amp; manually adds tasks.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`${baseHref}&upload=internal#wa-upload`}
            scroll={false}
            className="rounded-full border border-card-line bg-surface px-4 py-2 text-[12.5px] font-medium text-ink shadow-xs transition-colors hover:bg-sunk"
          >
            Upload Internal Chat
          </Link>
          <Link
            href={`${baseHref}&upload=client#wa-upload`}
            scroll={false}
            className="rounded-full bg-brand px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-brand-strong"
          >
            Upload Client Chat
          </Link>
        </div>
      </div>

      {uploadKind && (
        <Card
          title={uploadKind === "internal" ? "Upload Internal Chat (.txt or .zip)" : "Upload Client Chat (.txt or .zip)"}
          sub={TEXT_ONLY_LINE}
          right={
            <Link href={baseHref} scroll={false} className="rounded-full bg-sunk px-3.5 py-1.5 text-[12px] font-medium text-ink-2 hover:bg-rule">
              Close
            </Link>
          }
        >
          <form action={uploadWhatsAppExportAction} className="grid gap-3 md:grid-cols-2">
            <input type="hidden" name="back" value={baseHref} />
            <input type="hidden" name="chatKind" value={uploadKind} />
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="t-small text-ink-3">WhatsApp export file (.txt or .zip, max 25 MB) *</span>
              <FilePicker name="file" accept=".txt,.zip" required />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Chat label</span>
              <input name="chatLabel" placeholder={uploadKind === "internal" ? "e.g. Ops team group" : "e.g. Sample Client - Hiring Group"} className={panelInput} />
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
            <div className="pt-1 md:col-span-2">
              <button type="submit" className={pillPrimary}>
                Upload &amp; preview chat
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid items-start gap-[20px] pg-lg:grid-cols-2">
        {renderColumn("internal", "Internal Extractions", "Ops & TA group exports — internal commands & handoffs", "violet", internalFindings)}
        {renderColumn("client", "Client Extractions", "Client group exports — reschedules, shortlist picks & queries", "info", clientFindings)}
      </div>

      {imports.length > 0 && (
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
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState, useRef } from "react";

import { assignInterviewAndSendAction } from "@/app/actions/interviewBooking";
import { figmaField, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { CandidateTemplateKey, TemplateWords } from "@/lib/candidateTemplates";
import { buildInterviewEmails, parseEmailList, TEAMS_LINK_PLACEHOLDER } from "@/lib/interviewBooking";
import type { InterviewFormat } from "@/lib/interviews";

export interface AssignInterviewCandidate {
  applicationTaId: string;
  setId: string;
  setNumber: number;
  name: string;
  email: string;
  phone: string;
  currentDesignation: string;
  currentCompany: string;
  age: string;
  notice: string;
  fileId: string | null;
  shortlistStage: "internal" | "external";
}

export interface ClientContactOption {
  name: string;
  email: string;
  role: string;
}

export interface InternalAttendeeOption {
  id: string;
  name: string;
  email: string;
}

export default function AssignInterviewModal({
  positionId,
  positionTitle,
  clientName,
  candidate,
  clientContacts,
  organisers,
  defaultOrganiserId,
  opsPersonName,
  teamsAvailable,
  defaultRound,
  defaultWebsite,
  templateWords,
  defaultAtLocal,
  closeHref,
  backHref,
}: {
  positionId: string;
  positionTitle: string;
  clientName: string;
  candidate: AssignInterviewCandidate;
  clientContacts: ClientContactOption[];
  organisers: InternalAttendeeOption[];
  defaultOrganiserId: string;
  opsPersonName: string;
  teamsAvailable: boolean;
  defaultRound: number;
  /** The client's website, from their enquiry, for the Stage 1 email. */
  defaultWebsite?: string;
  /** The candidate invites as the Templates screen has them. */
  templateWords?: Partial<Record<CandidateTemplateKey, TemplateWords>>;
  defaultAtLocal: string;
  closeHref: string;
  backHref: string;
}) {
  const [round, setRound] = useState(defaultRound);
  const [atLocal, setAtLocal] = useState(defaultAtLocal);
  const [durationMin, setDurationMin] = useState(60);
  const [format, setFormat] = useState<InterviewFormat>("online");
  const [makeTeams, setMakeTeams] = useState(teamsAvailable);
  const [whereOrLink, setWhereOrLink] = useState("");
  const [panel, setPanel] = useState("");
  const [contactPoint, setContactPoint] = useState("");
  const [website, setWebsite] = useState(defaultWebsite ?? "");
  const [preparation, setPreparation] = useState("");
  const [organiserId, setOrganiserId] = useState(defaultOrganiserId);

  const [selectedClientEmails, setSelectedClientEmails] = useState<string[]>(() =>
    clientContacts.map((c) => c.email.trim().toLowerCase()).filter(Boolean),
  );
  const [extraClientEmails, setExtraClientEmails] = useState("");
  const [sendCandidateEmail, setSendCandidateEmail] = useState(true);
  const [candidateEmail, setCandidateEmail] = useState(candidate.email);
  const [internalAttendees, setInternalAttendees] = useState<string[]>([]);
  const [tab, setTab] = useState<"write" | "preview">("write");

  const roleSummary = [candidate.currentDesignation, candidate.currentCompany].filter(Boolean).join(" at ");

  type Fields = { r: number; at: string; dur: number; fmt: InterviewFormat; loc: string; panel: string; contact: string; site: string; prep: string };
  const current: Fields = { r: round, at: atLocal, dur: durationMin, fmt: format, loc: whereOrLink, panel, contact: contactPoint, site: website, prep: preparation };
  const buildFreshEmails = (f: Fields) =>
    buildInterviewEmails({
      candidateName: candidate.name,
      clientName,
      positionTitle,
      round: f.r,
      at: f.at ? Date.parse(f.at + ":00+05:30") : null,
      durationMin: f.dur,
      format: f.fmt,
      whereOrLink: f.loc,
      opsPersonName,
      candidateRoleSummary: roleSummary || undefined,
      panel: f.panel,
      contactPoint: f.contact,
      website: f.site,
      preparation: f.prep,
    }, templateWords);

  const initialEmails = useMemo(() => buildFreshEmails(current), []);
  const [clientSubject, setClientSubject] = useState(initialEmails.clientSubject);
  const [clientBody, setClientBody] = useState(initialEmails.clientBody);
  const [candidateSubject, setCandidateSubject] = useState(initialEmails.candidateSubject);
  const [candidateBody, setCandidateBody] = useState(initialEmails.candidateBody);

  // What the templates last wrote: an email still equal to it follows the details; one a person changed is left alone.
  const lastBuilt = useRef(initialEmails);
  /** Rewrites the emails from the templates with the details as they now stand; `force` also replaces any typing. */
  const refreshTemplates = (next: Partial<Fields> = {}, force = false) => {
    const built = buildFreshEmails({ ...current, ...next });
    const was = lastBuilt.current;
    const keep = (now: string, old: string, fresh: string) => (force || now === old ? fresh : now);
    setClientSubject((v) => keep(v, was.clientSubject, built.clientSubject));
    setClientBody((v) => keep(v, was.clientBody, built.clientBody));
    setCandidateSubject((v) => keep(v, was.candidateSubject, built.candidateSubject));
    setCandidateBody((v) => keep(v, was.candidateBody, built.candidateBody));
    lastBuilt.current = built;
  };

  const allClientRecipients = useMemo(
    () => parseEmailList([...selectedClientEmails, ...parseEmailList(extraClientEmails)]),
    [selectedClientEmails, extraClientEmails],
  );

  const previewLinkLabel =
    format === "online"
      ? whereOrLink.trim() || (makeTeams ? "[Microsoft Teams link generated via Graph API on submit]" : "(missing link)")
      : whereOrLink.trim() || (format === "phone" ? "Phone call" : "(missing address)");

  const renderPreviewBody = (raw: string) =>
    raw.replace(new RegExp(TEAMS_LINK_PLACEHOLDER.replace(/[{}]/g, "\\$&"), "gi"), previewLinkLabel);

  const toggleIn = (list: string[], value: string, setter: (v: string[]) => void) => {
    const key = value.trim().toLowerCase();
    setter(list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Assign interview for ${candidate.name}`}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/45 p-4 sm:p-6"
    >
      <div className="my-4 flex w-full max-w-[900px] flex-col gap-5 rounded-[28px] bg-surface p-6 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
          <div>
            <p className="t-micro text-brand">ASSIGN INTERVIEW &amp; TEAMS MEETING</p>
            <h2 className="t-h2 text-ink">
              {candidate.name} — {positionTitle}
            </h2>
            <p className="t-small text-ink-3">
              {clientName} · Set {candidate.setNumber} ·{" "}
              {candidate.shortlistStage === "external" ? "External Shortlist" : "Internal Shortlist (will move to External on booking)"}
            </p>
          </div>
          <Link href={closeHref} scroll={false} className="rounded-full bg-sunk px-3.5 py-1.5 t-small text-ink hover:bg-ink hover:text-ink-inverse">
            Close
          </Link>
        </div>

        {/* Candidate Details Summary */}
        <div className="grid grid-cols-1 gap-3 rounded-[18px] bg-sunk p-4 sm:grid-cols-3">
          <div>
            <p className="t-micro text-ink-3">CANDIDATE</p>
            <p className="t-body-m text-ink">{candidate.name}</p>
            {roleSummary && <p className="t-small text-ink-2">{roleSummary}</p>}
            {(candidate.age || candidate.notice) && (
              <p className="t-small text-ink-3">
                {[candidate.age ? `Age ${candidate.age}` : "", candidate.notice ? `Notice: ${candidate.notice}` : ""].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div>
            <p className="t-micro text-ink-3">CONTACT</p>
            <p className="t-small text-ink">
              {candidate.phone ? (
                <a href={`tel:${candidate.phone.replace(/\s+/g, "")}`} className="text-brand hover:underline">
                  {candidate.phone}
                </a>
              ) : (
                "No phone on file"
              )}
            </p>
            <p className="t-small text-ink-2">{candidateEmail || "Enter candidate email below"}</p>
          </div>
          <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">
            {candidate.fileId && (
              <a
                href={`/api/files/${candidate.fileId}/view`}
                target="_blank"
                rel="noreferrer"
                className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
              >
                View CV
              </a>
            )}
            <Link
              href={`/positions/${positionId}/candidates/${encodeURIComponent(candidate.applicationTaId)}`}
              className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
            >
              Open Profile
            </Link>
          </div>
        </div>

        <form action={assignInterviewAndSendAction} className="flex flex-col gap-5">
          <input type="hidden" name="positionId" value={positionId} />
          <input type="hidden" name="setId" value={candidate.setId} />
          <input type="hidden" name="applicationTaId" value={candidate.applicationTaId} />
          <input type="hidden" name="candidateName" value={candidate.name} />
          <input type="hidden" name="back" value={backHref} />
          <input type="hidden" name="sendCandidateEmail" value={sendCandidateEmail ? "1" : "0"} />
          <input type="hidden" name="makeTeams" value={makeTeams ? "1" : "0"} />
          {selectedClientEmails.map((em) => (
            <input key={em} type="hidden" name="clientEmail" value={em} />
          ))}
          {internalAttendees.map((em) => (
            <input key={em} type="hidden" name="internalAttendee" value={em} />
          ))}

          {/* Section 1: Meeting & Microsoft Graph Teams Settings */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1 t-small text-ink-2">
              Round
              <select
                name="round"
                value={round}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setRound(r);
                  refreshTemplates({ r });
                }}
                className={figmaField}
              >
                <option value={1}>Stage 1 (1st Interview)</option>
                <option value={2}>Stage 2 (2nd Interview)</option>
                <option value={3}>Final Interview</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 t-small text-ink-2 sm:col-span-2">
              Date &amp; Time (Sri Lanka / IST) *
              <input
                type="datetime-local"
                name="at"
                required
                value={atLocal}
                onChange={(e) => {
                  setAtLocal(e.target.value);
                  refreshTemplates({ at: e.target.value });
                }}
                className={figmaField}
              />
            </label>
            <label className="flex flex-col gap-1 t-small text-ink-2">
              Duration
              <select
                name="durationMin"
                value={durationMin}
                onChange={(e) => {
                  const dur = Number(e.target.value);
                  setDurationMin(dur);
                  refreshTemplates({ dur });
                }}
                className={figmaField}
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={90}>90 minutes</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 t-small text-ink-2">
              Format
              <select
                name="format"
                value={format}
                onChange={(e) => {
                  const fmt = e.target.value as InterviewFormat;
                  setFormat(fmt);
                  refreshTemplates({ fmt });
                }}
                className={figmaField}
              >
                <option value="online">Online (Teams)</option>
                <option value="onsite">Onsite (Office)</option>
                <option value="phone">Phone call</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 t-small text-ink-2 sm:col-span-2">
              {format === "online" ? "Meeting link (leave blank to auto-create via Teams Graph API)" : format === "onsite" ? "Office address *" : "Phone details"}
              <input
                name="whereOrLink"
                value={whereOrLink}
                onChange={(e) => {
                  setWhereOrLink(e.target.value);
                  refreshTemplates({ loc: e.target.value });
                }}
                placeholder={format === "online" ? "Auto-created Microsoft Teams link" : "Enter address or phone note"}
                className={figmaField}
              />
            </label>
            <label className="flex flex-col gap-1 t-small text-ink-2">
              Calendar Organiser
              <select name="organiserId" value={organiserId} onChange={(e) => setOrganiserId(e.target.value)} className={figmaField}>
                {organisers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* What the owner's templates ask for (16 Dec). A field left empty is left out of the emails. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 t-small text-ink-2">
              Panel (who interviews)
              <input name="panel" value={panel} onChange={(e) => (setPanel(e.target.value), refreshTemplates({ panel: e.target.value }))} placeholder="e.g. Finance Director, HR Manager" className={figmaField} />
            </label>
            {format === "onsite" ? (
              <label className="flex flex-col gap-1 t-small text-ink-2">
                Contact point at the office
                <input name="contactPoint" value={contactPoint} onChange={(e) => (setContactPoint(e.target.value), refreshTemplates({ contact: e.target.value }))} placeholder="Name and phone of who meets them" className={figmaField} />
              </label>
            ) : (
              <input type="hidden" name="contactPoint" value="" />
            )}
            {round <= 1 && (
              <label className="flex flex-col gap-1 t-small text-ink-2">
                Company website
                <input name="website" value={website} onChange={(e) => (setWebsite(e.target.value), refreshTemplates({ site: e.target.value }))} placeholder="www.example.com" className={figmaField} />
              </label>
            )}
            {round >= 2 && (
              <label className="flex flex-col gap-1 t-small text-ink-2 sm:col-span-2">
                Assessment or presentation to prepare
                <input name="preparation" value={preparation} onChange={(e) => (setPreparation(e.target.value), refreshTemplates({ prep: e.target.value }))} placeholder="Leave empty if there is none" className={figmaField} />
              </label>
            )}
          </div>

          {format !== "phone" && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[14px] bg-brand-tint/60 px-4 py-2.5 t-small text-ink">
              <input
                type="checkbox"
                checked={makeTeams}
                onChange={(e) => setMakeTeams(e.target.checked)}
                className="accent-ink"
              />
              <span>
                <strong>Create Microsoft Teams link &amp; Outlook calendar event via Graph API</strong>{" "}
                {!teamsAvailable && <span className="text-warn">(Note: Teams switch is currently off in Settings)</span>}
              </span>
            </label>
          )}

          {/* Section 2: Recipients (Client + Candidate + Optional Internal TA) */}
          <div className="grid grid-cols-1 gap-4 rounded-[18px] border border-rule p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <p className="t-micro text-ink-3">CLIENT ATTENDEES / EMAIL RECIPIENTS *</p>
              {clientContacts.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {clientContacts.map((ct) => {
                    const key = ct.email.trim().toLowerCase();
                    return (
                      <label key={key} className="inline-flex cursor-pointer items-center gap-2 t-small text-ink">
                        <input
                          type="checkbox"
                          checked={selectedClientEmails.includes(key)}
                          onChange={() => toggleIn(selectedClientEmails, key, setSelectedClientEmails)}
                          className="accent-ink"
                        />
                        <span>
                          <strong>{ct.name || ct.email}</strong>
                          {ct.role ? ` (${ct.role})` : ""} — <span className="text-ink-3">{ct.email}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="t-small text-ink-3">No saved contacts on this client yet — enter emails below.</p>
              )}
              <input
                name="extraClientEmails"
                value={extraClientEmails}
                onChange={(e) => setExtraClientEmails(e.target.value)}
                placeholder="Additional client emails (comma-separated)"
                className={figmaField}
              />
            </div>

            <div className="flex flex-col gap-2">
              <p className="t-micro text-ink-3">CANDIDATE EMAIL RECIPIENT</p>
              <label className="inline-flex cursor-pointer items-center gap-2 t-small text-ink">
                <input
                  type="checkbox"
                  checked={sendCandidateEmail}
                  onChange={(e) => setSendCandidateEmail(e.target.checked)}
                  className="accent-ink"
                />
                <span>Send interview invitation email (with Teams link &amp; .ics) to candidate</span>
              </label>
              <input
                name="candidateEmail"
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="candidate@example.com"
                disabled={!sendCandidateEmail}
                className={figmaField}
              />
              {organisers.length > 1 && (
                <details className="mt-1">
                  <summary className="cursor-pointer t-small text-ink-3 hover:text-ink">
                    Optional: add internal Ops/TA attendees to Outlook calendar ({internalAttendees.length} selected)
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {organisers.map((o) => {
                      const key = o.email.trim().toLowerCase();
                      return (
                        <label key={o.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-sunk px-2.5 py-1 text-[12px] text-ink">
                          <input
                            type="checkbox"
                            checked={internalAttendees.includes(key)}
                            onChange={() => toggleIn(internalAttendees, key, setInternalAttendees)}
                            className="accent-ink"
                          />
                          <span>{o.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>
          </div>

          {/* Section 3: Write & Live Preview Tabs */}
          <div className="flex flex-col gap-3 rounded-[18px] border border-rule p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-sunk p-1">
                <button
                  type="button"
                  onClick={() => setTab("write")}
                  className={"rounded-full px-3.5 py-1 t-small font-medium " + (tab === "write" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")}
                >
                  Write Emails
                </button>
                <button
                  type="button"
                  onClick={() => setTab("preview")}
                  className={"rounded-full px-3.5 py-1 t-small font-medium " + (tab === "preview" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")}
                >
                  Preview Both Emails
                </button>
              </div>
              <button
                type="button"
                onClick={() => refreshTemplates({}, true)}
                className="t-small text-brand hover:underline"
              >
                Reset text to template
              </button>
            </div>

            {tab === "write" ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <p className="t-micro text-ink-3">1. CLIENT INTERVIEW EMAIL</p>
                  <input
                    name="clientSubject"
                    value={clientSubject}
                    onChange={(e) => setClientSubject(e.target.value)}
                    placeholder="Client email subject"
                    className={figmaField}
                  />
                  <textarea
                    name="clientBody"
                    rows={9}
                    value={clientBody}
                    onChange={(e) => setClientBody(e.target.value)}
                    className={figmaField + " font-mono text-[12px]"}
                  />
                </div>
                <div className={"flex flex-col gap-2 " + (!sendCandidateEmail ? "opacity-50" : "")}>
                  <p className="t-micro text-ink-3">2. CANDIDATE INTERVIEW EMAIL</p>
                  <input
                    name="candidateSubject"
                    value={candidateSubject}
                    onChange={(e) => setCandidateSubject(e.target.value)}
                    placeholder="Candidate email subject"
                    disabled={!sendCandidateEmail}
                    className={figmaField}
                  />
                  <textarea
                    name="candidateBody"
                    rows={9}
                    value={candidateBody}
                    onChange={(e) => setCandidateBody(e.target.value)}
                    disabled={!sendCandidateEmail}
                    className={figmaField + " font-mono text-[12px]"}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <input type="hidden" name="clientSubject" value={clientSubject} />
                <input type="hidden" name="clientBody" value={clientBody} />
                <input type="hidden" name="candidateSubject" value={candidateSubject} />
                <input type="hidden" name="candidateBody" value={candidateBody} />

                <div className="flex flex-col gap-2 rounded-[14px] bg-sunk p-4">
                  <p className="t-micro text-brand">CLIENT EMAIL PREVIEW</p>
                  <p className="t-small text-ink-2">
                    <strong>To:</strong> {allClientRecipients.join(", ") || "(select a client email above)"}
                  </p>
                  <p className="t-small text-ink">
                    <strong>Subject:</strong> {clientSubject}
                  </p>
                  <p className="t-small text-ink-3">Attachment: interview-{candidate.name.toLowerCase().replace(/\s+/g, "-")}-round-{round}.ics</p>
                  <pre className="mt-1 whitespace-pre-wrap rounded-[10px] bg-surface p-3 font-sans text-[13px] text-ink">
                    {renderPreviewBody(clientBody)}
                  </pre>
                </div>

                <div className="flex flex-col gap-2 rounded-[14px] bg-sunk p-4">
                  <p className="t-micro text-brand">CANDIDATE EMAIL PREVIEW</p>
                  {sendCandidateEmail ? (
                    <>
                      <p className="t-small text-ink-2">
                        <strong>To:</strong> {candidateEmail || "(enter candidate email above)"}
                      </p>
                      <p className="t-small text-ink">
                        <strong>Subject:</strong> {candidateSubject}
                      </p>
                      <p className="t-small text-ink-3">Attachment: interview-{candidate.name.toLowerCase().replace(/\s+/g, "-")}-round-{round}.ics</p>
                      <pre className="mt-1 whitespace-pre-wrap rounded-[10px] bg-surface p-3 font-sans text-[13px] text-ink">
                        {renderPreviewBody(candidateBody)}
                      </pre>
                    </>
                  ) : (
                    <p className="t-small text-ink-3">Candidate email is unchecked — only the client email will be sent.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
            <p className="t-small text-ink-3">
              All outbound safety locks (test mode, do-not-contact, daily cap) remain enforced automatically.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" name="sendNow" value="0" className={pillSecondary}>
                Create Teams &amp; Save as Drafts
              </button>
              <button type="submit" name="sendNow" value="1" className={pillPrimary}>
                Create Teams Meeting &amp; Send Emails
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

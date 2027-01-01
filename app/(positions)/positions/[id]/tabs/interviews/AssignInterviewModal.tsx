"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { assignInterviewAndSendAction, updateBookedInterviewAction } from "@/app/actions/interviewBooking";
import Icon from "@/app/Icon";
import { figmaField, pillPrimary, pillSecondary } from "@/app/ui/figma";
import type { CandidateTemplateKey, TemplateWords } from "@/lib/candidateTemplates";
import { buildInterviewEmails, parseEmailList, TEAMS_LINK_PLACEHOLDER, whenInWords } from "@/lib/interviewBooking";
import { roundKey, stageLabel, type RoundAvailability } from "@/lib/interviewRounds";
import type { InterviewFormat } from "@/lib/interviews";
import { localInput, slotWords } from "@/lib/roleInterviews";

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

export interface EditInterviewInitial {
  interviewId: string;
  round: number;
  atLocal: string;
  durationMin: number;
  format: InterviewFormat;
  whereOrLink: string;
  interviewers: string[];
  organiserId?: string;
  /** Previously saved invite subject & body so reopening Edit never loses Ops' edits (1 Jan 2027). */
  savedSubject?: string;
  savedBody?: string;
  savedCandidateEmail?: string;
}

function formatTimeRange(atLocal: string, durationMin: number): string {
  if (!atLocal) return "Pick a date and time";
  const startMs = Date.parse(atLocal + ":00+05:30");
  if (!Number.isFinite(startMs)) return "Pick a date and time";
  const start = whenInWords(startMs);
  const end = whenInWords(startMs + durationMin * 60_000);
  return `${start.date} · ${start.time} – ${end.time} (Sri Lanka time)`;
}

/**
 * Microsoft Outlook / Teams Calendar Invite-style Interview Booking & Edit Modal (1 Jan 2027).
 * Draft-first by design: always saves ONE unified Calendar Invite draft (Client + Candidate in To,
 * full Career 141 interview details in the body) and opens the Draft Review page so Ops can double-check
 * before clicking Send.
 */
export default function AssignInterviewModal({
  mode = "book",
  isRebooking = false,
  editInitial,
  positionId,
  positionTitle,
  clientName,
  candidate: initialCandidate,
  candidates,
  clientContacts,
  organisers,
  defaultOrganiserId,
  opsPersonName,
  teamsAvailable,
  defaultRound,
  roundAvailability,
  candidateRounds,
  defaultWebsite,
  templateWords,
  defaultAtLocal,
  closeHref,
  backHref,
}: {
  mode?: "book" | "edit";
  /** True when clicking Assign / Re-book for a candidate who already has a booked interview. */
  isRebooking?: boolean;
  editInitial?: EditInterviewInitial;
  positionId: string;
  positionTitle: string;
  clientName: string;
  candidate: AssignInterviewCandidate;
  /** Optional list of candidates so top-level "Book an interview" lets Ops switch candidate in one click. */
  candidates?: AssignInterviewCandidate[];
  clientContacts: ClientContactOption[];
  organisers: InternalAttendeeOption[];
  defaultOrganiserId: string;
  opsPersonName: string;
  teamsAvailable: boolean;
  defaultRound: number;
  /** Per-round lock state & previous-round timestamp for the initial candidate. */
  roundAvailability?: Record<1 | 2 | 3, RoundAvailability>;
  /** Optional per-candidate round availability & default round when `candidates` switcher is shown. */
  candidateRounds?: Record<string, { defaultRound: number; availability: Record<1 | 2 | 3, RoundAvailability> }>;
  /** The client's website, from their enquiry, for the Stage 1 email. */
  defaultWebsite?: string;
  /** The candidate invites as the Templates screen has them. */
  templateWords?: Partial<Record<CandidateTemplateKey, TemplateWords>>;
  defaultAtLocal: string;
  closeHref: string;
  backHref: string;
}) {
  const isEdit = mode === "edit" && Boolean(editInitial);
  const [selectedCandidateId, setSelectedCandidateId] = useState(initialCandidate.applicationTaId);
  const candidate = useMemo(
    () => candidates?.find((x) => x.applicationTaId === selectedCandidateId) ?? initialCandidate,
    [candidates, selectedCandidateId, initialCandidate],
  );

  const [round, setRound] = useState(editInitial?.round ?? defaultRound);
  const [atLocal, setAtLocal] = useState(editInitial?.atLocal ?? defaultAtLocal);

  const activeAvailability = candidateRounds?.[selectedCandidateId]?.availability ?? roundAvailability;
  const activeRoundKey = roundKey(round);
  const currentRoundInfo = activeAvailability?.[activeRoundKey] ?? { allowed: true, reason: null, afterAt: null };
  // In edit mode, keep the interview's own round enabled so legacy out-of-order rows can still be opened and corrected.
  const canUseRound = (r: 1 | 2 | 3) => {
    if (isEdit && editInitial && roundKey(editInitial.round) === r) return true;
    return activeAvailability?.[r]?.allowed ?? true;
  };
  const currentRoundLocked = !canUseRound(activeRoundKey);
  const prevRoundAfterAt = activeRoundKey > 1 ? (currentRoundInfo.afterAt ?? null) : null;
  const parsedAtMs = atLocal ? Date.parse(atLocal + ":00+05:30") : NaN;
  const dateTooEarly = prevRoundAfterAt !== null && Number.isFinite(parsedAtMs) && parsedAtMs <= prevRoundAfterAt;
  const prevStageName = activeRoundKey > 1 ? stageLabel((activeRoundKey - 1) as 1 | 2) : "";
  const dateOrderError = dateTooEarly
    ? `${stageLabel(activeRoundKey)} must be scheduled after ${prevStageName} (${slotWords(prevRoundAfterAt)}).`
    : null;
  const submitBlocked = currentRoundLocked || dateTooEarly;
  const [durationMin, setDurationMin] = useState(editInitial?.durationMin ?? 60);
  const [format, setFormat] = useState<InterviewFormat>(editInitial?.format ?? "online");
  const [makeTeams, setMakeTeams] = useState(teamsAvailable);
  const [whereOrLink, setWhereOrLink] = useState(editInitial?.whereOrLink ?? "");
  const [panel, setPanel] = useState("");
  const [contactPoint, setContactPoint] = useState("");
  const [website, setWebsite] = useState(defaultWebsite ?? "");
  const [preparation, setPreparation] = useState("");
  const [organiserId, setOrganiserId] = useState(editInitial?.organiserId ?? defaultOrganiserId);
  const [updateReason, setUpdateReason] = useState("");
  const [sendUpdatedInvite, setSendUpdatedInvite] = useState(true);

  const knownClientEmailSet = useMemo(
    () => new Set(clientContacts.map((c) => c.email.trim().toLowerCase()).filter(Boolean)),
    [clientContacts],
  );

  const [selectedClientEmails, setSelectedClientEmails] = useState<string[]>(() => {
    if (editInitial?.interviewers.length) {
      return editInitial.interviewers.map((e) => e.trim().toLowerCase()).filter((e) => knownClientEmailSet.has(e));
    }
    return clientContacts.map((c) => c.email.trim().toLowerCase()).filter(Boolean);
  });
  const [extraClientEmails, setExtraClientEmails] = useState<string>(() => {
    if (!editInitial?.interviewers.length) return "";
    return editInitial.interviewers
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e && !knownClientEmailSet.has(e))
      .join(", ");
  });
  const [sendCandidateEmail, setSendCandidateEmail] = useState(true);
  const [candidateEmail, setCandidateEmail] = useState(editInitial?.savedCandidateEmail || candidate.email);
  const [internalAttendees, setInternalAttendees] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<"write" | "preview">("write");

  const roleSummary = [candidate.currentDesignation, candidate.currentCompany].filter(Boolean).join(" at ");

  type Fields = {
    candName: string;
    candSummary: string;
    r: number;
    at: string;
    dur: number;
    fmt: InterviewFormat;
    loc: string;
    panel: string;
    contact: string;
    site: string;
    prep: string;
  };
  const current: Fields = {
    candName: candidate.name,
    candSummary: roleSummary,
    r: round,
    at: atLocal,
    dur: durationMin,
    fmt: format,
    loc: whereOrLink,
    panel,
    contact: contactPoint,
    site: website,
    prep: preparation,
  };
  const buildFreshInvite = (f: Fields) => {
    const built = buildInterviewEmails(
      {
        candidateName: f.candName,
        clientName,
        positionTitle,
        round: f.r,
        at: f.at ? Date.parse(f.at + ":00+05:30") : null,
        durationMin: f.dur,
        format: f.fmt,
        whereOrLink: f.loc,
        opsPersonName,
        candidateRoleSummary: f.candSummary || undefined,
        panel: f.panel,
        contactPoint: f.contact,
        website: f.site,
        preparation: f.prep,
      },
      templateWords,
    );
    // Cleanly omit the redundant "A calendar invitation is attached." line since this IS the calendar invite.
    const cleanBody = built.candidateBody.replace(/\n?Link:\s*\{\{\s*teamsLink\s*\}\}\s*/gi, "\n").trim();
    return {
      subject: isEdit ? `Updated: ${built.clientSubject}` : built.clientSubject,
      body: cleanBody,
    };
  };

  const initialBuilt = useMemo(() => buildFreshInvite(current), []);
  const [inviteSubject, setInviteSubject] = useState(editInitial?.savedSubject?.trim() || initialBuilt.subject);
  const [inviteBody, setInviteBody] = useState(editInitial?.savedBody?.trim() || initialBuilt.body);

  const lastBuilt = useRef({
    subject: editInitial?.savedSubject?.trim() ? "__SAVED__" : initialBuilt.subject,
    body: editInitial?.savedBody?.trim() ? "__SAVED__" : initialBuilt.body,
  });

  const refreshTemplate = (next: Partial<Fields> = {}, force = false) => {
    const built = buildFreshInvite({ ...current, ...next });
    const was = lastBuilt.current;
    const keep = (now: string, old: string, fresh: string) => (force || now === old ? fresh : now);
    setInviteSubject((v) => keep(v, was.subject, built.subject));
    setInviteBody((v) => keep(v, was.body, built.body));
    lastBuilt.current = built;
  };

  const handleCandidateSwitch = (nextId: string) => {
    setSelectedCandidateId(nextId);
    const nextCand = candidates?.find((x) => x.applicationTaId === nextId);
    if (!nextCand) return;
    setCandidateEmail(nextCand.email);
    const nextRoundMeta = candidateRounds?.[nextId];
    const nextRound = nextRoundMeta ? nextRoundMeta.defaultRound : round;
    if (nextRoundMeta) setRound(nextRound);
    const nextAfterAt = nextRoundMeta?.availability[roundKey(nextRound)]?.afterAt ?? null;
    if (nextAfterAt !== null) {
      const curMs = atLocal ? Date.parse(atLocal + ":00+05:30") : NaN;
      if (!Number.isFinite(curMs) || curMs <= nextAfterAt) {
        const bumped = localInput(nextAfterAt + 86_400_000);
        setAtLocal(bumped);
        const nextSummary = [nextCand.currentDesignation, nextCand.currentCompany].filter(Boolean).join(" at ");
        refreshTemplate({ candName: nextCand.name, candSummary: nextSummary, r: nextRound, at: bumped });
        return;
      }
    }
    const nextSummary = [nextCand.currentDesignation, nextCand.currentCompany].filter(Boolean).join(" at ");
    refreshTemplate({ candName: nextCand.name, candSummary: nextSummary, r: nextRound });
  };

  const allRecipients = useMemo(
    () =>
      parseEmailList([
        ...selectedClientEmails,
        ...parseEmailList(extraClientEmails),
        ...(sendCandidateEmail && candidateEmail ? [candidateEmail] : []),
      ]),
    [selectedClientEmails, extraClientEmails, sendCandidateEmail, candidateEmail],
  );

  const previewLinkLabel =
    format === "online"
      ? whereOrLink.trim() || (makeTeams ? "[Microsoft Teams join block added automatically by Outlook]" : "(add Teams link)")
      : whereOrLink.trim() || (format === "phone" ? "Phone call" : "(add office address)");

  const renderPreviewBody = (raw: string) =>
    raw.replace(new RegExp(TEAMS_LINK_PLACEHOLDER.replace(/[{}]/g, "\\$&"), "gi"), previewLinkLabel);

  const toggleIn = (list: string[], value: string, setter: (v: string[]) => void) => {
    const key = value.trim().toLowerCase();
    setter(list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);
  };

  const stageBtn = (val: 1 | 2 | 3, label: string) => {
    const allowed = canUseRound(val);
    const lockReason = !allowed ? (activeAvailability?.[val]?.reason ?? "Complete the previous round first.") : undefined;
    return (
      <button
        key={val}
        type="button"
        disabled={!allowed}
        title={lockReason}
        onClick={() => {
          if (!allowed) return;
          setRound(val);
          const nextAfterAt = activeAvailability?.[val]?.afterAt ?? null;
          if (val > 1 && nextAfterAt !== null) {
            const curMs = atLocal ? Date.parse(atLocal + ":00+05:30") : NaN;
            if (!Number.isFinite(curMs) || curMs <= nextAfterAt) {
              const bumped = localInput(nextAfterAt + 86_400_000);
              setAtLocal(bumped);
              refreshTemplate({ r: val, at: bumped });
              return;
            }
          }
          refreshTemplate({ r: val });
        }}
        className={
          "rounded-full px-3.5 py-1.5 text-[12px] font-medium transition " +
          (!allowed
            ? "cursor-not-allowed bg-sunk/60 text-ink-3 opacity-55"
            : round === val
              ? "bg-ink text-ink-inverse"
              : "bg-sunk text-ink-2 hover:text-ink")
        }
      >
        {label}
      </button>
    );
  };

  const formatBtn = (val: InterviewFormat, label: string) => (
    <button
      key={val}
      type="button"
      onClick={() => {
        if (val !== format) {
          setFormat(val);
          setWhereOrLink("");
          if (val !== "online") setMakeTeams(false);
          refreshTemplate({ fmt: val, loc: "" }, true);
        }
      }}
      className={
        "rounded-full px-3.5 py-1.5 text-[12px] font-medium transition " +
        (format === val ? "bg-brand text-ink-inverse" : "bg-sunk text-ink-2 hover:text-ink")
      }
    >
      {label}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? `Edit interview for ${candidate.name}` : `Schedule interview for ${candidate.name}`}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/45 p-4 sm:p-6"
    >
      <div className="my-4 flex w-full max-w-[900px] flex-col overflow-hidden rounded-[24px] bg-surface shadow-2xl">
        {/* Outlook / Teams Calendar Invite Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-sunk/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand text-ink-inverse">
              <Icon name="calendar" size={20} />
            </span>
            <div>
              <p className="t-micro uppercase tracking-[0.5px] text-brand">
                {isEdit ? "Edit Calendar Invite (Draft First)" : isRebooking ? "Re-book / Reschedule Calendar Invite" : "New Interview Calendar Invite"}
              </p>
              <h2 className="t-h3 text-ink">
                {clientName} · {positionTitle}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-rule bg-surface p-1">
              {stageBtn(1, "Stage 1")}
              {stageBtn(2, "Stage 2")}
              {stageBtn(3, "Final")}
            </div>
            <Link
              href={closeHref}
              scroll={false}
              className="rounded-full border border-rule bg-surface px-3.5 py-1.5 t-small text-ink hover:bg-sunk"
            >
              Close
            </Link>
          </div>
        </div>

        <form action={isEdit ? updateBookedInterviewAction : assignInterviewAndSendAction} className="flex flex-col">
          {isEdit && editInitial && <input type="hidden" name="interviewId" value={editInitial.interviewId} />}
          <input type="hidden" name="positionId" value={positionId} />
          <input type="hidden" name="setId" value={candidate.setId} />
          <input type="hidden" name="applicationTaId" value={candidate.applicationTaId} />
          <input type="hidden" name="candidateName" value={candidate.name} />
          <input type="hidden" name="round" value={round} />
          <input type="hidden" name="format" value={format} />
          <input type="hidden" name="back" value={backHref} />
          <input type="hidden" name="sendCandidateEmail" value={sendCandidateEmail ? "1" : "0"} />
          <input type="hidden" name="makeTeams" value={makeTeams ? "1" : "0"} />
          {isEdit && <input type="hidden" name="sendUpdatedInvite" value={sendUpdatedInvite ? "1" : "0"} />}
          {selectedClientEmails.map((em) => (
            <input key={em} type="hidden" name="clientEmail" value={em} />
          ))}
          {internalAttendees.map((em) => (
            <input key={em} type="hidden" name="internalAttendee" value={em} />
          ))}

          {/* Outlook-style Calendar Invite Rows */}
          <div className="flex flex-col divide-y divide-rule px-6">
            {currentRoundLocked && currentRoundInfo.reason && (
              <div className="py-3">
                <p className="rounded-[12px] bg-warn-soft px-3.5 py-2.5 t-small font-medium text-ink">
                  {currentRoundInfo.reason}
                </p>
              </div>
            )}
            {/* Row 1: Candidate */}
            <div className="grid grid-cols-1 items-center gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small font-medium text-ink-2">Candidate</span>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!isEdit && candidates && candidates.length > 1 ? (
                  <select
                    value={selectedCandidateId}
                    onChange={(e) => handleCandidateSwitch(e.target.value)}
                    aria-label="Select candidate"
                    className={figmaField + " max-w-[360px] font-medium"}
                  >
                    {candidates.map((cand) => (
                      <option key={cand.applicationTaId} value={cand.applicationTaId}>
                        {cand.name} {cand.setNumber ? `(Set ${cand.setNumber})` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-body-m font-semibold text-ink">{candidate.name}</span>
                    {roleSummary && <span className="t-small text-ink-3">· {roleSummary}</span>}
                    {candidate.phone && (
                      <a href={`tel:${candidate.phone.replace(/\s+/g, "")}`} className="t-small text-brand hover:underline">
                        · {candidate.phone}
                      </a>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {candidate.fileId && (
                    <a
                      href={`/api/files/${candidate.fileId}/view`}
                      target="_blank"
                      rel="noreferrer"
                      className={pillSecondary + " !px-3 !py-1 !text-[12px]"}
                    >
                      View CV
                    </a>
                  )}
                  <Link
                    href={`/positions/${positionId}/candidates/${encodeURIComponent(candidate.applicationTaId)}`}
                    className={pillSecondary + " !px-3 !py-1 !text-[12px]"}
                  >
                    Profile
                  </Link>
                </div>
              </div>
            </div>

            {/* Row 2: Date, Time & Duration */}
            <div className="grid grid-cols-1 items-start gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small pt-2 font-medium text-ink-2">Date &amp; Time *</span>
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="datetime-local"
                    name="at"
                    required
                    min={prevRoundAfterAt !== null ? localInput(prevRoundAfterAt + 60_000) : undefined}
                    value={atLocal}
                    onChange={(e) => {
                      setAtLocal(e.target.value);
                      refreshTemplate({ at: e.target.value });
                    }}
                    className={figmaField + " max-w-[260px]"}
                  />
                  <select
                    name="durationMin"
                    value={durationMin}
                    onChange={(e) => {
                      const dur = Number(e.target.value);
                      setDurationMin(dur);
                      refreshTemplate({ dur });
                    }}
                    aria-label="Duration"
                    className={figmaField + " w-auto"}
                  >
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>1 hour</option>
                    <option value={90}>1 hr 30 min</option>
                  </select>
                  <span className="rounded-full bg-sunk px-3 py-1.5 text-[12px] font-medium text-ink-2">
                    {formatTimeRange(atLocal, durationMin)}
                  </span>
                </div>
                {dateOrderError ? (
                  <p className="t-small font-medium text-danger">{dateOrderError}</p>
                ) : prevRoundAfterAt !== null ? (
                  <p className="t-small text-ink-3">
                    Must be after {prevStageName} ({slotWords(prevRoundAfterAt)}).
                  </p>
                ) : null}
              </div>
            </div>

            {/* Row 3: Required Attendees — Client */}
            <div className="grid grid-cols-1 items-start gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small pt-1.5 font-medium text-ink-2">To (Client) *</span>
              <div className="flex flex-col gap-2">
                {clientContacts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {clientContacts.map((ct) => {
                      const key = ct.email.trim().toLowerCase();
                      const picked = selectedClientEmails.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleIn(selectedClientEmails, key, setSelectedClientEmails)}
                          className={
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] transition " +
                            (picked
                              ? "border-brand bg-bg-brand font-medium text-brand"
                              : "border-rule bg-surface text-ink-2 hover:bg-sunk")
                          }
                        >
                          <span>{picked ? "✓" : "+"}</span>
                          <span>{ct.name || ct.email}</span>
                          {ct.role && <span className="opacity-70">({ct.role})</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                <input
                  name="extraClientEmails"
                  value={extraClientEmails}
                  onChange={(e) => setExtraClientEmails(e.target.value)}
                  placeholder="Add client / panel email addresses (comma-separated)"
                  className={figmaField}
                />
              </div>
            </div>

            {/* Row 4: Required Attendee — Candidate */}
            <div className="grid grid-cols-1 items-start gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small pt-1.5 font-medium text-ink-2">Candidate Email</span>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  name="candidateEmail"
                  type="email"
                  value={candidateEmail}
                  onChange={(e) => setCandidateEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  disabled={!sendCandidateEmail}
                  className={figmaField + " max-w-[340px]"}
                />
                <label className="inline-flex cursor-pointer items-center gap-2 t-small text-ink">
                  <input
                    type="checkbox"
                    checked={sendCandidateEmail}
                    onChange={(e) => setSendCandidateEmail(e.target.checked)}
                    className="accent-ink"
                  />
                  <span>Add candidate to this calendar invite</span>
                </label>
              </div>
            </div>

            {/* Row 5: Location / Microsoft Teams Toggle */}
            <div className="grid grid-cols-1 items-start gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small pt-1.5 font-medium text-ink-2">{format === "onsite" ? "Office address *" : "Location"}</span>
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {formatBtn("online", "Microsoft Teams (Online)")}
                  {formatBtn("onsite", "In person (Office)")}
                  {formatBtn("phone", "Phone call")}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    name="whereOrLink"
                    value={whereOrLink}
                    onChange={(e) => {
                      setWhereOrLink(e.target.value);
                      refreshTemplate({ loc: e.target.value });
                    }}
                    placeholder={
                      format === "online"
                        ? "Microsoft Teams link is auto-added when you send from Drafts"
                        : format === "onsite"
                          ? "Enter client office address *"
                          : "Phone number or call note"
                    }
                    className={figmaField + " min-w-[260px] flex-1"}
                  />
                  {format === "online" && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand-tint/60 px-3.5 py-2 text-[12px] font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={makeTeams}
                        onChange={(e) => setMakeTeams(e.target.checked)}
                        className="accent-ink"
                      />
                      <span>Teams meeting</span>
                      {!teamsAvailable && <span className="text-warn">(Teams off)</span>}
                    </label>
                  )}
                </div>
                {format === "onsite" && <p className="t-small text-ink-3">Changing the interview mode cleared the old link. Enter the full office address for the updated invite.</p>}
              </div>
            </div>

            {/* Row 6: Panel, Organiser & Optional Details */}
            <div className="grid grid-cols-1 items-start gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
              <span className="t-small pt-1.5 font-medium text-ink-2">Details</span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  name="panel"
                  value={panel}
                  onChange={(e) => (setPanel(e.target.value), refreshTemplate({ panel: e.target.value }))}
                  placeholder="Panel (e.g. HR Manager, Director)"
                  className={figmaField}
                />
                {format === "onsite" ? (
                  <input
                    name="contactPoint"
                    value={contactPoint}
                    onChange={(e) => (setContactPoint(e.target.value), refreshTemplate({ contact: e.target.value }))}
                    placeholder="Contact point at office"
                    className={figmaField}
                  />
                ) : (
                  <input type="hidden" name="contactPoint" value="" />
                )}
                {round <= 1 && (
                  <input
                    name="website"
                    value={website}
                    onChange={(e) => (setWebsite(e.target.value), refreshTemplate({ site: e.target.value }))}
                    placeholder="Company website (optional)"
                    className={figmaField}
                  />
                )}
                {round >= 2 && (
                  <input
                    name="preparation"
                    value={preparation}
                    onChange={(e) => (setPreparation(e.target.value), refreshTemplate({ prep: e.target.value }))}
                    placeholder="Preparation / presentation note"
                    className={figmaField}
                  />
                )}
                <select
                  name="organiserId"
                  value={organiserId}
                  onChange={(e) => setOrganiserId(e.target.value)}
                  aria-label="Calendar organiser"
                  className={figmaField}
                >
                  {organisers.map((m) => (
                    <option key={m.id} value={m.id}>
                      Organiser: {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Internal Attendees (CC) */}
            {organisers.length > 1 && (
              <div className="grid grid-cols-1 items-center gap-2 py-2.5 sm:grid-cols-[140px_1fr]">
                <span className="t-small font-medium text-ink-3">Optional (CC)</span>
                <div className="flex flex-wrap gap-1.5">
                  {organisers.map((o) => {
                    const key = o.email.trim().toLowerCase();
                    const picked = internalAttendees.includes(key);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => toggleIn(internalAttendees, key, setInternalAttendees)}
                        className={
                          "rounded-full border px-2.5 py-1 text-[12px] transition " +
                          (picked
                            ? "border-ink bg-ink text-ink-inverse"
                            : "border-rule bg-surface text-ink-3 hover:text-ink")
                        }
                      >
                        {picked ? "✓ " : "+ "}
                        {o.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Reschedule / Edit Reason */}
            {(isEdit || isRebooking) && (
              <div className="grid grid-cols-1 items-center gap-2 py-3.5 sm:grid-cols-[140px_1fr]">
                <span className="t-small font-medium text-ink-2">{isRebooking ? "Reschedule Reason" : "Update Note"}</span>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    name="updateReason"
                    value={updateReason}
                    onChange={(e) => setUpdateReason(e.target.value)}
                    placeholder="Reason for moving / updating (e.g. Client requested 30 min later)"
                    className={figmaField + " min-w-[260px] flex-1"}
                  />
                  {isEdit && (
                    <label className="inline-flex cursor-pointer items-center gap-2 t-small font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={sendUpdatedInvite}
                        onChange={(e) => setSendUpdatedInvite(e.target.checked)}
                        className="accent-ink"
                      />
                      <span>Draft updated calendar invite</span>
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ONE Unified Calendar Invite Message Editor & Preview */}
          {(!isEdit || sendUpdatedInvite) && (
            <div className="mx-6 my-4 flex flex-col gap-3 rounded-[18px] border border-rule bg-sunk/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("write")}
                    className={
                      "rounded-full px-3.5 py-1 text-[12px] font-medium " +
                      (viewMode === "write" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")
                    }
                  >
                    Calendar Invite Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("preview")}
                    className={
                      "rounded-full px-3.5 py-1 text-[12px] font-medium " +
                      (viewMode === "preview" ? "bg-ink text-ink-inverse" : "text-ink-2 hover:text-ink")
                    }
                  >
                    Preview Invite
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2">
                    <Icon name="calendar" size={12} className="text-brand" /> 1 Outlook Calendar Invite (Client + Candidate)
                  </span>
                  <button
                    type="button"
                    onClick={() => refreshTemplate({}, true)}
                    className="t-small text-brand hover:underline"
                  >
                    Reset to standard format
                  </button>
                </div>
              </div>

              {viewMode === "preview" && (
                <>
                  <input type="hidden" name="inviteSubject" value={inviteSubject} />
                  <input type="hidden" name="inviteBody" value={inviteBody} />
                </>
              )}

              {viewMode === "write" ? (
                <div className="flex flex-col gap-2">
                  <input
                    name="inviteSubject"
                    value={inviteSubject}
                    onChange={(e) => setInviteSubject(e.target.value)}
                    placeholder="Calendar invite title / subject"
                    className={figmaField + " bg-surface font-medium"}
                  />
                  <textarea
                    name="inviteBody"
                    rows={10}
                    value={inviteBody}
                    onChange={(e) => setInviteBody(e.target.value)}
                    className={figmaField + " bg-surface font-sans text-[13px]"}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 rounded-[14px] bg-surface p-4">
                  <p className="t-micro text-brand">OUTLOOK CALENDAR INVITE PREVIEW</p>
                  <p className="t-small text-ink-2">
                    <strong>Required attendees:</strong> {allRecipients.join(", ") || "(add client/candidate email above)"}
                  </p>
                  {internalAttendees.length > 0 && (
                    <p className="t-small text-ink-2">
                      <strong>Optional (CC):</strong> {internalAttendees.join(", ")}
                    </p>
                  )}
                  <p className="t-small text-ink">
                    <strong>Title:</strong> {inviteSubject}
                  </p>
                  <p className="t-small text-ink-2">
                    <strong>When:</strong> {formatTimeRange(atLocal, durationMin)}
                  </p>
                  <pre className="mt-1 whitespace-pre-wrap rounded-[10px] bg-sunk/60 p-3 font-sans text-[13px] text-ink">
                    {renderPreviewBody(inviteBody)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Safe Draft-First Footer (No Risky Direct Send Button!) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-sunk/40 px-6 py-4">
            <p className="t-small text-ink-3">
              Always saved as a draft first — nothing is sent until you double-check and click Approve &amp; send.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={closeHref} scroll={false} className={pillSecondary}>
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitBlocked}
                className={pillPrimary + (submitBlocked ? " cursor-not-allowed opacity-50" : "")}
              >
                {isEdit
                  ? sendUpdatedInvite
                    ? "Save Updated Invite Draft"
                    : "Save Interview Changes"
                  : isRebooking
                    ? "Save Rescheduled Invite Draft"
                    : "Save Calendar Invite Draft"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

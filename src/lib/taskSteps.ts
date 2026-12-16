/**
 * Pure subtask (step) templates and auto-ticking rules for My Work tasks (16 Dec Ops meeting).
 *
 * Three standard operational workflows:
 *  1. schedule_interviews — triggered when candidates are externally shortlisted; due TODAY (calling happens today).
 *  2. interview_day       — triggered the day before an interview (TA double confirmation + forward to client group).
 *  3. interview_feedback  — triggered after an interview time passes (candidate feedback, client feedback, group updates).
 */
import type { Id, OpsTaskStep } from "@/data/types";
import { COLOMBO_OFFSET_MS } from "./calendar";

export interface StepCandidateInput {
  candidateId: string;
  candidateName: string;
  cvFileId?: Id | null;
  phone?: string | null;
}

/** End of the current Colombo business day (17:00 LKT), so urgent calling tasks always land in "Today", never "Later". */
export function todayDueAtColombo(now = Date.now()): number {
  const lkt = new Date(now + COLOMBO_OFFSET_MS);
  const y = lkt.getUTCFullYear();
  const m = lkt.getUTCMonth();
  const d = lkt.getUTCDate();
  return Date.UTC(y, m, d, 17, 0) - COLOMBO_OFFSET_MS;
}

/** Build the standard 5-part checklist for scheduling interviews (with 1 call step + 1 Teams invite step per candidate). */
export function buildScheduleInterviewsSteps(input: {
  candidates: StepCandidateInput[];
  taName?: string | null;
}): OpsTaskStep[] {
  const steps: OpsTaskStep[] = [
    {
      id: "step_feedback_group",
      label: "Post shortlist to Feedback group",
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:feedback_shortlist",
    },
  ];

  for (const c of input.candidates) {
    steps.push({
      id: "step_call_" + c.candidateId,
      label: `Call ${c.candidateName} for interview confirmation`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: `call:${c.candidateId}`,
      candidateId: c.candidateId,
      candidateName: c.candidateName,
      cvFileId: c.cvFileId ?? null,
      phone: c.phone ?? null,
    });
  }

  steps.push(
    {
      id: "step_client_group",
      label: "Send confirmed schedule to Client group",
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:client_schedule",
    },
    {
      id: "step_interview_group",
      label: `Post confirmed schedule to Interview group${input.taName ? ` (tag ${input.taName})` : " (tag TA)"}`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:interview_schedule",
    },
  );

  for (const c of input.candidates) {
    steps.push({
      id: "step_invite_" + c.candidateId,
      label: `Send Teams invite & email to ${c.candidateName}`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: `invite:${c.candidateId}`,
      candidateId: c.candidateId,
      candidateName: c.candidateName,
      cvFileId: c.cvFileId ?? null,
      phone: c.phone ?? null,
    });
  }

  return steps;
}

/** Merge newly externally shortlisted candidates into an existing Schedule Interviews task without duplicating steps. */
export function mergeScheduleInterviewsCandidates(existing: OpsTaskStep[], added: StepCandidateInput[]): OpsTaskStep[] {
  const out = [...existing];
  for (const c of added) {
    const callKey = `call:${c.candidateId}`;
    if (!out.some((s) => s.autoKey === callKey)) {
      out.push({
        id: "step_call_" + c.candidateId,
        label: `Call ${c.candidateName} for interview confirmation`,
        done: false,
        doneAt: null,
        doneBy: null,
        autoKey: callKey,
        candidateId: c.candidateId,
        candidateName: c.candidateName,
        cvFileId: c.cvFileId ?? null,
        phone: c.phone ?? null,
      });
    }
    const inviteKey = `invite:${c.candidateId}`;
    if (!out.some((s) => s.autoKey === inviteKey)) {
      out.push({
        id: "step_invite_" + c.candidateId,
        label: `Send Teams invite & email to ${c.candidateName}`,
        done: false,
        doneAt: null,
        doneBy: null,
        autoKey: inviteKey,
        candidateId: c.candidateId,
        candidateName: c.candidateName,
        cvFileId: c.cvFileId ?? null,
        phone: c.phone ?? null,
      });
    }
  }
  return out;
}

/** Build the day-before / morning-of double-confirmation checklist. */
export function buildInterviewDaySteps(candidates: StepCandidateInput[]): OpsTaskStep[] {
  return [
    ...candidates.map((c) => ({
      id: "step_dayof_" + c.candidateId,
      label: `TA double-confirmation for ${c.candidateName}`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: `dayof:${c.candidateId}`,
      candidateId: c.candidateId,
      candidateName: c.candidateName,
      cvFileId: c.cvFileId ?? null,
      phone: c.phone ?? null,
    })),
    {
      id: "step_forward_client_confirm",
      label: "Forward attendance confirmation to Client group",
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:client_confirm",
    },
  ];
}

/** Build the post-interview feedback checklist. */
export function buildInterviewFeedbackSteps(c: StepCandidateInput): OpsTaskStep[] {
  return [
    {
      id: "step_cand_fb_" + c.candidateId,
      label: `Record ${c.candidateName}'s feedback (length, panel, feeling, still keen)`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: `cand_fb:${c.candidateId}`,
      candidateId: c.candidateId,
      candidateName: c.candidateName,
      cvFileId: c.cvFileId ?? null,
    },
    {
      id: "step_client_fb_" + c.candidateId,
      label: `Record client's feedback for ${c.candidateName}`,
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: `client_fb:${c.candidateId}`,
      candidateId: c.candidateId,
      candidateName: c.candidateName,
      cvFileId: c.cvFileId ?? null,
    },
    {
      id: "step_post_fb_group",
      label: "Post outcome to Feedback group",
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:feedback_outcome",
    },
    {
      id: "step_forward_good_fb",
      label: "Forward good candidate feedback to Client group (skip if poor)",
      done: false,
      doneAt: null,
      doneBy: null,
      autoKey: "group:client_good_feedback",
    },
  ];
}

/** Toggle one step by id or autoKey. Returns updated list and whether anything changed. */
export function setStepDone(
  steps: OpsTaskStep[],
  match: { id?: string; autoKey?: string },
  done: boolean,
  by: Id | null,
  now = Date.now(),
): { steps: OpsTaskStep[]; changed: boolean; allDone: boolean } {
  let changed = false;
  const next = steps.map((s) => {
    const hit = (match.id && s.id === match.id) || (match.autoKey && s.autoKey === match.autoKey);
    if (!hit || s.done === done) return s;
    changed = true;
    return { ...s, done, doneAt: done ? now : null, doneBy: done ? by : null };
  });
  return {
    steps: next,
    changed,
    allDone: next.length > 0 && next.every((s) => s.done),
  };
}

/** Summary counts for displaying subtask progress on My Work cards. */
export function stepProgress(steps?: OpsTaskStep[] | null): { total: number; done: number; left: number } {
  const list = steps ?? [];
  const done = list.filter((s) => s.done).length;
  return { total: list.length, done, left: list.length - done };
}

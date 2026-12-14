/**
 * What one pass of the clocks decides (15, Phase 1 step 13).
 *
 * The clocks are the whole point of the Ops system: they remember so that
 * nobody has to. This file decides, for a given moment, which clocks warn,
 * which fire, and what each one leaves behind for a person to do. It touches
 * no database, so every case can be tested.
 */

import type { OpsTask, OpsTimer } from "@/data/types";
import { nextState } from "./timers";

export interface TickAction {
  timerId: string;
  state: "warned" | "fired";
  /** A fired clock always leaves something a person can act on. */
  task: Pick<OpsTask, "kind" | "title" | "body" | "assigneeId" | "dueAt" | "subjectType" | "subjectId" | "link"> | null;
}

/** What a clock means when it goes off, in the words the task will carry. */
const WHEN_FIRED: Record<string, { kind: OpsTask["kind"]; title: string; body: string }> = {
  "esa.chase": {
    kind: "approve",
    title: "The agreement has not come back",
    body: "The next follow-up is drafted. Read it, change anything you want, then approve it.",
  },
  "esa.countersign": {
    kind: "remind",
    title: "The Director has not countersigned yet",
    body: "One day was the rule. The client is waiting for their copy back.",
  },
  "esa.decline": {
    kind: "decide",
    title: "Two weeks with no signed agreement",
    body: "Decide whether to mark the agreement declined. The search stays blocked until you do.",
  },
  "set.due": {
    kind: "approve",
    title: "A set is due at the client today",
    body: "The agreement promised it by now. Send it, or say on the set why it is pending.",
  },
  "set.ownership": {
    kind: "check",
    title: "The CV ownership window has closed",
    body: "After today a claim on any CV in this set is refused. Nothing more to do unless the client claims one.",
  },
  "talentpulse.compile": {
    kind: "record",
    title: "Talent Pulse: it is Tuesday",
    body: "This week's issue is compiled. Each role needs its line from the TA, then it goes to marketing for tomorrow.",
  },
  "interview.day": {
    kind: "record",
    title: "Did the interview happen?",
    body: "Mark whether they came. A no-show the client hears about from us is better than one they tell us about.",
  },
  "interview.report": {
    kind: "check",
    title: "The client booked an interview and has not told us the date",
    body: "They said they would book it themselves. The follow-up is drafted - read it, then approve it. Without the date nothing after it can be tracked.",
  },
  "slots.chase": {
    kind: "approve",
    title: "The client has not sent interview times",
    body: "The follow-up is drafted. Read it, then approve it. If they stay quiet, ring them.",
  },
  "ad.close": {
    kind: "check",
    title: "A TopJobs advert is two weeks old",
    body: "It comes down now. Tick it closed and the TA System is told, so nobody applies to a job that has gone.",
  },
  "report.weekly": {
    kind: "record",
    title: "The weekly report: it is Monday",
    body: "This week's report is built from the TA System and our own rows. Read it, then approve it and the Director's email is drafted.",
  },
  "lead.inviteBack": {
    kind: "call",
    title: "Time to go back to a client we turned down",
    body: "The package was wrong for the role when we last spoke. Ask them whether anything has changed.",
  },
  "feedback.call": {
    kind: "call",
    title: "Still no feedback - ring them",
    body: "Asked in writing and heard nothing. Call today, then write down what they said.",
  },
  "silence.hold": {
    kind: "decide",
    title: "Two weeks of silence on a set",
    body: "The notice is drafted. Approve it and the position goes on hold; it never closes by itself.",
  },
  "hold.review": {
    kind: "decide",
    title: "A position has been on hold for thirty days",
    body: "The owner's rule: somebody looks at it every thirty days. Lift it, or leave it and be asked again.",
  },
  "hire.unreported": {
    kind: "decide",
    title: "Three months since the set went, and no hire reported",
    body: "If they hired somebody from it without telling us, the agreement adds a 50% surcharge. Check, then decide.",
  },
  "feedback.chase": {
    kind: "call",
    title: "No feedback from the client yet",
    body: "Call them today, then write down what they said.",
  },
  "doj.remind.fortnight": {
    kind: "check",
    title: "Somebody joins in 14 days",
    body: "Two weeks out is when a candidate who is wobbling can still be saved. Confirm offer details and readiness.",
  },
  "doj.remind.week": {
    kind: "check",
    title: "Somebody joins in a week",
    body: "A week out is when a candidate who is wobbling can still be saved. The TA checks they are still coming.",
  },
  "doj.remind.day": {
    kind: "check",
    title: "Somebody joins tomorrow",
    body: "Last check before the day. If anything has changed, the client has to hear it today.",
  },
  "doj.join": {
    kind: "call",
    title: "Joining day: did they turn up?",
    body: "The TA phones them this morning. Mark whether they joined - the invoice and the guarantee both start from it.",
  },
  "invoice.due": {
    kind: "approve",
    title: "An invoice is due today",
    body: "The agreement's payment days from their first working day are up. If nothing has come in, the follow-up is drafted for you.",
  },
  // 26 Nov (PR 3 review): without this each weekly reminder also left a junk "This clock has run out." task.
  "invoice.remind": {
    kind: "approve",
    title: "An invoice payment reminder is drafted",
    body: "The client has not paid yet. Read the reminder, then approve it.",
  },
  "invoice.chase": {
    kind: "approve",
    title: "The invoice is past its due date",
    body: "The late charge is added up. A follow-up is drafted unless they have replied since the last one: read it and approve it.",
  },
  "replacement.deadline": {
    kind: "decide",
    title: "The replacement window is up, and no replacement",
    body: "The question goes to the Director of Operations: keep looking, or refund part of the fee as the agreement says. A refund is a decision, never a timeout.",
  },
  "guarantee.warn": {
    kind: "check",
    title: "The guarantee has fifteen days left",
    body: "Check the person is still in the job, so a leaver is not a surprise on day ninety.",
  },
  "guarantee.end": {
    kind: "decide",
    title: "The guarantee ends today",
    body: "If nobody has left, tick a clean end and the close list is made for you.",
  },
  "interview.reconfirm": {
    kind: "check",
    title: "An interview is tomorrow",
    body: "The client's reminder is drafted. The TA reconfirms the candidate - if they have gone quiet, the client is told today, not in the morning.",
  },
  "meeting.reminder.day": {
    kind: "remind",
    title: "A client meeting is tomorrow",
    body: "Check the client still means it, and that the TA lead knows.",
  },
  "meeting.reminder.hour": {
    kind: "remind",
    title: "A client meeting is in an hour",
    body: "Nothing to do unless it does not happen - then mark it not held.",
  },
  "meeting.rebook": {
    kind: "call",
    title: "A client meeting was not held",
    body: "Book it again and tell them. Three attempts with no reply closes the lead.",
  },
  "esa.send": {
    kind: "approve",
    title: "The agreement should be out by now",
    body: "It goes within two hours of the call, from the brief you wrote down.",
  },
  "test.clock": {
    kind: "check",
    title: "The test clock finished",
    body: "This is what every clock does when its time runs out: it leaves you something to do.",
  },
};

/** One pass. Nothing happens twice: a clock that already fired is left alone. */
export function tick(timers: OpsTimer[], now: number): TickAction[] {
  const actions: TickAction[] = [];
  for (const timer of timers) {
    const state = nextState(timer, now);
    // nextState only ever answers with one of these two, or nothing at all.
    if (state !== "warned" && state !== "fired") continue;
    if (state === "warned") {
      actions.push({ timerId: timer.id, state, task: null });
      continue;
    }
    const known = WHEN_FIRED[timer.kind];
    // A clock nobody has written words for still has to leave a usable task,
    // and its label is the whole title rather than an addition to one.
    const meaning = known ?? {
      kind: "check" as const,
      title: timer.payload.label || timer.kind,
      body: "This clock has run out.",
    };
    actions.push({
      timerId: timer.id,
      state,
      task: {
        kind: meaning.kind,
        title: known && timer.payload.label ? meaning.title + " · " + timer.payload.label : meaning.title,
        body: meaning.body,
        assigneeId: timer.ownerId,
        dueAt: now,
        subjectType: timer.subjectType,
        subjectId: timer.subjectId,
        link: null,
      },
    });
  }
  return actions;
}

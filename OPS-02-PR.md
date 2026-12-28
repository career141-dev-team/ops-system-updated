**Title:** OPS-02: Team plans as one card per person; drop My own work; + Task to several people

## What it is
From the Ops lead's review (17-18 Dec): "Replace the review section with direct individual cards for each team member." "Remove My Work, My Plan is enough." She also wants to give a task to one or more team members at once.

## What changed
1. **Team plans tab: one card per team member.** Each card has the name, the plan status chip (Pending Approval amber / Approved green / Revision Required red / No plan yet grey; a draft plan counts as no plan yet) and six counts: Today's / Pendings / Overdues / Completed / Transferred / Cancelled.
2. **Each count links to Team tasks**, filtered to that person and that status (OPS-01). The counts come from `teamCounts` in `src/lib/teamTasks.ts`, which uses the same placement as the board, so the card and the board always show the same number.
3. **Buttons on each card:** View / Edit / Add tasks or instructions / Approve / Request revisions. Approve and Request revisions show only on a submitted plan. Request revisions opens the plan at the comment box, because a revision needs a reason.
   - **Edit is new:** the Lead can reorder a member's plan, change minutes or remarks, or take a task off it (the task itself stays). Rule `editPlanItems` in `src/lib/dailyPlans.ts`, action `leadEditPlanAction`. It is written to the audit log as `dayPlan.lead_edited` and the member gets a notification. The plan's status does not change.
4. **The Lead's "My own work" tab is removed.** The tabs are now Overview / Team plans / Team tasks / Approvals / My plan / Drafts. `/?view=today` lands on Overview for a Lead.
5. **+ → Task goes to one or more people:** tick boxes instead of one "Assign to" dropdown, and each person ticked gets their own task. Ticking nobody keeps the task for yourself. The Note panel has done this since 15 Dec; the Task panel was the one that took only one person.

Pictures: `ops-review-2026-12/now-team-plans.png` (before), `ops-review-2026-12/wanted-team-day-plans-mockup.png` (wanted).

## Files
- `app/(home)/LeadWorkspace.tsx`: the cards and the Edit plan panel
- `app/page.tsx`: tabs; passes the counts
- `app/QuickAdd.tsx`, `app/actions/tasks.ts`: the + Task tick boxes, one task per person
- `app/actions/dailyPlans.ts`: `leadEditPlanAction`
- `src/lib/teamTasks.ts`, `src/lib/dailyPlans.ts`: the new rules
- `tests/teamtasks.test.ts`, `tests/dailyPlans.test.ts`: their tests
- `docs/STATUS.md`: the OPS-02 note
- `docs/09-DECISIONS-AND-QUESTIONS.md`: the decisions behind it (what Edit means, no My own work for a Lead, + Task to several people)

## Checked
- `node tests/run.mjs`: all 196 suites pass. `npx tsc --noEmit`: clean.
- Local app (`sh deploy/local/start-ui.sh`) as Sample Ops lead: the cards show the right chips and counts; a count opens Team tasks with the same person and status picked (Overdues 5 → Overdue 5); View, Edit and Add tasks or instructions open; the tabs are right and `/?view=today` lands on Overview; + → Task shows the tick boxes.

## Not checked
- Approve, Request revisions and saving an Edit were not clicked on the local app (the sample data has no submitted plan). To test: sign in as Sample Ops owner → Plan the Day → submit, then as the Lead use the card.
- Not run on the Convex store.
- Open: "Interviews moved by someone else" and "Thank-you emails to send" were shown to a Lead only on My own work, so a Lead no longer sees them. Where they should go for a Lead is not decided.
- The Overview's own Team Day Plans table (Sanjeev's) still opens the review panel for Edit, not the new Edit panel.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

import { logCandidateTestimonial } from "@/app/actions";
import { ChoiceGroup, PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { TESTIMONIAL_ASKED_HOW, TESTIMONIAL_CHANNELS, TESTIMONIAL_LABELS, type TestimonialChannel } from "@/lib/money";
import { closeHref, panelHref } from "@/lib/panel";
import type { CandidateLevel } from "@/lib/positionCandidates";

import type { TabProps } from "./ctx";
import { Person } from "./interviews/parts";
import { positionPeople } from "./people";
import { dayMonth } from "./shared/fmt";

const GROUPS: { title: string; levels: CandidateLevel[] }[] = [
  { title: "Placed", levels: ["guarantee", "joining"] },
  { title: "Client shortlisted", levels: ["interview", "external"] },
  { title: "Shortlisted", levels: ["internal"] },
];
const label = (channel: string) => TESTIMONIAL_LABELS[channel as TestimonialChannel] ?? channel;

/** Candidate feedback and testimonials (30 Nov, owner): ring them, note that you asked, then where they added it. */
export default function Testimonials({ c, sp }: TabProps) {
  const path = `/positions/${c.position.id}`;
  const people = positionPeople(c);
  const here = panelHref(path, sp, "candidate-feedback");
  const hidden = (applicationTaId: string, step: "asked" | "received") => (
    <>
      <input type="hidden" name="positionId" value={c.position.id} />
      <input type="hidden" name="applicationTaId" value={applicationTaId} />
      <input type="hidden" name="step" value={step} />
      <input type="hidden" name="back" value={here} />
    </>
  );
  const shown = GROUPS.map((g) => ({ ...g, people: people.filter((p) => g.levels.includes(p.level)) })).filter((g) => g.people.length > 0);

  return (
    <Panel kicker="Candidate feedback" title="Feedback and testimonials" sub={`${c.clientName} > ${c.position.title}`} closeHref={closeHref(path, sp)}>
      {sp.msg && <p className="t-small mb-3 rounded-[12px] bg-sunk px-3.5 py-2.5">{sp.msg}</p>}
      {shown.length === 0 && (
        <PanelSection title="Candidates">
          <p className="t-body text-ink-3">Nobody is shortlisted or placed on this position yet.</p>
        </PanelSection>
      )}
      {shown.map((g) => (
        <PanelSection key={g.title} title={g.title}>
          {g.people.map((p) => {
            const t = c.position.testimonials?.find((x) => x.applicationTaId === p.applicationTaId);
            // Recorded on the Offer tab counts too.
            const placed = c.itsPlacements.find((x) => x.applicationTaId === p.applicationTaId)?.testimonial;
            const doneOn = t?.channel ?? (placed?.candidate === "done" ? (placed.candidateChannel ?? placed.channel ?? "Other") : undefined);
            const state = doneOn ? "Added: " + label(doneOn) : t?.askedAt ? `Asked ${dayMonth(t.askedAt)}` : "Not asked";
            return (
              <details key={p.applicationTaId} name="testimonial-person" className="rounded-[14px] border border-rule">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
                  <span className="t-body-m">{p.name}</span>
                  <span className={"t-small " + (doneOn ? "text-brand" : t?.askedAt ? "text-warn" : "text-ink-3")}>{state}</span>
                </summary>
                <div className="flex flex-col gap-4 border-t border-rule px-4 py-3">
                  <Person name={p.name} line={p.phone || "The number is in the TA System"} phone={p.phone} />
                  {t?.text && <p className="t-body whitespace-pre-line break-words rounded-[14px] bg-sunk px-4 py-3 text-ink-2">{t.text}</p>}
                  {c.mayManage && (
                    <>
                      <form action={logCandidateTestimonial} className="flex flex-col gap-3">
                        {hidden(p.applicationTaId, "asked")}
                        <PanelField label="1. You asked for feedback or a testimonial">
                          <ChoiceGroup name="how" label="How you asked" value={t?.askedHow ?? "Phone call"} options={[...TESTIMONIAL_ASKED_HOW]} />
                        </PanelField>
                        <div>
                          <button className={pillSecondary}>Mark as asked</button>
                        </div>
                      </form>
                      <form action={logCandidateTestimonial} className="flex flex-col gap-3 border-t border-rule pt-3">
                        {hidden(p.applicationTaId, "received")}
                        <PanelField label="2. They added it. Where?">
                          <ChoiceGroup name="channel" label="Where they added it" required value={doneOn} options={TESTIMONIAL_CHANNELS.map((ch) => ({ value: ch, label: TESTIMONIAL_LABELS[ch] }))} />
                        </PanelField>
                        <PanelField label="The testimonial, or the link to it">
                          <textarea name="text" required minLength={4} rows={3} defaultValue={t?.text ?? ""} className={panelInput} />
                        </PanelField>
                        <div>
                          <button className={pillPrimary}>Save the testimonial</button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              </details>
            );
          })}
        </PanelSection>
      ))}
    </Panel>
  );
}

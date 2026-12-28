import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { addHiringApplicant, addScoop } from "@/app/actions";
import Icon, { type IconName } from "@/app/Icon";
import { Card, EmptyState, PanelField, PillTabs, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import { desk, fileIn, textOf } from "@/data/desk";
import { dayWord } from "@/lib/calendarBoard";
import { viewHref } from "@/lib/files";
import {
  colomboDateTimeInput,
  comingInterviews,
  countOf,
  daysSince,
  defaultHiringInterviewAt,
  hiringInterviewersFrom,
  hiringView,
  isHiringCaller,
  roundOf,
  vacancyById,
  vacancyInterviewRows,
  vacancySourceLabel,
} from "@/lib/hiring";
import { hiringSample } from "@/lib/hiringSample";
import { applicantRows } from "@/lib/hiringTable";
import { closeHref, panelHref } from "@/lib/panel";
import { can } from "@/lib/roles";
import { closeSendHref } from "@/lib/sendModal";
import { currentMember } from "@/lib/session";
import CvDropZone from "../CvDropZone";
import HiringPanel, { type HiringPanelKind } from "./HiringPanel";
import { HiringSendModal } from "./HiringSendModals";
import VacancyCandidatesTab from "./tabs/VacancyCandidatesTab";
import VacancyInterviewsTab from "./tabs/VacancyInterviewsTab";
import VacancyOutcomesTab from "./tabs/VacancyOutcomesTab";
import VacancyPipelineTab from "./tabs/VacancyPipelineTab";

const PANELS: HiringPanelKind[] = ["call", "book-interview", "add-result", "decide", "reject", "cv", "details"];
const VIEWS = ["candidates", "pipeline", "interviews", "outcomes"] as const;
type VacancyView = (typeof VIEWS)[number];

/**
 * H2 · Internal Hiring Vacancy detail (redesigned 28 Dec to mirror Positions /positions/[id]):
 * Header + metadata chips, 4-cell KPI strip, and PillTabs for Candidates, Pipeline, Interviews, and Outcomes.
 */
export default async function VacancyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const { id } = await params;
  const sp = await searchParams;
  const db = await desk();
  const now = Date.now();
  const view = hiringView(db, process.env.OPS_DEV_SIGNIN === "on" ? hiringSample(now) : null);
  const v = vacancyById(view, id);
  if (!v) {
    if (view.vacancies.length === 0) {
      return (
        <div className="flex flex-col gap-[22px]">
          <Link href="/hiring?tab=vacancies" className="t-body-m inline-flex items-center gap-2 text-ink-2 hover:underline">
            <Icon name="chevron-left" size={18} /> Internal Hiring
          </Link>
          <Card>
            <EmptyState icon="briefcase" title="This vacancy is not here">
              Hiring for our own team is not connected yet, so no vacancy can be opened.
            </EmptyState>
          </Card>
        </div>
      );
    }
    notFound();
  }

  const path = `/hiring/${v.id}`;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const viewKey: VacancyView = VIEWS.includes(one("view") as VacancyView) ? (one("view") as VacancyView) : "candidates";
  const to = (k: VacancyView) => `${path}?view=${k}`;
  const n = (s: Parameters<typeof countOf>[1]) => countOf(v, s);
  const toCall = n("call") + n("new");
  const oldest = Math.max(0, ...v.applicants.filter((a) => a.stage === "call" || a.stage === "new").map((a) => daysSince(a.since, now)));
  const openName = typeof sp.panel === "string" && PANELS.includes(sp.panel as HiringPanelKind) ? (sp.panel as HiringPanelKind) : null;
  const on = typeof sp.on === "string" ? v.applicants.find((a) => a.id === sp.on) : undefined;
  const cvFile = on?.cvFileId ? fileIn(db, on.cvFileId) : null;
  const mayManage = can(me, "client.manage");
  const canCall = isHiringCaller(me);
  const mineOnly = sp.mine === "1";
  const memberName = new Map(db.members.map((m) => [m.id, m.name]));
  const ownerName = (v.ownerId ? memberName.get(v.ownerId) : undefined) ?? v.hold?.who ?? "—";
  const leadershipInterviewers = hiringInterviewersFrom(textOf(db, "hiring.interviewers", ""), db.members);
  const defaultInterviewAt = colomboDateTimeInput(defaultHiringInterviewAt(now, db.holidays.map((h) => h.date)));
  const coming = comingInterviews(db.applicants ?? [], v.id, now).map((a) => ({
    at: a.at,
    name: a.name,
    line: [`Interview ${roundOf(a)}`, a.place, a.interviewer].filter(Boolean).join(" · "),
  }));
  const interviewRows = vacancyInterviewRows(v);
  const rows = applicantRows({ vacancies: [v], slots: view.slots, hiredThisMonth: view.hiredThisMonth }, now);
  const outcomesCount = v.applicants.filter((a) => ["hired", "non_responsive", "not_interested", "declined", "rejected"].includes(a.stage)).length;
  const activePipelineCount = v.applicants.length - outcomesCount;

  const tags: { icon: IconName; label: string; value: string }[] = [
    { icon: "building", label: "Department", value: v.department || "General" },
    { icon: "search", label: "Source", value: vacancySourceLabel(v) || "—" },
    { icon: "user", label: "Owner", value: ownerName },
    { icon: "briefcase", label: "Places", value: `${v.filled} of ${v.places} filled` },
    { icon: "calendar", label: "Posted", value: dayWord(v.postedAt).slice(4) },
    ...(v.status === "on_hold" && v.hold
      ? [{ icon: "clock" as const, label: "Hold since", value: dayWord(v.hold.since).slice(4) }]
      : v.dueAt
        ? [{ icon: "clock" as const, label: "Due", value: dayWord(v.dueAt).slice(4) }]
        : []),
  ];

  const cell = (icon: IconName, tile: string, label: string, value: number, line: string, href: string) => (
    <Link key={label} href={href} className="group flex min-w-0 flex-1 items-center gap-3.5 py-1">
      <span className={"flex size-12 shrink-0 items-center justify-center rounded-[14px] " + tile}>
        <Icon name={icon} size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-micro text-ink-3">{label.toUpperCase()}</span>
        {line && <span className="t-small truncate text-ink-3">{line}</span>}
        <span className="text-[36px] font-light leading-[44px] text-ink">{value}</span>
      </span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-[22px]">
      {/* Header matching Positions /positions/[id] */}
      <div className="flex flex-wrap items-center gap-3.5 p-1">
        <Link
          href="/hiring?tab=vacancies"
          aria-label="Back to Internal Hiring Vacancies"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk"
        >
          <Icon name="chevron-left" size={18} />
        </Link>
        <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="t-display">{v.title}</h1>
            <span
              className={
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium leading-4 " +
                (v.status === "on_hold" ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand")
              }
            >
              <span aria-hidden className={"size-1.5 rounded-full " + (v.status === "on_hold" ? "bg-warn" : "bg-brand")} />
              {v.status === "on_hold" ? "On Hold" : "Open"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCall && viewKey === "pipeline" && (
            <Link
              href={mineOnly ? to("pipeline") : `${to("pipeline")}&mine=1`}
              className={"t-label shrink-0 rounded-full px-3.5 py-2 " + (mineOnly ? "bg-brand text-ink-inverse" : "border border-rule bg-surface text-ink hover:bg-sunk")}
            >
              {mineOnly ? "Mine (showing claimed)" : "Mine"}
            </Link>
          )}
          {mayManage && (
            <Link href={panelHref(path, { view: viewKey }, "add-scoop")} scroll={false} className={pillSecondary + " shrink-0"}>
              <Icon name="file" size={16} />
              Upload CVs (Scoop)
            </Link>
          )}
          {mayManage && (
            <Link href={panelHref(path, { view: viewKey }, "add-applicant")} scroll={false} className={pillPrimary + " shrink-0"}>
              <Icon name="plus" size={16} />
              Add applicant
            </Link>
          )}
        </div>
        <ul aria-label="Vacancy details" className="flex basis-full flex-wrap gap-2">
          {tags.map((t) => (
            <li key={t.label} className="max-w-full">
              <span className="t-small inline-flex items-center gap-1.5 rounded-full bg-info-soft px-3 py-1.5 text-info">
                <Icon name={t.icon} size={14} />
                <span className="opacity-80">{t.label}</span>
                {t.value}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {typeof sp.msg === "string" && <div className="t-body rounded-[16px] border border-rule bg-sunk px-4 py-3">{sp.msg}</div>}

      {/* 4-cell KPI summary strip matching Positions */}
      <section className="max-md:hidden flex flex-wrap items-center gap-x-2 gap-y-4 rounded-[28px] bg-surface px-7 py-[22px] shadow-card">
        {cell("phone", "bg-warn-soft text-warn", "Calling", toCall + n("fits"), toCall ? `${toCall} to call · oldest ${oldest}d` : "nobody waits", to("candidates"))}
        <div className="mx-1 hidden h-[70px] w-px bg-rule pg-lg:block" />
        {cell("calendar", "bg-info-soft text-info", "Interviews", n("interview"), coming.length ? `${coming.length} upcoming` : `${interviewRows.length} total`, to("interviews"))}
        <div className="mx-1 hidden h-[70px] w-px bg-rule pg-lg:block" />
        {cell("briefcase", "bg-bg-brand text-brand", "Shortlisted & Offered", n("shortlisted") + n("decision") + n("offered"), `${n("shortlisted") + n("decision")} shortlisted · ${n("offered")} offered`, to("pipeline"))}
        <div className="mx-1 hidden h-[70px] w-px bg-rule pg-lg:block" />
        {cell("check", "bg-bg-brand text-brand", "Hired", v.filled, `of ${v.places} ${v.places === 1 ? "place" : "places"}`, to("outcomes"))}
      </section>

      <PillTabs
        active={viewKey}
        items={[
          { key: "candidates", label: "Candidates", count: v.applicants.length || undefined, href: to("candidates") },
          { key: "pipeline", label: "Pipeline", count: activePipelineCount || undefined, href: to("pipeline") },
          { key: "interviews", label: "Interviews", count: interviewRows.length || undefined, href: to("interviews") },
          { key: "outcomes", label: "Outcomes", count: outcomesCount || undefined, href: to("outcomes") },
        ]}
      />

      {viewKey === "candidates" && (
        <VacancyCandidatesTab vacancy={v} rows={rows} path={path} sp={{ view: viewKey }} filters={{ q: one("q"), stage: one("stage") }} mayManage={mayManage} />
      )}
      {viewKey === "pipeline" && (
        <VacancyPipelineTab
          vacancy={v}
          path={path}
          sp={{ view: viewKey, ...(mineOnly ? { mine: "1" } : {}) }}
          meId={me.id}
          mayManage={mayManage}
          canCall={canCall}
          mineOnly={mineOnly}
          memberName={memberName}
        />
      )}
      {viewKey === "interviews" && (
        <VacancyInterviewsTab vacancyId={v.id} rows={interviewRows} coming={coming} path={path} sp={{ view: viewKey }} mayManage={mayManage} />
      )}
      {viewKey === "outcomes" && <VacancyOutcomesTab vacancy={v} path={path} sp={{ view: viewKey }} mayManage={mayManage} />}

      {openName && on && (
        <HiringPanel
          kind={openName}
          v={v}
          a={on}
          now={now}
          closeHref={closeHref(path, { view: viewKey })}
          cvHref={cvFile ? viewHref(cvFile) : null}
          vacancies={view.vacancies.map((x) => ({ id: x.id, title: x.title }))}
          interviewers={leadershipInterviewers}
          defaultInterviewAt={defaultInterviewAt}
        />
      )}
      {sp.panel === "add-applicant" && mayManage && (
        <Panel kicker="Internal Hiring" title="Add an applicant" sub={v.title} closeHref={closeHref(path, { view: viewKey })}>
          <PanelMsg />
          <form action={addHiringApplicant} encType="multipart/form-data">
            <input type="hidden" name="vacancyId" value={v.id} />
            <PanelBack id={"add-applicant-" + v.id} done={`${path}?view=${viewKey}`} />
            <PanelSection title="Applicant details">
              <PanelField label="Full name">
                <input name="name" required placeholder="e.g. Nimali Perera" className={panelInput} />
              </PanelField>
              <PanelField label="Source">
                <input name="source" defaultValue="LinkedIn" required placeholder="LinkedIn, Referral, TopJobs" className={panelInput} />
              </PanelField>
              <PanelField label="CV (optional, PDF or Word)">
                <input name="cv" type="file" accept=".pdf,.doc,.docx" className={panelInput} />
              </PanelField>
              <PanelField label="Phone (optional)">
                <input name="phone" placeholder="077 123 4567" className={panelInput} />
              </PanelField>
              <PanelField label="Email (optional)">
                <input name="email" type="email" placeholder="name@example.com" className={panelInput} />
              </PanelField>
            </PanelSection>
            <PanelSection title="What happens next">
              <p className="t-body text-ink-2">They appear under &ldquo;To call&rdquo; on this vacancy so the team can screen them.</p>
              <button type="submit" className={pillPrimary + " self-start"}>
                Add applicant
              </button>
            </PanelSection>
          </form>
        </Panel>
      )}
      {sp.panel === "add-scoop" && mayManage && (
        <Panel kicker="Internal Hiring" title="Upload CVs" sub={v.title + ": many CVs at once, read into this vacancy"} closeHref={closeHref(path, { view: viewKey })}>
          <form action={addScoop}>
            <input type="hidden" name="vacancyId" value={v.id} />
            <input type="hidden" name="back" value={`${path}?view=${viewKey}`} />
            <PanelSection title="The CVs">
              <PanelField label="Files (PDF or Word, up to 25 MB in all)">
                <CvDropZone />
              </PanelField>
            </PanelSection>
            <PanelSection title="What happens next">
              <p className="t-body text-ink-2">Each CV is kept, read, and made an applicant to call on this vacancy. Somebody already on file is not added twice. Nothing is sent to anybody.</p>
              <button type="submit" className={pillPrimary + " self-start"}>
                Read the CVs
              </button>
            </PanelSection>
          </form>
        </Panel>
      )}
      {typeof sp.send === "string" && on && (
        <HiringSendModal send={sp.send} vacancy={v} applicant={on} me={me} closeHref={closeSendHref(path, sp)} />
      )}
    </div>
  );
}

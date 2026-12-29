import Link from "next/link";
import { redirect } from "next/navigation";

import { addScoop, createVacancy } from "@/app/actions";
import Icon from "@/app/Icon";
import { Card, EmptyState, PageTitle, PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import CvDropZone from "./CvDropZone";
import HiringInterviewsPanels from "./HiringInterviewsPanels";
import HiringReportsTab from "./HiringReportsTab";
import InterviewsTab from "./InterviewsTab";
import OfferDetailsPanel from "./OfferDetailsPanel";
import OffersHiresTab from "./OffersHiresTab";
import SourcingTab from "./SourcingTab";
import CandidatesTab from "./tabs/CandidatesTab";
import OverviewTab from "./tabs/OverviewTab";
import PipelineTab from "./tabs/PipelineTab";
import VacanciesTab from "./tabs/VacanciesTab";
import { desk, switchedOn, textOf } from "@/data/desk";
import { teamsFake } from "@/lib/graphCalendar";
import {
  colomboDateTimeInput,
  defaultHiringInterviewAt,
  hiringInterviewersFrom,
  hiringView,
} from "@/lib/hiring";
import {
  filterHiringInterviews,
  hiringFollowUps,
  hiringInterviewRows,
} from "@/lib/hiringInterviews";
import {
  countOfferBuckets,
  filterHiringOffers,
  hiringOfferRows,
  resolveOfferBucket,
} from "@/lib/hiringOffers";
import { buildHiringReport, resolveHiringReportPeriod } from "@/lib/hiringReports";
import { hiringSample } from "@/lib/hiringSample";
import { filterHiringSourcingRows, hiringSourcingRows } from "@/lib/hiringSourcing";
import { applicantRows } from "@/lib/hiringTable";
import { closeHref, panelHref } from "@/lib/panel";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";

const TABS = [
  { k: "overview", label: "Overview" },
  { k: "vacancies", label: "Vacancies" },
  { k: "candidates", label: "Candidates" },
  { k: "pipeline", label: "Pipeline" },
  { k: "interviews", label: "Interviews" },
  { k: "offers", label: "Offers & Hires" },
  { k: "sourcing", label: "Sourcing" },
  { k: "reports", label: "Reports" },
] as const;

type HiringTabKey = (typeof TABS)[number]["k"];

function resolveTab(sp: Record<string, string | string[] | undefined>): HiringTabKey {
  const raw = typeof sp.tab === "string" ? sp.tab : typeof sp.view === "string" ? sp.view : "";
  if (TABS.some((t) => t.k === raw)) return raw as HiringTabKey;
  if (raw === "table") return "candidates";
  if (raw === "scoops") return "sourcing";
  return "overview";
}

/**
 * H1 · Internal hiring: Career141's own hiring pipeline (unified 28 Dec).
 * Tabs 1–4 (Overview, Vacancies, Candidates, Pipeline) from PR #129.
 * Tabs 5–8 (Interviews, Offers & Hires, Sourcing, Reports) from PRs #125–#128.
 */
export default async function HiringPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  const db = await desk();
  const now = Date.now();
  const view = hiringView(db, process.env.OPS_DEV_SIGNIN === "on" ? hiringSample(now) : null);
  const mayManage = can(me, "client.manage");
  const tab = resolveTab(sp);
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const rows = applicantRows(view, now);
  const layout = one("layout") === "table" ? "table" : "cards";

  const reportPeriod = resolveHiringReportPeriod(one("reportPeriod"));
  const hiringReport = buildHiringReport(view, now, reportPeriod);
  const followUps = hiringFollowUps(view, now);
  const allInterviews = hiringInterviewRows(view);
  const interviewFilters = {
    q: one("q"),
    date: one("date") || "this_week",
    vacancyId: one("vacancy"),
    status: one("status") || "all",
  };
  const shownInterviews = filterHiringInterviews(allInterviews, interviewFilters, now);
  const allOffers = hiringOfferRows(view);
  const offerCounts = countOfferBuckets(allOffers);
  const offerBucket = resolveOfferBucket(one("bucket") || undefined);
  const shownOffers = filterHiringOffers(allOffers, offerBucket);
  const sourcingRows = hiringSourcingRows(view, db.members, followUps.items);
  const shownSourcingRows = filterHiringSourcingRows(sourcingRows, {
    q: one("candidate"),
    status: one("sourcingStatus") || "potential",
    reachOut: one("reachOut") || "all",
  });
  const openPanel = one("panel");
  const onId = one("on");
  const selectedOfferRow = onId ? allOffers.find((r) => r.id === onId) ?? null : null;
  const selectedInterviewRow = onId ? allInterviews.find((r) => r.id === onId) ?? null : null;
  const selectedVacancy = selectedInterviewRow ? view.vacancies.find((v) => v.id === selectedInterviewRow.vacancyId) ?? null : null;
  const selectedApplicant = selectedVacancy && selectedInterviewRow ? selectedVacancy.applicants.find((a) => a.id === selectedInterviewRow.id) ?? null : null;
  const leadershipInterviewers = hiringInterviewersFrom(textOf(db, "hiring.interviewers", ""), db.members);
  const defaultInterviewAt = colomboDateTimeInput(defaultHiringInterviewAt(now, db.holidays.map((h) => h.date)));

  return (
    <div className="flex flex-col gap-[24px]">
      <PageTitle
        title={tab === "pipeline" || tab === "candidates" ? "Internal Hiring · " + TABS.find(t => t.k === tab)?.label : "Internal Hiring"}
        active={tab}
        tabs={TABS.map(({ k, label }) => ({
          key: k, label, href: k === "overview" ? "/hiring" : "/hiring?tab=" + k,
          count: ({vacancies: view.vacancies.length, candidates: rows.length, interviews: allInterviews.length, offers: allOffers.length} as Partial<Record<HiringTabKey, number>>)[k],
        }))}
        sub="Career141's own hiring pipeline"
        right={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={panelHref("/hiring", sp, "followups")}
              scroll={false}
              className="flex items-center gap-2.5 rounded-[16px] bg-warn-soft/75 px-3.5 py-2 transition-colors hover:bg-warn-soft"
            >
              <span className="flex size-8 items-center justify-center rounded-[10px] bg-warn-soft text-warn">
                <Icon name="bell" size={15} />
              </span>
              <span className="flex flex-col text-left">
                <span className="t-label text-[12px] text-warn">Follow-ups &amp; Reminders</span>
                <span className="text-[11px] text-ink-2">
                  {followUps.due} due
                  {followUps.overdue > 0 ? (
                    <>
                      {" · "}
                      <span className="font-medium text-danger">{followUps.overdue} overdue</span>
                    </>
                  ) : null}
                </span>
              </span>
            </Link>
            {mayManage && (tab === "vacancies" || tab === "overview") && (
              <Link href={panelHref("/hiring", sp, "add-vacancy")} scroll={false} className={pillPrimary}>+ New vacancy</Link>
            )}
          </div>
        }
      />


      {tab === "interviews" ? (
        <InterviewsTab
          rows={shownInterviews}
          vacancies={view.vacancies.map((v) => ({ id: v.id, title: v.title }))}
          filters={interviewFilters}
          sp={sp}
          mayManage={mayManage}
        />
      ) : tab === "offers" ? (
        <OffersHiresTab
          rows={shownOffers}
          counts={offerCounts}
          bucket={offerBucket}
          dueToday={followUps.due}
          sp={sp}
        />
      ) : tab === "sourcing" ? (
        <SourcingTab
          rows={shownSourcingRows}
          filters={{
            q: one("candidate"),
            status: one("sourcingStatus") || "potential",
            reachOut: one("reachOut") || "all",
          }}
          sp={sp}
          dueToday={followUps.due - followUps.overdue}
        />
      ) : tab === "reports" ? (
        <HiringReportsTab report={hiringReport} />
      ) : view.vacancies.length === 0 ? (
        <Card>
          <EmptyState icon="briefcase" title="No vacancies here yet">
            Open a Career141 internal vacancy to start tracking applicants.
          </EmptyState>
          {mayManage && (
            <div className="flex justify-center pb-4">
              <Link href={panelHref("/hiring", sp, "add-vacancy")} scroll={false} className={pillPrimary}>
                <Icon name="plus" size={14} />
                Add a vacancy
              </Link>
            </div>
          )}
        </Card>
      ) : (
        <>
          {tab === "overview" && <OverviewTab view={view} members={db.members} now={now} />}
          {tab === "vacancies" && (
              <>
              <section className="grid grid-cols-2 divide-x divide-rule rounded-[22px] bg-surface py-[20px] pg-lg:grid-cols-4">
                {[
                  {label:"Vacancies", count:view.vacancies.length, href:"vacancies", tone:"text-brand"},
                  {label:"Candidates", count:rows.length, href:"candidates", tone:"text-info"},
                  {label:"Upcoming Interviews", count:allInterviews.filter(i => i.status === "scheduled" && i.interviewAt && i.interviewAt >= now).length, href:"interviews", tone:"text-violet"},
                  {label:"Offers & Hires", count:allOffers.length, href:"offers", tone:"text-warn"},
                ].map(item => <Link key={item.href} href={"/hiring?tab=" + item.href} className="flex flex-col gap-1.5 px-[22px] transition-colors hover:bg-sunk/50">
                  <span className={"text-[34px] font-light leading-[38px] tabular-nums " + item.tone}>{String(item.count).padStart(2,"0")}</span>
                  <span className="text-[14px] font-medium text-ink">{item.label}</span>
                </Link>)}
              </section>
              <VacanciesTab
              vacancies={view.vacancies}
              members={db.members}
              filters={{ q: one("q"), status: one("status"), ownerId: one("owner"), department: one("dept") }}
              layout={layout}
                addVacancyHref={null}
              />
              </>
          )}
          {tab === "candidates" && (
            <CandidatesTab
              rows={rows}
              vacancies={view.vacancies}
              filters={{ vacancyId: one("vacancy"), stage: one("stage"), q: one("q"), focus: one("focus") }}
              addScoopHref={mayManage ? panelHref("/hiring", sp, "add-scoop") : null}
            />
          )}
          {tab === "pipeline" && <PipelineTab rows={rows} vacancies={view.vacancies} vacancyId={one("vacancy")} />}
        </>
      )}

      <HiringInterviewsPanels
        panel={openPanel}
        view={view}
        interviewRows={allInterviews}
        selectedRow={selectedInterviewRow}
        selectedApplicant={selectedApplicant}
        selectedVacancy={selectedVacancy}
        followUps={followUps}
        interviewers={leadershipInterviewers}
        defaultInterviewAt={defaultInterviewAt}
        teamsEnabled={switchedOn(db, "switch.teamsEnabled")}
        teamsStandIn={teamsFake()}
        closeHref={closeHref("/hiring", sp)}
        mayManage={mayManage}
      />

      {openPanel === "offer-details" && selectedOfferRow && (
        <OfferDetailsPanel
          row={selectedOfferRow}
          closeHref={closeHref("/hiring", sp)}
          mayManage={mayManage}
        />
      )}

      {sp.panel === "add-scoop" && mayManage && (
        <Panel
          step
          kicker="Internal Hiring"
          title="Add a Scoop"
          sub="Many CVs at once: the name, email, number, NIC and position are read from each"
          closeHref={closeHref("/hiring", sp)}
          boxed
        >
          <form action={addScoop} encType="multipart/form-data">
            <input type="hidden" name="back" value="/hiring?tab=sourcing" />
            <PanelSection title="The CVs">
              <PanelField label="Files (PDF or Word, up to 25 MB in all)">
                <CvDropZone />
              </PanelField>
              <PanelField label="Which vacancy">
                <select name="vacancyId" defaultValue="" className={panelInput}>
                  <option value="">Match each CV by the position it applies for</option>
                  {view.vacancies.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </PanelField>
            </PanelSection>
            <PanelSection title="What happens next">
              <p className="t-body text-ink-2">
                Each CV is kept, read, and made an applicant to call, with current salary, expected salary and availability left for you to fill in on the call. Somebody already on file is not added twice. A CV that is a scan is added with no details, and says so. Nothing is sent to anybody.
              </p>
              <button type="submit" className={pillPrimary + " self-start"}>
                Read the CVs
              </button>
            </PanelSection>
          </form>
        </Panel>
      )}

      {sp.panel === "add-vacancy" && mayManage && (
        <Panel
          step
          kicker="Internal Hiring"
          title="Add a vacancy"
          tag="New Vacancy"
          tagTone="warn"
          sub="Open a new Career141 internal vacancy"
          closeHref={closeHref("/hiring", sp)}
          boxed
        >
          <PanelMsg />
          <form action={createVacancy}>
            <PanelBack id="add-vacancy" />
            <PanelSection title="Vacancy details">
              <PanelField label="Role title">
                <input name="title" required placeholder="e.g. Talent Acquisition Executive" className={panelInput} />
              </PanelField>
              <PanelField label="Department (optional)">
                <input name="department" placeholder="e.g. TA, Operations, Marketing" className={panelInput} />
              </PanelField>
              <PanelField label="Due date (optional)">
                <input name="dueDate" type="date" className={panelInput} />
              </PanelField>
              <PanelField label="Source">
                <select name="source" defaultValue="scoop" className={panelInput}>
                  <option value="scoop">Scoop (e.g. Scoop 1, Scoop 2)</option>
                  <option value="job_post">Job post (e.g. LinkedIn, TopJobs)</option>
                  <option value="referral">Referral (named person)</option>
                </select>
              </PanelField>
              <PanelField label="Source detail (a referral needs the name)">
                <input name="sourceDetail" placeholder="e.g. Scoop 1, TopJobs, or referrer name" className={panelInput} />
              </PanelField>
              <PanelField label="Places to fill">
                <input name="places" type="number" min="1" max="20" defaultValue="1" required className={panelInput} />
              </PanelField>
              <PanelField label="Screening checks (one per line, optional)">
                <textarea name="checks" rows={3} placeholder={"English fluency\nColombo office commute\nNotice period"} className={panelInput} />
              </PanelField>
            </PanelSection>
            <PanelSection title="What happens next">
              <p className="t-body text-ink-2">The vacancy opens immediately and you can start adding applicants and booking internal interviews.</p>
              <button type="submit" className={pillPrimary + " self-start"}>
                Open vacancy
              </button>
            </PanelSection>
          </form>
        </Panel>
      )}
    </div>
  );
}

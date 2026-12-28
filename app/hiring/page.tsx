import Link from "next/link";
import { redirect } from "next/navigation";

import { addScoop, createVacancy } from "@/app/actions";
import Icon from "@/app/Icon";
import { Card, EmptyState, PageTitle, PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import CvDropZone from "./CvDropZone";
import CandidatesTab from "./tabs/CandidatesTab";
import InterviewsTab from "./tabs/InterviewsTab";
import OffersTab from "./tabs/OffersTab";
import OverviewTab from "./tabs/OverviewTab";
import PipelineTab from "./tabs/PipelineTab";
import ReportsTab from "./tabs/ReportsTab";
import SourcingTab from "./tabs/SourcingTab";
import VacanciesTab from "./tabs/VacanciesTab";
import { desk, scoopBatches } from "@/data/desk";
import { hiringView } from "@/lib/hiring";
import { hiringSample } from "@/lib/hiringSample";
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
  const raw = typeof sp.tab === "string" ? sp.tab : "";
  if (TABS.some((t) => t.k === raw)) return raw as HiringTabKey;
  // Backwards compatibility for older ?view= links.
  if (sp.view === "table") return "candidates";
  if (sp.view === "scoops") return "sourcing";
  if (sp.view === "vacancies") return "vacancies";
  return "overview";
}

/**
 * H1 · Internal hiring: Career141's own hiring pipeline (redesigned 28 Dec).
 * Tabs 1–4 (Overview, Vacancies, Candidates, Pipeline) live in this branch.
 * Tabs 5–8 (Interviews, Offers & Hires, Sourcing, Reports) are thin stubs for Ryan's separate branch.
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

  return (
    <div className="flex flex-col gap-[22px]">
      <PageTitle
        title="Internal Hiring"
        sub="Career141's own hiring pipeline"
        right={
          mayManage ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href={panelHref("/hiring", sp, "add-scoop")} scroll={false} className={pillSecondary}>
                <Icon name="plus" size={16} />
                Add a Scoop
              </Link>
              <Link href={panelHref("/hiring", sp, "add-vacancy")} scroll={false} className={pillSecondary}>
                <Icon name="plus" size={16} />
                Add a vacancy
              </Link>
            </div>
          ) : null
        }
      />

      {/* 8-tab navigation bar */}
      <nav className="flex flex-wrap items-center gap-2" aria-label="Internal Hiring sections">
        {TABS.map((t) => {
          const active = t.k === tab;
          return (
            <Link
              key={t.k}
              href={t.k === "overview" ? "/hiring" : `/hiring?tab=${t.k}`}
              aria-current={active ? "page" : undefined}
              className={
                "t-label rounded-full px-4 py-2 transition-colors " +
                (active ? "bg-brand text-ink-inverse shadow-bar" : "bg-surface text-ink-2 ring-1 ring-rule hover:bg-sunk hover:text-ink")
              }
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {view.vacancies.length === 0 && tab !== "sourcing" && tab !== "interviews" && tab !== "offers" && tab !== "reports" ? (
        <Card>
          <EmptyState icon="briefcase" title="No vacancies here yet">
            Click &ldquo;Add a vacancy&rdquo; above to open a Career141 internal vacancy and start tracking applicants.
          </EmptyState>
        </Card>
      ) : (
        <>
          {tab === "overview" && <OverviewTab view={view} members={db.members} now={now} />}
          {tab === "vacancies" && (
            <VacanciesTab
              vacancies={view.vacancies}
              members={db.members}
              filters={{ q: one("q"), status: one("status"), ownerId: one("owner"), department: one("dept") }}
              layout={layout}
            />
          )}
          {tab === "candidates" && (
            <CandidatesTab
              rows={rows}
              vacancies={view.vacancies}
              filters={{ vacancyId: one("vacancy"), stage: one("stage"), q: one("q") }}
            />
          )}
          {tab === "pipeline" && <PipelineTab rows={rows} vacancies={view.vacancies} vacancyId={one("vacancy")} />}
          {tab === "interviews" && <InterviewsTab />}
          {tab === "offers" && <OffersTab />}
          {tab === "sourcing" && (
            <SourcingTab
              batches={scoopBatches(db)}
              people={db.applicants.map((a) => ({
                id: a.id,
                name: a.name,
                stage: a.stage,
                tries: a.tries,
                interviewAt: a.interviewAt,
                rejectReason: a.rejectReason,
                rejectedAtStage: a.rejectedAtStage ?? null,
                repliedAt: a.repliedAt ?? null,
              }))}
            />
          )}
          {tab === "reports" && <ReportsTab />}
        </>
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

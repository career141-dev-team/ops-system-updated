import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import Icon, { type IconName } from "@/app/Icon";
import { PillTabs, StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
import PhoneRoleCard from "@/app/ui/phone/PhoneRoleCard";
import { positionAgreementNotSigned } from "@/lib/clients";
import { panelHref } from "@/lib/panel";
import { personColorFor } from "@/lib/personColors";
import { closeSendHref } from "@/lib/sendModal";
import { resolveRoleTab } from "@/lib/roleTabs";
import { shortlistCounts } from "@/lib/shortlistCounts";
import { STAGE_PILL } from "@/lib/stageColours";
import { currentMember } from "@/lib/session";

import BookMeeting from "./tabs/BookMeeting";
import Testimonials from "./tabs/Testimonials";
import { clock, dayMonth, weekdayDayMonth } from "./tabs/shared/fmt";
import { buildRoleCtx, type RoleCtx } from "./tabs/ctx";
import History from "./tabs/History";
import Interviews from "./tabs/Interviews";
import Offer from "./tabs/Offer";
import Overview from "./tabs/Overview";
import Requirement from "./tabs/Requirement";
import { RoleSendModal } from "./tabs/RoleSendModals";
import Sets from "./tabs/Sets";
import EditPosition from "./EditPosition";
import CloseOnOutside from "@/app/ui/CloseOnOutside";

/** The one word beside the title: how far this role has got, from what the desk holds. */
function stageWord(c: RoleCtx): { label: string; dot: string; wrap: string } {
  const n = c.numbers;
  const hold = c.hold;
  if (c.position.stage === "closed") return { label: "Closed", dot: "bg-ink-faint", wrap: "bg-sunk text-ink-2" };
  if (hold) return { ...STAGE_PILL.hold, label: hold.state === "proposed" ? "Hold proposed" : "On hold" };
  const warn = { dot: "bg-warn", wrap: "bg-warn-soft text-warn" };
  const info = { dot: "bg-info", wrap: "bg-info-soft text-info" };
  const ok = { dot: "bg-brand", wrap: "bg-bg-brand text-brand" };
  // The stage picked on the landing page card is the position's word everywhere (16 Dec).
  const picked = c.position.boardStage;
  if (picked) return STAGE_PILL[picked];
  if (n.placed.of !== null && n.placed.done >= n.placed.of) return { label: "Filled", ...ok };
  if (n.guarantee.n > 0 && n.interviews.n === 0 && n.withClient.n === 0) return { label: "Guarantee", ...ok };
  if (n.joining.n > 0 && n.interviews.n === 0) return { label: "Joining", ...info };
  if (n.interviews.n > 0) return { label: "Interviews", ...warn };
  if (n.withClient.n > 0) return { label: "With the client", ...info };
  if (n.ready.n > 0) return { label: "Ready to send", ...warn };
  return { label: "TA search", ...info };
}

/**
 * The role page: a loader plus one component per tab (tabs/). ?view= is one of
 * overview, sets, interviews, offer, guarantee, requirement, history; old keys are
 * aliased in src/lib/roleTabs.ts. Frames R0, R6, R7 (19 Nov).
 */
export default async function PositionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const { id } = await params;
  const sp = await searchParams;
  const { msg, view, tab, stage = "all" } = sp;

  const c = await buildRoleCtx(id, stage, me);
  if (!c) notFound();
  const { position, client, clientName, numbers: n, requirement, taName, now } = c;
  const tabKey = resolveRoleTab(view, tab);
  const path = `/positions/${position.id}`;
  const to = (key: string, panel?: string, on?: string) =>
    panel ? panelHref(path, { view: key }, panel, on) : `${path}?view=${key}`;

  const word = stageWord(c);
  const posTas =
    [...new Set([position.primaryTaId, ...(position.team ?? []).map((t) => t.taId)].filter((x): x is string => !!x))]
      .map((taId) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === taId)?.fullName ?? taId)
      .join(", ") || taName;
  const mainOpsColor = c.opsOwner ? personColorFor(c.opsOwner.name, c.opsOwner.color) : null;
  const backupMember = c.backupName ? c.db.members.find((m) => m.name === c.backupName) : null;
  const backupOpsColor = c.backupName ? personColorFor(c.backupName, backupMember?.color) : null;
  // The details under the title, one tag each (30 Nov, owner). The client's opens the client.
  const tags: { icon: IconName; label: string; value: string; href?: string; chipCls?: string; dotCls?: string }[] = [
    { icon: "building" as const, label: "Client", value: clientName, href: client ? `/clients/${client.id}` : undefined },
    { icon: "pin" as const, label: "Location", value: requirement?.fields.locations ?? "" },
    { icon: "money" as const, label: "Package", value: requirement?.fields.salary ?? "" },
    { icon: "search" as const, label: "TA", value: posTas },
    {
      icon: "briefcase" as const,
      label: "Ops (Main)",
      value: c.opsOwnerName,
      chipCls: mainOpsColor?.badge,
      dotCls: mainOpsColor?.dot,
    },
    {
      icon: "shield" as const,
      label: "Parallel Ops",
      value: c.backupName ?? "Unassigned",
      chipCls: backupOpsColor?.badge,
      dotCls: backupOpsColor?.dot,
    },
  ].map((t) => ({ ...t, value: t.value || "—" }));

  // The header's own buttons per tab, as the v6 frames draw them (R1, R2, R4). Sets and Offer have no "Book an interview".
  const lastSent = c.sentSets[c.sentSets.length - 1];
  const waitingToJoin = c.itsPlacements.find((p) => p.state === "placed");
  const tabButtons: { label: string; href: string }[] =
    tabKey === "interviews"
      ? [
          { label: "Candidate feedback", href: to("interviews", "candidate-feedback") },
          { label: "Client books directly", href: to("interviews", "client-books-directly") },
          { label: "Reference check", href: to("interviews", "reference-check") },
        ]
      : tabKey === "sets" && c.mayManage && lastSent
        ? [
            { label: "Unreported hire check", href: to("sets", "unreported-hire", lastSent.id) },
            { label: "Client already had this CV", href: to("sets", "client-had-cv") },
          ]
        : tabKey === "offer" && c.mayManage && waitingToJoin
          ? [
              { label: "Offer declined", href: to("offer", "offer-declined", waitingToJoin.id) },
              { label: "Did not join", href: to("offer", "did-not-join", waitingToJoin.id) },
            ]
          : [];
  const showBook = tabKey !== "sets" && tabKey !== "offer";

  const item = (icon: IconName, label: string, href: string, extra = "") => (
    <Link key={label} scroll={false} href={href} className={"t-body flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 hover:bg-sunk " + extra}>
      <Icon name={icon} size={16} className="text-ink-3" />
      {label}
    </Link>
  );

  const sl = shortlistCounts({ candidates: c.allCandidates, sets: c.itsSets, interviews: c.itsInterviews, placements: c.itsPlacements, submissionRows: c.allSubmissions });
  const cell = (icon: IconName, tile: string, numCls: string, label: string, value: number, line: string, href: string) => (
    <Link key={label} href={href} className="group flex min-w-0 flex-1 items-center gap-3.5 py-1">
      <span className={"flex size-12 shrink-0 items-center justify-center rounded-[14px] " + tile}>
        <Icon name={icon} size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-micro text-ink-3">{label.toUpperCase()}</span>
        {line && <span className="t-small truncate text-ink-3">{line}</span>}
        <span className={"text-[34px] font-light leading-[40px] tabular-nums " + numCls}>{value}</span>
      </span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-[22px]">
      {/* Head (R0) */}
      <div className="flex flex-wrap items-center gap-3.5 p-1">
        <Link
          href="/positions"
          aria-label="Back to Positions"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk"
        >
          <Icon name="chevron-left" size={18} />
        </Link>
        <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="t-display max-md:!text-[17px] max-md:!font-medium max-md:!leading-6">{position.title}</h1>
            {client ? (
              <Link
                href={`/clients/${client.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-card-line bg-surface px-3 py-1 text-[15px] font-semibold leading-5 text-ink hover:border-brand hover:text-brand"
              >
                <Icon name="building" size={14} className="text-ink-2" />
                {clientName}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold leading-5 text-ink">
                <Icon name="building" size={14} className="text-ink-2" />
                {clientName}
              </span>
            )}
            <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium leading-4 max-md:hidden " + word.wrap}>
              <span aria-hidden className={"size-1.5 rounded-full " + word.dot} />
              {word.label}
            </span>
            {/* 26 Nov (Nov 25 ops meeting): a position may be opened before the ESA is signed; it must not be missed. */}
            {positionAgreementNotSigned(c.db, position) && <StatusChip label="Agreement not signed" tone="warn" />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showBook && (
            <Link scroll={false} href={to("interviews", "book")} className={pillPrimary + " max-md:hidden"}>
              <Icon name="plus" size={14} />
              Book an interview
            </Link>
          )}
          {tabButtons.map((b) => (
            <Link key={b.label} scroll={false} href={b.href} className={pillSecondary + " max-md:hidden"}>
              {b.label}
            </Link>
          ))}
          {tabKey === "overview" && (
            <Link scroll={false} href={to("overview", "not-practical")} className={pillSecondary + " max-md:hidden"}>
              Not practical
            </Link>
          )}
          {tabKey === "requirement" && (
            <Link scroll={false} href={to("requirement", "meeting-not-held")} className={pillSecondary + " max-md:hidden"}>
              Meeting not held
            </Link>
          )}
          {/* Keyed so it is shut again once a choice has opened something; a press outside shuts it too. */}
          <details key={(sp.panel ?? "") + tabKey} className="group relative">
            <summary
              aria-label="More"
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk [&::-webkit-details-marker]:hidden"
            >
              <Icon name="more" size={18} />
            </summary>
            <CloseOnOutside />
            <div className="absolute right-0 z-10 mt-2 flex w-[260px] flex-col rounded-[18px] border border-rule bg-surface p-2 shadow-card">
              {/* The header's own buttons, on a phone (PH3 has only the title row). */}
              {item("calendar", "Book an interview", to("interviews", "book"), showBook ? "md:hidden" : "")}
              {tabButtons.map((b) => item("chat", b.label, b.href, "md:hidden"))}
              {tabKey === "overview" && item("alert", "Not practical", to("overview", "not-practical"), "md:hidden")}
              {tabKey === "requirement" && item("x", "Meeting not held", to("requirement", "meeting-not-held"), "md:hidden")}
              {/* The drawer lives on two tabs, so from any other it opens over Overview. */}
              {item("lock", "Hold, close or reopen", to(tabKey === "requirement" ? "requirement" : "overview", "hold-close-reopen"))}
              {item("pen", "Edit", panelHref(path, { view: tabKey }, "edit-position"))}
              {c.hold && item("flag", "Open the hold", `/holds/${c.hold.id}`)}
            </div>
          </details>
        </div>
        <ul aria-label="Position details" className="flex basis-full flex-wrap gap-2">
          {tags.map((t) => {
            // Ops chips carry each Ops person's signature color; other tags use the standard info chip.
            const chip = "t-small inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 " + (t.chipCls ?? "bg-info-soft text-info");
            const body = (
              <>
                {t.dotCls ? <span aria-hidden className={"size-2 shrink-0 rounded-full " + t.dotCls} /> : <Icon name={t.icon} size={14} />}
                <span className="opacity-80">{t.label}</span>
                <span className="font-medium">{t.value}</span>
              </>
            );
            return (
              <li key={t.label} className="max-w-full">
                {t.href ? (
                  <Link href={t.href} className={chip + " hover:brightness-95"}>
                    {body}
                    <Icon name="chevron-right" size={12} />
                  </Link>
                ) : (
                  <span className={chip}>{body}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {msg && <div className="t-body rounded-[16px] border border-rule bg-sunk px-4 py-3">{msg}</div>}

      {/* Phone (PH3): the numbers strip is replaced by a summary card. */}
      <PhoneRoleCard
        client={clientName}
        title={position.title}
        stages={[n.taSearch.n, n.ready.n, n.withClient.n, n.interviews.n, n.offer.n, n.joining.n, n.guarantee.n].map((x) => x > 0)}
        headline={c.waitingSet ? `SET ${c.waitingSet.setNumber} is with the client` : word.label}
        line={c.waitingSet?.sentAt ? `Day ${Math.floor((now - c.waitingSet.sentAt) / 86_400_000) + 1} of 7 since ${dayMonth(c.waitingSet.sentAt)}.` : c.step.waiting}
      />

      {/* Numbers (R0): where the people on this opening are */}
      <section className="max-md:hidden flex flex-wrap items-center gap-x-2 gap-y-4 rounded-[24px] bg-surface px-7 py-[22px]">
        {cell("file", "bg-info-soft text-info", "text-info", "Internal shortlist", sl.internal, `${sl.sets} ${sl.sets === 1 ? "set" : "sets"}`, to("sets"))}
        <div className="mx-1 hidden h-[64px] w-px bg-rule pg-lg:block" />
        {cell("clients", "bg-bg-brand text-brand", "text-brand", "External shortlist", sl.external, `${sl.externalSets} ${sl.externalSets === 1 ? "set" : "sets"}`, to("sets"))}
        <div className="mx-1 hidden h-[64px] w-px bg-rule pg-lg:block" />
        {cell(
          "calendar",
          "bg-warn-soft text-warn",
          "text-warn",
          "Interviews",
          sl.interviews,
          sl.scheduledInterviews > 0 ? `${sl.scheduledInterviews} scheduled` : "",
          to("interviews"),
        )}
        <div className="mx-1 hidden h-[64px] w-px bg-rule pg-lg:block" />
        {/* D23 (Asma, Pic 03): the 4th number is Finals, candidates in a final-round interview (shortlistCounts). */}
        {cell("flag", "bg-violet-soft text-violet", "text-violet", "Finals", sl.finals, "", to("interviews"))}
      </section>

      {/* Requirement and Adverts is not a tab any more (D25, Asma: "I don't need this section"); its page stays,
          opened from the Overview cards' links, and reads as part of the Overview. */}
      <PillTabs
        active={tabKey === "requirement" ? "overview" : tabKey}
        items={[
          { key: "overview", label: "Overview", href: to("overview") },
          { key: "sets", label: "Sets", count: sl.sets || undefined, href: to("sets") },
          { key: "interviews", label: "Interviews", count: sl.interviews || undefined, href: to("interviews") },
          { key: "offer", label: "Offer and Joining", count: sl.offered || undefined, href: to("offer") },
          { key: "history", label: "History", href: to("history") },
        ]}
      />

      {tabKey === "overview" && <Overview c={c} sp={sp} />}
      {tabKey === "interviews" && <Interviews c={c} sp={sp} />}
      {tabKey === "sets" && <Sets c={c} sp={sp} />}
      {tabKey === "offer" && <Offer c={c} sp={sp} />}
      {tabKey === "requirement" && <Requirement c={c} sp={sp} />}
      {tabKey === "history" && <History c={c} sp={sp} />}
      {sp.panel === "book" && <BookMeeting c={c} sp={sp} />}
      {sp.panel === "edit-position" && <EditPosition c={c} sp={sp} tab={tabKey} closeHref={`${path}?view=${tabKey}`} />}
      {sp.panel === "candidate-feedback" && !sp.on && <Testimonials c={c} sp={sp} />}
      {sp.send && <RoleSendModal send={sp.send} on={sp.on} c={c} closeHref={closeSendHref(path, sp)} />}
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";

import Icon, { type IconName } from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import { EmptyState, PageTitle, pillPrimary, pillSecondary } from "@/app/ui/figma";
import {
  clientIn,
  desk,
  member as memberIn,
  numberOf,
  positionsNewestFirst,
  reportsNewestFirst,
  runClocks,
  taRosterPeople,
} from "@/data/desk";
import { moneyText } from "@/lib/clientPositionTable";
import { positionAgreementNotSigned, positionValue } from "@/lib/clients";
import { contactsFor } from "@/lib/contacts";
import { BOARD_STAGES, positionTileCounts, primaryTileOf, type PositionTileInput, type PositionTileKey } from "@/lib/positionMetrics";
import { COUNT_TITLES, countItems, isCountKind, onPosition, type CountItem } from "@/lib/positionCounts";
import { PRIORITIES, isPriority } from "@/lib/priority";
import { STAGE_PILL } from "@/lib/stageColours";
import { backupsOf } from "@/lib/positionPeople";
import { can, isOperationalOps } from "@/lib/roles";
import { clientColorFor } from "@/lib/clientColors";
import { personColorFor } from "@/lib/personColors";
import { colomboIsoWeek } from "@/lib/weekNumber";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref } from "@/lib/sendModal";
import {
  STEPS,
  dayMonth,
  filterRoleRows,
  listView,
  reasonCounts,
  type ListFilter,
  type RoleRow,
  type StepKey,
} from "@/lib/positionsList";
import { recipientsFrom } from "@/lib/reports";
import { currentMember } from "@/lib/session";

import { AskTaPanel, ChaseHrPanel, ChooseTaPanel, WeeklyReportPanel, NewPositionPanel } from "./Panels";
import { setPositionStageAction } from "@/app/actions/positions";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { PositionSendModal } from "./PositionSendModals";
import { BackupOpsForms, MainOpsForms, TaForms } from "./PeopleForms";

export const dynamic = "force-dynamic";

type Sp = { msg?: string; q?: string; filter?: string; tile?: string; mineOnly?: string; needsOnly?: string; ops?: string; type?: string; min?: string; max?: string; currency?: string; priority?: string; reason?: string; layout?: string; sort?: string; did?: string; panel?: string; send?: string; on?: string; all?: string; k?: string; client?: string; ta?: string; loc?: string };

const FILTERS: { key: ListFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "needs", label: "Action required" },
  { key: "client", label: "With the client" },
  { key: "hold", label: "On hold" },
];
const SHOWN = 30;
const COLOMBO = 5.5 * 3_600_000;

/** The six tiles of Pic 01, each with its icon and tint. */
const TILES: { key: PositionTileKey; label: string; sub: string; icon: IconName; tint: string; bg: string; cls: string }[] = [
  { key: "priority", label: "Priority", sub: "P1, P2 or marked", icon: "alert", tint: "bg-warn-soft text-warn", bg: "bg-warn-soft/55", cls: "text-warn" },
  { key: "active", label: "Active", sub: "Open & confirmed", icon: "file", tint: "bg-bg-brand text-brand", bg: "bg-bg-brand/60", cls: "text-brand" },
  { key: "fence", label: "Fence", sub: "Awaiting TA / ESA", icon: "shield", tint: "bg-info-soft text-info", bg: "bg-info-soft/55", cls: "text-info" },
  { key: "hold", label: "Hold", sub: "Temporarily paused", icon: "clock", tint: "bg-violet-soft text-violet", bg: "bg-violet-soft/55", cls: "text-violet" },
  { key: "placed", label: "Placed", sub: "Filled roles", icon: "check", tint: "bg-followup-soft text-followup", bg: "bg-followup-soft/55", cls: "text-followup" },
  { key: "lost", label: "Lost", sub: "Closed without fill", icon: "x", tint: "bg-bg-danger text-danger", bg: "bg-bg-danger/55", cls: "text-danger" },
];

/** The pill beside a title: the same word and colour as the tile the role is counted in (src/lib/stageColours.ts). */
const STATUS_PILL = STAGE_PILL;

const BOX_LABEL: Record<StepKey, string> = { ta: "TA", sets: "Sets", interv: "Interv.", offer: "Offer", join: "Join" };

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export default async function PositionsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  const filter = (FILTERS.some((f) => f.key === sp.filter) ? sp.filter : "all") as ListFilter;
  const tile = (["priority", "active", "fence", "hold", "placed", "lost"].includes(sp.tile ?? "") ? sp.tile : "") as PositionTileKey | "";
  const mineOnly = sp.mineOnly === "1";
  const needsOnly = sp.needsOnly === "1";
  const q = sp.q ?? "";
  const { ops = "", type = "", min = "", max = "", currency = "", priority = "", reason = "", client = "", ta = "", loc = "" } = sp;
  // Cards, or one row to a role (1 Dec). In the address, so filters, Back and a reload keep it.
  const layout = sp.layout === "list" ? "list" : "";
  // Two alphabetical sort modes: Client A-Z (default, groups matching client colors) or Position A-Z.
  const sort = sp.sort === "position" ? "position" : "client";

  await runClocks();
  const now = Date.now();
  const db = await desk();
  const taRoster = await taRosterPeople(db);
  const taList = taRoster.ok ? taRoster.data.filter((p) => p.isActive) : [];
  // Names come from everyone, active or not, so a position keeps its TA's name after they leave the list.
  const taName = (id: string) => (taRoster.ok ? taRoster.data : []).find((p) => p.id === id)?.fullName ?? null;

  const positions = positionsNewestFirst(db);
  const byId = new Map(positions.map((p) => [p.id, p]));
  // 26 Nov: the client's own first lead counts too, so a position TA opened with no requirement linked is not
  // flagged as unsigned when the client has signed.
  const unsigned = (positionId: string) => positionAgreementNotSigned(db, byId.get(positionId)!);
  const contactsOf = (positionId: string) => {
    const p = byId.get(positionId);
    const client = p?.clientId ? clientIn(db, p.clientId) : null;
    const rows = contactsFor({ position: p?.contacts, client: client?.contacts });
    return rows.find((c) => c.role === "hr") ?? rows[0] ?? null;
  };
  const clientNameOf = (positionId: string) => {
    const p = byId.get(positionId)!;
    return (p.clientId ? clientIn(db, p.clientId)?.name : null) ?? (p.clientTaId || "Client");
  };

  const enriched = positions.map((p) => {
    const ct = p.clientId ? clientIn(db, p.clientId)?.clientType : undefined;
    const pr = p.priority;
    return {
      ...p,
      clientType: (ct === "local" || ct === "international" ? ct : "") as "" | "local" | "international",
      value: positionValue(db, p),
      currency: p.salaryCurrency ?? "",
      priority: isPriority(pr) ? pr : ("" as const),
    };
  });

  const view = listView({
    now,
    chaseDays: numberOf(db, "feedback.chaseDays", 1),
    positions: enriched,
    sets: db.clientSets,
    interviews: db.interviews,
    placements: db.placements.map((x) => ({
      ...x,
      invoiceSent: db.invoices.some((i) => i.id === x.invoiceId && i.state !== "draft"),
    })),
    holds: db.holds.filter((h) => h.state !== "lifted").map((h) => h.openingTaId),
    clientNameOf: (p) => clientNameOf(p.id),
    contactFirstNameOf: (p) => {
      const c = contactsOf(p.id);
      return c?.name ? first(c.name) : null;
    },
    taFirstNameOf: (id) => {
      const n = taName(id);
      return n ? first(n) : null;
    },
    agreementPendingOf: (p) => unsigned(p.id),
    countOf: (p, k) => countItems(db, p.id, k).length,
  });

  const currencies = [...new Set(enriched.filter((r) => r.value !== null).map((r) => r.currency || "LKR"))].sort();
  const inCurrency = currency || (currencies.length === 1 ? currencies[0] : "LKR");

  // Phase 2 (B2): 6 summary tiles (Priority [overlapping], Active, Fence, Hold, Placed, Lost).
  const tileInputById = new Map<string, PositionTileInput>();
  for (const r of view.rows) {
    const pos = byId.get(r.id);
    const placedCount = pos
      ? db.placements.filter((pl) => onPosition(pos, pl) && pl.state !== "cancelled" && pl.state !== "no_show").length
      : 0;
    tileInputById.set(r.id, {
      id: r.id,
      stage: pos?.stage ?? "handed_over",
      closed: r.closed,
      onHold: r.onHold,
      priority: r.priority,
      boardStage: pos?.boardStage,
      openingTaId: pos?.openingTaId ?? null,
      agreementPending: pos ? positionAgreementNotSigned(db, pos) : false,
      orderOutcome: pos?.orderOutcome,
      placedCount,
      headcount: Number.parseInt(db.requirements.find((q) => q.id === pos?.requirementId)?.fields.headcount ?? "", 10) || null,
    });
  }

  const locationOf = (requirementId?: string | null) => db.requirements.find((q) => q.id === requirementId)?.fields.locations?.trim() ?? "";
  // Every filter but the stage, closed roles included: the tiles count these, and pressing one shows exactly its number.
  const base = filterRoleRows(view.rows, filter, q, me.id, {
    opsId: ops,
    clientType: type,
    priority,
    min,
    max,
    currency: inCurrency,
    reason,
    includeClosed: true,
  }).filter((r) => {
    if (mineOnly && r.ownerId !== me.id && !r.backupOwnerIds.includes(me.id)) return false;
    if (needsOnly && !r.needsYou) return false;
    if (client && r.clientName !== client) return false;
    const pos = byId.get(r.id);
    if (ta && pos?.primaryTaId !== ta && !(pos?.team ?? []).some((t) => t.taId === ta)) return false;
    if (loc && locationOf(pos?.requirementId) !== loc) return false;
    return true;
  });
  const tiles = positionTileCounts(base.map((r) => tileInputById.get(r.id)!));
  // With no tile pressed the closed roles stay out of the way. Sort by Client A->Z or Position A->Z.
  const shown = (tile ? base.filter((r) => primaryTileOf(tileInputById.get(r.id)!) === tile) : base.filter((r) => !r.closed))
    .slice()
    .sort((a, b) =>
      sort === "position"
        ? a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) ||
          a.clientName.localeCompare(b.clientName, undefined, { sensitivity: "base" })
        : a.clientName.localeCompare(b.clientName, undefined, { sensitivity: "base" }) ||
          a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
    );
  const openRows = view.rows.filter((r) => !r.closed);
  const reasonsList = reasonCounts(openRows);
  const opsMembers = db.members.filter(isOperationalOps);
  const clientOptions = [...new Set(view.rows.map((r) => r.clientName))].sort();
  const locationOptions = [...new Set(positions.map((p) => locationOf(p.requirementId)).filter(Boolean))].sort();
  const anyExtraFilter = Boolean(ops || type || min || max || currency || priority || reason || client || ta || loc);
  // What the filter icon holds; the reason chips show their own state.
  const filtersOn = [ops, type, priority, min || max, client, ta, loc].filter(Boolean).length;
  const mine = openRows.filter((r) => r.ownerId === me.id || r.backupOwnerIds.includes(me.id)).length;
  const week = colomboIsoWeek(now);
  const today = new Date(now + COLOMBO).toISOString().slice(0, 10);

  const state: Record<string, string> = {
      filter,
      tile,
      mineOnly: mineOnly ? "1" : "",
      needsOnly: needsOnly ? "1" : "",
      q,
      ops,
      type,
      min,
      max,
      currency,
      priority,
      reason,
      layout,
      sort: sort === "position" ? "position" : "",
      client,
      ta,
      loc,
  };
  // Every address parameter the filter forms do not own, carried along as hidden fields.
  const hidden = (skip: string[]) =>
    Object.entries(state)
      .filter(([k, v]) => v && !skip.includes(k) && !(k === "filter" && v === "all"))
      .map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged = { ...state, ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "filter" && v === "all")) p.set(k, v);
    const text = p.toString();
    return "/positions" + (text ? "?" + text : "");
  };


  const nameOfOpening = (openingTaId: string) => {
    const p = positions.find((x) => x.openingTaId === openingTaId);
    return p ? { title: p.title, client: clientNameOf(p.id), id: p.id } : null;
  };

  /* The panel that is open, if any. */
  const here = closeHref("/positions", sp);
  const panelRow = sp.on ? view.rows.find((r) => r.id === sp.on) : undefined;
  const nextOf = (kind: string, panel: string) => {
    const list = view.rows.filter((r) => r.action?.kind === kind);
    const n = list[list.findIndex((r) => r.id === panelRow?.id) + 1];
    return n ? panelHref("/positions", sp, panel, n.id) : null;
  };
  const rolesOf = (id: string) => openRows.filter((r) => byId.get(r.id)?.primaryTaId === id).length;

  // The list behind a number (26 Nov, Nov 25 ops meeting): as many lines as the number says.
  const listBox = (title: string, sub: string, items: CountItem[]) => (
    <PopupBox title={title} sub={sub} closeHref={closeHref("/positions", { ...sp, k: undefined })}>
      <ul className="flex flex-col divide-y divide-rule">
        {items.map((it) => (
          <li key={it.id} className="flex flex-col py-2.5">
            <Link href={it.href} className="t-body-m hover:underline">
              {it.title}
            </Link>
            <span className="t-small text-ink-3">{it.line}</span>
          </li>
        ))}
      </ul>
    </PopupBox>
  );

  let panel = null;
  if (panelRow && sp.panel === "count" && sp.k && isCountKind(sp.k)) {
    panel = listBox(COUNT_TITLES[sp.k], `${panelRow.clientName} · ${panelRow.title}`, countItems(db, panelRow.id, sp.k));
  } else if (sp.panel === "tile-interviews") {
    panel = listBox(
      COUNT_TITLES.live,
      "Every open role",
      openRows.flatMap((r) => countItems(db, r.id, "live").map((it) => ({ ...it, line: `${r.clientName} · ${r.title} · ${it.line}` }))),
    );
  } else if (sp.panel === "tile-joining") {
    panel = listBox(
      "Joining",
      "Due to start",
      view.joiningList.map((pl) => {
        const o = nameOfOpening(pl.openingTaId);
        return { id: pl.id, title: pl.candidateName, line: `${o ? `${o.client} · ${o.title} · ` : ""}joins ${dayMonth(pl.joinDate!)}`, href: o ? `/positions/${o.id}?view=offer` : `/placements/${pl.id}` };
      }),
    );
  } else if (sp.panel === "new-position") {
    // The latest held call of the picked client, for the brief, the role and the package.
    const picked = sp.on ? clientIn(db, sp.on) : null;
    const held = picked?.leadId ? db.meetings.filter((m) => m.leadId === picked.leadId && m.heldAt !== null).sort((a, b) => (b.heldAt ?? 0) - (a.heldAt ?? 0))[0] : undefined;
    panel = (
      <NewPositionPanel
        closeHref={here}
        back={panelHref("/positions", sp, "new-position", sp.on)}
        msg={sp.msg}
        clients={db.clients.filter((c) => c.stage !== "closed").map((c) => ({ id: c.id, name: c.name, clientType: c.clientType }))}
        pickedId={picked?.id ?? ""}
        tas={taList.map((t) => ({ id: t.id, name: t.fullName }))}
        opsMembers={db.members.filter(isOperationalOps).map((m) => ({ id: m.id, name: m.name }))}
        defaultOwnerId={picked?.ownerId ?? me.id}
        call={held ? { id: held.id, when: new Date(held.heldAt! + 5.5 * 3_600_000).toISOString().slice(0, 10), role: held.role, packageSaid: held.packageSaid, brief: held.brief } : null}
      />
    );
  } else if (sp.panel === "weekly-report") {
    const latest = reportsNewestFirst(db)[0] ?? null;
    panel = (
      <WeeklyReportPanel
        closeHref={here}
        built={latest ? `Last built for the week of ${latest.weekOf}` : "No report has been built yet"}
        counts={`${openRows.length} open roles: with the client ${view.withClient}, needing you ${view.needsYou}, on hold ${view.onHold}`}
        recipients={recipientsFrom(db.settings.find((s) => s.key === "report.recipients")?.value)}
        latest={latest ? { id: latest.id, weekOf: latest.weekOf, state: latest.state } : null}
      />
    );
  } else if (panelRow && (sp.panel === "people-main" || sp.panel === "people-backup" || sp.panel === "people-ta")) {
    const common = { position: byId.get(panelRow.id)!, me, back: panelHref("/positions", sp, sp.panel, panelRow.id) };
    const said = sp.msg ?? sp.did;
    panel = (
      <PopupBox title={sp.panel === "people-main" ? "Main Ops" : sp.panel === "people-backup" ? "Secondary Ops" : "TA"} sub={`${panelRow.clientName} · ${panelRow.title}`} closeHref={here}>
        {said && (
          <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
            {said}
          </p>
        )}
        {sp.panel === "people-main" ? (
          <MainOpsForms {...common} members={db.members} />
        ) : sp.panel === "people-backup" ? (
          <BackupOpsForms {...common} members={db.members} />
        ) : (
          <TaForms {...common} taName={(id) => taName(id) ?? id} tas={taList.map((t) => ({ id: t.id, name: t.fullName }))} />
        )}
      </PopupBox>
    );
  } else if (panelRow && sp.panel === "choose-ta") {
    const pos = byId.get(panelRow.id)!;
    const counts = taList.map((t) => ({ id: t.id, name: t.fullName, roles: rolesOf(t.id) }));
    const fewest = counts.length ? Math.min(...counts.map((c) => c.roles)) : 0;
    panel = (
      <ChooseTaPanel
        closeHref={here}
        nextHref={nextOf("choose-ta", "choose-ta")}
        sub={`${panelRow.clientName} > ${panelRow.title}`}
        positionId={pos.id}
        why={[
          pos.primaryTaId ? "The role has a TA, and you can change who it is" : "The role has no TA yet",
          "The client cannot get CVs until a TA is chosen",
          ...(unsigned(pos.id) ? ["The agreement is not signed yet"] : []),
        ]}
        tas={counts.map((c) => ({ ...c, fewest: c.roles === fewest }))}
        currentPrimaryId={pos.primaryTaId}
        hundredPercentDay={pos.hundredPercentDay}
        msg={sp.msg}
      />
    );
  } else if (panelRow && sp.panel === "chase-hr") {
    const c = contactsOf(panelRow.id);
    const joining = db.placements.find((pl) => pl.positionId === panelRow.id && pl.state === "placed" && !pl.joinedAt && pl.joinDate && pl.joinDate < now);
    panel = (
      <ChaseHrPanel
        positionId={panelRow.id}
        closeHref={here}
        nextHref={nextOf("chase-hr", "chase-hr")}
        sendHref={"/positions?send=chase-hr&on=" + panelRow.id}
        title={`Follow up ${panelRow.clientName} HR`}
        sub={`${panelRow.clientName} > ${panelRow.title}`}
        why={joining ? [`${joining.candidateName} was due to join on ${dayMonth(joining.joinDate!)}`, "Nobody has told us they joined"] : [panelRow.statusText]}
        contact={c ? { name: c.name || c.email, phone: c.phone, line: [c.role ? c.role.toUpperCase() : "", panelRow.clientName, c.phone].filter(Boolean).join(" · ") } : null}
        ask={joining ? [`Has ${joining.candidateName} joined?`, "If not, when will they join?"] : ["Where does this stand on your side?"]}
      />
    );
  } else if (panelRow && sp.panel === "ask-ta-cvs") {
    const pos = byId.get(panelRow.id)!;
    const name = pos.primaryTaId ? taName(pos.primaryTaId) : null;
    panel = (
      <AskTaPanel
        positionId={pos.id}
        closeHref={here}
        nextHref={nextOf("ask-ta", "ask-ta-cvs")}
        sendHref={"/positions?send=ask-ta&on=" + pos.id}
        title={name ? `Ask ${first(name)} for CVs` : "Ask the TA for CVs"}
        sub={`${panelRow.clientName} > ${panelRow.title}`}
        why={[panelRow.statusText, `${memberIn(db, pos.ownerId)?.name ?? "Somebody"} owns this role and the client waits for the first set`]}
        ta={name ? { name, line: "TA" } : null}
        message={`Hi ${name ? first(name) : "there"}, ${panelRow.clientName}, ${panelRow.title}. Can you send the CVs you have so far? Thank you, ${first(me.name)}`}
      />
    );
  }

  const counter = (r: RoleRow, k: StepKey) => (r.counts[k] === null ? "–" : String(r.counts[k]));
  const taSystemUrl = (process.env.NEXT_PUBLIC_TA_APP_URL ?? "https://ta-system.career141.com").replace(/\/$/, "");

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title="Positions"
        sub={`${view.rows.length} positions · ${mine} mine · week ${week} · Updated today, ${new Date(now + COLOMBO).toISOString().slice(11, 16)}`}
        right={
          <div className="flex items-center gap-2.5">
            <Link href={panelHref("/positions", sp, "weekly-report")} scroll={false} className={pillSecondary}>
              Weekly report
            </Link>
            {can(me, "client.manage") && (
              <Link href={panelHref("/positions", sp, "new-position")} scroll={false} className={pillPrimary}>
                <Icon name="plus" size={16} />
                New position
              </Link>
            )}
          </div>
        }
      />

      {sp.msg && !sp.panel && <p className="t-small rounded-[14px] bg-sunk px-4 py-3 text-ink">{sp.msg}</p>}

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 divide-y divide-card-line rounded-[20px] border border-card-line bg-surface shadow-card sm:grid-cols-3 sm:divide-x pg-xl:grid-cols-6 pg-xl:divide-y-0">
          {TILES.map((t) => {
            const value = tiles[t.key];
            const activeTile = tile === t.key;
            const body = (
              <>
                <span className="flex items-center gap-3">
                  <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] " + t.tint}>
                    <Icon name={t.icon} size={16} className={t.cls} />
                  </span>
                  <span className={"text-[30px] font-light leading-[34px] tabular-nums " + t.cls}>
                    {String(value).padStart(2, "0")}
                  </span>
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-medium leading-[18px] text-ink">{t.label}</span>
                  <span className="text-[11px] font-normal leading-[15px] text-ink-2">{t.sub}</span>
                </span>
              </>
            );
            const box = "flex min-w-0 flex-col gap-[6px] px-[18px] py-[18px] transition-colors first:rounded-tl-[20px] last:rounded-br-[20px] " + (activeTile ? t.bg : "hover:bg-sunk/60");
            return value > 0 || activeTile ? (
              <Link key={t.key} href={href({ tile: activeTile ? "" : t.key, all: "1" })} scroll={false} className={box}>
                {body}
              </Link>
            ) : (
              <div key={t.key} className={box}>
                {body}
              </div>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex flex-col gap-5">
          {/* Quick filter pills + Filter dropdown bar (Figma 14:5660 & 14:6865) */}
          <div className="relative z-20 flex flex-wrap items-center gap-2">
            <nav aria-label="Position filters" className="flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => {
                const active = filter === f.key && !tile;
                return (
                  <Link
                    key={f.key}
                    href={href({ filter: f.key, tile: "", reason: "" })}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={
                      "t-small rounded-full px-4 py-1.5 font-medium transition-colors " +
                      (active ? "bg-brand text-white" : "bg-sunk text-ink-2 hover:text-ink")
                    }
                  >
                    {f.label}
                  </Link>
                );
              })}
            </nav>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <form action="/positions" method="get" className="flex items-center">
                {hidden(["q"])}
                <label className="flex h-9 w-[210px] items-center gap-2 rounded-full bg-sunk px-3.5 sm:w-[240px]">
                  <Icon name="find" size={14} className="shrink-0 text-ink-faint" />
                  <input
                    type="search"
                    name="q"
                    autoComplete="off"
                    defaultValue={q}
                    placeholder="Search position, client or TA…"
                    className="t-small w-full bg-transparent text-ink placeholder:text-ink-faint focus:outline-none"
                  />
                </label>
              </form>

              {/* Two-way alphabetical sort toggle: Client A–Z (groups matching colors) or Position A–Z */}
              <div role="group" aria-label="Sort positions" className="inline-flex h-9 items-center rounded-full border border-card-line bg-surface p-0.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
                <Link
                  href={href({ sort: "" })}
                  scroll={false}
                  className={
                    "inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium transition-colors " +
                    (sort === "client" ? "bg-brand text-white" : "text-ink-2 hover:text-ink")
                  }
                >
                  Client A–Z
                </Link>
                <Link
                  href={href({ sort: "position" })}
                  scroll={false}
                  className={
                    "inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium transition-colors " +
                    (sort === "position" ? "bg-brand text-white" : "text-ink-2 hover:text-ink")
                  }
                >
                  Position A–Z
                </Link>
              </div>

              <details className="relative">
                <summary
                  aria-label={filtersOn ? `Filters, ${filtersOn} on` : "Filter positions"}
                  className={
                    "t-small inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-full px-4 font-medium transition-colors [&::-webkit-details-marker]:hidden " +
                    (filtersOn ? "bg-brand text-white" : "bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.06)] hover:bg-sunk")
                  }
                >
                  <Icon name="filter" size={14} />
                  <span>Filter (Local/Int · P1–P5 · Salary · TA)</span>
                  {filtersOn > 0 && (
                    <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] leading-none">{filtersOn}</span>
                  )}
                </summary>
                <CloseOnOutside />
                <form
                  id="more-filters"
                  action="/positions"
                  method="get"
                  className="absolute right-0 top-11 z-30 flex w-[min(360px,90vw)] flex-col gap-3.5 rounded-[20px] bg-surface p-5 shadow-float"
                >
                  {hidden(["ops", "type", "priority", "currency", "min", "max", "client", "ta", "loc"])}
                  <div>
                    <p className="t-h3 text-ink">Filter Positions</p>
                    <p className="t-small text-ink-3">Refine by market, priority, salary, location, client or team</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">LOCAL / INTERNATIONAL</span>
                      <select name="type" defaultValue={type} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">All (Local &amp; Int.)</option>
                        <option value="local">Local</option>
                        <option value="international">International</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">PRIORITY (P1 – P5)</span>
                      <select name="priority" defaultValue={priority} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">All Priorities</option>
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">SALARY MIN ({inCurrency})</span>
                      <input name="min" type="number" min="0" defaultValue={min} placeholder="Min" className="w-full rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none" />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">SALARY MAX ({inCurrency})</span>
                      <input name="max" type="number" min="0" defaultValue={max} placeholder="Max" className="w-full rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none" />
                    </label>
                    {currencies.length > 1 && (
                      <label className="col-span-2 flex flex-col gap-1">
                        <span className="t-micro text-ink-3">CURRENCY</span>
                        <select name="currency" defaultValue={inCurrency} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                          {[...new Set(["LKR", ...currencies])].map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">LOCATION</span>
                      <select name="loc" defaultValue={loc} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">All locations</option>
                        {locationOptions.map((x) => (
                          <option key={x} value={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">CLIENT</span>
                      <select name="client" defaultValue={client} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">All clients</option>
                        {clientOptions.map((x) => (
                          <option key={x} value={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">TA</span>
                      <select name="ta" defaultValue={ta} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">Any TA</option>
                        {taList.map((p) => (
                          <option key={p.id} value={p.id}>{p.fullName}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="t-micro text-ink-3">OPS OWNER</span>
                      <select name="ops" defaultValue={ops} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                        <option value="">Anyone</option>
                        {opsMembers.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button type="submit" className={pillPrimary + " !px-4 !py-2 !text-[13px]"}>
                      Submit Filters
                    </button>
                    {anyExtraFilter && (
                      <Link href="/positions" className="t-small text-ink-3 hover:text-ink hover:underline">
                        Clear all
                      </Link>
                    )}
                  </div>
                </form>
              </details>
            </div>
          </div>

          {reasonsList.length > 0 && (filter === "needs" || Boolean(reason)) && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-micro text-ink-3">NEEDS YOUR ATTENTION</span>
              {reasonsList.map((r) => {
                const active = reason === r.kind;
                return (
                  <Link
                    key={r.kind}
                    href={href({ filter: active ? "all" : "needs", reason: active ? "" : r.kind, all: "1" })}
                    className={"t-small inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors " + (active ? "bg-warn text-white" : "bg-warn-soft text-warn hover:opacity-90")}
                  >
                    <span>{r.label}</span>
                    <strong>{r.count}</strong>
                  </Link>
                );
              })}
            </div>
          )}

          {shown.length === 0 ? (
            <EmptyState icon="find" title={view.rows.length === 0 ? "No roles yet" : "No role matches"}>
              {view.rows.length === 0 ? "A role appears here after the intro call is held, the agreement is signed and the requirement is complete, and it is handed to the TA System. \"New position\" starts a requirement for a client we already work for; an enquiry for a new company is added from Clients." : "Try another filter or a different search."}
            </EmptyState>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-[18px] pg-xl:grid-cols-2">
              {(sp.all ? shown : shown.slice(0, SHOWN)).map((r) => {
                const pos = byId.get(r.id)!;
                const req = db.requirements.find((q) => q.id === pos.requirementId);
                const clientRec = pos.clientId ? clientIn(db, pos.clientId) : null;
                const mainOpsMember = memberIn(db, pos.ownerId);
                const mainOps = mainOpsMember?.name?.trim() || "";
                const backupMembers = backupsOf(pos)
                  .map((id) => memberIn(db, id))
                  .filter((m): m is NonNullable<typeof m> => Boolean(m?.name?.trim()));
                const rawTaIds = [...new Set([pos.primaryTaId, ...(pos.team ?? []).map((t) => t.taId)].filter((x): x is string => Boolean(x?.trim())))];
                const posTas = rawTaIds
                  .map((id) => taName(id)?.trim() || db.members.find((m) => m.taUserId === id || m.id === id)?.name?.trim() || "")
                  .filter(Boolean);
                const ti = tileInputById.get(r.id);
                const statusKey = ti ? primaryTileOf(ti) : "active";
                const status = STATUS_PILL[statusKey];
                const salary = req?.fields.salary?.trim() || (pos.salaryMonthly ? moneyText(pos.salaryMonthly, pos.salaryCurrency ?? "") : "—");
                const isSriLanka = (s: string) => /sri\s*lanka|colombo|\bsl\b|\blk\b/i.test(s);
                const foreignCountry = (clientRec?.countries ?? []).find((c) => c.trim() && !isSriLanka(c))?.trim() ?? "";
                const foreignCurrency = Boolean(pos.salaryCurrency && pos.salaryCurrency.trim().toUpperCase() !== "LKR");
                const isIntl =
                  clientRec?.clientType === "international" ||
                  (!clientRec?.clientType && (Boolean(foreignCountry) || foreignCurrency));
                const nationalityTag = isIntl
                  ? foreignCountry
                    ? `International · ${foreignCountry}`
                    : "International"
                  : "Local";
                const priorityCls =
                  r.priority === "P1"
                    ? "bg-danger-soft text-danger"
                    : r.priority === "P2"
                      ? "bg-warn-soft text-warn"
                      : "bg-sunk text-ink-2";

                const cardTheme = clientColorFor(r.clientName, clientRec?.cardColor);
                return (
                  <article
                    key={r.id}
                    className={"flex min-w-0 flex-col justify-between gap-3.5 rounded-[20px] border px-6 py-5 shadow-[0_2px_10px_rgb(15_23_42/0.05)] transition-shadow hover:shadow-[0_6px_18px_rgb(15_23_42/0.09)] " + cardTheme.card}
                  >
                    {/* Band 1: Client Name – Position Name on one clear prominent line, Priority + Stage + Local/Int pills on right */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-1.5 leading-[23px]">
                          {clientRec ? (
                            <Link
                              href={`/clients/${clientRec.id}`}
                              className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-ink hover:text-brand"
                            >
                              <span aria-hidden className={"size-2 shrink-0 rounded-full " + cardTheme.dot} />
                              <span>{r.clientName}</span>
                            </Link>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-ink">
                              <span aria-hidden className={"size-2 shrink-0 rounded-full " + cardTheme.dot} />
                              <span>{r.clientName}</span>
                            </span>
                          )}
                          <span aria-hidden="true" className="text-[15px] font-normal text-ink-3">–</span>
                          <Link
                            href={`/positions/${r.id}?view=overview`}
                            className="text-[16px] font-semibold text-ink hover:text-brand"
                          >
                            {r.title}
                          </Link>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 pt-0.5">
                        {r.priority && (
                          <span className={"inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold leading-[17px] " + priorityCls}>
                            {r.priority}
                          </span>
                        )}
                        {can(me, "client.manage") ? (
                          <details className="relative">
                            <summary
                              aria-label={`Stage of ${r.title}: ${status.label}. Change it`}
                              className={"inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-[17px] [&::-webkit-details-marker]:hidden " + status.wrap}
                            >
                              <span aria-hidden className={"size-1.5 rounded-full " + status.dot} />
                              {status.label}
                              <Icon name="chevron-down" size={11} />
                            </summary>
                            <CloseOnOutside />
                            <form action={setPositionStageAction} className="absolute right-0 z-20 mt-2 flex w-[240px] flex-col gap-2 rounded-[18px] border border-rule bg-surface p-3 shadow-float">
                              <input type="hidden" name="positionId" value={r.id} />
                              <input type="hidden" name="back" value={href({ all: sp.all ?? "" })} />
                              {[...BOARD_STAGES, "auto" as const].map((k) => (
                                <label key={k} className="t-body flex cursor-pointer items-center gap-2">
                                  <input type="radio" name="stage" value={k} defaultChecked={k === (pos.boardStage ?? "auto")} className="accent-ink" />
                                  {k === "auto" ? "Automatic (from the records)" : STATUS_PILL[k].label}
                                </label>
                              ))}
                              <label className="t-small flex flex-col gap-1 text-ink-3">
                                Day it happened (On hold, Placed, Lost)
                                <input type="date" name="on" defaultValue={today} max={today} className="rounded-[10px] bg-sunk px-3 py-2 text-ink outline-none" />
                              </label>
                              <input name="reason" aria-label="Reason" placeholder="Reason (On hold and Lost)" className="t-small w-full rounded-[10px] bg-sunk px-3 py-2 text-ink outline-none" />
                              <button type="submit" className={pillPrimary + " !px-4 !py-2 !text-[13px]"}>
                                Save stage
                              </button>
                            </form>
                          </details>
                        ) : (
                          <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-[17px] " + status.wrap}>
                            <span aria-hidden className={"size-1.5 rounded-full " + status.dot} />
                            {status.label}
                          </span>
                        )}
                        <span className={"inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-[17px] " + (isIntl ? "bg-violet-soft text-violet" : "bg-info-soft text-info")}>
                          {nationalityTag}
                        </span>
                      </div>
                    </div>

                    {/* Band 2: Single-line metadata strip (Figma 14:5689) */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] leading-[18px] text-ink-2">
                      <span>
                        <span className="text-ink-3">Salary:</span> <span className="text-ink">{salary}</span>
                      </span>
                      <Link href={panelHref("/positions", sp, "people-main", r.id)} scroll={false} className="inline-flex items-center gap-1.5 hover:opacity-90">
                        <span className="text-ink-3">Main Ops:</span>{" "}
                        {mainOps ? (
                          <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium " + personColorFor(mainOps, mainOpsMember?.color).badge}>
                            <span aria-hidden className={"size-1.5 rounded-full " + personColorFor(mainOps, mainOpsMember?.color).dot} />
                            {first(mainOps)}
                          </span>
                        ) : (
                          <span className="text-ink">—</span>
                        )}
                      </Link>
                      <Link href={panelHref("/positions", sp, "people-backup", r.id)} scroll={false} className="inline-flex items-center gap-1.5 hover:opacity-90">
                        <span className="text-ink-3">Secondary Ops:</span>{" "}
                        {backupMembers.length ? (
                          <span className="inline-flex flex-wrap items-center gap-1">
                            {backupMembers.map((bm) => {
                              const c = personColorFor(bm.name, bm.color);
                              return (
                                <span key={bm.id} className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium " + c.badge}>
                                  <span aria-hidden className={"size-1.5 rounded-full " + c.dot} />
                                  {first(bm.name)}
                                </span>
                              );
                            })}
                          </span>
                        ) : (
                          <span className="text-ink">—</span>
                        )}
                      </Link>
                      <Link href={panelHref("/positions", sp, "people-ta", r.id)} scroll={false} className="hover:text-brand">
                        <span className="text-ink-3">TA:</span>{" "}
                        <span className={posTas.length ? "text-ink" : rawTaIds.length ? "text-ink-3" : "font-medium text-warn"}>
                          {posTas.length ? posTas.map(first).join(", ") : rawTaIds.length ? "—" : "Pending TA"}
                        </span>
                      </Link>
                      <a
                        href={pos.openingTaId ? `${taSystemUrl}/openings/${encodeURIComponent(pos.openingTaId)}` : taSystemUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={
                          "ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors " +
                          (pos.openingTaId ? "bg-info-soft text-info hover:brightness-95" : "bg-sunk text-ink-2 hover:text-brand")
                        }
                      >
                        <Icon name="link" size={11} />
                        TA System
                      </a>
                    </div>

                    {/* Band 3: Full-width 5-counter bar — crisp white surface over pastel client card */}
                    <div className={"grid grid-cols-5 gap-2 rounded-[14px] px-3.5 py-2.5 " + cardTheme.counterBar}>
                      {STEPS.map((s) => {
                        const countVal = r.counts[s.key];
                        const some = (countVal ?? 0) > 0;
                        const labelText = s.key === "sets" && countVal === 1 ? "Set" : BOX_LABEL[s.key];
                        const content = (
                          <>
                            <span className={"text-[18px] font-medium leading-[24px] tabular-nums " + (some && s.count ? "text-brand" : some ? "text-ink" : "text-ink-3")}>
                              {counter(r, s.key)}
                            </span>
                            <span className="text-[11.5px] leading-[16px] text-ink-3">{labelText}</span>
                          </>
                        );
                        const cls = "flex flex-col items-center justify-center rounded-[10px] py-1 transition-colors ";
                        return some && s.count ? (
                          <Link
                            key={s.key}
                            href={panelHref("/positions", { ...sp, k: s.count }, "count", r.id)}
                            scroll={false}
                            className={cls + "hover:bg-surface"}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div key={s.key} className={cls}>
                            {content}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!sp.all && shown.length > SHOWN && (
            <Link href={href({ all: "1" })} className={pillSecondary + " self-center"}>
              Show {shown.length - SHOWN} more positions
            </Link>
          )}
        </div>

      </div>

      {panel}
      {sp.send && (
        <PositionSendModal
          send={sp.send}
          on={sp.on}
          db={db}
          me={me}
          taPeople={taList}
          closeHref={closeSendHref("/positions", sp)}
        />
      )}
    </div>
  );
}

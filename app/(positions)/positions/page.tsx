import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment } from "react";

import Icon from "@/app/Icon";
import PopupBox from "@/app/ui/PopupBox";
import CircleStack from "@/app/ui/CircleStack";
import { Avatar, Card, EmptyState, PageTitle, StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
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
import { agreementToChase, positionAgreementNotSigned, positionValue } from "@/lib/clients";
import { contactsFor } from "@/lib/contacts";
import { isPriorityTileRow, orderRegisterSummary, positionTileCounts, primaryTileOf, type PositionTileInput, type PositionTileKey } from "@/lib/positionMetrics";
import { COUNT_TITLES, countItems, isCountKind, type CountItem } from "@/lib/positionCounts";
import { PRIORITIES, isPriority } from "@/lib/priority";
import { backupsOf } from "@/lib/positionPeople";
import { can } from "@/lib/roles";
import { colomboIsoWeek } from "@/lib/weekNumber";
import { closeHref, panelHref } from "@/lib/panel";
import { closeSendHref } from "@/lib/sendModal";
import {
  STEPS,
  dayMonth,
  dayTime,
  filterRoleRows,
  groupByClient,
  listView,
  reasonCounts,
  type ListFilter,
  type RoleRow,
  type StepKey,
} from "@/lib/positionsList";
import { recipientsFrom } from "@/lib/reports";
import { currentMember } from "@/lib/session";

import { PriorityMenu } from "@/app/ui/Priority";
import { AskTaPanel, ChaseHrPanel, ChooseTaPanel, WeeklyReportPanel, NewPositionPanel } from "./Panels";
import { PositionSendModal } from "./PositionSendModals";
import { BackupOpsForms, MainOpsForms, TaForms } from "./PeopleForms";

export const dynamic = "force-dynamic";

type Sp = { msg?: string; q?: string; filter?: string; tile?: string; mineOnly?: string; needsOnly?: string; ops?: string; type?: string; min?: string; max?: string; currency?: string; priority?: string; reason?: string; layout?: string; did?: string; panel?: string; send?: string; on?: string; all?: string; k?: string };

const FILTERS: { key: ListFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "needs", label: "Action required" },
  { key: "client", label: "With the client" },
  { key: "hold", label: "On hold" },
];
const SHOWN_CLIENTS = 8;
const DAY = 86_400_000;
const COLOMBO = 5.5 * 3_600_000;

/** One colour each, and the key under the filters says them (29 Nov, owner). */
const KEY = [
  { colour: "bg-info", label: "Has people" },
  { colour: "bg-warn", label: "Action required" },
  { colour: "bg-rule", label: "Empty" },
];

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

const TAG = "t-small rounded-full bg-sunk px-3 py-1 text-ink-2";

/** The people on a role as their circles; pressing them opens the popup that changes them (1 Dec). */
function People({ role, names, href, title }: { role: string; names: string[]; href: string; title: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="t-micro text-ink-3">{role.toUpperCase()}</span>
      <CircleStack href={href} label={`${role} on ${title}: ${names.join(", ") || "not assigned"}`} names={names} empty={"Add " + role} />
    </div>
  );
}

export default async function PositionsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  const sp = await searchParams;
  const filter = (FILTERS.some((f) => f.key === sp.filter) ? sp.filter : "all") as ListFilter;
  const tile = (["priority", "active", "fence", "hold", "placed", "lost"].includes(sp.tile ?? "") ? sp.tile : "") as PositionTileKey | "";
  const mineOnly = sp.mineOnly === "1";
  const needsOnly = sp.needsOnly === "1";
  const q = sp.q ?? "";
  const { ops = "", type = "", min = "", max = "", currency = "", priority = "", reason = "" } = sp;
  // Cards, or one row to a role (1 Dec). In the address, so filters, Back and a reload keep it.
  const layout = sp.layout === "list" ? "list" : "";

  await runClocks();
  const now = Date.now();
  const db = await desk();
  const ta = await taRosterPeople(db);
  const taList = ta.ok ? ta.data.filter((p) => p.isActive) : [];
  // Names come from everyone, active or not, so a position keeps its TA's name after they leave the list.
  const taName = (id: string) => (ta.ok ? ta.data : []).find((p) => p.id === id)?.fullName ?? null;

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
    const placedCount = pos?.openingTaId
      ? db.placements.filter((pl) => pl.openingTaId === pos.openingTaId && pl.state !== "cancelled" && pl.state !== "no_show").length
      : 0;
    tileInputById.set(r.id, {
      id: r.id,
      stage: pos?.stage ?? "handed_over",
      closed: r.closed,
      onHold: r.onHold,
      needsYou: r.needsYou,
      priority: r.priority,
      openingTaId: pos?.openingTaId ?? null,
      agreementPending: pos ? positionAgreementNotSigned(db, pos) : false,
      orderOutcome: pos?.orderOutcome,
      placedCount,
    });
  }
  const tiles = positionTileCounts([...tileInputById.values()]);
  const orderSummary = orderRegisterSummary(positions, db.requirements);

  // When a tile that includes closed roles (placed/lost) is active, filter from all view.rows rather than open-only.
  const baseShown = tile === "placed" || tile === "lost"
    ? view.rows.filter((r) => {
        const ti = tileInputById.get(r.id);
        if (!ti || primaryTileOf(ti) !== tile) return false;
        const ql = q.trim().toLowerCase();
        if (ql && !(r.title + " " + r.clientName).toLowerCase().includes(ql)) return false;
        if (ops && r.ownerId !== ops && !r.backupOwnerIds.includes(ops)) return false;
        if (type && r.clientType !== type) return false;
        if (priority && r.priority !== priority) return false;
        return true;
      })
    : filterRoleRows(view.rows, filter, q, me.id, {
        opsId: ops,
        clientType: type,
        priority,
        min,
        max,
        currency: inCurrency,
        reason,
      }).filter((r) => {
        if (!tile) return true;
        const ti = tileInputById.get(r.id);
        if (!ti) return false;
        return tile === "priority" ? isPriorityTileRow(ti) : primaryTileOf(ti) === tile;
      });

  // Phase 2 (B1): allow combining "My positions" + "Needs my attention" together with any tile or filter.
  const shown = baseShown.filter((r) => {
    if (mineOnly && r.ownerId !== me.id && !r.backupOwnerIds.includes(me.id)) return false;
    if (needsOnly && !r.needsYou) return false;
    return true;
  });
  const groups = groupByClient(shown, true);
  const visible = sp.all ? groups : groups.slice(0, SHOWN_CLIENTS);
  const openRows = view.rows.filter((r) => !r.closed);
  const reasonsList = reasonCounts(openRows);
  const opsMembers = db.members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead" || m.role === "admin"));
  const anyExtraFilter = Boolean(ops || type || min || max || currency || priority || reason);
  // What the filter icon holds; the reason chips show their own state.
  const filtersOn = [ops, type, priority, min || max].filter(Boolean).length;
  const mine = openRows.filter((r) => r.ownerId === me.id || r.backupOwnerIds.includes(me.id)).length;
  const week = colomboIsoWeek(now);

  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged: Record<string, string> = {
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
      ...over,
    };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "filter" && v === "all")) p.set(k, v);
    const text = p.toString();
    return "/positions" + (text ? "?" + text : "");
  };

  const actionHref = (row: RoleRow, a = row.action) => {
    if (!a) return "";
    if (a.kind === "call") return `/?panel=call-client&on=${row.id}`;
    if (a.kind === "find-a-time") return `/positions/${row.id}?view=interviews&panel=find-a-time&on=${a.on}`;
    if (a.kind === "chase-agreement") {
      const esa = agreementToChase(db, byId.get(row.id)!);
      return esa ? `/clients/agreements?panel=chase-agreement&on=${esa.id}` : `/positions/${row.id}?view=requirement`;
    }
    if (a.kind === "confirm-nationality" || a.kind === "testimonial") return `/positions/${row.id}?view=offer&panel=${a.kind}&on=${a.on}`;
    const name = a.kind === "choose-ta" ? "choose-ta" : a.kind === "chase-hr" ? "chase-hr" : "ask-ta-cvs";
    return panelHref("/positions", sp, name, row.id);
  };

  /* The week: the booked interviews and joining days, as they stand. */
  const monday = (() => {
    const d = new Date(now + COLOMBO);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)) - COLOMBO;
  })();
  const nameOfOpening = (openingTaId: string) => {
    const p = positions.find((x) => x.openingTaId === openingTaId);
    return p ? { title: p.title, client: clientNameOf(p.id), id: p.id } : null;
  };
  const events = [
    ...db.interviews
      .filter((iv) => ["booked", "agreed", "reconfirmed"].includes(iv.state) && iv.at && iv.at >= now - DAY && iv.at < now + 14 * DAY)
      .map((iv) => {
        const o = nameOfOpening(iv.openingTaId);
        return { at: iv.at!, tone: "info", when: dayTime(iv.at!), title: `${iv.candidateName} · round ${iv.round}`, sub: o ? `${o.client} · ${o.title}` : "", href: o ? `/positions/${o.id}?view=interviews` : "/positions" };
      }),
    ...db.placements
      .filter((pl) => pl.state === "placed" && !pl.joinedAt && pl.joinDate && pl.joinDate >= now - DAY && pl.joinDate < now + 30 * DAY)
      .map((pl) => {
        const o = nameOfOpening(pl.openingTaId);
        return { at: pl.joinDate!, tone: "ok", when: dayMonth(pl.joinDate!), title: `${pl.candidateName} joins`, sub: o ? `${o.client} · ${o.title}` : "", href: o ? `/positions/${o.id}?view=offer` : "/positions" };
      }),
  ].sort((a, b) => a.at - b.at);
  const weekDays = Array.from({ length: 5 }, (_, i) => {
    const start = monday + i * DAY;
    const d = new Date(start + COLOMBO);
    return {
      label: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).toUpperCase(),
      num: d.getUTCDate(),
      today: now >= start && now < start + DAY,
      has: events.some((e) => e.at >= start && e.at < start + DAY),
    };
  });

  const urgent = shown.find((r) => r.tone === "danger" && r.needsYou) ?? openRows.find((r) => r.needsYou) ?? null;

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
        opsMembers={db.members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead" || m.role === "admin")).map((m) => ({ id: m.id, name: m.name }))}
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
      <PopupBox title={sp.panel === "people-main" ? "Main Ops" : sp.panel === "people-backup" ? "Backup Ops" : "TA"} sub={`${panelRow.clientName} · ${panelRow.title}`} closeHref={here}>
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
  const stepBar = (r: RoleRow, k: StepKey) => (r.problemStep === k ? "bg-warn" : (r.counts[k] ?? 0) > 0 ? "bg-info" : "bg-rule");

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title="Positions"
        sub={`${openRows.length} open · ${mine} mine · week ${week}`}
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

      <Card className="!py-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-ink-3">
          <span>
            Orders received: <strong className="text-ink">{orderSummary.received}</strong> · Activated:{" "}
            <strong className="text-ink">{orderSummary.activated}</strong> · Draft/Fence:{" "}
            <strong className="text-ink">{orderSummary.draft}</strong> · Headcount:{" "}
            <strong className="text-ink">{orderSummary.headcount}</strong>
          </span>
          {tile && (
            <Link href={href({ tile: "" })} scroll={false} className="font-medium text-ink underline">
              Clear tile filter ({tile})
            </Link>
          )}
        </div>
        <div className="grid grid-cols-2 gap-y-5 md:grid-cols-6 md:divide-x md:divide-rule">
          {[
            { key: "priority", label: "Priority", value: tiles.priority, cls: "text-danger", sub: "P1/P2 or attention", to: href({ tile: tile === "priority" ? "" : "priority", filter: "all", all: "1" }) },
            { key: "active", label: "Active", value: tiles.active, cls: "text-info", sub: "live searches", to: href({ tile: tile === "active" ? "" : "active", filter: "all", all: "1" }) },
            { key: "fence", label: "Fence", value: tiles.fence, cls: "text-warn", sub: "awaiting confirm", to: href({ tile: tile === "fence" ? "" : "fence", filter: "all", all: "1" }) },
            { key: "hold", label: "Hold", value: tiles.hold, cls: "text-ink", sub: "paused roles", to: href({ tile: tile === "hold" ? "" : "hold", filter: "all", all: "1" }) },
            { key: "placed", label: "Placed", value: tiles.placed, cls: "text-ok", sub: "filled roles", to: href({ tile: tile === "placed" ? "" : "placed", filter: "all", all: "1" }) },
            { key: "lost", label: "Lost", value: tiles.lost, cls: "text-ink-3", sub: "closed / impractical", to: href({ tile: tile === "lost" ? "" : "lost", filter: "all", all: "1" }) },
          ].map((t) => {
            const activeTile = tile === t.key;
            const body = (
              <>
                <span className="t-micro text-ink-3">{t.label.toUpperCase()}</span>
                <span className={"text-[36px] font-light leading-[46px] " + t.cls}>{t.value}</span>
                <span className="t-small text-ink-3">{t.sub}</span>
              </>
            );
            const box =
              "flex flex-col gap-1 px-5 first:pl-1 rounded-[12px] transition-colors " +
              (activeTile ? "bg-sunk ring-1 ring-ink/20" : "");
            return t.value > 0 || activeTile ? (
              <Link key={t.key} href={t.to} scroll={false} className={box + " hover:bg-sunk"}>
                {body}
              </Link>
            ) : (
              <div key={t.key} className={box}>
                {body}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid items-start gap-6 pg-xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          {/* Above the role cards, so the filter dropdown is not painted under them. */}
          <Card className="relative z-20 !py-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <form action="/positions" method="get" className="flex h-11 w-full max-w-[320px] items-center gap-2.5 rounded-full bg-sunk px-4 md:w-[320px]">
                  {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
                  {ops && <input type="hidden" name="ops" value={ops} />}
                  {type && <input type="hidden" name="type" value={type} />}
                  {priority && <input type="hidden" name="priority" value={priority} />}
                  {min && <input type="hidden" name="min" value={min} />}
                  {max && <input type="hidden" name="max" value={max} />}
                  {currency && <input type="hidden" name="currency" value={currency} />}
                  {reason && <input type="hidden" name="reason" value={reason} />}
                  {layout && <input type="hidden" name="layout" value={layout} />}
                  <Icon name="find" size={18} className="shrink-0 text-ink-faint" />
                  <input type="search" name="q" autoComplete="off" defaultValue={q} placeholder="Role, client or TA" className="t-body w-full bg-transparent placeholder:text-ink-faint focus:outline-none" />
                </form>
                <nav className="flex flex-wrap gap-2">
                  {FILTERS.map((f) => (
                    <Link
                      key={f.key}
                      href={href({ filter: f.key, reason: f.key === "needs" ? reason : "" })}
                      aria-current={f.key === filter ? "page" : undefined}
                      className={"t-label rounded-full px-4 py-2 " + (f.key === filter ? "bg-ink text-ink-inverse" : "bg-sunk text-ink hover:bg-shell")}
                    >
                      {f.label}
                    </Link>
                  ))}
                  <Link
                    href={href({ mineOnly: mineOnly ? "" : "1" })}
                    scroll={false}
                    className={"t-label rounded-full border px-3.5 py-2 " + (mineOnly ? "border-ink bg-ink text-ink-inverse" : "border-rule bg-surface text-ink hover:bg-sunk")}
                  >
                    My positions ({mine})
                  </Link>
                  <Link
                    href={href({ needsOnly: needsOnly ? "" : "1" })}
                    scroll={false}
                    className={"t-label rounded-full border px-3.5 py-2 " + (needsOnly ? "border-warn bg-warn text-ink-inverse" : "border-rule bg-surface text-ink hover:bg-sunk")}
                  >
                    Needs my attention
                  </Link>
                </nav>
                <details className="relative">
                  <summary
                    aria-label={filtersOn ? `Filters, ${filtersOn} on` : "Filters"}
                    title="Filters"
                    className={"t-label flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 [&::-webkit-details-marker]:hidden " + (filtersOn ? "bg-ink text-ink-inverse" : "bg-sunk text-ink hover:bg-shell")}
                  >
                    <Icon name="filter" size={16} />
                    {filtersOn > 0 && <span>{filtersOn}</span>}
                  </summary>
                  <form method="get" action="/positions" className="absolute left-0 top-11 z-20 grid w-[min(320px,80vw)] grid-cols-2 gap-3 rounded-[18px] border border-rule bg-surface p-4 shadow-float">
                {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
                {q && <input type="hidden" name="q" value={q} />}
                {reason && <input type="hidden" name="reason" value={reason} />}
                {layout && <input type="hidden" name="layout" value={layout} />}
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="t-small text-ink-3">Ops person</span>
                  <select name="ops" defaultValue={ops} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                    <option value="">Anyone</option>
                    {opsMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Client</span>
                  <select name="type" defaultValue={type} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                    <option value="">Local and international</option>
                    <option value="local">Local</option>
                    <option value="international">International</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Priority</span>
                  <select name="priority" defaultValue={priority} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                    <option value="">Any</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
                {currencies.length > 1 && (
                  <label className="flex flex-col gap-1">
                    <span className="t-small text-ink-3">Currency</span>
                    <select name="currency" defaultValue={inCurrency} className="rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none">
                      {[...new Set(["LKR", ...currencies])].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Value from ({inCurrency})</span>
                  <input name="min" type="number" min="0" defaultValue={min} className="w-full rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">to</span>
                  <input name="max" type="number" min="0" defaultValue={max} className="w-full rounded-[10px] bg-sunk px-3 py-2 text-[13px] text-ink outline-none" />
                </label>
                <div className="col-span-2 flex items-center gap-3">
                  <button type="submit" className={pillPrimary + " !px-4 !py-2 !text-[13px]"}>
                    Apply
                  </button>
                  {anyExtraFilter && (
                    <Link href={layout ? "/positions?layout=list" : "/positions"} className="t-small text-ink-3 hover:underline">
                      Clear
                    </Link>
                  )}
                </div>
                  </form>
                </details>
                <span className="t-small ml-auto flex flex-wrap items-center gap-3 text-ink-3">
                  {KEY.map((k) => (
                    <span key={k.label} className="flex items-center gap-1.5">
                      <span className={"h-[5px] w-4 rounded-full " + k.colour} aria-hidden="true" />
                      {k.label}
                    </span>
                  ))}
                  <span>Action required first</span>
                </span>
              </div>

              {reasonsList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3">
                  <span className="t-micro text-ink-3">NEEDS YOUR ATTENTION</span>
                  {reasonsList.map((r) => {
                    const active = reason === r.kind;
                    return (
                      <Link
                        key={r.kind}
                        href={href({ filter: active ? "all" : "needs", reason: active ? "" : r.kind, all: "1" })}
                        className={"t-small inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors " + (active ? "bg-warn text-ink-inverse" : "bg-warn-soft text-warn hover:opacity-90")}
                      >
                        <span>{r.label}</span>
                        <strong>{r.count}</strong>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          <nav aria-label="How the roles are shown" className="-mb-2 flex w-fit gap-1 self-end rounded-full bg-surface p-1 shadow-card">
            {[
              { key: "list", label: "List view", icon: "list" as const },
              { key: "", label: "Card view", icon: "grid" as const },
            ].map((v) => (
              <Link
                key={v.label}
                href={href({ layout: v.key, all: sp.all ?? "" })}
                scroll={false}
                aria-current={v.key === layout ? "true" : undefined}
                className={"t-label flex items-center gap-1.5 rounded-full px-4 py-2 " + (v.key === layout ? "bg-ink text-ink-inverse" : "text-ink-2 hover:bg-sunk")}
              >
                <Icon name={v.icon} size={14} />
                {v.label}
              </Link>
            ))}
          </nav>

          {visible.length === 0 ? (
            <EmptyState icon="find" title={view.rows.length === 0 ? "No roles yet" : "No role matches"}>
              {view.rows.length === 0 ? "A role appears here after the intro call is held, the agreement is signed and the requirement is complete, and it is handed to the TA System. \"New position\" starts a requirement for a client we already work for; an enquiry for a new company is added from Clients." : "Try another filter or a different search."}
            </EmptyState>
          ) : (
            visible.map((g) => {
              const c = contactsOf(g.rows[0].id);
              return (
                <section key={g.name} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 px-1">
                    <h2 className="t-h2">{g.name}</h2>
                    <span className="t-small text-ink-3">
                      {g.rows.length} {g.rows.length === 1 ? "role" : "roles"}
                      {c?.name ? ` · ${c.name}${c.role ? ", " + c.role.toUpperCase() : ""}` : ""}
                    </span>
                  </div>
                  <div className={layout ? "flex flex-col gap-2.5" : "grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(440px,100%),1fr))]"}>
                    {g.rows.map((r) => {
                      const pos = byId.get(r.id)!;
                      const mainOps = memberIn(db, pos.ownerId)?.name;
                      const backupOps = backupsOf(pos).map((id) => memberIn(db, id)?.name ?? id);
                      const posTas = [...new Set([pos.primaryTaId, ...(pos.team ?? []).map((t) => t.taId)].filter((x): x is string => !!x))].map((id) => taName(id) ?? id);
                      const where = db.requirements.find((q) => q.id === pos.requirementId)?.fields.locations?.trim();
                      // The same parts in both views; only their arrangement differs.
                      const people = (
                        <>
                          <People role="Main ops" names={mainOps ? [mainOps] : []} title={r.title} href={panelHref("/positions", sp, "people-main", r.id)} />
                            <People role="Backup ops" names={backupOps} title={r.title} href={panelHref("/positions", sp, "people-backup", r.id)} />
                            <People role="TA" names={posTas} title={r.title} href={panelHref("/positions", sp, "people-ta", r.id)} />
                        </>
                      );
                      const title = (
                        <>
                          <Link href={`/positions/${r.id}?view=overview`} className="text-[18px] font-medium leading-[26px] hover:underline">
                              {r.title}
                            </Link>
                            <span className="flex flex-wrap items-center justify-end gap-2">
                              {unsigned(r.id) && <StatusChip label="Agreement not signed" tone="warn" />}
                              {(r.counts.offer ?? 0) > 0 ? (
                                <Link href={panelHref("/positions", { ...sp, k: "offered" }, "count", r.id)} scroll={false} className="t-small text-brand hover:underline">
                                  placed {r.counts.offer}
                                </Link>
                              ) : (
                                <span className="t-small text-ink-3">placed 0</span>
                              )}
                            </span>
                        </>
                      );
                      const steps = (
                        <>
                          {STEPS.map((s) => {
                                const some = (r.counts[s.key] ?? 0) > 0;
                                const label = (
                                  <>
                                    <span className="t-body-m block">{counter(r, s.key)}</span>
                                    <span className="t-micro block text-ink-3">{s.label}</span>
                                  </>
                                );
                                return (
                                  <div key={s.key} className="flex min-w-[46px] flex-col items-start gap-1.5">
                                    <span className={"h-[5px] w-8 rounded-full " + stepBar(r, s.key)} />
                                    {some && s.count ? (
                                      <Link href={panelHref("/positions", { ...sp, k: s.count }, "count", r.id)} scroll={false} className="text-brand hover:underline">
                                        {label}
                                      </Link>
                                    ) : (
                                      <span className={some ? "text-ink" : "text-ink-faint"}>{label}</span>
                                    )}
                                  </div>
                                );
                              })}
                        </>
                      );
                      const status = (
                        <>
                          <span className="t-small flex items-center gap-2 text-ink-2">
                              <span className={"size-[7px] shrink-0 rounded-full " + (r.needsYou ? "bg-warn" : r.closed || r.onHold ? "bg-rule" : "bg-info")} aria-hidden="true" />
                              {r.statusText}
                            </span>
                            {/* Every reason it needs a person, not only the first. */}
                            {r.reasons.length > 1 && (
                              <span className="t-small text-ink-3">
                                Also:{" "}
                                {r.reasons.slice(1).map((why, i) => (
                                  <Fragment key={why.text}>
                                    {i > 0 && " · "}
                                    <Link href={actionHref(r, why.action)} scroll={false} className="text-brand hover:underline">
                                      {why.text}
                                    </Link>
                                  </Fragment>
                                ))}
                              </span>
                            )}
                        </>
                      );
                      const actions = (
                        <>
                          {r.action && (
                                <Link href={actionHref(r)} scroll={false} className={pillPrimary + " !px-4 !py-2"}>
                                  {r.action.label}
                                </Link>
                              )}
                              {(!r.action || r.tone !== "danger") && (
                                <Link href={`/positions/${r.id}?view=overview`} className={pillSecondary + " !px-4 !py-2"}>
                                  Open
                                </Link>
                              )}
                        </>
                      );
                      const tags = (
                        <>
                          <span className={TAG + " inline-flex items-center gap-1.5"}>
                                <Icon name="pin" size={14} />
                                {where || "Location not recorded"}
                              </span>
                              <span className={TAG}>Salary {pos.salaryMonthly ? moneyText(pos.salaryMonthly, pos.salaryCurrency ?? "") + " a month" : "—"}</span>
                              <span className={TAG}>Value {moneyText(positionValue(db, pos), pos.salaryCurrency ?? "")}</span>
                              <PriorityMenu positionId={r.id} title={r.title} value={r.priority} canEdit={can(me, "client.manage")} />
                              {/* The client's own type, as its agreement gives it; where the job is is the location tag. */}
                              <StatusChip label={r.clientType === "local" ? "Local client" : r.clientType === "international" ? "International client" : "Client type not set"} tone="neutral" />
                        </>
                      );
                      const box = "relative flex flex-col bg-surface shadow-card hover:z-10 focus-within:z-10 has-[details[open]]:z-20 ";
                      // A row: two lines on the left, what happens next beside both.
                      return layout ? (
                        <article key={r.id} className={box.replace("flex-col", "flex-row flex-wrap") + "gap-x-6 gap-y-3 rounded-[18px] px-5 pb-2.5 pt-5"}>
                          <div className="flex min-w-0 flex-[999_1_540px] flex-col justify-between gap-3.5">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                              <div className="flex w-[160px] min-w-0 flex-col items-start">{title}</div>
                              <div className="flex items-start gap-3">{people}</div>
                              {/* At the right, clear of the people (owner, 1 Dec). */}
                              <div className="ml-auto flex gap-1">{steps}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">{tags}</div>
                          </div>
                          <div className="flex min-w-0 flex-[1_1_200px] flex-col items-end justify-center gap-2 text-right">
                            {status}
                            <div className="flex flex-wrap justify-end gap-2">{actions}</div>
                          </div>
                        </article>
                      ) : (
                        <article key={r.id} className={box + "gap-4 rounded-[24px] p-5"}>
                          <div className="flex flex-wrap-reverse items-start justify-between gap-x-4 gap-y-3">
                            <div className="flex flex-wrap items-start gap-4">{people}</div>
                            <div className="ml-auto flex min-w-0 flex-1 basis-[130px] flex-col items-end gap-1 text-right">{title}</div>
                          </div>
                          {/* The pipeline on the left, what happens next on the right, the tags under both. */}
                          <div className="flex flex-1 flex-col gap-3 border-t border-rule pt-4">
                            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                              <div className="flex gap-2">{steps}</div>
                              <div className="flex min-w-[130px] flex-1 flex-col items-end gap-2 text-right">
                                {status}
                                <div className="flex flex-wrap justify-end gap-2">{actions}</div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">{tags}</div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}

          {!sp.all && groups.length > SHOWN_CLIENTS && (
            <Link href={href({ all: "1" })} className={pillSecondary + " self-center"}>
              Show {groups.length - SHOWN_CLIENTS} more {groups.length - SHOWN_CLIENTS === 1 ? "client" : "clients"}
            </Link>
          )}
        </div>

        <aside className="flex flex-col gap-5">
          <section className="flex flex-col gap-3 rounded-[28px] bg-ink px-7 py-6 text-ink-inverse shadow-card">
            <p className="t-micro flex items-center gap-2 opacity-70">
              <Icon name="sparkle" size={14} />
              WHERE IT STANDS
            </p>
            <h2 className="text-[22px] font-normal leading-[30px]">
              {view.needsYou === 0 ? "No role needs action today." : `${view.needsYou} ${view.needsYou === 1 ? "role needs" : "roles need"} action today.`}
            </h2>
            <p className="t-small opacity-70">
              {view.withClient
                ? `${view.oldestWaitClient} has waited longest, ${view.oldestWaitDays} days. ${view.withClient} ${view.withClient === 1 ? "role waits" : "roles wait"} on a client.`
                : "No role is waiting on a client answer."}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {urgent && (
                <Link href={actionHref(urgent)} scroll={false} className="t-label rounded-full bg-surface px-4 py-2 text-ink">
                  Open {urgent.clientName}
                </Link>
              )}
              <Link href={"/chat?ask=" + encodeURIComponent("Which positions need me today, and what should I do first?")} className="t-label rounded-full border border-current px-4 py-2 hover:opacity-80">
                Ask AURA
              </Link>
            </div>
          </section>

          <Card>
            <p className="t-micro text-ink-3">THIS WEEK</p>
            <div className="grid grid-cols-5 gap-2">
              {weekDays.map((d) => (
                <div key={d.label} className={"flex flex-col items-center rounded-[12px] py-2 " + (d.today ? "bg-bg-brand text-brand" : "bg-sunk text-ink")}>
                  <span className="t-micro">{d.label}</span>
                  <span className="t-body-m">{d.num}</span>
                  <span className={"mt-0.5 size-1 rounded-full " + (d.has ? "bg-current" : "bg-transparent")} />
                </div>
              ))}
            </div>
            {events.length === 0 ? (
              <p className="t-small text-ink-3">No interview is booked and nobody is due to join in the next weeks.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {events.slice(0, 6).map((e, i) => (
                  <Link key={i} href={e.href} className={"flex flex-col gap-0.5 rounded-[14px] border-l-[3px] px-4 py-3 " + (e.tone === "ok" ? "border-success bg-bg-brand" : "border-info bg-info-soft")}>
                    <span className="t-small text-ink-2">{e.when}</span>
                    <span className="t-body-m">{e.title}</span>
                    <span className="t-small text-ink-3">{e.sub}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </aside>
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

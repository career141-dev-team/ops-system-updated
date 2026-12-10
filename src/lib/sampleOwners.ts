import type { OpsMember, OpsRole } from "@/data/types";

/**
 * The demo desk for every user (10 Dec, the owner: "fill full dummy data, all users, we need to do the demo").
 *
 * The staged sample was built for one person: every row carried the id of whoever pressed Load. Signed in as anybody
 * else, the desk was empty. This spreads it: each client (with its lead, agreement, positions, sets, interviews,
 * placements, invoices, guarantees, and the clocks, tasks and drafts that hang off them) goes to one ops person, in
 * turn, so one client always has one owner (the canvas rule) and every ops owner and lead has a desk of their own.
 * The sample's fixed role ids (the lead, accounts, the director) are matched to whoever holds that role in the store.
 *
 * Pure: the same rows and people give the same owners.
 */

type Row = Record<string, unknown>;

/** The fields a row points at another row through, nearest owner first. */
const LINKS = ["clientId", "leadId", "positionId", "placementId", "setId", "invoiceId", "guaranteeId", "requirementId", "esaId", "subjectId"];

/** Who owns client work: the ops owners and leads (one ops owner per client). */
const OWNS: OpsRole[] = ["ops_owner", "ops_lead"];

/** The sample's fixed ids, and the role that stands behind each. */
const FIXED: Record<string, OpsRole> = { m_lead: "ops_lead", m_accounts: "accounts", m_dirops: "director_ops", m_admin: "admin", m_marketing: "marketing" };

export function spreadSampleOwners(tables: Record<string, Row[]>, presserId: string, members: OpsMember[]): Record<string, Row[]> {
  const active = members.filter((m) => m.active);
  const pool = active.filter((m) => OWNS.includes(m.role)).map((m) => m.id);
  if (!pool.includes(presserId)) pool.unshift(presserId);
  const fixed = new Map<string, string>();
  for (const [id, role] of Object.entries(FIXED)) {
    if (active.some((m) => m.id === id)) continue;
    const holder = active.find((m) => m.role === role);
    if (holder) fixed.set(id, holder.id);
  }

  const byId = new Map<string, Row>();
  for (const list of Object.values(tables)) for (const row of list) if (typeof row.id === "string") byId.set(row.id, row);

  // A row's anchor: the row at the top of what it points at (a client's lead, a set's client...).
  const anchorOf = (row: Row, seen = new Set<Row>()): string => {
    seen.add(row);
    for (const key of LINKS) {
      const next = byId.get(String(row[key] ?? ""));
      if (next && !seen.has(next)) return anchorOf(next, seen);
    }
    return String(row.id ?? "");
  };
  const ownerOf = new Map<string, string>();
  const ownerFor = (anchor: string) => {
    if (!ownerOf.has(anchor)) ownerOf.set(anchor, pool[ownerOf.size % pool.length]);
    return ownerOf.get(anchor)!;
  };

  const out: Record<string, Row[]> = {};
  for (const [key, list] of Object.entries(tables)) {
    out[key] = list.map((row) => {
      const copy: Row = { ...row };
      for (const [field, value] of Object.entries(copy)) {
        if (value === presserId) copy[field] = ownerFor(anchorOf(row));
        else if (typeof value === "string" && fixed.has(value)) copy[field] = fixed.get(value);
      }
      return copy;
    });
  }
  return out;
}

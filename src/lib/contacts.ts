/**
 * Who to write to at a client, for one position (17 Nov, supervisor review).
 *
 * A client has standard contacts, who get everything. A position can name one
 * or more extra people for that role only, such as the team lead who is hiring,
 * and anything about that role goes to them as well. Before this, a set went
 * only to the HR people TA had on its client record, and nobody at Ops could
 * add anyone.
 *
 * Pure: no database, nothing sent.
 */

export interface ContactRow {
  name: string;
  email: string;
  phone: string;
  /** "hr" is a standard contact who receives sets; anything else is kept and copied. */
  role: string;
  /** Their job title. Not `role`: that decides who receives CV sets. */
  designation?: string;
  linkedinUrl?: string;
}

const LINKEDIN = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/.+/i;

/** "Sri Lanka, Maldives, sri lanka" to ["Sri Lanka", "Maldives"]. */
export function countriesFrom(text: string): string[] {
  const seen = new Map<string, string>();
  for (const part of text.split(",")) {
    const name = part.trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why a contact cannot be saved, or nothing when it can. */
export function problemWithContact(row: { name: string; email: string; linkedinUrl?: string }): string | null {
  if (!row.name.trim()) return "Write the person's name.";
  if (!EMAIL.test(row.email.trim())) return "That is not an email address.";
  if (row.linkedinUrl && !LINKEDIN.test(row.linkedinUrl.trim())) return "A LinkedIn link starts with https://www.linkedin.com/";
  return null;
}

function usable(rows: { name?: string | null; email?: string | null; phone?: string | null; role?: string | null }[]): ContactRow[] {
  return rows
    .filter((c) => c.email && EMAIL.test(c.email.trim()))
    .map((c) => ({
      name: (c.name ?? "").trim(),
      email: (c.email ?? "").trim(),
      phone: (c.phone ?? "").trim(),
      role: (c.role ?? "").trim().toLowerCase(),
    }));
}

/**
 * The people to write to about this position: its own named people first, then
 * the client's standard contacts (ours, or TA's where ours is empty), with the
 * same address never twice.
 */
export function contactsFor(parts: {
  position?: ContactRow[] | null;
  client?: ContactRow[] | null;
  /** TA's own contacts for the client, used only when Ops has none of its own. */
  ta?: { name?: string | null; email?: string | null; phone?: string | null; role?: string | null }[] | null;
}): ContactRow[] {
  const ours = usable(parts.client ?? []);
  const standard = ours.length ? ours : usable(parts.ta ?? []);
  const seen = new Set<string>();
  const out: ContactRow[] = [];
  for (const row of [...usable(parts.position ?? []), ...standard]) {
    const key = row.email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

/** Who a client email greets: the first HR contact's name, else "all". */
export function hrName(position?: ContactRow[] | null, client?: ContactRow[] | null, ta?: Parameters<typeof contactsFor>[0]["ta"]): string {
  return contactsFor({ position, client, ta }).find((c) => c.role === "hr")?.name || "all";
}

/**
 * Who a CV set goes to: the position's own people, and the standard contacts
 * marked "hr". Everyone else on the client's list is kept for reference.
 */
export function setRecipients(parts: Parameters<typeof contactsFor>[0]): string[] {
  const positionOnly = new Set(usable(parts.position ?? []).map((c) => c.email.toLowerCase()));
  return contactsFor(parts)
    .filter((c) => positionOnly.has(c.email.toLowerCase()) || c.role === "hr")
    .map((c) => c.email);
}

/**
 * What a client's profile shows for one contact, on the card itself (21 Dec, Asma: "Name · Designation ·
 * Number · Email directly on the face of the card, no button click"). Before this the overview showed the
 * name and "HR · gets the CV sets"; the job title, number and email sat behind "Details, stage and owner".
 * An empty line is null, so the page leaves it out rather than drawing a dash.
 */
export function contactFace(c: { name?: string | null; email?: string | null; phone?: string | null; role?: string | null; designation?: string | null }): {
  name: string;
  designation: string | null;
  sends: string | null;
  phone: string | null;
  email: string | null;
} {
  const email = (c.email ?? "").trim();
  const role = (c.role ?? "").trim().toLowerCase();
  return {
    name: (c.name ?? "").trim() || email || "No name written down",
    designation: (c.designation ?? "").trim() || null,
    sends: role === "hr" ? "Gets the CV sets" : null,
    phone: (c.phone ?? "").trim() || null,
    email: email || null,
  };
}

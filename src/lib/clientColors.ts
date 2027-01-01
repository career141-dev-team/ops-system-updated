/**
 * Soft, light pastel card themes per client so Position cards and Client cards
 * can be visually grouped by company while keeping text, Ops person badges,
 * priority pills, and counter strips crisp and easy to read (1 Jan 2027).
 *
 * Pure: no DOM or DB dependencies, unit-tested in `tests/clientcolors.test.ts`.
 */

export interface ClientCardColor {
  key: string;
  label: string;
  /** Soft pastel card background + subtle matching border (always light in light mode). */
  card: string;
  /** Crisp translucent inner surface for counter/stat bars inside a tinted card. */
  counterBar: string;
  /** Small swatch dot for pickers and legends. */
  dot: string;
}

export const CLIENT_CARD_COLORS: readonly ClientCardColor[] = [
  {
    key: "sky",
    label: "Soft Sky",
    card: "border-sky-200/80 bg-sky-50/75 dark:border-sky-800/40 dark:bg-sky-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-sky-400",
  },
  {
    key: "lavender",
    label: "Soft Lavender",
    card: "border-violet-200/80 bg-violet-50/75 dark:border-violet-800/40 dark:bg-violet-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-violet-400",
  },
  {
    key: "mint",
    label: "Soft Mint",
    card: "border-emerald-200/80 bg-emerald-50/75 dark:border-emerald-800/40 dark:bg-emerald-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-emerald-400",
  },
  {
    key: "rose",
    label: "Soft Rose",
    card: "border-rose-200/80 bg-rose-50/75 dark:border-rose-800/40 dark:bg-rose-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-rose-400",
  },
  {
    key: "amber",
    label: "Soft Amber",
    card: "border-amber-200/80 bg-amber-50/75 dark:border-amber-800/40 dark:bg-amber-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-amber-400",
  },
  {
    key: "teal",
    label: "Soft Teal",
    card: "border-teal-200/80 bg-teal-50/75 dark:border-teal-800/40 dark:bg-teal-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-teal-400",
  },
  {
    key: "indigo",
    label: "Soft Indigo",
    card: "border-indigo-200/80 bg-indigo-50/75 dark:border-indigo-800/40 dark:bg-indigo-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-indigo-400",
  },
  {
    key: "peach",
    label: "Soft Peach",
    card: "border-orange-200/80 bg-orange-50/75 dark:border-orange-800/40 dark:bg-orange-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-orange-400",
  },
  {
    key: "fuchsia",
    label: "Soft Fuchsia",
    card: "border-fuchsia-200/80 bg-fuchsia-50/75 dark:border-fuchsia-800/40 dark:bg-fuchsia-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-fuchsia-400",
  },
  {
    key: "cyan",
    label: "Soft Cyan",
    card: "border-cyan-200/80 bg-cyan-50/75 dark:border-cyan-800/40 dark:bg-cyan-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-cyan-400",
  },
  {
    key: "lime",
    label: "Soft Lime",
    card: "border-lime-200/80 bg-lime-50/75 dark:border-lime-800/40 dark:bg-lime-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-lime-500",
  },
  {
    key: "pink",
    label: "Soft Pink",
    card: "border-pink-200/80 bg-pink-50/75 dark:border-pink-800/40 dark:bg-pink-950/25",
    counterBar: "bg-white/80 dark:bg-surface/80",
    dot: "bg-pink-400",
  },
] as const;

const BY_KEY = new Map<string, ClientCardColor>(CLIENT_CARD_COLORS.map((c) => [c.key, c]));

export function normalizeClientCardColor(value: string | null | undefined): string | null {
  const clean = (value ?? "").trim().toLowerCase();
  return clean && BY_KEY.has(clean) ? clean : null;
}

/**
 * Returns the client's designated light pastel card color.
 * Uses `explicitColor` when set; otherwise deterministically picks one from the client's name
 * so every existing client gets a stable light pastel immediately.
 */
export function clientColorFor(clientName: string | null | undefined, explicitColor?: string | null): ClientCardColor {
  const picked = normalizeClientCardColor(explicitColor);
  if (picked) return BY_KEY.get(picked)!;

  const clean = (clientName ?? "").trim().toLowerCase();
  if (!clean) return CLIENT_CARD_COLORS[0];
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return CLIENT_CARD_COLORS[hash % CLIENT_CARD_COLORS.length];
}

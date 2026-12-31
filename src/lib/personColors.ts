/**
 * Signature colors for Ops team members so the Ops Lead can recognise each person
 * at a glance across avatars, Team Tasks cards, Team Day Plans, and owner badges (31 Dec 2026).
 *
 * Pure: no DOM or DB dependencies, unit-tested in `tests/personcolors.test.ts`.
 */

export interface PersonColor {
  key: string;
  label: string;
  /** Soft tinted pill/avatar style (background + foreground text). */
  badge: string;
  /** Small status/identity dot. */
  dot: string;
  /** Solid active pill style (used when a person filter chip is selected). */
  solid: string;
}

export const PERSON_COLOR_PALETTE: readonly PersonColor[] = [
  {
    key: "purple",
    label: "Purple",
    badge: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
    dot: "bg-purple-500",
    solid: "bg-purple-600 text-white",
  },
  {
    key: "pink",
    label: "Pink",
    badge: "bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300",
    dot: "bg-pink-500",
    solid: "bg-pink-600 text-white",
  },
  {
    key: "blue",
    label: "Blue",
    badge: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    dot: "bg-blue-500",
    solid: "bg-blue-600 text-white",
  },
  {
    key: "magenta",
    label: "Magenta",
    badge: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
    dot: "bg-fuchsia-500",
    solid: "bg-fuchsia-600 text-white",
  },
  {
    key: "turquoise",
    label: "Turquoise",
    badge: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
    dot: "bg-teal-500",
    solid: "bg-teal-600 text-white",
  },
  {
    key: "emerald",
    label: "Emerald",
    badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    dot: "bg-emerald-500",
    solid: "bg-emerald-600 text-white",
  },
  {
    key: "amber",
    label: "Amber",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    dot: "bg-amber-500",
    solid: "bg-amber-600 text-white",
  },
  {
    key: "indigo",
    label: "Indigo",
    badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    dot: "bg-indigo-500",
    solid: "bg-indigo-600 text-white",
  },
  {
    key: "orange",
    label: "Orange",
    badge: "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
    dot: "bg-orange-500",
    solid: "bg-orange-600 text-white",
  },
  {
    key: "cyan",
    label: "Cyan",
    badge: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
    dot: "bg-cyan-500",
    solid: "bg-cyan-600 text-white",
  },
  {
    key: "rose",
    label: "Rose",
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    dot: "bg-rose-500",
    solid: "bg-rose-600 text-white",
  },
] as const;

const BY_KEY = new Map<string, PersonColor>(PERSON_COLOR_PALETTE.map((c) => [c.key, c]));

const NAMED_DEFAULTS: Record<string, string> = {
  rakshana: "purple",
  haifa: "pink",
  jesmeen: "blue",
  muneeba: "magenta",
  asma: "turquoise",
};

const FALLBACK_KEYS = ["emerald", "amber", "indigo", "orange", "cyan", "rose"] as const;

export function isPersonColorKey(value: string | null | undefined): boolean {
  return Boolean(value && BY_KEY.has(value.trim().toLowerCase()));
}

export function normalizePersonColor(value: string | null | undefined): string | null {
  const clean = (value ?? "").trim().toLowerCase();
  return clean && BY_KEY.has(clean) ? clean : null;
}

export function personColorFor(name: string | null | undefined, explicitColor?: string | null): PersonColor {
  const picked = normalizePersonColor(explicitColor);
  if (picked) return BY_KEY.get(picked)!;

  const clean = (name ?? "").trim().toLowerCase();
  if (!clean) return BY_KEY.get(FALLBACK_KEYS[0])!;
  const first = clean.split(/\s+/)[0] ?? clean;
  if (NAMED_DEFAULTS[first]) return BY_KEY.get(NAMED_DEFAULTS[first])!;
  for (const [prefix, colorKey] of Object.entries(NAMED_DEFAULTS)) {
    if (clean.startsWith(prefix)) return BY_KEY.get(colorKey)!;
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return BY_KEY.get(FALLBACK_KEYS[hash % FALLBACK_KEYS.length])!;
}

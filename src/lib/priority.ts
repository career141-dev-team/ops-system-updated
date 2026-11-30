/** Priority of a position, 1 the highest (30 Nov, owner: five levels, was three). The Convex schema lists the same. */
export const PRIORITIES = ["P1", "P2", "P3", "P4", "P5"] as const;

export type Priority = (typeof PRIORITIES)[number];

export function isPriority(v: unknown): v is Priority {
  return (PRIORITIES as readonly unknown[]).includes(v);
}

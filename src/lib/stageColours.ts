import type { PositionTileKey } from "./positionMetrics";

/**
 * The status pill of a position (D24, Asma 18 Dec: colours on the list and cards). One map, so the pill on a
 * Positions card, the pill on the position's own header and the tile the position is counted in share a colour:
 * Priority amber, Active green, Fence blue, Hold grey, Placed green, Lost red.
 */
export const STAGE_PILL: Record<PositionTileKey, { label: string; dot: string; wrap: string }> = {
  priority: { label: "Priority", dot: "bg-warn", wrap: "bg-warn-soft text-warn" },
  active: { label: "Active", dot: "bg-brand", wrap: "bg-bg-brand text-brand" },
  fence: { label: "Fence", dot: "bg-info", wrap: "bg-info-soft text-info" },
  hold: { label: "On hold", dot: "bg-ink-faint", wrap: "bg-sunk text-ink-2" },
  placed: { label: "Placed", dot: "bg-brand", wrap: "bg-bg-brand text-brand" },
  lost: { label: "Lost", dot: "bg-danger", wrap: "bg-bg-danger text-danger" },
};

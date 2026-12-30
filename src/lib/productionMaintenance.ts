/**
 * Pure safety rules for production cleanup and MongoDB client sync (30 Dec 2026).
 *
 * No database, no network — every guard is unit-tested in tests/productionClean.test.ts.
 */

export const PROTECTED_TABLES = [
  "opsMembers",
  "opsSettings",
  "opsTemplates",
  "opsHolidays",
] as const;

export const WIPEABLE_TABLES = [
  "opsClients",
  "opsLeads",
  "opsMeetings",
  "opsEsa",
  "opsRequirements",
  "opsPositions",
  "opsClientSets",
  "opsInterviews",
  "opsReferences",
  "opsHolds",
  "opsPlacements",
  "opsGuarantees",
  "opsInvoices",
  "opsCloseChecklists",
  "opsSubmissionRevisions",
  "opsTasks",
  "opsDayPlans",
  "opsApprovals",
  "opsTimers",
  "opsNotifications",
  "opsDispatches",
  "opsJobs",
  "opsMessages",
  "opsInbound",
  "opsCalls",
  "opsTeamNotes",
  "opsWhatsappImports",
  "opsVacancies",
  "opsApplicants",
  "opsAds",
  "opsTalentPulse",
  "opsReports",
  "opsChat",
  "opsChatThreads",
  "opsAiRuns",
  "opsFiles",
  "opsOutbox",
  "opsEvents",
  "opsTaCalls",
  "opsAudit",
  "opsBaseline",
] as const;

const PROTECTED_SET = new Set<string>(PROTECTED_TABLES);
const WIPEABLE_SET = new Set<string>(WIPEABLE_TABLES);

export function isWipeableTable(table: string): boolean {
  return !PROTECTED_SET.has(table) && WIPEABLE_SET.has(table);
}

/**
 * Guards which Convex backend a maintenance script may talk to (AGENTS.md Hard Rules 1, 2, 3, 7).
 * Production scripts require the SSH tunnel on 127.0.0.1:3330 and an admin key starting `ops-prod|`.
 * Local Docker testing is allowed only when `allowLocal` is true and URL is 127.0.0.1:3310.
 */
export function problemWithMaintenanceTarget(url: string, key: string, allowLocal = false): string | null {
  const cleanUrl = (url || "").replace(/\/$/, "");
  if (allowLocal) {
    if (cleanUrl !== "http://127.0.0.1:3310") {
      return `Refusing: local test target must be http://127.0.0.1:3310, got ${cleanUrl}`;
    }
    if (!key) return "Refusing: missing local Convex admin key.";
    if (key.startsWith("ops-prod|")) return "Refusing: production key passed to local mode.";
    return null;
  }
  if (cleanUrl !== "http://127.0.0.1:3330") {
    return `Refusing: production backend must be the SSH tunnel http://127.0.0.1:3330, got ${cleanUrl}`;
  }
  if (!String(key || "").startsWith("ops-prod|")) {
    return "Refusing: PRODUCTION_CONVEX_ADMIN_KEY must start with 'ops-prod|'.";
  }
  return null;
}

export const CLEAN_CONFIRM_PHRASE = "CLEAN-OPS-PROD";

export function problemWithCleanConfirmation(mode: string, confirm: string): string | null {
  if (mode !== "dry-run" && mode !== "apply") return `Unknown mode '${mode}'. Use 'dry-run' or 'apply'.`;
  if (mode === "apply" && confirm !== CLEAN_CONFIRM_PHRASE) {
    return `Refusing apply: confirmation must be exact string '${CLEAN_CONFIRM_PHRASE}'.`;
  }
  return null;
}

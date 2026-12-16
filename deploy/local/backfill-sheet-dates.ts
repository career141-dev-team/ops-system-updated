/**
 * Sheet dates onto positions (16 Dec). Make rows.json with sheet-dates.py, then, with the store's variables set
 * as deploy/local/start.sh sets them:
 *
 *   SHEET_ROWS=rows.json node --experimental-strip-types --conditions=react-server --import ./tests/alias.mjs deploy/local/backfill-sheet-dates.ts
 *
 * A dry run unless DRY_RUN=off. Prints counts only. Running it again adds nothing. Against the live backend it
 * needs the owner's go-ahead, every time.
 */
import { readFileSync } from "node:fs";

import { desk, patchPosition } from "@/data/desk";
import { planSheetDates } from "@/lib/sheetDates";

const write = process.env.DRY_RUN === "off";
const rows = JSON.parse(readFileSync(process.env.SHEET_ROWS ?? "", "utf8"));
const db = await desk();
const plan = planSheetDates(rows, db.positions, db.clients);

console.log(write ? "WRITING" : "DRY RUN (nothing written; DRY_RUN=off to write)");
console.log(`Sheet rows: ${rows.length}. Positions in Ops: ${db.positions.length}, matched by client and title: ${plan.matched}`);
console.log(`Would fill a created date: ${plan.patches.filter((p) => p.receivedAt).length}; a hold, placed or lost date: ${plan.patches.filter((p) => p.boardStageAt).length}`);
console.log(`Closed in Ops but the sheet says placed (stage not changed here): ${plan.closedButSheetSaysPlaced}`);
if (!write) process.exit(0);

const by = db.members.find((m) => m.active && m.role === "ops_lead")?.id ?? null;
for (const { id, ...patch } of plan.patches) await patchPosition(id, patch, by, "position.sheetDates", "From the job order workbook");
console.log("Written: " + plan.patches.length + " positions.");

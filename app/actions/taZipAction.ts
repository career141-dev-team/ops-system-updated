"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import JSZip from "jszip";

import { convexMutation, usingConvex } from "@/data/convexClient";
import { addClient, addPosition, desk } from "@/data/desk";
import { can } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { planTaZipImport, validateExportBundle, type TaExportBundle } from "@/lib/taZipImport";

const MAX_ZIP_BYTES = 15 * 1024 * 1024;
const BATCH_SIZE = 50;

function back(msg: string): never {
  redirect("/import?msg=" + encodeURIComponent(msg));
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function parseUploadedZip(file: File): Promise<TaExportBundle> {
  if (file.size === 0) throw new Error("The uploaded ZIP file is empty.");
  if (file.size > MAX_ZIP_BYTES) throw new Error("The ZIP file is larger than 15 MB.");

  const raw = Buffer.from(await file.arrayBuffer());
  const zip = await JSZip.loadAsync(raw);

  const readJson = async (name: string) => {
    const entry = zip.file(name);
    if (!entry) throw new Error(`ZIP is missing required file: ${name}`);
    const bytes = await entry.async("nodebuffer");
    return { bytes, parsed: JSON.parse(bytes.toString("utf8")) };
  };

  const manifestEntry = await readJson("manifest.json");
  const clientsEntry = await readJson("clients.json");
  const positionsEntry = await readJson("positions.json");
  const usersEntry = await readJson("users.json");
  const jobPostsEntry = await readJson("jobPosts.json");

  const checksums = (manifestEntry.parsed.checksums ?? {}) as Record<string, string>;
  for (const [name, entry] of [
    ["clients.json", clientsEntry],
    ["positions.json", positionsEntry],
    ["users.json", usersEntry],
    ["jobPosts.json", jobPostsEntry],
  ] as const) {
    if (checksums[name]) {
      const actual = createHash("sha256").update(entry.bytes).digest("hex");
      if (actual !== checksums[name]) {
        throw new Error(`Checksum mismatch for ${name}. Re-download the ZIP from TA System.`);
      }
    }
  }

  const bundle: TaExportBundle = {
    manifest: manifestEntry.parsed,
    clients: clientsEntry.parsed,
    positions: positionsEntry.parsed,
    users: usersEntry.parsed,
    jobPosts: jobPostsEntry.parsed,
  };

  const problem = validateExportBundle(bundle);
  if (problem) throw new Error(problem);
  return bundle;
}

/**
 * Dry-runs or imports a TA System scoped export ZIP directly from `/import`.
 * Additive & idempotent only — destructive clearing stays in GitHub Actions.
 */
export async function importTaZipAction(formData: FormData): Promise<void> {
  const me = await currentMember();
  if (!me) redirect("/sign-in");
  if (!can(me, "settings.manage")) {
    back("Only an admin or ops lead can import a TA System ZIP.");
  }

  const file = formData.get("zip");
  if (!(file instanceof File) || !file.name) {
    back("Choose the TA System export .zip file first.");
  }

  let bundle: TaExportBundle;
  try {
    bundle = await parseUploadedZip(file);
  } catch (err) {
    back("Could not read that ZIP: " + (err instanceof Error ? err.message : String(err)));
  }

  const db = await desk();
  const plan = planTaZipImport(bundle, db.members, Date.now());
  const tiles = plan.summary.positionsByTile;
  const tileLine = `Priority ${tiles.priority ?? 0}, Active ${tiles.active ?? 0}, Fence ${tiles.fence ?? 0}, Hold ${tiles.hold ?? 0}, Placed ${tiles.placed ?? 0}, Lost ${tiles.lost ?? 0}`;

  const forReal = formData.get("forReal") === "yes";
  if (!forReal) {
    back(
      `Dry run OK (nothing written) — ${plan.summary.clientsTotal} clients, ${plan.summary.positionsTotal} positions (${tileLine}), ${plan.summary.positionsWithLinkedIn} LinkedIn links, ${plan.summary.taRosterCount} active TAs.`,
    );
  }

  let clientsInserted = 0;
  let clientsSkipped = 0;
  let positionsInserted = 0;
  let positionsSkipped = 0;
  let membersLinked = 0;

  if (usingConvex()) {
    const clientIdMap: Record<string, string> = {};
    for (const batch of chunk(plan.clients, BATCH_SIZE)) {
      const res = await convexMutation<{ inserted: number; skipped: number; idMap: Record<string, string> }>(
        "ops/migration:importClientsBatch",
        { actorId: me.id, clients: batch },
      );
      Object.assign(clientIdMap, res.idMap);
      clientsInserted += res.inserted;
      clientsSkipped += res.skipped;
    }

    for (const batch of chunk(plan.positions, BATCH_SIZE)) {
      const resolved = batch.map(({ clientImportKey, ...pos }) => ({
        ...pos,
        clientId: clientImportKey ? (clientIdMap[clientImportKey] ?? null) : null,
      }));
      const res = await convexMutation<{ inserted: number; skipped: number }>(
        "ops/migration:importPositionsBatch",
        { actorId: me.id, positions: resolved },
      );
      positionsInserted += res.inserted;
      positionsSkipped += res.skipped;
    }

    const rosterRes = await convexMutation<{ rosterUpdated: boolean; membersLinked: number }>(
      "ops/migration:syncTaRosterFromImport",
      {
        actorId: me.id,
        rosterJson: JSON.stringify(plan.taRoster),
        memberLinks: plan.memberTaLinks,
      },
    );
    membersLinked = rosterRes.membersLinked;
  } else {
    // Local JSON store fallback
    const clientIdMap: Record<string, string> = {};
    const existingByNameKey = new Map(db.clients.map((c) => [c.nameKey, c.id]));
    for (const { importKey, ...c } of plan.clients) {
      const hit = existingByNameKey.get(c.nameKey);
      if (hit) {
        clientIdMap[importKey] = hit;
        clientsSkipped++;
        continue;
      }
      const created = await addClient(c);
      clientIdMap[importKey] = created.id;
      existingByNameKey.set(c.nameKey, created.id);
      clientsInserted++;
    }
    const existingOpenings = new Set(db.positions.map((p) => p.openingTaId).filter(Boolean));
    for (const { clientImportKey, ...p } of plan.positions) {
      if (p.openingTaId && existingOpenings.has(p.openingTaId)) {
        positionsSkipped++;
        continue;
      }
      await addPosition({
        ...p,
        clientId: clientImportKey ? (clientIdMap[clientImportKey] ?? null) : null,
      });
      positionsInserted++;
    }
  }

  revalidatePath("/import");
  revalidatePath("/clients");
  revalidatePath("/positions");
  revalidatePath("/");

  back(
    `Imported from TA ZIP — Clients: ${clientsInserted} added (${clientsSkipped} skipped). Positions: ${positionsInserted} added (${positionsSkipped} skipped; ${tileLine}). TA roster: ${plan.summary.taRosterCount} active TAs (${membersLinked} Ops members linked).`,
  );
}

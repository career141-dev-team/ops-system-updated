import { loadOpeningsSample } from "@/data/desk";
import { repo } from "@/data/store";

/** Fills an empty demo store with the staged desk once; a store that already has it is left alone (deploy/demo). */
export async function loadDemoDesk(): Promise<void> {
  const members = repo.all().members;
  const owner = members.find((m) => m.role === "ops_owner") ?? members[0];
  if (!owner) return console.error("[demo] no people in the store, so the demo desk was not loaded");
  const done = await loadOpeningsSample(owner.id);
  console.log("[demo] " + (done.ok ? "demo desk loaded" : done.why));
}

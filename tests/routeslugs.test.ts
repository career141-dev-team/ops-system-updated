/**
 * Next refuses to start when two sibling folders name the same dynamic segment differently
 * ([id] and [setId]). `next build` passes, so only this catches it: it took Ops down on 16 Dec.
 */
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): void {
  const dirs = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  const slugs = dirs.map((e) => e.name).filter((n) => n.startsWith("["));
  assert.ok(slugs.length < 2, `${dir} has clashing dynamic folders: ${slugs.join(", ")}`);
  for (const d of dirs) walk(join(dir, d.name));
}

walk("app");
console.log("routeslugs: ok");

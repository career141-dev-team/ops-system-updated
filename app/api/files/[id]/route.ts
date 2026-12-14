import { redirect } from "next/navigation";

import { desk } from "@/data/desk";
import { auditSensitiveFileAccess, getFileById } from "@/data/domains/files";
import { linkFor, readBytes, usingR2 } from "@/data/fileStore";
import { previewable } from "@/lib/files";
import { currentMember } from "@/lib/session";
import { canAccessFile } from "@/lib/taskAccess";

/**
 * A file, to whoever is signed in and authorised for that record (15, Phase 1 step 23; P1A/P1B).
 *
 * Uses targeted `getFileById` so files past #200 in Convex never 404 (T1),
 * and enforces record-level `canAccessFile` before returning bytes or a signed R2 link (T3).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const member = await currentMember();
  if (!member) return new Response("Sign in first.", { status: 401 });

  const { id } = await params;
  const row = await getFileById(id);
  if (!row) return new Response("There is no such file.", { status: 404 });
  if (!canAccessFile(member, row, await desk())) {
    return new Response("Your role does not permit opening this file.", { status: 403 });
  }
  await auditSensitiveFileAccess(row, member.id);

  // `?inline=1` is To approve showing the file over the page; only a PDF or a picture is ever shown, the rest still downloads.
  const inline = new URL(request.url).searchParams.get("inline") === "1" && previewable(row.mime);
  if (usingR2()) redirect(await linkFor(row.id, row.key, row.name, inline));

  const bytes = await readBytes(row.key);
  if (!bytes) return new Response("The file is missing from storage.", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": row.mime,
      "Content-Disposition": (inline ? "inline" : "attachment") + '; filename="' + row.name + '"',
      // Never cached anywhere but the person's own download.
      "Cache-Control": "no-store",
    },
  });
}

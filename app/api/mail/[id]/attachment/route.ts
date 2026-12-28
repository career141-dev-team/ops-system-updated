import { desk } from "@/data/desk";
import { fetchMailAttachment, mailboxes } from "@/lib/graphMail";
import { contentDisposition, mailAttachmentProblem, NOT_YOUR_MAILBOX, serveAs } from "@/lib/mailAttachment";
import { availableMailboxesFor, extraMailboxesOf } from "@/lib/outlookIntake";
import { senderMailbox } from "@/lib/senders";
import { currentMember, devSignInAllowed } from "@/lib/session";

const say = (status: number, text: string) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * A file an email carried, fetched from Microsoft when somebody clicks its name in the Inbox (21 Dec, Asma).
 * Signed in only, and only from a mailbox this person may read in the Inbox - the same list the Inbox offers
 * them. The URL names our own record and a file name; the mailbox and Microsoft's id come from the record.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const member = await currentMember();
  if (!member) return say(401, "Sign in first.");

  const { id } = await params;
  const name = new URL(request.url).searchParams.get("name") ?? "";
  const db = await desk();
  const mail = db.inbound.find((m) => m.id === id);
  const record = db.members.find((m) => m.id === member.id);
  const boxes = availableMailboxesFor(senderMailbox(member.email, devSignInAllowed()), record ? extraMailboxesOf(record) : [], mailboxes()).map((b) => b.address);
  const problem = mailAttachmentProblem(mail, name, boxes);
  if (problem || !mail) return say(problem === NOT_YOUR_MAILBOX ? 403 : 404, problem ?? "There is no such email.");

  const got = await fetchMailAttachment(mail.mailbox, mail.providerId, name);
  if (!got.ok) return say(got.status, got.reason);
  const { mime, inline } = serveAs(name);
  return new Response(new Uint8Array(got.bytes), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": contentDisposition(name, inline),
      "X-Content-Type-Options": "nosniff",
      // Never cached anywhere but the person's own download.
      "Cache-Control": "no-store",
    },
  });
}

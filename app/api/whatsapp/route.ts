import { CLOCK_ACTOR, takeGroupEvents, takeWhatsApp } from "@/data/desk";
import { challengeFor, readGroupEvents, readWebhook, signatureOk } from "@/lib/whatsapp";

/**
 * The door Meta's WhatsApp Cloud API knocks on (23 Nov, the ops team's feedback): what a client or a candidate
 * writes to the Ops number is filed in the Inbox. The rules are in src/lib/whatsapp.ts; this only reads the bytes.
 *
 *   GET   Meta's one-time check when the webhook is saved: answered with the challenge only if
 *         `hub.verify_token` is OPS_WHATSAPP_VERIFY_TOKEN.
 *   POST  A message, signed with the app secret (`X-Hub-Signature-256`). With no OPS_WHATSAPP_APP_SECRET set
 *         nothing is accepted at all; a post that does not match its signature is refused and nothing is read.
 *
 * What it answers, and why: 200 for any properly signed post, even one with nothing we keep (a delivery receipt),
 * because Meta retries anything else for days; 401 for a bad or missing signature; 503 while the secret is not set,
 * so the door is visibly shut rather than quietly open.
 */
function liveWhatsAppAllowed(): boolean {
  return (process.env.OPS_WHATSAPP_LIVE ?? "").trim().toLowerCase() === "on";
}

export async function GET(request: Request): Promise<Response> {
  if (!liveWhatsAppAllowed()) {
    return new Response("WhatsApp is upload-only in this release. Export chats and upload them in My Work.", { status: 410 });
  }
  const token = (process.env.OPS_WHATSAPP_VERIFY_TOKEN ?? "").trim();
  const challenge = challengeFor(new URL(request.url).searchParams, token);
  return challenge === null ? new Response("Not accepted.", { status: 403 }) : new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request): Promise<Response> {
  if (!liveWhatsAppAllowed()) {
    return Response.json(
      { ok: false, reason: "WhatsApp is upload-only in this release. Live webhook intake is disabled." },
      { status: 410 },
    );
  }
  const secret = (process.env.OPS_WHATSAPP_APP_SECRET ?? "").trim();
  if (!secret) return Response.json({ ok: false, reason: "WhatsApp is not set up here yet (OPS_WHATSAPP_APP_SECRET)." }, { status: 503 });

  // The signature is over the exact bytes, so the body is read as text before it is parsed.
  const raw = await request.text();
  if (!signatureOk(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return Response.json({ ok: false, reason: "The signature does not match." }, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ ok: true, recorded: 0 }, { status: 200 });
  }
  const { messages, ignored } = readWebhook(payload);
  const taken = messages.length ? await takeWhatsApp(messages, CLOCK_ACTOR) : { recorded: 0, already: 0, filed: 0, waiting: 0, chasesStopped: 0, queued: 0 };
  // A group made on our number reports its id and link here, not in the reply to the create call (25 Nov).
  const group = await takeGroupEvents(readGroupEvents(payload), CLOCK_ACTOR);
  return Response.json({ ok: true, ignored, ...taken, groupAdopted: group.adopted }, { status: 200 });
}

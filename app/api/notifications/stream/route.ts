import { subscribeNotifications } from "@/data/liveBus";
import { toLiveAlert } from "@/lib/liveNotifications";
import { currentMember } from "@/lib/session";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;

/**
 * Server-Sent Events stream for instant in-app notifications (31 Dec 2026).
 *
 * Delivers plan submissions, plan approvals/revisions, and task alerts to the
 * recipient's open browser tab in milliseconds without polling or manual reload.
 */
export async function GET(request: Request): Promise<Response> {
  const member = await currentMember();
  if (!member) {
    return new Response("Sign in first.", { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
          cleanup?.();
        }
      };

      const unsub = subscribeNotifications(member.id, (notification) => {
        const payload = JSON.stringify(toLiveAlert(notification));
        send(`event: notification\ndata: ${payload}\n\n`);
      });

      const heartbeat = setInterval(() => {
        send(`: ping ${Date.now()}\n\n`);
      }, HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsub();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
      });

      // Tell the client the stream is live immediately so proxies flush headers.
      send(`event: ready\ndata: ${JSON.stringify({ ok: true, at: Date.now() })}\n\n`);
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Prevent Caddy/Nginx reverse proxies from buffering SSE chunks.
      "X-Accel-Buffering": "no",
    },
  });
}

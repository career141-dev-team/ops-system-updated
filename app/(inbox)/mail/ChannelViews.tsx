import Link from "next/link";

import { deleteTeamNote, markMailDone, postTeamNote } from "@/app/actions";
import Icon from "@/app/Icon";
import { EmptyState, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import { groupByDay, type NewsFollow, type NewsItem, type WhatsAppView } from "@/lib/inboxChannels";
import { bubbleWhen, initialsOf, shortWhen } from "@/lib/myWork";
import { clockOf } from "@/lib/myWorkView";
import CopyButton from "./CopyButton";

const row = "flex items-center gap-4 rounded-[20px] bg-surface px-[22px] py-[18px]";

function Section({ tone, label, count }: { tone: "warn" | "info" | "ink"; label: string; count: number }) {
  const c = tone === "warn" ? ["bg-warn", "text-warn"] : tone === "info" ? ["bg-info", "text-info"] : ["bg-ink", "text-ink"];
  return (
    <div className="flex items-center gap-2.5 px-2 pb-1 pt-3.5">
      <span className={"size-2 rounded-[4px] " + c[0]} />
      <span className={"t-body-m " + c[1]}>{label}</span>
      <span className="t-small text-ink-3">{count}</span>
    </div>
  );
}

const bubble = (
  <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-sunk text-ink-2">
    <Icon name="chat" size={20} />
  </span>
);

/** The small tag under a card: a soft pill with a dot in the same colour (I2). */
const TAG = {
  info: ["bg-info-soft text-info", "bg-info"],
  warn: ["bg-warn-soft text-warn", "bg-warn"],
  ok: ["bg-brand-soft text-brand", "bg-brand"],
  ink: ["bg-sunk text-ink-2", "bg-ink-2"],
} as const;
function Tag({ tone, children }: { tone: keyof typeof TAG; children: React.ReactNode }) {
  return (
    <span className={"t-label flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 " + TAG[tone][0]}>
      <span aria-hidden="true" className={"size-1.5 rounded-[3px] " + TAG[tone][1]} />
      {children}
    </span>
  );
}

/** I2 (132:2). Ops cannot read or send WhatsApp: replies are recorded by a person, messages are copied by hand. */
export function WhatsAppPanel({ view, now }: { view: WhatsAppView; now: number }) {
  const { replies, ready } = view;
  if (replies.length === 0 && ready.length === 0) {
    return (
      <EmptyState icon="chat" title="Nothing on WhatsApp right now">
        No replies are waiting and no WhatsApp messages are waiting to be copied. Replies to the Ops number arrive here once WhatsApp is connected; a client's reply in their group is still recorded by hand, from the role page.
      </EmptyState>
    );
  }
  return (
    <div className="flex items-start gap-[22px] max-pg-lg:flex-col">
      <div className="flex min-w-0 flex-1 flex-col gap-3 max-pg-lg:w-full">
        <Section tone="warn" label="Client replies to record" count={replies.length} />
        {replies.length === 0 && <p className="t-small px-2 text-ink-3">No replies waiting.</p>}
        {replies.map((r, i) => (
          <div key={r.id} className={row}>
            {bubble}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="flex items-center gap-2">
                <span className="t-body-m">{r.who}</span>
                <span className="t-small text-ink-3">{bubbleWhen(r.at, now)}</span>
              </p>
              <p className="t-body break-words">&ldquo;{r.quote}&rdquo;</p>
              {r.about && (
                <div className="pt-1">
                  <Tag tone="info">{r.about}</Tag>
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <form action={markMailDone}>
                <input type="hidden" name="inboundId" value={r.inboundId} />
                <input type="hidden" name="back" value="/mail?view=whatsapp" />
                <SubmitButton id={"wa-done-" + r.id} className="t-label rounded-full px-2 py-[7px] text-ink-3 hover:text-ink">Done</SubmitButton>
              </form>
              {r.recordHref ? (
                <Link href={r.recordHref} className={(i === 0 ? "bg-brand text-white hover:bg-brand/90" : "bg-sunk text-ink hover:bg-rule/60") + " t-label rounded-full px-3.5 py-[7px]"}>
                  Record
                </Link>
              ) : (
                <span title="Not filed to anybody yet: the number is not one we know" className="t-label rounded-full bg-sunk px-3.5 py-[7px] text-ink-3 opacity-60">Record</span>
              )}
            </div>
          </div>
        ))}
        <Section tone="info" label="Messages ready to copy" count={ready.length} />
        {ready.length === 0 && <p className="t-small px-2 text-ink-3">Nothing waiting to be copied.</p>}
        {ready.map((m) => (
          <div key={m.id} className={row}>
            {bubble}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="flex items-center gap-2">
                <span className="t-body-m">{m.who}</span>
                <span className="t-small text-ink-3">{m.label || shortWhen(m.at, now)}</span>
              </p>
              <p className="t-body whitespace-pre-wrap break-words">{m.text}</p>
              <div className="pt-1">
                {m.state === "approved" ? <Tag tone="ok">Drafted {clockOf(m.at)}, approved</Tag> : <Tag tone="ink">Draft: waits for approval</Tag>}
              </div>
            </div>
            <CopyButton text={m.text} />
          </div>
        ))}
      </div>
    </div>
  );
}

const TONE = { good: "bg-bg-brand text-brand", info: "bg-info-soft text-info", warn: "bg-warn-soft text-warn" } as const;

/** I3 (133:384). Posted team notes merged with desk milestones; authors can delete their own note (22 Nov). */
export function NewsPanel({ items, now, name, memberId, follow, mayModerate = false }: { items: NewsItem[]; now: number; name: string; memberId: string; follow: NewsFollow; mayModerate?: boolean }) {
  return (
    <div className="flex flex-col gap-[18px]">
      <nav aria-label="Follow" className="flex flex-wrap items-center gap-2">
        {([
          ["all", `Everything (${items.length})`],
          ["mine", "My clients"],
          ["placements", "Offers & Joining"],
        ] as const).map(([key, label]) => (
          <Link
            key={key}
            href={"/mail?view=news&follow=" + key}
            replace
            scroll={false}
            aria-current={follow === key ? "true" : undefined}
            className="rounded-full bg-sunk px-4 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-rule aria-current:bg-violet aria-current:text-white"
          >
            {label}
          </Link>
        ))}
      </nav>
      <form action={postTeamNote} className="flex items-center gap-3 rounded-[20px] border border-card-line bg-surface px-5 py-3.5 shadow-card-plain">
        <input type="hidden" name="back" value="/mail?view=news" />
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-soft text-[12.5px] font-medium text-violet">{initialsOf(name)}</span>
        <input name="body" required minLength={2} maxLength={500} aria-label="Write a note to the team" placeholder="Write a note to the team" className="h-10 min-w-0 flex-1 rounded-full bg-sunk px-4 t-body outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-violet/25" />
        <SubmitButton id="post-note" className="rounded-full bg-brand px-4 py-2 text-[12.5px] font-medium text-white hover:bg-brand-strong">Post</SubmitButton>
      </form>
      <div className="rounded-[22px] border border-card-line bg-surface px-6 py-2 shadow-card">
        {items.length === 0 ? (
          <div className="py-6">
            <EmptyState icon="bell" title="No team news yet">
              Signed agreements, booked interviews, placements, and team notes will appear here as they happen.
            </EmptyState>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-rule">
            {items.map((n) => (
              <div key={n.id} className="flex items-center gap-4 py-4 max-md:flex-wrap">
                <span className="w-[78px] shrink-0 text-[12px] text-ink-3 tabular-nums">{bubbleWhen(n.at, now)}</span>
                <span className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium " + TONE[n.tone]}>
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  {n.kind}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="t-body-m truncate text-ink">{n.text}</p>
                  <p className="t-small mt-0.5 truncate text-ink-3">
                    {n.by}
                    {n.about ? ` · ${n.about}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {n.href && (
                    <Link href={n.href} className="text-[12.5px] font-medium text-brand hover:underline">
                      Open ›
                    </Link>
                  )}
                  {(n.authorId === memberId || mayModerate) && n.authorId && (
                    <form action={deleteTeamNote}>
                      <input type="hidden" name="back" value="/mail?view=news" />
                      <input type="hidden" name="id" value={n.id} />
                      <SubmitButton id={"del-" + n.id} aria-label={"Delete note: " + n.text.slice(0, 40)} className={pillSecondary + " !py-1"}>Delete</SubmitButton>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

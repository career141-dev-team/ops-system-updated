import Link from "next/link";
import { redirect } from "next/navigation";

import { aiSwitches, desk } from "@/data/desk";
import { listWhatsAppImports } from "@/data/domains/whatsappImports";
import { WhatsAppImportPanel } from "@/app/(home)/WhatsAppImportPanel";
import Icon from "@/app/Icon";
import { SubmitButton } from "@/app/ui/SubmitButton";
import { aboutWhom } from "@/lib/aboutWhom";
import { PageTitle, EmptyState, figmaField, figmaLabel, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { aiOffReason, anyKeySet } from "@/lib/ai";
import { filterNews, followFrom, teamNewsView, whatsappView } from "@/lib/inboxChannels";
import { sampleNews } from "@/lib/inboxChannelsSample";
import { inFolder } from "@/lib/inboxView";
import { mailboxes, readerEnabled } from "@/lib/graphMail";
import { buildThreads, forwardOf, mailForBoxes, sameAddress, type Thread } from "@/lib/mailbox";
import { availableMailboxesFor, extraMailboxesOf } from "@/lib/outlookIntake";
import { mailText } from "@/lib/mailHtml";
import { bubbleWhen, firstName, shortWhen } from "@/lib/myWork";
import { can, isLeadRole } from "@/lib/roles";
import { senderMailbox } from "@/lib/senders";
import { currentMember, devSignInAllowed } from "@/lib/session";
import { pretendMailArrives, readMailNow, writeNewMessage } from "@/app/actions";
import { updateTrackedMailboxesAction } from "@/app/actions/mailboxes";
import { NewsPanel, WhatsAppPanel } from "./ChannelViews";
import AddressTags from "./AddressTags";
import MailboxSwitcher, { type MailboxOption } from "./MailboxSwitcher";
import ReadingPane from "./ReadingPane";

/**
 * The Inbox (Figma I1 151:351, I2 132:2, I3 133:384): Mail, WhatsApp and Team news as three views of one page
 * (`?view=mail|whatsapp|news`). Everything is a URL, nothing opens over the page. Mail is real; WhatsApp shows
 * what the desk holds; Team news has no store yet (see src/lib/inboxChannels.ts).
 */
export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ follow?: string; view?: string; folder?: string; box?: string; import?: string; upload?: string; msg?: string; t?: string; compose?: string; forward?: string; reply?: string }>;
}) {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const sp = await searchParams;
  const view = sp.view === "whatsapp" || sp.view === "news" ? sp.view : "mail";
  const folder = sp.folder === "needs" || sp.folder === "sent" || sp.folder === "drafts" ? sp.folder : "inbox";

  const all = await desk();
  const now = Date.now();
  // Own mailbox + shared functional mailboxes + any extra tracked mailboxes for this Ops person (14 Dec, Phase 3).
  const ownBox = senderMailbox(member.email, devSignInAllowed());
  const memberRecord = all.members.find((m) => m.id === member.id);
  const selectableBoxes = availableMailboxesFor(ownBox, memberRecord ? extraMailboxesOf(memberRecord) : [], mailboxes());
  const requestedBox = (sp.box ?? "").trim().toLowerCase();
  const activeBoxKey =
    requestedBox === "all"
      ? "all"
      : selectableBoxes.some((b) => sameAddress(b.address, requestedBox))
        ? requestedBox
        : ownBox.toLowerCase();
  const selectedAddresses = activeBoxKey === "all" ? selectableBoxes.map((b) => b.address) : [activeBoxKey];
  const activeBoxMeta = selectableBoxes.find((b) => sameAddress(b.address, activeBoxKey)) ?? null;
  const includeOwnOutbound = activeBoxKey === "all" || sameAddress(activeBoxKey, ownBox);
  const db = { ...all, ...mailForBoxes(all, selectedAddresses, member.id, includeOwnOutbound) };

  // Count inbound non-WhatsApp messages per tracked mailbox for the dropdown options.
  const allEmailInbound = all.inbound.filter((i) => i.channel !== "whatsapp" && !i.removedAt);
  const boxCount = (address: string) => allEmailInbound.filter((i) => sameAddress(i.mailbox, address)).length;
  const allTrackedCount = allEmailInbound.filter((i) => selectableBoxes.some((b) => sameAddress(b.address, i.mailbox))).length;

  const mailIn = db.inbound.filter((i) => i.channel !== "whatsapp");
  const readState = new Map(mailIn.map((i) => [i.id, i.readState]));
  const threads = buildThreads(
    mailIn,
    db.messages.filter((m) => m.channel === "email"),
  );
  const inbox = threads.filter((t) => inFolder(t, "inbox", readState));
  const needsYou = inbox.filter((t) => inFolder(t, "unread", readState) || t.waitingOnUs);
  const filed = inbox.filter((t) => !needsYou.includes(t));
  const sent = threads.filter((t) => inFolder(t, "sent", readState));
  // Draft is everything of yours that has not gone: waiting for approval, blocked or failed (2 Dec).
  const drafts = threads.filter((t) => inFolder(t, "drafts", readState) || t.hasTrouble);
  const listed = folder === "sent" ? sent : folder === "drafts" ? drafts : folder === "needs" ? needsYou : [...needsYou, ...filed];
  // WhatsApp and Team news are the desk's, not a mailbox: they keep the whole record.
  const wa = whatsappView(all);
  const waImports = view === "whatsapp" ? await listWhatsAppImports(isLeadRole(member) ? null : member.id) : [];
  const waCount = wa.replies.length + wa.ready.length;
  const real = teamNewsView(all);
  const follow = followFrom(sp.follow);
  const news = real.length === 0 && devSignInAllowed() ? sampleNews(now) : filterNews(real, follow, member.id);

  const chosen = sp.compose ? null : (threads.find((t) => t.key === sp.t) ?? listed[0] ?? null);
  const isDefaultBox = sameAddress(activeBoxKey, ownBox);
  const hrefMail = (over: Record<string, string | undefined> = {}) => {
    const p = new URLSearchParams();
    if (folder !== "inbox") p.set("folder", folder);
    if (!isDefaultBox) p.set("box", activeBoxKey);
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined || v === "") p.delete(k);
      else p.set(k, v);
    }
    return "/mail" + (p.toString() ? "?" + p.toString() : "");
  };
  const here = hrefMail({ t: chosen?.key });
  const mailboxOptions: MailboxOption[] = [
    {
      value: "all",
      label: "All tracked mailboxes",
      address: null,
      kind: "all",
      count: allTrackedCount,
      href: hrefMail({ box: "all", t: undefined }),
    },
    ...selectableBoxes.map((b) => ({
      value: b.address,
      label:
        b.kind === "own"
          ? `My email — ${b.address}`
          : b.kind === "shared"
            ? `${b.label} — ${b.address}`
            : b.address,
      address: b.address,
      kind: b.kind,
      count: boxCount(b.address),
      href: hrefMail({ box: b.kind === "own" ? undefined : b.address, t: undefined }),
    })),
  ];
  const mayWrite = can(member, "message.approve");
  const aiOn = anyKeySet() && aiSwitches(db).on;
  const companyOf = (t: Thread) =>
    (t.clientId ? db.clients.find((c) => c.id === t.clientId)?.name : null) ?? (t.about ? aboutWhom(db, t.about.type, t.about.id) : null);

  const sub =
    view === "mail" && folder === "sent"
      ? `${sent.length} sent`
      : view === "mail" && folder === "drafts"
      ? `${drafts.length} not sent yet`
      : view === "mail"
      ? `${inbox.length} ${inbox.length === 1 ? "conversation" : "conversations"} · ${needsYou.length} need you`
      : view === "whatsapp"
        ? "Export a WhatsApp chat (.txt / .zip), upload it here, and review suggested tasks before adding to your list"
        : "What happened across clients, positions, interviews and agreements today";

  const card = (t: Thread) => {
    // In Sent and Draft the card speaks of the mail that put it there, not of whatever came after.
    const mine = [...t.items].reverse().find((i) => i.direction === "out" && (folder === "sent" ? i.state === "sent" : i.state !== "sent"));
    const last = folder !== "inbox" && mine ? mine : t.items[t.items.length - 1];
    const why = folder === "drafts" && mine && mine.state !== "draft" ? (db.messages.find((m) => m.id === mine.id)?.note ?? mine.state) : null;
    const on = t.key === chosen?.key;
    const isNeeds = needsYou.includes(t);
    const attCount = last?.attachmentNames.length ?? 0;
    return (
      <Link
        key={t.key}
        href={hrefMail({ t: t.key })}
        scroll={false}
        aria-current={on ? "page" : undefined}
        className={
          "flex flex-col gap-1.5 rounded-[16px] border px-4 py-3.5 transition-colors " +
          (on ? "border-info/35 bg-info-soft/55" : "border-card-line bg-surface hover:bg-sunk/60")
        }
      >
        <span className="flex items-baseline gap-2">
          <span className="t-body-m truncate text-ink">{t.withName.replace(/@.*/, "") || t.with[0]}</span>
          <span className="t-small min-w-0 flex-1 truncate text-ink-3">{companyOf(t)}</span>
          <span className="t-small shrink-0 text-ink-3">{shortWhen(t.lastAt, now)}</span>
        </span>
        <span className="t-body-m truncate text-ink">{t.subject || "(no subject)"}</span>
        <span className="t-small line-clamp-2 text-ink-2">{mailText(last?.body ?? "").split("\n").find((l) => l.trim())?.trim()}</span>
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {companyOf(t) && <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[11px] font-medium text-ink-2">{companyOf(t)}</span>}
          {attCount > 0 && <span className="rounded-full bg-info-soft px-2.5 py-0.5 text-[11px] font-medium text-info">{attCount} {attCount === 1 ? "file" : "files"} attached</span>}
          {isNeeds && <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-medium text-danger">Needs reply</span>}
          {why && <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-medium text-warn">Not sent: {why}</span>}
        </div>
      </Link>
    );
  };
  const section = (tone: string, text: string, n: number) => (
    <div className="flex items-center gap-2.5 px-2 pb-1 pt-3.5">
      <span className={"size-2 rounded-[4px] " + (tone === "warn" ? "bg-warn" : "bg-brand")} />
      <span className={"t-body-m " + (tone === "warn" ? "text-warn" : "text-brand")}>{text}</span>
      <span className="t-small text-ink-3">{n}</span>
    </div>
  );

  return (
    <div className="flex flex-col gap-[24px]">
      <PageTitle
        title={view === "mail" ? "Inbox" : view === "news" ? "Team news" : "WhatsApp Task Extraction"}
        sub={sub}
        active={view}
        tabs={[
          { key: "mail", label: "Mail", href: "/mail", count: inbox.length },
          { key: "whatsapp", label: "WhatsApp (Upload-only)", href: "/mail?view=whatsapp", count: waCount },
          { key: "news", label: "Team news", href: "/mail?view=news", count: news.length },
        ]}
        right={view === "mail" ? (
          <div className="flex flex-wrap items-center gap-3">
            <MailboxSwitcher options={mailboxOptions} activeValue={activeBoxKey} />
            {mayWrite && <Link href={hrefMail({ compose: "1" })} className={pillPrimary}><Icon name="plus" size={16} />Compose</Link>}
          </div>
        ) : view === "whatsapp" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-card-line bg-sunk px-3.5 py-1.5 text-[12px] font-medium text-ink-2">Upload-only · No live WhatsApp sync</span>
            <Link href="/mail?view=whatsapp&upload=client#wa-upload" scroll={false} className={pillPrimary}>Upload .txt / .zip export</Link>
          </div>
        ) : (
          <span className="rounded-full border border-violet/25 bg-violet-soft px-3.5 py-1.5 text-[12px] font-medium text-violet">All desk updates</span>
        )}
      />
      {sp.msg && <p className="rounded-[16px] bg-sunk px-4 py-3 t-body">{sp.msg}</p>}

      {view === "whatsapp" && (
        <div className="flex flex-col gap-6">
          <WhatsAppImportPanel
            imports={waImports}
            selectedId={sp.import ?? null}
            uploadKind={sp.upload === "internal" || sp.upload === "client" ? sp.upload : null}
            clients={all.clients}
            positions={all.positions}
            clientSets={all.clientSets}
            aiKeyReady={anyKeySet()}
            baseHref="/mail?view=whatsapp"
          />
          {(wa.replies.length > 0 || wa.ready.length > 0) && <WhatsAppPanel view={wa} now={now} />}
        </div>
      )}
      {view === "news" && <NewsPanel items={news} now={now} name={firstName(member.name)} memberId={member.id} follow={follow} mayModerate={can(member, "task.reassign")} />}
      {view === "mail" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <nav aria-label="Mail folders" className="flex flex-wrap gap-2">
                {([
                  ["inbox", "Inbox", inbox.length, "bg-info text-white", "bg-sunk text-ink-2"],
                  ["needs", "Needs you", needsYou.length, "bg-danger text-white", "bg-danger-soft text-danger"],
                  ["sent", "Sent", sent.length, "bg-info text-white", "bg-sunk text-ink-2"],
                  ["drafts", "Drafts", drafts.length, "bg-info text-white", "bg-sunk text-ink-2"],
                ] as const).map(([key, label, count, onCls, offCls]) => (
                  <Link
                    key={key}
                    href={hrefMail({ folder: key === "inbox" ? undefined : key, t: undefined })}
                    aria-current={folder === key ? "page" : undefined}
                    className={"rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors " + (folder === key ? onCls : offCls + " hover:brightness-95")}
                  >
                    {label} ({count})
                  </Link>
                ))}
              </nav>
              {activeBoxMeta?.kind === "tracked" && (
                <form action={updateTrackedMailboxesAction} className="inline">
                  <input type="hidden" name="mode" value="remove" />
                  <input type="hidden" name="address" value={activeBoxMeta.address} />
                  <input type="hidden" name="back" value={here} />
                  <button
                    type="submit"
                    className="rounded-full bg-sunk px-3 py-1.5 t-small text-ink-3 hover:text-ink"
                  >
                    Remove
                  </button>
                </form>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {memberRecord && can(memberRecord, "settings.manage") && (
                <form action={updateTrackedMailboxesAction} className="flex items-center gap-1.5">
                  <input type="hidden" name="mode" value="add" />
                  <input type="hidden" name="back" value={here} />
                  <input
                    name="address"
                    type="email"
                    placeholder="Track another email…"
                    aria-label="Track another mailbox email address"
                    className="w-48 rounded-full bg-sunk px-3.5 py-1.5 t-small text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-brand/25"
                  />
                  <button type="submit" className="rounded-full bg-sunk px-3.5 py-1.5 t-small font-medium text-ink hover:bg-rule">
                    + Track
                  </button>
                </form>
              )}
              <form action={readMailNow}>
                <button className="cursor-pointer rounded-full border border-card-line bg-surface px-4 py-1.5 text-[12.5px] font-medium text-ink shadow-xs transition-colors hover:bg-sunk">
                  Sync Outlook now
                </button>
              </form>
            </div>
          </div>
        <div className="flex items-start gap-[20px] max-pg-lg:flex-col">
          <div className="flex w-[440px] max-w-[44%] shrink-0 flex-col gap-2.5 rounded-[22px] border border-card-line bg-surface p-3.5 shadow-card max-pg-lg:w-full max-pg-lg:max-w-none">
            <div className="flex flex-wrap items-center gap-2 px-1 t-small text-ink-3">
              <span title={selectedAddresses.join(", ")}>{readerEnabled() ? "Synced every 5m" : "Mail reading is off"}</span>
              <span className="flex-1" />
              {devSignInAllowed() && (
                <form action={pretendMailArrives}>
                  <input type="hidden" name="kind" value="reply" />
                  <button className="hover:text-ink">Pretend a client replies</button>
                </form>
              )}
            </div>
            {folder === "inbox" ? (
              <>
                {inbox.length === 0 && <EmptyState icon="mail" title="Nothing in the inbox">A conversation shows here when somebody writes to us.</EmptyState>}
                {needsYou.map(card)}
                {filed.map(card)}
              </>
            ) : (
              <>
                {listed.length === 0 && (
                  <EmptyState icon="mail" title={folder === "sent" ? "Nothing sent yet" : "No drafts"}>
                    {folder === "sent" ? "Mail you send from here shows in this list." : "Mail you write and have not sent shows here."}
                  </EmptyState>
                )}
                {listed.map(card)}
              </>
            )}
          </div>
          {sp.compose && mayWrite ? (
            <Compose
              key={sp.forward ?? "new"}
              db={all}
              from={ownBox}
              forward={threads.find((t) => t.key === sp.forward) ?? null}
              back={hrefMail({ compose: "1", forward: sp.forward })}
              cancel={hrefMail({ t: sp.t, compose: undefined, forward: undefined })}
            />
          ) : chosen ? (
            <ReadingPane key={chosen.key} db={db} thread={chosen} company={companyOf(chosen)} now={now} here={here} mayWrite={mayWrite} aiOn={aiOn} aiOff={aiOffReason(anyKeySet(), aiSwitches(db).on)} full={folder !== "inbox"} mayDelete={can(member, "task.do")} inDrafts={folder === "drafts"} choose={folder === "sent" ? {
              replying: sp.reply === "1",
              replyHref: hrefMail({ t: chosen.key, reply: "1" }),
              forwardHref: hrefMail({ t: chosen.key, compose: "1", forward: chosen.key }),
              cancelHref: hrefMail({ t: chosen.key }),
            } : undefined} />
          ) : (
            <section className="flex min-w-0 flex-1 rounded-[24px] bg-surface px-9 py-8">
              <p className="t-body text-ink-3">A conversation opens here when somebody writes to us.</p>
            </section>
          )}
        </div>
        </div>
      )}
    </div>
  );
}

/** A plain email from your own address: a draft, like the rest. */
function Compose({ db, from, back, cancel, forward }: { db: Awaited<ReturnType<typeof desk>>; from: string; back: string; cancel: string; forward: Thread | null }) {
  const quoted = forward ? forwardOf(forward, (at) => bubbleWhen(at, Date.now())) : null;
  const writeTo = [
    ...db.clients.filter((c) => c.stage !== "closed").map((c) => ({ value: "client|" + c.id, label: "Client · " + c.name })),
    ...db.positions.map((p) => ({ value: "position|" + p.id, label: "Position · " + p.title })),
  ].slice(0, 200);
  return (
    <form action={writeNewMessage} className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-[24px] bg-surface px-9 py-8">
      <input type="hidden" name="back" value={back} />
      <div>
        <h2 className="t-h2">{forward ? "Forward" : "New message"}</h2>
        <p className="t-small text-ink-3">From {from}. Send goes now; a draft waits until you approve it.</p>
      </div>
      <AddressTags name="to" label="To" placeholder="hr@example.test, then Enter" />
      <AddressTags name="cc" label="CC" placeholder="Add a copy, then Enter" />
      <label className={figmaLabel}>
        About, so it is findable later
        <select name="about" defaultValue="" className={figmaField}>
          <option value="">Nothing in particular</option>
          {writeTo.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        </select>
      </label>
      <label className={figmaLabel}>Subject<input name="subject" defaultValue={quoted?.subject} className={figmaField} /></label>
      <label className={figmaLabel}>Message<textarea name="body" rows={quoted ? 14 : 8} defaultValue={quoted?.body} className={figmaField} /></label>
      <div className="flex items-center gap-3">
        <SubmitButton id="mail-new-send" name="sendNow" value="1" className={pillPrimary}>Send</SubmitButton>
        <SubmitButton id="mail-new-draft" name="openDraft" value="1" className={pillSecondary}>Save as draft</SubmitButton>
        <Link href={cancel} className="px-3 t-body-m text-ink-2 hover:text-ink">Cancel</Link>
      </div>
    </form>
  );
}

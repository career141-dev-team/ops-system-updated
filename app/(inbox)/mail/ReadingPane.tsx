import Link from "next/link";

import AuraMark from "@/app/AuraMark";
import Dictate from "@/app/Dictate";
import Icon from "@/app/Icon";
import { filedTo } from "@/lib/aboutWhom";
import { isHtmlMail, mailDocument, mailText } from "@/lib/mailHtml";
import MailFrame from "./MailFrame";
import EnquirySuggestion from "./EnquirySuggestion";
import { looksLikeEnquiry } from "@/lib/enquiryFromMail";
import { ourDomains } from "@/lib/graphMail";
import { viewHref } from "@/lib/files";
import { mailAttachmentHref } from "@/lib/mailAttachment";
import { approveAndSend, fileThisMail, finishTask, markMailDone, readInbound, replyInThread } from "@/app/actions";
import { DeleteDraftBox, DeleteDraftButton } from "@/app/ui/DeleteDraft";
import { pillPrimary, pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";
import type { OpsDatabase } from "@/data/types";
import { canRetryDailyCap } from "@/lib/messages";
import { replySubject, replyTo, threadInWords, canDeleteDraft, type Thread } from "@/lib/mailbox";
import { bubbleWhen, firstName, initialsOf } from "@/lib/myWork";
import MailMenu, { RemoveButton } from "./MailMenu";

const micro = "t-micro text-ink-3";
const chip = "inline-flex items-center gap-2 rounded-[14px] bg-sunk px-3.5 py-2 t-small text-ink";

/**
 * The reading pane of Inbox I1 (151:351), used by the Inbox and by the whole-conversation page.
 * `full` shows every message in the conversation; otherwise the latest and a short history.
 */
export default function ReadingPane({
  db,
  thread,
  company,
  now,
  here,
  mayWrite,
  aiOn,
  aiOff,
  full = false,
  standalone = false,
  mayDelete = false,
  inDrafts = false,
  choose,
}: {
  db: OpsDatabase;
  thread: Thread;
  company: string | null;
  now: number;
  here: string;
  mayWrite: boolean;
  aiOn: boolean;
  aiOff: string | null;
  full?: boolean;
  /** On the conversation's own page, so "Full View" has nowhere to go. */
  standalone?: boolean;
  mayDelete?: boolean;
  /** The Draft list deletes drafts ("Delete Draft"), not whole conversations. */
  inDrafts?: boolean;
  /** The Sent list: Reply and Forward buttons first, and the reply box only once Reply is chosen (16 Dec). */
  choose?: { replying: boolean; replyHref: string; forwardHref: string; cancelHref: string };
}) {
  const who = thread.withName.replace(/@.*/, "") || thread.with[0] || "them";
  const lastIn = [...thread.items].reverse().find((i) => i.direction === "in");
  const lastMail = lastIn ? db.inbound.find((m) => m.id === lastIn.id) : undefined;
  const latest = thread.items[thread.items.length - 1];
  const shown = full ? thread.items : [latest];
  const earlier = full ? [] : thread.items.slice(0, -1).slice(-6);
  const filed = thread.about ? filedTo(db, thread.about) : null;
  const subjects = [
    ...new Map(
      db.messages.filter((m) => m.subjectType && m.subjectId).map((m) => [m.subjectType + "|" + m.subjectId, { value: m.subjectType + "|" + m.subjectId, label: m.subject }]),
    ).values(),
  ];
  const reading = lastMail
    ? db.tasks.find(
        (t) =>
          t.state === "open" &&
          t.title.startsWith("Confirm what the client said") &&
          ((t.subjectType === "inbound" && t.subjectId === lastMail.id) || (!!lastMail.subjectType && t.subjectType === lastMail.subjectType && t.subjectId === lastMail.subjectId)),
      )
    : undefined;
  const readAs = reading?.body.split("\n")[0]?.trim();
  // The newest unsent mail of yours here: what "Delete Draft" beside Send throws away.
  const doomed = [...thread.items].reverse().find((i) => i.direction === "out" && db.messages.some((m) => m.id === i.id && canDeleteDraft(m)));
  const line = <div className="h-px w-full bg-rule" />;
  // Our own sent mail carries its files in the file store; an email that arrived names them only.
  const filesOf = (messageId: string) =>
    (db.messages.find((m) => m.id === messageId)?.attachmentFileIds ?? []).flatMap((fid) => db.files.filter((f) => f.id === fid));

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-6 rounded-[24px] border border-card-line bg-surface px-8 py-7 shadow-card">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-info-soft text-info">
            <Icon name="mail" size={18} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="text-[18px] font-medium leading-6 text-ink">{thread.subject || "(no subject)"}</h2>
            <p className="t-small mt-0.5 truncate text-ink-3">
              {[who, company, thread.with[0] !== who ? thread.with[0] : null, bubbleWhen(latest.at, now)].filter(Boolean).join(" · ")}
            </p>
          </div>
          {mayWrite && (
            <div className="flex shrink-0 items-center gap-2">
              <a href="#reply" className="rounded-full bg-brand px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-brand-strong">Reply</a>
              <Link href={here + (here.includes("?") ? "&" : "?") + "compose=1&forward=" + encodeURIComponent(thread.key)} className="rounded-full border border-card-line bg-surface px-4 py-1.5 text-[12.5px] font-medium text-ink hover:bg-sunk">Forward</Link>
            </div>
          )}
          {lastMail?.readState === "filed" && (
            <form action={markMailDone}>
              <input type="hidden" name="inboundId" value={lastMail.id} />
              <input type="hidden" name="back" value={here} />
              <button className={pillSecondary}>Mark answered</button>
            </form>
          )}
          <MailMenu key={thread.key} threadKey={thread.key} subject={thread.subject} fullView={!standalone} mayWrite={mayWrite} mayDelete={mayDelete} />
        </div>
        {lastMail?.setMailMeta && lastMail.setMailMeta.status !== "filed" && (
          <p className="rounded-[14px] bg-sunk px-3.5 py-2 t-small text-ink">Not yet a set: {lastMail.setMailMeta.reason}</p>
        )}
        {mayWrite && lastMail && looksLikeEnquiry(lastMail, ourDomains()) && <EnquirySuggestion db={db} mail={lastMail} here={here} />}
        {shown.map((item) => {
          const outgoing = item.direction === "out" ? db.messages.find((message) => message.id === item.id) ?? null : null;
          const capped = outgoing ? canRetryDailyCap(outgoing) : false;
          return (
          <div key={item.direction + item.id} className="flex flex-col gap-1.5">
            {full && (
              <p className="t-small text-ink-3">
                {item.direction === "in" ? item.whoName || item.who : "We wrote"} · {bubbleWhen(item.at, now)}
                {item.direction === "out" && item.state && item.state !== "sent" ? " · " + item.state : ""}
              </p>
            )}
            {item.cc?.length ? <p className="t-small break-words text-ink-3">CC {item.cc.join(", ")}</p> : null}
            {isHtmlMail(item.body) ? (
              <MailFrame doc={mailDocument(item.body)} title={thread.subject || "The email"} />
            ) : (
              <p className="t-body whitespace-pre-wrap break-words text-ink-2">{item.body.trim()}</p>
            )}
            {/* Each file opens or downloads (21 Dec, Asma): an email's from the mailbox on the click, ours from the file store. */}
            {(item.attachmentNames.length > 0 || filesOf(item.id).length > 0) && (
              <div className="mt-2 rounded-[16px] border border-info/20 bg-info-soft/35 p-4">
                <p className="mb-3 flex items-center gap-2 text-[12.5px] font-medium text-info">
                  <Icon name="file" size={14} />
                  Attachments ({item.attachmentNames.length + filesOf(item.id).length} {item.attachmentNames.length + filesOf(item.id).length === 1 ? "file" : "files"})
                </p>
                <div className="flex flex-wrap gap-3">
                  {item.attachmentNames.map((name) => (
                    <span key={name} className="inline-flex min-w-[260px] flex-1 items-center gap-2.5 rounded-[12px] border border-card-line bg-surface px-3.5 py-2.5 text-[12.5px]">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-danger-soft text-danger">
                        <Icon name="file" size={14} />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{name}</span>
                      <a href={mailAttachmentHref(item.id, name)} target="_blank" rel="noreferrer" className="rounded-full bg-sunk px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-rule">View</a>
                      <a href={mailAttachmentHref(item.id, name)} download={name} className="rounded-full bg-info-soft px-2.5 py-1 text-[11.5px] font-medium text-info hover:brightness-95">Download</a>
                    </span>
                  ))}
                  {filesOf(item.id).map((f) => (
                    <span key={f.id} className="inline-flex min-w-[260px] flex-1 items-center gap-2.5 rounded-[12px] border border-card-line bg-surface px-3.5 py-2.5 text-[12.5px]">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-bg-brand text-brand">
                        <Icon name="file" size={14} />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{f.name}</span>
                      <a href={viewHref(f)} target="_blank" rel="noreferrer" className="rounded-full bg-sunk px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-rule">View</a>
                      <a href={viewHref(f)} download={f.name} className="rounded-full bg-info-soft px-2.5 py-1 text-[11.5px] font-medium text-info hover:brightness-95">Download</a>
                    </span>
                  ))}
                </div>
              </div>
            )}
            {outgoing?.state === "draft" && (
              <div className="flex flex-wrap items-center gap-3">
                <form action={approveAndSend}>
                  <input type="hidden" name="messageId" value={outgoing.id} />
                  <input type="hidden" name="back" value={here} />
                  <button className={pillPrimary}>Send this draft</button>
                </form>
                <Link href={"/messages/" + item.id} className="t-small text-brand hover:underline">Edit draft</Link>
              </div>
            )}
            {capped && outgoing && (
              <div className="flex flex-wrap items-center gap-3">
                <p className="t-small text-warn">{outgoing.note}</p>
                <form action={approveAndSend}>
                  <input type="hidden" name="messageId" value={outgoing.id} />
                  <input type="hidden" name="back" value={here} />
                  <button className={pillPrimary}>Try sending this draft again</button>
                </form>
                <Link href={"/messages/" + item.id} className="t-small text-brand hover:underline">View draft</Link>
              </div>
            )}
            {item.direction === "out" && item.state !== "sent" && outgoing?.state !== "draft" && !capped && (
              <Link href={"/messages/" + item.id} className="t-small text-brand hover:underline">Open message</Link>
            )}
          </div>
          );
        })}
      </div>

      {earlier.length > 0 && (
        <>
          {line}
          <div className="flex flex-col gap-2">
            <p className={micro}>Earlier in this conversation</p>
            {earlier.map((item) => (
              <p key={item.direction + item.id} className="t-small text-ink-2">
                <span className="text-ink-3">{item.direction === "out" ? "We wrote" : item.whoName || item.who} · {bubbleWhen(item.at, now)}: </span>
                <span className="line-clamp-2">{mailText(item.body).trim()}</span>
              </p>
            ))}
          </div>
        </>
      )}

      {line}
      <div className="flex flex-col gap-3.5">
        <p className={micro}>This is about</p>
        {filed ? (
          <Link href={filed.href} className="t-h3 hover:underline">{filed.said}</Link>
        ) : lastMail ? (
          <form action={fileThisMail} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="inboundId" value={lastMail.id} />
            <input type="hidden" name="back" value={here} />
            <span className="t-body text-ink-2">Not filed yet.</span>
            <select name="subject" defaultValue="" aria-label="What does it belong to?" className="min-w-0 flex-1 rounded-[10px] border border-rule bg-surface px-3 py-2 t-body">
              <option value="">What does it belong to?</option>
              {subjects.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <button className={pillPrimary}>File it</button>
          </form>
        ) : null}
        {lastMail && (
          <div className="flex flex-wrap items-center gap-2">
            <AuraMark size={16} />
            {readAs ? (
              <>
                <p className="t-small min-w-0 flex-1 text-violet">AURA read this as: {readAs}</p>
                <Link href={reading?.link ?? "/tasks/" + reading?.id} className={pillPrimary + " !py-1.5"}>Record it</Link>
                <form action={finishTask}>
                  <input type="hidden" name="taskId" value={reading?.id} />
                  <input type="hidden" name="outcome" value="AURA read it wrong; read by a person instead." />
                  <input type="hidden" name="back" value={here} />
                  <button className={pillSecondary + " !py-1.5"}>Not quite</button>
                </form>
              </>
            ) : aiOn ? (
              <>
                <p className="t-small min-w-0 flex-1 text-violet">AURA can read what {firstName(who)} said and propose what to record.</p>
                <form action={readInbound}>
                  <input type="hidden" name="inboundId" value={lastMail.id} />
                  <input type="hidden" name="back" value={here} />
                  <button className={pillPrimary + " !py-1.5"}>Read it</button>
                </form>
              </>
            ) : (
              <p className="t-small min-w-0 flex-1 text-ink-3">AURA cannot read this: {aiOff ?? "it is switched off."}</p>
            )}
          </div>
        )}
      </div>

      {mayWrite && choose && !choose.replying && (
        <>
          {line}
          <div className="flex flex-wrap items-center gap-3">
            <Link href={choose.replyHref} scroll={false} className={pillPrimary}>Reply</Link>
            <Link href={choose.forwardHref} scroll={false} className={pillSecondary}>Forward</Link>
            {doomed && <DeleteDraftButton messageId={doomed.id} />}
            {mayDelete && <RemoveButton threadKey={thread.key} />}
          </div>
          {doomed && <DeleteDraftBox messageId={doomed.id} subject={doomed.subject} />}
        </>
      )}
      {mayWrite && (!choose || choose.replying) && (
        <>
          {line}
          <form id="reply" action={replyInThread} className="flex flex-col gap-3">
            <input type="hidden" name="threadKey" value={thread.key} />
            <input type="hidden" name="to" value={replyTo(thread).join(", ")} />
            <input type="hidden" name="subject" value={replySubject(thread.subject)} />
            <input type="hidden" name="back" value={here} />
            <p className={micro}>Reply</p>
            <textarea id="mail-reply" name="body" required autoFocus={choose?.replying} rows={4} aria-label={"Reply to " + who} placeholder={"Reply to " + firstName(who)} className="w-full resize-y rounded-[12px] border border-rule bg-surface px-3.5 py-3 t-body text-ink outline-none placeholder:text-ink-3 focus:border-brand" />
            <div className="flex flex-wrap items-center gap-3">
              <SubmitButton id="mail-reply-send" name="sendNow" value="1" className={pillPrimary}>Send reply</SubmitButton>
              <SubmitButton id="mail-reply-draft" className={pillSecondary}>Save as draft</SubmitButton>
              {doomed && <DeleteDraftButton messageId={doomed.id} />}
              {choose ? <Link href={choose.cancelHref} scroll={false} className="px-3 t-body-m text-ink-2 hover:text-ink">Cancel</Link> : mayDelete && !inDrafts && <RemoveButton threadKey={thread.key} />}
              <Dictate into="mail-reply" label="Speak the reply" round />
              <span className="t-small text-ink-3">Goes from your own address.</span>
            </div>
          </form>
          {doomed && <DeleteDraftBox messageId={doomed.id} subject={doomed.subject} />}
        </>
      )}

      {line}
      <div className="flex flex-col gap-2">
        <p className={micro}>What happens next</p>
        <p className="t-body text-ink-2">{threadInWords(thread, now)}</p>
      </div>
    </section>
  );
}

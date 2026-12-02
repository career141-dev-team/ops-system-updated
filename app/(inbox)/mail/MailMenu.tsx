"use client";

import Link from "next/link";
import { useId, useRef } from "react";

import { removeThread } from "@/app/actions";
import Icon from "@/app/Icon";
import CloseOnOutside from "@/app/ui/CloseOnOutside";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

const item = "t-small flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-sunk";

/**
 * The three dots on an open conversation (2 Dec): Full View, Reply, Forward, Delete. A `<details>`, as the
 * client card's menu is. An entry that cannot work for this person or on this page is left out.
 */
export default function MailMenu({ threadKey, subject, fullView, mayWrite, mayDelete }: { threadKey: string; subject: string; fullView: boolean; mayWrite: boolean; mayDelete: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const box = useRef<HTMLDialogElement>(null);
  const title = useId();
  const shut = () => menu.current && (menu.current.open = false);

  if (!fullView && !mayWrite && !mayDelete) return null;
  return (
    <>
      <details ref={menu} className="relative">
        <summary aria-label="More about this conversation" className={pillSecondary + " cursor-pointer list-none !px-3 [&::-webkit-details-marker]:hidden"}>
          <Icon name="more" size={16} />
        </summary>
        <CloseOnOutside />
        <div className="absolute right-0 top-12 z-20 flex w-44 flex-col gap-0.5 rounded-[18px] bg-surface p-2 shadow-float">
          {fullView && (
            <Link href={"/mail/" + encodeURIComponent(threadKey)} onClick={shut} className={item}>
              <Icon name="eye" size={16} />
              Full View
            </Link>
          )}
          {mayWrite && (
            <>
              <button
                type="button"
                onClick={() => {
                  shut();
                  const reply = document.getElementById("mail-reply");
                  reply?.scrollIntoView({ block: "center" });
                  reply?.focus({ preventScroll: true });
                }}
                className={item}
              >
                <Icon name="reply" size={16} />
                Reply
              </button>
              <Link href={"/mail?compose=1&forward=" + encodeURIComponent(threadKey)} onClick={shut} className={item}>
                <Icon name="forward" size={16} />
                Forward
              </Link>
            </>
          )}
          {mayDelete && (
            <button
              type="button"
              onClick={() => {
                shut();
                box.current?.showModal();
              }}
              className={item + " text-danger hover:!bg-danger-soft"}
            >
              <Icon name="trash" size={16} />
              Delete
            </button>
          )}
        </div>
      </details>
      <dialog ref={box} aria-labelledby={title} className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
        <h2 id={title} className="t-h2 text-danger">Delete this conversation?</h2>
        <p className="t-body pt-2 text-danger">
          &ldquo;{subject || "(no subject)"}&rdquo; will be removed from your Inbox, Sent and Draft. It stays in Outlook and in the records.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          <button type="button" autoFocus onClick={() => box.current?.close()} className={pillSecondary}>
            Cancel
          </button>
          <form action={removeThread}>
            <input type="hidden" name="threadKey" value={threadKey} />
            <SubmitButton id="mail-remove" className="rounded-full bg-danger px-5 py-2.5 text-[14px] font-medium text-ink-inverse">
              Delete
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}

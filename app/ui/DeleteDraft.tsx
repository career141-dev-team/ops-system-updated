"use client";

import { useId, useRef } from "react";

import { deleteDraft } from "@/app/actions";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

/**
 * "Delete draft", and the small box that asks first (2 Dec). A native <dialog>: focus is held in it, Escape
 * closes it, and Cancel is where the cursor starts, so a stray Enter keeps the draft.
 */
export default function DeleteDraft({ messageId, subject }: { messageId: string; subject: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const title = useId();

  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} className="t-small self-start text-danger hover:underline">
        Delete draft
      </button>
      <dialog ref={box} aria-labelledby={title} className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
        <h2 id={title} className="t-h2 text-danger">Delete this draft?</h2>
        <p className="t-body pt-2 text-danger">
          &ldquo;{subject || "(no subject)"}&rdquo; will be deleted for good. This cannot be undone.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          <button type="button" autoFocus onClick={() => box.current?.close()} className={pillSecondary}>
            Cancel
          </button>
          <form action={deleteDraft}>
            <input type="hidden" name="messageId" value={messageId} />
            <SubmitButton id={"delete-" + messageId} className="rounded-full bg-danger px-5 py-2.5 text-[14px] font-medium text-ink-inverse">
              Delete
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}

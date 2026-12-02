"use client";

import { deleteDraft } from "@/app/actions";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

/**
 * "Delete Draft", and the small box that asks first (2 Dec). Two pieces because the button sits in a row of
 * another form, and the box holds a form of its own, which cannot be nested inside it.
 */
export function DeleteDraftButton({ messageId }: { messageId: string }) {
  return (
    <button type="button" onClick={() => (document.getElementById("delete-box-" + messageId) as HTMLDialogElement | null)?.showModal()} className={pillSecondary + " !text-danger"}>
      Delete Draft
    </button>
  );
}

/** A native <dialog>: focus is held in it, Escape closes it, and Cancel is first, so a stray Enter keeps the draft. */
export function DeleteDraftBox({ messageId, subject }: { messageId: string; subject: string }) {
  const id = "delete-box-" + messageId;
  return (
    <dialog id={id} aria-labelledby={id + "-title"} className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
      <h2 id={id + "-title"} className="t-h2 text-danger">Delete this draft?</h2>
      <p className="t-body pt-2 text-danger">
        &ldquo;{subject || "(no subject)"}&rdquo; will be deleted for good. This cannot be undone.
      </p>
      <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
        <button type="button" autoFocus onClick={(e) => e.currentTarget.closest("dialog")?.close()} className={pillSecondary}>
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
  );
}

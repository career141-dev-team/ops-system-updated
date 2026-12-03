"use client";

import { useRef } from "react";

import { deleteCallLog } from "@/app/actions";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

/** "Delete" under a logged call, and the small box that asks first (3 Dec). */
export default function DeleteCall({ callId, who, when, back }: { callId: string; who: string; when: string; back: string }) {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} className="t-small cursor-pointer text-danger hover:underline">
        Delete
      </button>
      {/* A native <dialog>: Escape closes it, and Cancel is first, so a stray Enter keeps the call. */}
      <dialog ref={box} aria-label="Delete this call log?" className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
        <h2 className="t-h2 text-danger">Delete this call log?</h2>
        <p className="t-body pt-2 text-danger">
          The call with {who} on {when} will be deleted. This cannot be undone.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          <button type="button" autoFocus onClick={() => box.current?.close()} className={pillSecondary}>
            Cancel
          </button>
          <form action={deleteCallLog}>
            <input type="hidden" name="callId" value={callId} />
            <input type="hidden" name="back" value={back} />
            <SubmitButton id={"delete-call-" + callId} className="rounded-full bg-danger px-5 py-2.5 text-[14px] font-medium text-ink-inverse">
              Delete
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}

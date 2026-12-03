"use client";

import { useRef } from "react";

import { removeManualCandidate } from "@/app/actions";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

/** "Remove" beside a candidate added by hand, and the small box that asks first (3 Dec). */
export default function RemoveCandidate({ positionId, candidateId, name }: { positionId: string; candidateId: string; name: string }) {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} className="t-small cursor-pointer text-ink-3 hover:text-danger">
        Remove
      </button>
      {/* A native <dialog>: Escape closes it, and Cancel is first, so a stray Enter keeps the candidate. */}
      <dialog ref={box} aria-label="Remove this candidate?" className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
        <h2 className="t-h2 text-danger">Remove this candidate?</h2>
        <p className="t-body pt-2 text-danger">{name}, added by hand, will be removed from this position.</p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          <button type="button" autoFocus onClick={() => box.current?.close()} className={pillSecondary}>
            Cancel
          </button>
          <form action={removeManualCandidate}>
            <input type="hidden" name="positionId" value={positionId} />
            <input type="hidden" name="candidateId" value={candidateId} />
            <SubmitButton id={"remove-candidate-" + candidateId} className="rounded-full bg-danger px-5 py-2.5 text-[14px] font-medium text-ink-inverse">
              Remove
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}

"use client";

import { useRef } from "react";

import { removeContact } from "@/app/actions";
import { pillSecondary } from "@/app/ui/figma";
import { SubmitButton } from "@/app/ui/SubmitButton";

/** "Remove" beside a contact, and the small box that asks first (3 Dec): one click used to remove them. */
export default function RemoveContact({ scope, id, email, name, back }: { scope: "client" | "position"; id: string; email: string; name: string; back?: string }) {
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} className="text-[13px] text-ink-faint hover:text-danger">
        Remove
      </button>
      {/* A native <dialog>: Escape closes it, and Cancel is first, so a stray Enter keeps the contact. */}
      <dialog ref={box} aria-label="Remove this contact?" className="m-auto w-[min(420px,calc(100vw-48px))] rounded-[24px] bg-surface p-6 text-ink shadow-float backdrop:bg-veil backdrop:backdrop-blur-[4px]">
        <h2 className="t-h2 text-danger">Remove this contact?</h2>
        <p className="t-body pt-2 text-danger">
          {name} ({email}) will be removed from this {scope}&rsquo;s contacts.
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3 pt-5">
          <button type="button" autoFocus onClick={() => box.current?.close()} className={pillSecondary}>
            Cancel
          </button>
          <form action={removeContact}>
            {back && <input type="hidden" name="back" value={back} />}
            <input type="hidden" name="scope" value={scope} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="email" value={email} />
            <SubmitButton id={"remove-contact-" + email} className="rounded-full bg-danger px-5 py-2.5 text-[14px] font-medium text-ink-inverse">
              Remove
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}

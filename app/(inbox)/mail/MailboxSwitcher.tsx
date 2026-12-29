"use client";

import Link from "next/link";
import { useState } from "react";

import Icon from "@/app/Icon";

export interface MailboxOption {
  value: string;
  label: string;
  address: string | null;
  kind: "all" | "own" | "shared" | "tracked";
  count: number;
  href: string;
}

export default function MailboxSwitcher({
  options,
  activeValue,
}: {
  options: MailboxOption[];
  activeValue: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === activeValue) ?? options[0];

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Select mailbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-card-line bg-surface px-4 py-2 text-[12.5px] font-medium text-ink shadow-xs transition-colors hover:bg-sunk"
      >
        <span className="max-w-[260px] truncate">{current?.label ?? "Select mailbox"}</span>
        <Icon name="chevron-right" size={14} className={"text-ink-3 transition-transform " + (open ? "-rotate-90" : "rotate-90")} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-40 mt-2 w-[360px] max-w-[90vw] rounded-[22px] border border-card-line bg-surface p-5 shadow-float">
            <div className="flex items-center justify-between gap-2 pb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-brand px-3 py-1 text-[11.5px] font-medium text-brand">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
                Inbox Dropdown + Modal
              </span>
              <button
                type="button"
                aria-label="Close mailbox switcher"
                onClick={() => setOpen(false)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-rule bg-surface text-ink-2 hover:bg-sunk"
              >
                <Icon name="x" size={13} />
              </button>
            </div>
            <p className="text-[16px] font-medium text-ink">Mailbox Switcher Dropdown</p>
            <p className="t-small mt-0.5 text-ink-3">Switch between own mailbox, shared desks, or All tracked</p>
            <div className="mt-3.5 flex flex-col gap-2">
              {options.map((opt) => {
                const active = opt.value === activeValue;
                return (
                  <Link
                    key={opt.value}
                    href={opt.href}
                    onClick={() => setOpen(false)}
                    className={
                      "flex items-center justify-between gap-3 rounded-[14px] border px-3.5 py-2.5 text-[13px] transition-colors " +
                      (active
                        ? "border-info/35 bg-info-soft/60 font-medium text-info"
                        : "border-card-line bg-sunk/50 text-ink hover:bg-sunk")
                    }
                  >
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                    <span className="shrink-0 rounded-full bg-surface px-2.5 py-0.5 text-[11.5px] font-medium text-ink-2 tabular-nums shadow-xs">
                      {opt.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

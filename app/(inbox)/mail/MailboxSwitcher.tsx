"use client";

import { useRouter } from "next/navigation";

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
  const router = useRouter();

  return (
    <label className="flex items-center gap-2">
      <span className="t-small text-ink-3">Mailbox</span>
      <select
        aria-label="Select mailbox"
        value={activeValue}
        onChange={(e) => {
          const picked = options.find((o) => o.value === e.target.value);
          if (picked) router.push(picked.href);
        }}
        className="min-w-[260px] max-w-full rounded-full border border-ink/15 bg-sunk px-3.5 py-1.5 t-small text-ink focus:border-brand focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label} ({opt.count})
          </option>
        ))}
      </select>
    </label>
  );
}

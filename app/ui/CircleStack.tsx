import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import { Avatar } from "@/app/ui/figma";

/** One circle of a stack: under the pointer it comes forward, a little larger, with its own name (1 Dec). */
function Circle({ name, children }: { name: string; children: ReactNode }) {
  return (
    <span className="group/circle relative rounded-full hover:z-10">
      <span className="flex rounded-full ring-2 ring-surface transition-transform duration-150 group-hover/circle:scale-125 motion-reduce:transition-none">{children}</span>
      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-full z-20 mt-2.5 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-ink px-2.5 py-1 text-[12px] text-ink-inverse opacity-0 group-hover/circle:opacity-100">
        {name}
      </span>
    </span>
  );
}

/**
 * The people on a record as overlapped circles: three at most, then "+N", and a + when there is nobody.
 * The whole stack is one link, to the popup that changes them.
 */
export default function CircleStack({ href, label, names, empty }: { href: string; label: string; names: string[]; empty: string }) {
  return (
    <Link href={href} scroll={false} aria-label={label} className="relative z-10 flex w-fit rounded-full -space-x-2">
      {names.slice(0, 3).map((name, i) => (
        <Circle key={name + i} name={name}>
          <Avatar name={name} size="32" />
        </Circle>
      ))}
      {names.length > 3 && (
        <Circle name={names.slice(3).join(", ")}>
          <span className="t-micro flex size-8 items-center justify-center rounded-full bg-sunk text-ink-2">+{names.length - 3}</span>
        </Circle>
      )}
      {names.length === 0 && (
        <Circle name={empty}>
          <span className="flex size-8 items-center justify-center rounded-full border border-dashed border-ink-faint bg-sunk text-ink-2">
            <Icon name="plus" size={16} />
          </span>
        </Circle>
      )}
    </Link>
  );
}

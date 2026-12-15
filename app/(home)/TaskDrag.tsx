"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent, type ReactNode } from "react";

import { moveTaskAction } from "@/app/actions/tasks";

const RING = ["ring-2", "ring-ink/30"];

/**
 * Drag a task card to another column (owner, 15 Dec): cards carry `data-card`, columns `data-column`.
 * The server decides whether it may move and answers with a sentence when it may not. The Move to button
 * on each card does a date change for a keyboard or a touch screen.
 */
export default function TaskDrag({ className, children }: { className: string; children: ReactNode }) {
  const router = useRouter();
  const from = useRef<{ card: string; column: string | null } | null>(null);
  const lit = useRef<Element | null>(null);
  const [say, setSay] = useState("");
  const [, start] = useTransition();
  const closest = (e: DragEvent, attr: string) => (e.target as Element).closest?.(`[${attr}]`);
  const unlit = () => {
    lit.current?.classList.remove(...RING);
    lit.current = null;
  };

  return (
    <>
      {say && (
        <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
          {say}
        </p>
      )}
      <div
        className={className}
        onDragStart={(e) => {
          const card = closest(e, "data-card")?.getAttribute("data-card");
          from.current = card ? { card, column: closest(e, "data-column")?.getAttribute("data-column") ?? null } : null;
          if (card) e.dataTransfer.setData("text/plain", card); // Firefox needs data to start
          setSay("");
        }}
        onDragOver={(e) => {
          const column = closest(e, "data-column");
          if (!from.current || !column || column.getAttribute("data-column") === from.current.column) return unlit();
          e.preventDefault();
          if (lit.current !== column) {
            unlit();
            column.classList.add(...RING);
            lit.current = column;
          }
        }}
        onDragEnd={() => {
          unlit();
          from.current = null;
        }}
        onDrop={(e) => {
          e.preventDefault();
          const to = closest(e, "data-column")?.getAttribute("data-column");
          const card = from.current;
          unlit();
          from.current = null;
          if (!card || !to || to === card.column) return;
          start(async () => {
            setSay(await moveTaskAction(card.card, to));
            router.refresh();
          });
        }}
      >
        {children}
      </div>
    </>
  );
}

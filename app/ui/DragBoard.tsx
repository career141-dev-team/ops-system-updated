"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

/**
 * Drag a card to another column (30 Nov, owner). Cards carry `data-moves`, a map of column to the address
 * that does that move; columns carry `data-column`. A drop only opens that form: nothing is saved by
 * dragging. The cards' own buttons stay for phones and keyboards, which have no drag.
 */
export default function DragBoard({ className, children }: { className: string; children: ReactNode }) {
  const router = useRouter();
  const held = useRef<{ from: string; moves: Record<string, string> } | null>(null);
  const [refused, setRefused] = useState(false);
  const columnOf = (target: EventTarget) => (target as HTMLElement).closest<HTMLElement>("[data-column]")?.dataset.column;

  return (
    <>
      <div
        className={className}
        onDragStart={(e) => {
          const card = (e.target as HTMLElement).closest<HTMLElement>("[data-moves]");
          if (!card) return;
          held.current = { from: columnOf(card) ?? "", moves: JSON.parse(card.dataset.moves ?? "{}") };
          // Firefox starts no drag without data.
          e.dataTransfer.setData("text/plain", "card");
          setRefused(false);
        }}
        onDragOver={(e) => {
          if (held.current) e.preventDefault();
        }}
        onDragEnd={() => {
          held.current = null;
        }}
        onDrop={(e) => {
          const card = held.current;
          if (!card) return;
          e.preventDefault();
          held.current = null;
          const to = columnOf(e.target);
          if (!to || to === card.from) return;
          if (card.moves[to]) router.push(card.moves[to], { scroll: false });
          else setRefused(true);
        }}
      >
        {children}
      </div>
      {refused && (
        <p role="status" className="t-small text-warn">
          That card cannot move there. It goes one column forward, and a booked one only after its time.
        </p>
      )}
    </>
  );
}

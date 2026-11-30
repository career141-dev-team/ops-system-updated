"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent, type ReactNode } from "react";

export type Moves = Record<string, Record<string, { href?: string; say?: string }>>;

/**
 * Drag and drop for the enquiry and agreement boards: cards carry `data-card`, columns `data-column`. A drop opens the form
 * or shows the sentence the server worked out (`enquiryDrop`, `agreementDrop`); it writes nothing itself. Each card's button does
 * the same job for a keyboard or a touch screen.
 */
export default function BoardDrag({ moves, className, children }: { moves: Moves; className: string; children: ReactNode }) {
  const router = useRouter();
  const dragged = useRef<string | null>(null);
  const [say, setSay] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const closest = (e: DragEvent, attr: string) => (e.target as Element).closest?.(`[${attr}]`)?.getAttribute(attr) ?? null;
  const done = () => {
    dragged.current = null;
    setOver(null);
  };

  return (
    <>
      {say && (
        <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3">
          {say}
        </p>
      )}
      <div
        data-stagger
        data-over={over ?? undefined}
        className={className}
        onDragStart={(e) => {
          dragged.current = closest(e, "data-card");
          if (dragged.current) e.dataTransfer.setData("text/plain", dragged.current); // Firefox needs data to start
          setSay("");
        }}
        onDragOver={(e) => {
          const column = closest(e, "data-column");
          if (!column || !dragged.current || !moves[dragged.current]?.[column]) return setOver(null);
          e.preventDefault();
          setOver(column);
        }}
        onDragEnd={done}
        onDrop={(e) => {
          e.preventDefault();
          const column = closest(e, "data-column");
          const move = column && dragged.current ? moves[dragged.current]?.[column] : undefined;
          done();
          // A form that opens over this board keeps the scroll; another page starts at its top.
          if (move?.href) router.push(move.href, { scroll: !/[?&](panel|send)=/.test(move.href) });
          else if (move?.say) setSay(move.say);
        }}
      >
        {children}
      </div>
    </>
  );
}

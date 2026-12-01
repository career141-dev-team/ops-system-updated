"use client";

import { useEffect, useRef } from "react";

/** Shuts the `<details>` menu it sits in when somebody presses anywhere else, or Escape. */
export default function CloseOnOutside() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const menu = mark.current?.closest("details");
    if (!menu) return;
    const press = (e: PointerEvent) => {
      if (!menu.contains(e.target as Node)) menu.open = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") menu.open = false;
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return <span ref={mark} hidden />;
}

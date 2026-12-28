"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

/**
 * A file field that reads clearly: a button, a gap, then a grey hint or the chosen file's name.
 * The real input lies invisible over the whole box, so click, drag and drop, the keyboard and `required` are the browser's own.
 */
export default function FilePicker(props: InputHTMLAttributes<HTMLInputElement>) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");

  // A form is reset after its action runs, and the name shown has to go with the file.
  useEffect(() => {
    const form = input.current?.form;
    const clear = () => setName("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  return (
    <span className="relative flex min-h-[64px] items-center gap-4 rounded-[14px] border border-dashed border-rule bg-surface px-3.5 py-3 focus-within:ring-2 focus-within:ring-ink/30 hover:bg-sunk">
      <span aria-hidden="true" className={"shrink-0 rounded-full px-4 py-2 text-[13px] font-medium " + (name ? "bg-bg-brand text-brand" : "bg-ink text-surface")}>
        {name ? "Selected File" : "Choose File"}
      </span>
      <span className={"min-w-0 truncate text-[14px] " + (name ? "font-medium text-ink" : "text-ink-3")}>{name || "No file selected · click or drop it here"}</span>
      <input
        {...props}
        ref={input}
        type="file"
        onChange={(e) => setName(e.target.files?.[0]?.name ?? "")}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </span>
  );
}

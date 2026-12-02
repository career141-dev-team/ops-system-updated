"use client";

import { useId, useState } from "react";

import Icon from "@/app/Icon";
import { figmaLabel } from "@/app/ui/figma";
import { splitAddresses } from "@/lib/mailbox";

/**
 * A To or CC box where each address becomes a rounded tag (2 Dec).
 *
 * Enter must never reach the form: the first button in it is Send. The form gets one hidden field holding the
 * tags and whatever is still being typed, so nothing is lost when Send is pressed straight after typing.
 */
export default function AddressTags({ name, label, placeholder }: { name: string; label: string; placeholder: string }) {
  const id = useId();
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [bad, setBad] = useState<string | null>(null);

  const take = (typed: string) => {
    const { good, rest } = splitAddresses(typed, tags);
    setTags([...tags, ...good]);
    setText(rest);
    setBad(rest ? rest + " is not an email address." : null);
  };

  return (
    <div className="flex flex-col">
      <label htmlFor={id} className={figmaLabel}>{label}</label>
      <div className="flex w-full flex-wrap items-center gap-1.5 rounded-[10px] bg-sunk px-2.5 py-2 focus-within:ring-2 focus-within:ring-brand">
        {tags.map((tag) => (
          <span key={tag} className="flex max-w-full items-center gap-1 rounded-full border border-rule bg-surface py-1 pl-3 pr-1.5 text-[14px] leading-[21px] text-ink">
            <span className="truncate">{tag}</span>
            <button type="button" aria-label={"Remove " + tag} onClick={() => setTags(tags.filter((t) => t !== tag))} className="rounded-full px-1 text-ink-faint hover:text-ink">
              <Icon name="x" size={14} />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="off"
          value={text}
          placeholder={tags.length ? "" : placeholder}
          aria-invalid={bad ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setBad(null);
          }}
          onKeyDown={(e) => {
            if (["Enter", ",", ";", " "].includes(e.key)) {
              e.preventDefault();
              if (text.trim()) take(text);
            } else if (e.key === "Backspace" && !text) setTags(tags.slice(0, -1));
          }}
          onPaste={(e) => {
            e.preventDefault();
            take((text + " " + e.clipboardData.getData("text")).trim());
          }}
          onBlur={() => text.trim() && take(text)}
          className="min-w-[180px] flex-1 bg-transparent px-1 py-1 text-[16px] leading-[26px] text-ink outline-none focus-visible:!outline-none placeholder:text-ink-faint"
        />
      </div>
      {bad && <p role="alert" className="t-small pt-1 text-warn">{bad}</p>}
      <input type="hidden" name={name} value={[...tags, text].filter(Boolean).join(", ")} />
    </div>
  );
}

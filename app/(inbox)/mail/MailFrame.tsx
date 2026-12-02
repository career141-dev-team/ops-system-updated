"use client";

import { useEffect, useRef, useState } from "react";

/**
 * An HTML email as the sender laid it out (2 Dec). Sandboxed with no scripts; same-origin
 * only so the frame can be sized to its content instead of scrolling inside the pane.
 */
export default function MailFrame({ doc, title }: { doc: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(240);
  const fit = () => {
    const body = ref.current?.contentDocument?.documentElement;
    if (body) setHeight(body.scrollHeight + 8);
  };
  // The frame can finish loading before React attaches onLoad (server-rendered), so measure once on mount too.
  useEffect(() => {
    if (ref.current?.contentDocument?.readyState === "complete") fit();
  }, [doc]);
  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={doc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={fit}
      style={{ height }}
      className="w-full rounded-[10px] border-0 bg-white"
    />
  );
}

/**
 * Email bodies from Microsoft arrive as HTML and were printed as code in the Inbox (2 Dec).
 * The reading pane shows the HTML as the sender laid it out; a one-line preview needs text.
 */

/** An HTML email, not a plain one that happens to mention a tag. */
export function isHtmlMail(body: string): boolean {
  return /<(html|body|div|p|table|br|span)[\s>/]/i.test(body);
}

/** Readable text of an HTML email, for previews. A plain email comes back as it was. */
export function mailText(body: string): string {
  if (!isHtmlMail(body)) return body;
  return body
    .replace(/<(head|style|script|title)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    // The hidden preview line ("preheader") is not part of what the sender wrote.
    .replace(/<(span|div)[^>]*display\s*:\s*none[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|h[1-6]|li|table)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&copy;/g, "©")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * The HTML as a document for a sandboxed frame: links open in a new tab, and the CSP
 * stops anything but inline styles and images (no scripts, frames, forms or fonts from outside).
 */
export function mailDocument(body: string): string {
  const head =
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data: cid:">` +
    `<base target="_blank"><style>body{margin:0;font-family:Helvetica,Arial,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>`;
  return /<head[^>]*>/i.test(body) ? body.replace(/<head[^>]*>/i, (m) => m + head) : "<!doctype html><html><head>" + head + "</head><body>" + body + "</body></html>";
}

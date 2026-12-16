import "server-only";

import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";

/**
 * The text of a CV file (23 Nov). A PDF is read page by page; a Word .docx is its document.xml with the tags
 * taken out. An old binary .doc is not read: it says so, and a person types the five things.
 * A file that cannot be read comes back as an empty string, never as an exception that stops the rest of a Scoop.
 */
/**
 * The green box when it is a comment on page one (older TA CVs, or one added in a PDF editor) rather than printed
 * text, which the text reader never sees. "" when there is none.
 */
async function boxComment(bytes: Uint8Array): Promise<string> {
  try {
    const { PDFDocument, PDFName } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const annots = doc.getPage(0).node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i += 1) {
      const note = doc.context.lookup(annots!.get(i)) as { get?: (k: unknown) => { decodeText?: () => string } | undefined } | undefined;
      const said = note?.get?.(PDFName.of("Contents"))?.decodeText?.() ?? "";
      if (/CAREER\s*141/i.test(said)) return "\n\n" + said.replace(/\r\n?/g, "\n");
    }
  } catch {
    // A PDF pdf-lib cannot open still gives its printed text.
  }
  return "";
}

export async function cvText(bytes: Uint8Array, name: string): Promise<{ text: string; why: string | null }> {
  const lower = name.toLowerCase();
  try {
    if (bytes[0] === 0x25 && bytes[1] === 0x50) {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      // A blank line between pages: the green box ends page one, and page two must not read as more of it (16 Dec).
      const { text } = await extractText(pdf, { mergePages: false });
      const joined = text.join("\n\n");
      return { text: (/CAREER\s*141\s+CANDIDATE/i.test(joined) ? joined : joined + (await boxComment(bytes))).slice(0, 20_000), why: null };
    }
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && lower.endsWith(".docx")) {
      const zip = await JSZip.loadAsync(bytes);
      const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
      const text = xml
        .replace(/<\/w:p>/g, "\n")
        .replace(/<w:tab\/>/g, " ")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
      return { text: text.slice(0, 20_000), why: null };
    }
    return { text: "", why: "An old Word (.doc) file cannot be read. Save it as a PDF or .docx." };
  } catch (e) {
    return { text: "", why: "The file could not be opened: " + String((e as Error)?.message ?? e).slice(0, 120) };
  }
}

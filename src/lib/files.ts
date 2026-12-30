/**
 * What may be kept, and under what name (15, Phase 1 step 23).
 *
 * The documents of this business are the agreement, the signed scan of it, the
 * CVs that went to a client, the invoice and the offer letter. They are
 * evidence: a year later somebody has to be able to say which version went
 * out, so a file is never overwritten and its name never decides where it
 * lives. Everything that could be wrong about a file is decided here, where it
 * is tested; putting the bytes somewhere is the next file along.
 */

import { createHash } from "node:crypto";

/** The kinds of document Ops keeps, from the plan's file registry. */
export const FILE_KINDS = [
  "esa_draft",
  "esa_signed",
  "esa_countersigned",
  "director_signature",
  "client_logo",
  "meeting_transcript",
  "cv",
  "invoice",
  "invoice_template",
  "credit_note_template",
  "offer_letter",
  "flyer",
  "scan",
  "invite",
  "whatsapp_export",
  "other",
] as const;

export type FileKind = (typeof FILE_KINDS)[number];

/** In the words the screen shows, so nobody has to read "esa_countersigned". */
export const KIND_MEANINGS: Record<FileKind, string> = {
  esa_draft: "Agreement, drafted",
  esa_signed: "Agreement, signed by the client",
  esa_countersigned: "Agreement, countersigned by the Director",
  meeting_transcript: "A Teams meeting transcript, kept as the source of a requirement",
  director_signature: "The Director's signature picture (PNG or JPG), stamped on signed agreements",
  client_logo: "Client company logo image (PNG, JPG or WebP)",
  cv: "A CV, as it went to the client",
  invoice: "Invoice",
  invoice_template: "Invoice template (Word, with {{holes}})",
  credit_note_template: "Credit note template (Word, with {{holes}})",
  offer_letter: "Offer letter",
  flyer: "Advert flyer",
  scan: "A scan of something on paper",
  invite: "A calendar invite",
  whatsapp_export: "An uploaded WhatsApp chat export (.txt or .zip)",
  other: "Something else",
};

export function isFileKind(value: string): value is FileKind {
  return (FILE_KINDS as readonly string[]).includes(value);
}

/**
 * 25 MB. Not a technical limit: it is about what a client's mail server will
 * accept, and a document bigger than this is a scan at the wrong setting.
 */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** What we are willing to keep, by the end of the name. */
const ALLOWED = [".pdf", ".docx", ".doc", ".xlsx", ".csv", ".png", ".jpg", ".jpeg", ".webp"];

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

/**
 * A name that is safe to put in a key and in a Content-Disposition header.
 *
 * Client documents arrive called things like "ESA DRAFT - Best Pacific
 * Textiles Lanka (final) copy.pdf", with spaces, brackets and sometimes a
 * comma or a quote - none of which belong in a storage key.
 */
export function safeName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^A-Za-z0-9.\-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(-120);
  return cleaned || "file";
}

/** Why this upload cannot be kept, in a sentence, or nothing if it can. */
export function problemWithUpload(file: { name: string; size: number }, alsoAllow: string[] = []): string | null {
  if (!file.name.trim()) return "The file has no name.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_FILE_BYTES) {
    return "The file is " + sizeInWords(file.size) + ". The most we keep is " + sizeInWords(MAX_FILE_BYTES) + ".";
  }
  const ext = extensionOf(file.name);
  if (!ext) return "The file name does not say what kind of file it is.";
  if (!ALLOWED.includes(ext) && !alsoAllow.includes(ext)) {
    return "We do not keep " + ext + " files. Documents, spreadsheets and pictures only.";
  }
  return null;
}

const WHATSAPP_ALLOWED = [".txt", ".zip"];

/** Dedicated validator for WhatsApp chat export uploads (14 Dec, P1B/P4b — T3). */
export function problemWithWhatsAppUpload(file: { name: string; size: number }): string | null {
  if (!file.name.trim()) return "The file has no name.";
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_FILE_BYTES) {
    return "The file is " + sizeInWords(file.size) + ". The most we keep is " + sizeInWords(MAX_FILE_BYTES) + ".";
  }
  const ext = extensionOf(file.name);
  if (!WHATSAPP_ALLOWED.includes(ext)) {
    return "Upload a WhatsApp chat export as a .txt or .zip file.";
  }
  return null;
}

/**
 * Where a file lives.
 *
 * The subject comes first so everything about one agreement or one invoice is
 * together, and the time is in the key so the same name twice is two files
 * rather than one overwriting the other - which is the whole point for a
 * document that was sent to a client.
 */
export function keyFor(
  kind: FileKind,
  subjectType: string | null,
  subjectId: string | null,
  name: string,
  now = Date.now(),
): string {
  const where = subjectType && subjectId ? subjectType + "/" + subjectId : "loose";
  return [kind, where, now + "-" + safeName(name)].join("/");
}

/**
 * Where a CV uploaded to a set is kept (16 Dec, owner): one folder per position and one inside it per set, so the
 * store reads positions/<title>-<id>/set-2/<candidate> - <file>. The id keeps two positions with one title apart.
 */
export function setCvKey(position: { id: string; title: string }, setNumber: number | null, name: string, now = Date.now()): string {
  const folder = (position.title.trim() ? safeName(position.title).toLowerCase().slice(0, 60).replace(/^[-.]+|[-.]+$/g, "") : "") || "position";
  return ["positions", folder + "-" + position.id, setNumber ? "set-" + setNumber : "no-set", now + "-" + safeName(name)].join("/");
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function sizeInWords(bytes: number): string {
  if (bytes < 1024) return bytes + " bytes";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  const mb = bytes / (1024 * 1024);
  return (mb < 10 ? mb.toFixed(1) : Math.round(mb)) + " MB";
}

/** A PDF can be made of these, and only these. */
export function canBecomePdf(name: string): boolean {
  return [".docx", ".doc"].includes(extensionOf(name));
}

export function pdfNameFor(name: string): string {
  const ext = extensionOf(name);
  return (ext ? name.slice(0, -ext.length) : name) + ".pdf";
}

/** May a browser show it in the page (16 Nov, To approve's file view)? Only a PDF or a picture; anything else is a download. */
export function previewable(mime: string): boolean {
  return mime === "application/pdf" || /^image\/(png|jpeg|webp)$/.test(mime);
}

/**
 * Where "Open" goes for a file (17 Nov): a PDF or picture shows in the browser as it is,
 * a Word file is read as a page, anything else downloads. Always opened in a new tab.
 */
export function viewHref(file: { id: string; name: string; mime: string }): string {
  if (previewable(file.mime)) return "/api/files/" + file.id + "?inline=1";
  if (extensionOf(file.name) === ".docx") return "/api/files/" + file.id + "/view";
  return "/api/files/" + file.id;
}

/** 2 MB cap for client company logos so cards load fast. */
export const MAX_CLIENT_LOGO_BYTES = 2 * 1024 * 1024;

const LOGO_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

/**
 * Pure check for a client logo upload: must be PNG, JPG/JPEG, or WebP by both
 * extension and file magic bytes, and no larger than 2 MB.
 */
export function problemWithClientLogo(name: string, bytes: Uint8Array): string | null {
  if (!name.trim()) return "Choose an image file for the logo.";
  if (bytes.length === 0) return "That image file is empty.";
  if (bytes.length > MAX_CLIENT_LOGO_BYTES) return "Logo image must be 2 MB or smaller.";
  const ext = extensionOf(name);
  if (!LOGO_EXTENSIONS.includes(ext)) return "Logo must be a PNG, JPG, or WebP image.";
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (!isPng && !isJpeg && !isWebp) {
    return "That file does not look like a real PNG, JPG, or WebP image.";
  }
  return null;
}

/** What a browser should call it. Guessed from the name; we never trust the sender's. */
export function mimeFor(name: string): string {
  switch (extensionOf(name)) {
    case ".pdf":
      return "application/pdf";
    case ".docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case ".doc":
      return "application/msword";
    case ".xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case ".csv":
      return "text/csv";
    case ".ics":
      return "text/calendar";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".eml":
      return "message/rfc822";
    case ".msg":
      return "application/vnd.ms-outlook";
    case ".txt":
      return "text/plain";
    default:
      return "application/octet-stream";
  }
}

/**
 * The template in use: the newest file of this kind that belongs to nothing
 * (16 Nov). Before, the first one uploaded won, so a corrected agreement
 * template was silently ignored and the old wording kept going out.
 */
export function currentTemplate<T extends { kind: string; subjectType: string | null; uploadedAt: number }>(
  files: T[],
  kind: string,
): T | null {
  let best: T | null = null;
  for (const f of files) {
    if (f.kind === kind && f.subjectType === null && (!best || f.uploadedAt > best.uploadedAt)) best = f;
  }
  return best;
}

/**
 * Pure WhatsApp chat export (.txt / .zip) parser, archive safety guard, PII masker & chunker (14 Dec, P4b).
 *
 * - Upload-only: zero network calls, zero WhatsApp API/webhook usage.
 * - Safe zip extraction via `jszip`: blocks nested archives, executables, path traversal, and zip bombs.
 * - Supports Android & iOS timestamps, 12/24h clocks, multiline text, emoji, Sinhala/Tamil, and omitted media.
 */
import JSZip from "jszip";

export interface ParsedWhatsAppMessage {
  index: number;
  localTime: string;
  speaker: string;
  text: string;
  system: boolean;
  omittedMedia: boolean;
}

export interface ParsedWhatsAppTranscript {
  messages: ParsedWhatsAppMessage[];
  senders: string[];
  firstMessageAt: string | null;
  lastMessageAt: string | null;
  omittedMediaCount: number;
  warnings: string[];
}

export const MAX_ZIP_ENTRIES = 100;
export const MAX_DECOMPRESSED_TEXT_BYTES = 10 * 1024 * 1024; // 10 MB text transcript limit

const FORBIDDEN_EXT = /\.(exe|bat|cmd|sh|ps1|js|mjs|vbs|dll|msi|apk|zip|rar|7z|tar|gz)$/i;

export type ZipExtractResult =
  | { ok: true; fileName: string; text: string; warnings: string[] }
  | { ok: false; reason: string; candidates?: string[] };

/**
 * Safely extracts a single .txt chat transcript from a WhatsApp .zip export (or reads a raw .txt buffer).
 * Rejects nested archives, executables, path traversal, >100 entries, and >10 MB decompressed text.
 */
export async function extractWhatsAppText(
  bytes: Uint8Array,
  fileName: string,
  chosenEntry?: string,
): Promise<ZipExtractResult> {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".txt")) {
    if (bytes.byteLength > MAX_DECOMPRESSED_TEXT_BYTES) {
      return { ok: false, reason: "The transcript file exceeds the 10 MB text limit." };
    }
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return { ok: true, fileName, text, warnings: [] };
  }

  if (!lower.endsWith(".zip")) {
    return { ok: false, reason: "Only .txt or .zip WhatsApp chat exports are accepted." };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    return { ok: false, reason: "That .zip archive is corrupted, encrypted, or not a valid zip file." };
  }

  const entries = Object.values(zip.files).filter((f) => !f.dir);
  if (entries.length === 0) return { ok: false, reason: "The .zip archive is empty." };
  if (entries.length > MAX_ZIP_ENTRIES) {
    return { ok: false, reason: `The .zip contains ${entries.length} files (limit ${MAX_ZIP_ENTRIES}). Export without media.` };
  }

  const warnings: string[] = [];
  const txtEntries: JSZip.JSZipObject[] = [];
  let mediaSkipped = 0;

  for (const entry of entries) {
    const entryName = entry.name.replace(/\\/g, "/");
    if (entryName.includes("..") || entryName.startsWith("/")) {
      return { ok: false, reason: "Rejected archive: unsafe file path detected." };
    }
    if (FORBIDDEN_EXT.test(entryName)) {
      return { ok: false, reason: `Rejected archive: disallowed file type (${entryName}).` };
    }
    if (entryName.toLowerCase().endsWith(".txt")) {
      txtEntries.push(entry);
    } else {
      mediaSkipped++;
    }
  }

  if (mediaSkipped > 0) {
    warnings.push(`Skipped ${mediaSkipped} attached media file(s) inside the zip; only text transcripts are analysed.`);
  }
  if (txtEntries.length === 0) {
    return { ok: false, reason: "No .txt chat transcript was found inside that .zip file." };
  }

  let target = txtEntries[0];
  if (txtEntries.length > 1) {
    if (!chosenEntry) {
      return {
        ok: false,
        reason: "Multiple .txt transcripts found in this zip. Choose which conversation to analyse.",
        candidates: txtEntries.map((e) => e.name),
      };
    }
    const picked = txtEntries.find((e) => e.name === chosenEntry);
    if (!picked) return { ok: false, reason: "Selected transcript was not found in the archive." };
    target = picked;
  }

  const rawBytes = await target.async("uint8array");
  if (rawBytes.byteLength > MAX_DECOMPRESSED_TEXT_BYTES) {
    return { ok: false, reason: "Decompressed transcript exceeds the 10 MB limit." };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(rawBytes);
  return { ok: true, fileName: target.name, text, warnings };
}

// Android: "10/12/2026, 09:00 - Name: message" or "12/10/26, 9:00 am - Name: message"
const ANDROID_LINE = /^(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\s*[-–—]\s*(.*)$/i;
// iOS: "[10/12/2026, 09:00:12] Name: message" or "[10/12/26, 9:00:12 AM] Name: message"
const IOS_LINE = /^\[(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\]\s*(.*)$/i;

const OMITTED_RE = /(<media omitted>|image omitted|video omitted|audio omitted|document omitted|sticker omitted|this message was deleted|you deleted this message)/i;

/** Parses Android & iOS WhatsApp chat exports into structured messages with local timestamps & speakers. */
export function parseWhatsAppTranscript(rawText: string): ParsedWhatsAppTranscript {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\u200E|\u200F|\u202A|\u202C/g, "");
  const lines = cleaned.split(/\r?\n/);
  const messages: ParsedWhatsAppMessage[] = [];
  const senderSet = new Set<string>();
  const warnings: string[] = [];
  let omittedMediaCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;
    const match = ANDROID_LINE.exec(line) || IOS_LINE.exec(line);
    if (match) {
      const localTime = `${match[1]} ${match[2].replace(/\s+/g, " ").trim()}`;
      const rest = match[3] ?? "";
      const colonIdx = rest.indexOf(": ");
      let speaker = "System";
      let text = rest.trim();
      let system = true;
      if (colonIdx > 0 && colonIdx < 80) {
        speaker = rest.slice(0, colonIdx).trim();
        text = rest.slice(colonIdx + 2).trim();
        system = false;
        senderSet.add(speaker);
      }
      const omittedMedia = OMITTED_RE.test(text);
      if (omittedMedia) omittedMediaCount++;
      messages.push({
        index: messages.length + 1,
        localTime,
        speaker,
        text,
        system,
        omittedMedia,
      });
    } else if (messages.length > 0) {
      // Multiline continuation of the previous message.
      messages[messages.length - 1].text += "\n" + line;
    }
  }

  if (messages.length === 0) {
    warnings.push("No standard Android or iOS WhatsApp timestamps were detected in this file.");
  }
  if (omittedMediaCount > 0) {
    warnings.push(`${omittedMediaCount} omitted media or deleted message notice(s) detected.`);
  }

  return {
    messages,
    senders: [...senderSet],
    firstMessageAt: messages[0]?.localTime ?? null,
    lastMessageAt: messages[messages.length - 1]?.localTime ?? null,
    omittedMediaCount,
    warnings,
  };
}

/**
 * Minimises sensitive identifiers (Sri Lankan NIC, bank account numbers, card numbers, passwords)
 * before sending excerpts to an external AI model (Section 9 Privacy).
 */
export function maskSensitiveText(text: string): string {
  return text
    // 12-digit or 9-digit+V/X Sri Lankan NIC
    .replace(/\b(?:\d{12}|\d{9}[VvXx])\b/g, "[REDACTED_ID]")
    // 13–19 digit card or long bank account numbers
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[REDACTED_ACCOUNT]")
    // Explicit password/PIN mentions
    .replace(/(password|passcode|pin|otp)\s*[:=]\s*\S+/gi, "$1: [REDACTED]");
}

/** Splits long parsed chats into overlapping text chunks so multi-chunk AI analysis preserves context. */
export function chunkTranscript(
  messages: ParsedWhatsAppMessage[],
  maxChars = 12_000,
  overlap = 3,
): string[] {
  const nonSystem = messages.filter((m) => !m.system && m.text.trim().length > 0);
  if (nonSystem.length === 0) return [];

  const formatted = nonSystem.map((m) => `[#${m.index} | ${m.localTime} | ${m.speaker}] ${maskSensitiveText(m.text)}`);
  const chunks: string[] = [];
  let start = 0;

  while (start < formatted.length) {
    let end = start;
    let size = 0;
    while (end < formatted.length && (size + formatted[end].length + 1 <= maxChars || end === start)) {
      size += formatted[end].length + 1;
      end++;
    }
    chunks.push(formatted.slice(start, end).join("\n"));
    if (end >= formatted.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

/** Stable fingerprint for deduplicating findings across overlapping WhatsApp uploads. */
export function findingFingerprint(chatLabel: string, speaker: string, localTime: string, title: string): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 60);
  return [norm(chatLabel), norm(speaker), norm(localTime), norm(title)].join("|");
}

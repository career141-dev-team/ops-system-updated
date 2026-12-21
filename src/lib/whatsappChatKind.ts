/**
 * Which WhatsApp group an upload came from (21 Dec, Asma): two upload boxes, so the reading never mixes an
 * internal instruction with a client's query. A label a person picks, nothing more - nothing is read or
 * turned into a task because of it.
 */

export type WhatsAppChatKind = "internal" | "client";

export const CHAT_KINDS: readonly { kind: WhatsAppChatKind; title: string }[] = [
  { kind: "internal", title: "Internal group updates" },
  { kind: "client", title: "Client group updates" },
];

/** Asma's line, word for word. */
export const TEXT_ONLY_LINE = "WhatsApp exports text only: images and files in the chat do not come through.";

/** What the form sent, or null when it was neither box (an upload is refused rather than guessed). */
export function chatKindOf(raw: unknown): WhatsAppChatKind | null {
  return raw === "internal" || raw === "client" ? raw : null;
}

/** The label beside an upload. Uploads from before the two boxes have no kind and say so. */
export function chatKindLabel(kind: WhatsAppChatKind | undefined): string {
  return kind === "internal" ? "Internal group" : kind === "client" ? "Client group" : "Group not marked";
}

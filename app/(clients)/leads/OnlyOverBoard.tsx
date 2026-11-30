"use client";

import { useEffect } from "react";

/**
 * Next intercepts every move to `/leads/<id>` made from under `/leads`, a full enquiry page included. A popup
 * belongs over the board only: anywhere else, the address just moved to is loaded as the full page.
 */
export default function OnlyOverBoard() {
  useEffect(() => {
    // Checked for visibility: a page left behind can stay in the document, hidden.
    const board = [...document.querySelectorAll("[data-enquiry-board]")].some((el) => el.checkVisibility());
    if (!board) window.location.reload();
  }, []);
  return null;
}

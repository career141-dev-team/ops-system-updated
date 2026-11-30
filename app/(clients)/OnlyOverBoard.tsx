"use client";

import { useEffect } from "react";

/**
 * Next intercepts every move to a popup's address made from under its board's path, a full page there
 * included. A popup belongs over the board only: anywhere else, the address just moved to is loaded as the full page.
 */
export default function OnlyOverBoard() {
  useEffect(() => {
    // Checked for visibility: a page left behind can stay in the document, hidden.
    const board = [...document.querySelectorAll("[data-popup-board]")].some((el) => el.checkVisibility());
    if (!board) window.location.reload();
  }, []);
  return null;
}

"use client";

import { useState } from "react";

import Icon from "@/app/Icon";

/**
 * "Copy as image" for the interview sheet (18 Dec): the team pastes a picture of the table into the WhatsApp group,
 * as they did with a screenshot of their Excel sheet. The table is drawn on a canvas here (no screenshot library),
 * put on the clipboard as a PNG, and downloaded instead where the browser will not allow that.
 */
export default function CopyTableImage({
  title,
  columns,
  rows,
  fileName,
  fills,
}: {
  title: string;
  columns: string[];
  rows: string[][];
  fileName: string;
  /** A row's background in the picture (21 Dec: a reschedule amber, a withdrawal red), null for white. */
  fills?: (string | null)[];
}) {
  const [said, setSaid] = useState<string | null>(null);

  async function copy() {
    const blob = await draw(title, columns, rows, fills);
    if (!blob) return setSaid("Could not draw it");
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setSaid("Image copied: paste it in WhatsApp");
    } catch {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName + ".png";
      a.click();
      URL.revokeObjectURL(a.href);
      setSaid("Saved as a picture instead");
    }
    setTimeout(() => setSaid(null), 3000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="t-label inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rule bg-surface px-3 py-[7px] text-ink hover:bg-sunk"
    >
      <Icon name={said ? "check" : "copy"} size={14} />
      {said ?? "Copy as image"}
    </button>
  );
}

/** The sheet as a picture: a title, a green header row and bordered cells, like the team's Excel sheet. */
function draw(title: string, columns: string[], rows: string[][], fills: (string | null)[] = []): Promise<Blob | null> {
  const scale = 2; // sharp on a phone
  const font = "13px Arial, sans-serif";
  const bold = "bold 13px Arial, sans-serif";
  const padX = 10;
  const rowH = 30;
  const titleH = 40;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);

  // Each column as wide as its widest cell.
  const widths = columns.map((c, i) => {
    ctx.font = bold;
    let w = ctx.measureText(c).width;
    ctx.font = font;
    for (const r of rows) w = Math.max(w, ctx.measureText(r[i] ?? "").width);
    return Math.ceil(w) + padX * 2;
  });
  const width = widths.reduce((a, b) => a + b, 0) + 1;
  const height = titleH + rowH * (rows.length + 1) + 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#111111";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(title, padX, titleH / 2);

  const line = (cells: string[], y: number, header: boolean, fill: string | null = null) => {
    let x = 0;
    if (header || fill) {
      ctx.fillStyle = header ? "#1f7a4d" : fill!;
      ctx.fillRect(0, y, width, rowH);
    }
    cells.forEach((cell, i) => {
      ctx.strokeStyle = "#c9c9c9";
      ctx.strokeRect(x + 0.5, y + 0.5, widths[i], rowH);
      ctx.fillStyle = header ? "#ffffff" : "#111111";
      ctx.font = header ? bold : font;
      ctx.fillText(cell, x + padX, y + rowH / 2);
      x += widths[i];
    });
  };
  line(columns, titleH, true);
  rows.forEach((r, i) => line(r, titleH + rowH * (i + 1), false, fills[i] ?? null));

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

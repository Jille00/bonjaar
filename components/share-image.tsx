"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const WIDTH = 1080;
const HEIGHT = 1920;
const MARGIN = 90;

/** Writes wrapped text, shrinking it until it fits in the given number of lines. Returns the new y. */
export type Write = (
  text: string, y: number, size: number, color: string, font?: "display" | "body", maxLines?: number,
) => number;

async function paint(canvas: HTMLCanvasElement, draw: (write: Write) => void) {
  const styles = getComputedStyle(document.documentElement);
  const fonts = {
    display: { weight: 850, family: styles.getPropertyValue("--font-anybody") || "sans-serif" },
    body: { weight: 600, family: styles.getPropertyValue("--font-body") || "sans-serif" },
  };
  await Promise.all(Object.values(fonts).map(({ weight, family }) => document.fonts.load(`${weight} 100px ${family}`)));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const write: Write = (text, y, size, color, font = "display", maxLines = 2) => {
    const { weight, family } = fonts[font];
    let lines: string[] = [];
    for (; size > 24; size -= 4) {
      ctx.font = `${weight} ${size}px ${family}`;
      lines = [];
      for (const word of text.split(" ")) {
        const last = lines.at(-1);
        if (last && ctx.measureText(`${last} ${word}`).width <= WIDTH - 2 * MARGIN) {
          lines[lines.length - 1] = `${last} ${word}`;
        } else lines.push(word);
      }
      const fits = lines.every((line) => ctx.measureText(line).width <= WIDTH - 2 * MARGIN);
      if (fits && lines.length <= maxLines) break;
    }
    ctx.fillStyle = color;
    for (const line of lines) {
      y += size;
      ctx.fillText(line, MARGIN, y);
    }
    return y;
  };

  ctx.fillStyle = "#35103a";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  draw(write);
  ctx.fillStyle = "#d61f52";
  ctx.fillRect(0, HEIGHT - 150, WIDTH, 150);
  write("Bonjaar", HEIGHT - 138, 80, "#fdfdff");
}

/** Closing the share sheet also counts as an error, but needs no message. */
export const isClosed = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/** An image for a phone screen that people can save or share, with text and a button next to it. */
export function ShareImage({ draw, label, fileName, children }: {
  /** Keep this function the same between renders, because a new one draws the image again. */
  draw: (write: Write) => void;
  label: string;
  fileName: string;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (canvas.current) paint(canvas.current, draw).catch(() => setFailed(true));
  }, [draw]);

  const save = () => {
    canvas.current?.toBlob(async (blob) => {
      if (!blob) return setFailed(true);
      const file = new File([blob], fileName, { type: "image/png" });
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        const isDone = await navigator.share({ files: [file] }).then(() => true, isClosed);
        if (isDone) return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  return (
    <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:gap-14">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={`Deelbare afbeelding: ${label}`}
        className="h-[min(44dvh,34rem)] sm:h-[min(62dvh,36rem)] w-auto rounded-md border-4 border-aubergine"
      />
      <div className="flex max-w-sm flex-col items-start gap-3 sm:gap-5">
        {children}
        <button
          type="button"
          onClick={save}
          className="cursor-pointer rounded-full bg-aubergine px-6 py-3 text-lg font-bold text-melk"
        >
          Bewaar afbeelding
        </button>
        {failed && (
          <p role="alert">De afbeelding kon niet worden gemaakt. Maak een screenshot van deze pagina.</p>
        )}
      </div>
    </div>
  );
}

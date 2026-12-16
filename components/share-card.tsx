"use client";

import { useEffect, useRef, useState } from "react";
import { percent } from "@/lib/wrapped/format";
import type { WrappedStats } from "@/lib/wrapped/types";

const WIDTH = 1080;
const HEIGHT = 1920;
const MARGIN = 90;

async function drawCard(canvas: HTMLCanvasElement, stats: WrappedStats) {
  const styles = getComputedStyle(document.documentElement);
  const display = styles.getPropertyValue("--font-anybody") || "sans-serif";
  const body = styles.getPropertyValue("--font-body") || "sans-serif";
  await Promise.all([
    document.fonts.load(`850 100px ${display}`),
    document.fonts.load(`600 40px ${body}`),
  ]);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  /** Writes wrapped text, shrinking it until it fits in the given number of lines. Returns the new y. */
  const write = (text: string, y: number, size: number, color: string, font = display, maxLines = 2) => {
    const weight = font === display ? 850 : 600;
    let lines: string[] = [];
    for (; size > 24; size -= 4) {
      ctx.font = `${weight} ${size}px ${font}`;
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
  let y = write(`Mijn ${stats.year} in kassabonnen`, 110, 64, "#ffb3cf", body);
  y = write(stats.persona.name, y + 50, 220, "#ffd23f");
  y = write(`${stats.visits} keer`, y + 130, 190, "#fdfdff", display, 1);
  y = write("aan de kassa gestaan", y + 20, 54, "#fdfdff", body);
  if (stats.topProducts.length > 0) {
    y = write(stats.topProducts[0].name, y + 110, 150, "#bfe05a");
    y = write("lag het vaakst op de band", y + 20, 54, "#fdfdff", body);
  }
  y = write(percent(stats.savedShare), y + 110, 190, "#ff8a1f");
  write("korting gepakt", y + 20, 54, "#fdfdff", body);

  ctx.fillStyle = "#d61f52";
  ctx.fillRect(0, HEIGHT - 150, WIDTH, 150);
  write("Bonjaar", HEIGHT - 138, 80, "#fdfdff");
}

export function ShareCard({ stats }: { stats: WrappedStats }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (canvas.current) drawCard(canvas.current, stats).catch(() => setFailed(true));
  }, [stats]);

  const save = () => {
    canvas.current?.toBlob(async (blob) => {
      if (!blob) return setFailed(true);
      const file = new File([blob], `bonjaar-${stats.year}.png`, { type: "image/png" });
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        // Rejects when the person closes the share sheet, which needs no message.
        await navigator.share({ files: [file] }).catch(() => {});
        return;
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
        aria-label={`Deelbare afbeelding: ${stats.persona.name}, ${stats.visits} keer aan de kassa`}
        className="h-[min(44dvh,34rem)] sm:h-[min(62dvh,36rem)] w-auto rounded-md"
      />
      <div className="flex max-w-sm flex-col items-start gap-3 sm:gap-5">
        <h2 className="sign text-[clamp(2rem,6vw,4.5rem)]">Laat je bon zien</h2>
        <p className="text-lg leading-snug">
          Je bedragen, winkel en tijden staan er niet op.
        </p>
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

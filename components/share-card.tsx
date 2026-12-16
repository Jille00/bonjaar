"use client";

import { useCallback } from "react";
import { percent } from "@/lib/wrapped/format";
import type { WrappedStats } from "@/lib/wrapped/types";
import { ShareImage, type Write } from "./share-image";

export function ShareCard({ stats }: { stats: WrappedStats }) {
  const draw = useCallback((write: Write) => {
    let y = write(`Mijn ${stats.year} in kassabonnen`, 110, 64, "#ffb3cf", "body");
    y = write(stats.persona.name, y + 50, 220, "#ffd23f");
    y = write(`${stats.visits} keer`, y + 130, 190, "#fdfdff", "display", 1);
    y = write("aan de kassa gestaan", y + 20, 54, "#fdfdff", "body");
    if (stats.topProducts.length > 0) {
      y = write(stats.topProducts[0].name, y + 110, 150, "#bfe05a");
      y = write("lag het vaakst op de band", y + 20, 54, "#fdfdff", "body");
    }
    y = write(percent(stats.savedShare), y + 110, 190, "#ff8a1f");
    write("korting gepakt", y + 20, 54, "#fdfdff", "body");
  }, [stats]);

  return (
    <ShareImage
      draw={draw}
      label={`${stats.persona.name}, ${stats.visits} keer aan de kassa`}
      fileName={`bonjaar-${stats.year}.png`}
    >
      <h2 className="sign text-[clamp(2rem,6vw,4.5rem)]">Laat je bon zien</h2>
      <p className="text-lg leading-snug">Je bedragen, winkel en tijden staan er niet op.</p>
    </ShareImage>
  );
}

"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { euro, monthName } from "@/lib/wrapped/format";
import type { PriceReport } from "@/lib/wrapped/types";

const WIDTH = 1000;
const HEIGHT = 300;

/** Round euro amounts around the line, at most five of them. */
function gridLines(values: number[]) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = [1, 2, 5, 10, 20, 50, 100].find((size) => (high - low) / size <= 3) ?? 200;
  const from = Math.floor(low / step) * step;
  const to = Math.max(Math.ceil(high / step) * step, from + step);
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
}

/** What a basket of 100 euros cost over time. Only drawn when there are at least two months. */
export function PriceChart({ months }: { months: PriceReport["months"] }) {
  const [active, setActive] = useState<number>();
  const values = months.map(({ index }) => index * 100);
  const lines = gridLines(values);
  const bottom = lines[0];
  const top = lines[lines.length - 1];
  const last = months.length - 1;
  const x = (i: number) => (i / last) * 100;
  const y = (value: number) => ((top - value) / (top - bottom)) * 100;
  const shown = active ?? last;
  const labelEvery = Math.ceil(months.length / 6);

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = Math.round(((event.clientX - box.left) / box.width) * last);
    setActive(Math.min(Math.max(position, 0), last));
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive(Math.min(Math.max(shown + step, 0), last));
  };

  return (
    <figure className="max-w-4xl">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 text-lg font-bold">
        <span>Wat een mandje van {euro(100).replace(",00", "")} kost</span>
        <span aria-live="polite" className="font-medium tabular-nums">
          {monthName(months[shown].month)}: <strong>{euro(values[shown])}</strong>
        </span>
      </figcaption>
      <div className="mt-6 flex gap-3">
        <div className="relative h-[min(38dvh,17rem)] w-12 shrink-0 text-sm tabular-nums" aria-hidden="true">
          {lines.map((line) => (
            <span key={line} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(line)}%` }}>
              € {line}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Prijs van het mandje per maand"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={shown}
          aria-valuetext={`${monthName(months[shown].month)}: ${euro(values[shown])}`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(undefined)}
          onBlur={() => setActive(undefined)}
          onKeyDown={onKey}
          className="relative h-[min(38dvh,17rem)] min-w-0 flex-1 touch-pan-y"
        >
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="size-full overflow-visible" aria-hidden="true">
            {lines.map((line) => (
              <line key={line} x1={0} x2={WIDTH} y1={(y(line) / 100) * HEIGHT} y2={(y(line) / 100) * HEIGHT} className="stroke-melk/30" vectorEffect="non-scaling-stroke" />
            ))}
            <polyline
              points={values.map((value, i) => `${(x(i) / 100) * WIDTH},${(y(value) / 100) * HEIGHT}`).join(" ")}
              className="fill-none stroke-vla"
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {active !== undefined && (
            <span className="pointer-events-none absolute inset-y-0 w-px bg-melk" style={{ left: `${x(active)}%` }} />
          )}
          <span
            className="pointer-events-none absolute size-4 -translate-1/2 rounded-full border-2 border-radijs bg-vla"
            style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%` }}
          />
        </div>
      </div>
      <div className="relative mt-3 ml-15 h-5 text-sm" aria-hidden="true">
        {months.map(({ month }, i) =>
          i % labelEvery === 0 ? (
            <span key={month} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(i)}%` }}>
              {monthName(month, true)}
              {(i === 0 || month.endsWith("-01") || labelEvery > 6) && ` ’${month.slice(2, 4)}`}
            </span>
          ) : null,
        )}
      </div>
    </figure>
  );
}

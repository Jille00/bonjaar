"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { WrappedStats } from "@/lib/wrapped/types";
import { Grocery } from "./groceries";
import { buildSlides, type Slide } from "./slides";

export function Story({ stats, example = false }: { stats: WrappedStats; example?: boolean }) {
  const slides = useMemo<Slide[]>(
    () => [
      {
        id: "start",
        label: "Begin",
        grocery: "jar",
        color: "bg-vla text-aubergine",
        content: (
          <>
            <h1 className="sign sign-narrow text-[clamp(3.6rem,min(15vw,22dvh),12rem)]">Jouw {stats.year} in kassabonnen</h1>
            <p className="max-w-xl text-[clamp(1.1rem,2.2vw,1.5rem)] leading-snug font-medium">
              {example
                ? "Dit is een voorbeeld met verzonnen boodschappen."
                : "Alles ligt klaar op de band."}
              {stats.missing > 0 &&
                ` ${stats.missing} ${stats.missing === 1 ? "bon kon" : "bonnen konden"} niet helemaal worden geladen, dus niet alles telt mee.`}
            </p>
          </>
        ),
      },
      ...buildSlides(stats, example),
    ],
    [stats, example],
  );
  const [{ index, back }, setPosition] = useState({ index: 0, back: false });

  const backButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const go = useCallback(
    (target: number) => {
      const last = slides.length - 1;
      const next = Math.min(Math.max(target, 0), last);
      // These buttons disappear at the ends, and the keyboard focus would be lost with them.
      if (next === last && document.activeElement === nextButton.current) backButton.current?.focus();
      if (next === 0 && document.activeElement === backButton.current) nextButton.current?.focus();
      setPosition((current) => (next === current.index ? current : { index: next, back: next < current.index }));
    },
    [slides.length],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight") go(index + 1);
      if (event.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const onTap = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a, button, form")) return;
    go(event.clientX < window.innerWidth * 0.3 ? index - 1 : index + 1);
  };

  const slide = slides[index];
  return (
    <main className={`flex h-dvh flex-col overflow-hidden transition-colors duration-500 ${slide.color}`}>
      <header className="flex items-center justify-between px-[6vw] pt-5">
        <Link href="/" className="sign text-2xl">
          Bonjaar
        </Link>
        {example && (
          <Link href="/#maken" className="font-bold underline underline-offset-4">
            Maak die van jou
          </Link>
        )}
      </header>

      <section
        key={slide.id}
        onClick={onTap}
        aria-live="polite"
        className={`flex min-h-0 flex-1 flex-col justify-center-safe gap-[min(4dvh,2.5rem)] overflow-y-auto px-[6vw] py-4 ${back ? "slide-in-back" : "slide-in"}`}
      >
        {slide.content}
      </section>

      <nav aria-label="Onderdelen" className="belt relative h-32 shrink-0 overflow-clip sm:h-36">
        <div
          className="belt-track absolute bottom-0 left-[6vw] flex h-full items-end"
          style={{ transform: `translateX(calc(${-index} * var(--spacing-belt)))` }}
        >
          {slides.map((item, i) => (
            <button
              key={item.id}
              type="button"
              // Most of these are out of sight. The arrow keys and the buttons on the right do the same.
              tabIndex={i === index ? 0 : -1}
              onClick={() => go(i)}
              aria-label={item.label}
              aria-current={i === index ? "step" : undefined}
              className={`flex w-belt shrink-0 cursor-pointer items-end pb-3 text-melk transition-opacity ${i === index ? "" : "opacity-45 hover:opacity-80"}`}
            >
              <Grocery kind={item.grocery} className="h-20 sm:h-24" />
            </button>
          ))}
        </div>
        <div className="absolute inset-y-0 right-0 flex items-center gap-2 bg-[#201a22] px-[max(1rem,3vw)] text-aubergine">
          <button
            ref={backButton}
            type="button"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="cursor-pointer rounded-full px-3 py-3 font-bold text-melk disabled:invisible"
          >
            Terug
          </button>
          <button
            ref={nextButton}
            type="button"
            onClick={() => go(index + 1)}
            disabled={index === slides.length - 1}
            className="cursor-pointer rounded-full bg-vla px-6 py-3 font-bold disabled:hidden"
          >
            {index === 0 ? "Start" : "Verder"}
          </button>
        </div>
      </nav>
    </main>
  );
}

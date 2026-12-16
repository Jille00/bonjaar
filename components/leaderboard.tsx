"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  BOARD_LABELS, BOARDS, formatScore, join, leave, loadLeaderboard, membership, report, reportedIds,
} from "@/lib/leaderboard/client";
import { pickScores, type Board, type Leaderboard } from "@/lib/leaderboard/rules";
import type { WrappedStats } from "@/lib/wrapped/types";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The slide of the story where people choose to take part. Nothing is sent before they do. */
export function JoinSlide({ stats, example }: { stats: WrappedStats; example: boolean }) {
  const [name, setName] = useState("");
  const [mine, setMine] = useState<Leaderboard["mine"]>(null);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const scores = pickScores(stats);

  useEffect(() => {
    const saved = membership();
    if (example || !saved) return;
    loadLeaderboard(stats.year)
      .then((leaderboard) => {
        setName(saved.name);
        setMine(leaderboard.mine);
      })
      // The form still works, so there is nothing to explain yet.
      .catch(() => {});
  }, [example, stats.year]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem(undefined);
    await action().catch((error) => setProblem(message(error)));
    setBusy(false);
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => setMine((await join(stats.year, name, scores)).mine));
  };

  return (
    <>
      <h2 className="sign text-[clamp(2.4rem,min(8vw,10dvh),6rem)]">
        {mine ? "Je staat op de ranglijst" : "Hoe sta jij ervoor?"}
      </h2>
      <dl className="grid max-w-3xl grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
        {BOARDS.map((board) => (
          <div key={board}>
            <dt className="font-bold">{BOARD_LABELS[board]}</dt>
            <dd>
              {mine?.[board] && <span className="sign block text-4xl sm:text-5xl">{mine[board]}e</span>}
              <span className={mine ? "text-lg" : "sign text-2xl"}>{formatScore(board, scores[board])}</span>
            </dd>
          </div>
        ))}
      </dl>
      {!example && (
        <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-3">
          <label htmlFor="display-name" className="text-lg leading-snug font-medium">
            Kies een naam voor op de ranglijst. Iedereen kan die naam en deze vier scores zien, dus gebruik
            liever niet je volledige naam.
          </label>
          <div className="flex flex-wrap gap-3">
            <input
              id="display-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={20}
              required
              autoComplete="off"
              className="min-w-0 flex-1 rounded-sm bg-melk px-4 py-3 text-lg"
            />
            <button disabled={busy} className="cursor-pointer rounded-full bg-aubergine px-6 py-3 font-bold text-melk disabled:opacity-60">
              {mine ? "Werk bij" : "Zet mij erop"}
            </button>
          </div>
          {problem && <p role="alert" className="font-bold">{problem}</p>}
        </form>
      )}
      <p className="flex flex-wrap gap-6 text-lg font-bold">
        <Link href={`/ranglijst?jaar=${stats.year}`} className="underline underline-offset-4">
          Bekijk de ranglijst
        </Link>
        {mine && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(async () => { await leave(); setMine(null); })}
            className="cursor-pointer underline underline-offset-4"
          >
            Haal mij eraf
          </button>
        )}
      </p>
    </>
  );
}

const pill = (selected: boolean) =>
  `cursor-pointer rounded-full px-5 py-2.5 font-bold ${selected ? "bg-vla text-aubergine" : "bg-melk/15 text-melk"}`;

/** The page with all boards, printed as one long receipt. */
export function LeaderboardView() {
  const [data, setData] = useState<Leaderboard>();
  const [latest, setLatest] = useState<number>();
  const [board, setBoard] = useState<Board>("visits");
  const [hidden, setHidden] = useState<string[]>([]);
  const [problem, setProblem] = useState<string>();

  const load = (year?: number) =>
    loadLeaderboard(year).then(
      (leaderboard) => {
        setData(leaderboard);
        setLatest(new Date().getFullYear());
        setHidden(reportedIds());
        setProblem(undefined);
      },
      (error) => setProblem(message(error)),
    );

  useEffect(() => {
    void load(Number(new URLSearchParams(window.location.search).get("jaar")) || undefined);
  }, []);

  const rows = data?.boards[board].filter((row) => !hidden.includes(row.id)) ?? [];
  const myId = membershipId(data);

  return (
    <>
      {latest && (
        <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Jaar">
          {[latest, latest - 1, latest - 2].map((year) => (
            <button key={year} type="button" aria-pressed={data?.year === year} onClick={() => void load(year)} className={pill(data?.year === year)}>
              {year}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lijst">
        {BOARDS.map((item) => (
          <button key={item} type="button" aria-pressed={item === board} onClick={() => setBoard(item)} className={pill(item === board)}>
            {BOARD_LABELS[item]}
          </button>
        ))}
      </div>

      <div className="receipt-paper mt-8 max-w-2xl bg-melk px-5 pt-6 text-aubergine sm:px-8" aria-live="polite">
        {problem && <p role="alert" className="text-lg font-bold">{problem}</p>}
        {!problem && !data && <p className="text-lg">De ranglijst wordt geladen.</p>}
        {!problem && data && rows.length === 0 && (
          <p className="text-lg">Nog niemand voor {data.year}. Maak je jaar en zet jezelf als eerste op de lijst.</p>
        )}
        {!problem && rows.length > 0 && (
          <ol>
            {rows.map((row) => (
              <li key={row.id} className={`-mx-2 flex items-center gap-3 px-2 py-2 sm:gap-5 ${row.id === myId ? "bg-vla" : ""}`}>
                <span className={`sign w-9 shrink-0 sm:w-12 tabular-nums ${row.rank <= 3 ? "text-4xl" : "text-xl"}`}>{row.rank}</span>
                <span className="min-w-0 flex-1 text-lg leading-tight font-bold wrap-break-word">{row.name}</span>
                <span className="shrink-0 text-lg tabular-nums">{formatScore(board, row.score)}</span>
                <button
                  type="button"
                  disabled={row.id === myId}
                  aria-label={`Meld de naam ${row.name}`}
                  onClick={() => {
                    const question = `‘${row.name}’ melden? Je ziet de naam daarna niet meer.`;
                    if (!data || !window.confirm(question)) return;
                    report(data.year, row.id).then(
                      () => setHidden(reportedIds()),
                      (error) => setProblem(message(error)),
                    );
                  }}
                  className="shrink-0 cursor-pointer text-sm underline underline-offset-2 disabled:invisible"
                >
                  Meld
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
      {data && data.people > 0 && (
        <p className="mt-6 max-w-2xl">
          {data.people === 1 ? "1 deelnemer" : `${data.people.toLocaleString("nl-NL")} deelnemers`}. De scores komen van
          de telefoons en browsers van de deelnemers. Wij kunnen ze niet controleren.
        </p>
      )}
    </>
  );
}

/** Only known in the browser, and only useful once there are rows to compare it with. */
const membershipId = (data?: Leaderboard) => (data ? membership()?.id : undefined);

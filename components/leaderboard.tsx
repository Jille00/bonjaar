"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useMemo, useState, type FormEvent } from "react";
import { browser } from "react-dom";
import { leaveGroup, loadGroup, myGroups, myPlaceIn, refreshGroup, reportMember } from "@/lib/groups/client";
import { cleanCode, type GroupBoard } from "@/lib/groups/rules";
import {
  BOARD_LABELS, BOARDS, formatScore, join, leave, loadLeaderboard, membership, report, reportedIds,
} from "@/lib/leaderboard/client";
import { cleanYear, pickScores, type Board, type Leaderboard, type Row } from "@/lib/leaderboard/rules";
import { computeStats } from "@/lib/wrapped/stats";
import type { WrappedStats } from "@/lib/wrapped/types";
import { GroupHeader, NewGroup } from "./groups";
import { useOwnReceipts } from "./own-receipts";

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
              <span className={mine ? "text-lg" : "sign text-2xl"}>
                {board === "goodScoreShare" && stats.choices.goodScoreShare === null
                  ? "Nog niet bekend"
                  : formatScore(board, scores[board])}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {!example && (
        <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-3">
          <label htmlFor="display-name" className="text-lg leading-snug font-medium">
            Kies een naam voor op de ranglijst. Iedereen kan die naam en deze zeven scores zien, dus gebruik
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
        <Link href={`/ranglijst?jaar=${stats.year}&groep=nieuw`} className="underline underline-offset-4">
          Speel tegen vrienden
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

type View = { kind: "public" } | { kind: "new" } | { kind: "group"; code: string };

const PUBLIC: View = { kind: "public" };
const defaultYear = () => new Date(Date.now() - 31 * 86_400_000).getFullYear();

/**
 * The public boards and those of someone's groups, printed as one long receipt. Only renders in the
 * browser, because it depends on the address and on what is saved there.
 */
export function LeaderboardView() {
  use(browser("The groups and reported names are in localStorage."));
  const receipts = useOwnReceipts();
  const stats = useMemo(() => (receipts.status === "ready" ? computeStats(receipts.payload) : null), [receipts]);
  const params = useSearchParams();
  const [view, setView] = useState<View>(() => {
    const code = cleanCode(params.get("groep"));
    return params.get("groep") === "nieuw" ? { kind: "new" } : code ? { kind: "group", code } : PUBLIC;
  });
  const [year, setYear] = useState(() => cleanYear(params.get("jaar")) ?? defaultYear());
  const [data, setData] = useState<Leaderboard | GroupBoard>();
  const [board, setBoard] = useState<Board>("visits");
  const [hidden, setHidden] = useState(reportedIds);
  const [problem, setProblem] = useState<string>();

  const show = (next: View, nextYear: number, loaded?: Leaderboard | GroupBoard) => {
    // A new object, so that the list also loads again when nothing else changed.
    setView({ ...next });
    setYear(nextYear);
    setData(loaded);
    setProblem(undefined);
    // So that reloading or sharing the address shows the same list.
    const group = { public: "", new: "&groep=nieuw", group: next.kind === "group" ? `&groep=${next.code}` : "" }[next.kind];
    window.history.replaceState(null, "", `/ranglijst?jaar=${nextYear}${group}`);
  };

  useEffect(() => {
    if (view.kind === "new") return;
    let isCurrent = true;
    const load = async () => {
      if (view.kind === "public") return loadLeaderboard(year);
      // The group itself can still be shown when the new scores don't arrive.
      if (stats) await refreshGroup(view.code, stats.year, pickScores(stats)).catch(() => {});
      return loadGroup(view.code, year);
    };
    load().then(
      (loaded) => isCurrent && setData(loaded),
      (error) => isCurrent && setProblem(message(error)),
    );
    return () => {
      isCurrent = false;
    };
  }, [view, year, stats]);

  const latest = new Date().getFullYear();
  const recent = [latest, latest - 1, latest - 2];
  // The address can ask for an older year, which should then be visible as the selected one.
  const years = recent.includes(year) ? recent : [...recent, year];
  const group = data && "group" in data ? data.group : null;
  const groups = myGroups();
  const myId = view.kind === "group" ? myPlaceIn(view.code)?.id : membership()?.id;
  const rows = data?.boards[board].filter((row) => !hidden.includes(row.id)) ?? [];
  const onJoined = (joined: GroupBoard) => show({ kind: "group", code: joined.group.code }, joined.year, joined);

  const onLeave = () => {
    if (view.kind !== "group" || !window.confirm("De groep verlaten? Je naam en scores verdwijnen eruit.")) return;
    leaveGroup(view.code).then(() => show(PUBLIC, year), (error) => setProblem(message(error)));
  };
  const onReport = (row: Row) => {
    if (!window.confirm(`‘${row.name}’ melden? Je ziet de naam daarna niet meer.`)) return;
    const reporting = view.kind === "group" ? reportMember(view.code, row.id) : report(year, row.id);
    reporting.then(() => setHidden(reportedIds()), (error) => setProblem(message(error)));
  };

  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Met wie">
        <button type="button" aria-pressed={view.kind === "public"} onClick={() => show(PUBLIC, year)} className={pill(view.kind === "public")}>
          Iedereen
        </button>
        {groups.map(({ code, group: name }) => {
          const isOpen = view.kind === "group" && view.code === code;
          return (
            <button key={code} type="button" aria-pressed={isOpen} onClick={() => show({ kind: "group", code }, year)} className={pill(isOpen)}>
              {name}
            </button>
          );
        })}
        <button type="button" aria-pressed={view.kind === "new"} onClick={() => show({ kind: "new" }, year)} className={pill(view.kind === "new")}>
          {groups.length > 0 ? "Nieuwe groep" : "Met vrienden"}
        </button>
      </div>

      {view.kind === "new" && <NewGroup stats={stats} onJoined={onJoined} />}
      {group && <GroupHeader key={group.code} group={group} stats={stats} isMember={myId !== undefined} onJoined={onJoined} onLeave={onLeave} />}

      {view.kind !== "new" && (
        <>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Jaar">
            {years.map((item) => (
              <button key={item} type="button" aria-pressed={year === item} onClick={() => show(view, item)} className={pill(year === item)}>
                {item}
              </button>
            ))}
          </div>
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
                      onClick={() => onReport(row)}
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
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { inviteLink, joinGroup } from "@/lib/groups/client";
import type { GroupBoard } from "@/lib/groups/rules";
import { pickScores } from "@/lib/leaderboard/rules";
import type { WrappedStats } from "@/lib/wrapped/types";
import { isClosed } from "./share-image";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const Field = ({ id, label, value, onChange }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
}) => (
  <label htmlFor={id} className="flex flex-col gap-1 font-bold">
    {label}
    <input
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      minLength={2}
      maxLength={20}
      required
      autoComplete="off"
      className="rounded-sm bg-melk px-4 py-3 text-lg font-medium text-aubergine"
    />
  </label>
);

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex-1 bg-sla p-6 text-aubergine">
    <h2 className="sign text-3xl">{title}</h2>
    {children}
  </section>
);

function GroupForm({ stats, code, button, onJoined }: {
  stats: WrappedStats;
  /** Joins this group. Without one, people either type a code or name a new group. */
  code?: string;
  button: "Doe mee" | "Maak groep";
  onJoined: (board: GroupBoard) => void;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const isNew = button === "Maak groep";
  const id = isNew ? "new" : "join";

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem(undefined);
    const goal = isNew ? { groupName: target } : { code: code ?? target };
    await joinGroup(goal, name, stats.year, { [stats.year]: pickScores(stats) }).then(
      onJoined,
      (error) => setProblem(message(error)),
    );
    setBusy(false);
  };

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
      {!code && <Field id={`${id}-target`} label={isNew ? "Naam van de groep" : "Code"} value={target} onChange={setTarget} />}
      <Field id={`${id}-name`} label="Jouw naam in de groep" value={name} onChange={setName} />
      <button disabled={busy} className="cursor-pointer self-start rounded-full bg-aubergine px-6 py-3 font-bold text-melk disabled:opacity-60">
        {button}
      </button>
      {problem && <p role="alert" className="font-bold">{problem}</p>}
    </form>
  );
}

const WhatIsShared = () => (
  <p className="max-w-2xl text-lg leading-snug font-medium">
    Iedereen met de code ziet je naam en je zeven scores. Open je de groep later opnieuw, dan werken we je scores bij.
    Je staat er niet mee op de openbare ranglijst.
  </p>
);

const NeedsReceipts = () => (
  <p className="max-w-2xl text-lg leading-snug font-medium">
    Om mee te doen heb je eerst je jaaroverzicht nodig.{" "}
    <Link href="/#maken" className="font-bold underline underline-offset-4">Maak je jaar</Link> en kom dan terug. In de
    iPhone-app doe je mee met de code.
  </p>
);

/** Where people make a group or join one with a code. */
export function NewGroup({ stats, onJoined }: { stats: WrappedStats | null; onJoined: (board: GroupBoard) => void }) {
  return (
    <div className="mt-8 flex flex-col gap-6">
      <h2 className="sign text-[clamp(2rem,6vw,4rem)]">Wie van je vrienden wint?</h2>
      {stats ? (
        <>
          <WhatIsShared />
          <div className="flex max-w-4xl flex-col gap-4 sm:flex-row">
            <Block title="Maak een groep"><GroupForm stats={stats} button="Maak groep" onJoined={onJoined} /></Block>
            <Block title="Ik heb een code"><GroupForm stats={stats} button="Doe mee" onJoined={onJoined} /></Block>
          </div>
        </>
      ) : (
        <NeedsReceipts />
      )}
    </div>
  );
}

/** Above the board of a group: how to invite people, how to join, and how to leave. */
export function GroupHeader({ group: { code, name }, stats, isMember, onJoined, onLeave }: {
  group: GroupBoard["group"];
  stats: WrappedStats | null;
  isMember: boolean;
  onJoined: (board: GroupBoard) => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState<"yes" | "failed">();
  const invite = async () => {
    const url = inviteLink(code);
    const text = `Doe mee met ${name} op Bonjaar. De code is ${code}.`;
    if (window.matchMedia("(pointer: coarse)").matches && navigator.share) {
      const isDone = await navigator.share({ text, url }).then(() => true, isClosed);
      if (isDone) return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`).then(() => setCopied("yes"), () => setCopied("failed"));
  };
  return (
    <div className="mt-8 flex flex-col gap-4">
      <h2 className="sign text-[clamp(2rem,6vw,4rem)]">{name}</h2>
      <p className="text-lg font-medium">
        Code: <strong className="tracking-wider">{code.slice(0, 4)}-{code.slice(4)}</strong>
      </p>
      {isMember ? (
        <p className="flex flex-wrap items-center gap-x-6 gap-y-3 text-lg font-bold">
          <button type="button" onClick={() => void invite()} className="cursor-pointer rounded-full bg-sla px-6 py-3 text-aubergine">
            {copied === "yes" ? "Uitnodiging gekopieerd" : "Nodig vrienden uit"}
          </button>
          <button type="button" onClick={onLeave} className="cursor-pointer underline underline-offset-4">Verlaat de groep</button>
          {copied === "failed" && <span role="alert" className="w-full">Kopiëren lukte niet. Stuur je vrienden de code hierboven.</span>}
        </p>
      ) : stats ? (
        <>
          <WhatIsShared />
          <div className="flex max-w-md"><Block title="Doe mee"><GroupForm stats={stats} code={code} button="Doe mee" onJoined={onJoined} /></Block></div>
        </>
      ) : (
        <NeedsReceipts />
      )}
    </div>
  );
}

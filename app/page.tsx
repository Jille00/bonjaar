import Link from "next/link";
import { Grocery, type GroceryKind } from "@/components/groceries";
import { EXTENSION_URL } from "@/lib/site";

const ON_THE_BELT: GroceryKind[] = ["milk", "carrot", "bread", "can", "bottle", "cheese", "box", "jar", "divider"];

export default function Home() {
  return (
    <main>
      <section className="flex min-h-dvh flex-col">
        <p className="sign px-[6vw] pt-5 text-2xl">Bonjaar</p>
        <div className="flex flex-1 flex-col justify-center gap-8 px-[6vw] py-10">
          <h1 className="sign sign-narrow text-[clamp(3.4rem,min(14.5vw,20dvh),12rem)]">
            Een jaar boodschappen op de band
          </h1>
          <p className="max-w-xl text-[clamp(1.15rem,2.2vw,1.5rem)] leading-snug font-medium">
            Zie wat je bij Albert Heijn het vaakst kocht, wanneer je ging en hoeveel korting je pakte.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 text-lg font-bold">
            <Link href="/voorbeeld" className="rounded-full bg-aubergine px-7 py-4 text-melk">
              Bekijk het voorbeeld
            </Link>
            <a href="#maken" className="underline underline-offset-4">
              Maak die van jou
            </a>
          </div>
        </div>
        <div className="belt flex h-36 items-end justify-between gap-6 overflow-hidden px-[6vw] pb-3">
          {ON_THE_BELT.map((kind) => (
            <Grocery key={kind} kind={kind} className="h-24 shrink-0" />
          ))}
        </div>
      </section>

      <section id="maken" className="bg-melk px-[6vw] py-24">
        <h2 className="sign text-[clamp(2.4rem,7vw,5.5rem)]">Maak die van jou</h2>
        <ol className="mt-12 grid max-w-5xl gap-10 text-lg leading-snug md:grid-cols-3">
          <li>
            <h3 className="sign text-3xl">1. Installeer</h3>
            <p className="mt-3">
              {EXTENSION_URL ? (
                <>
                  Zet de{" "}
                  <a href={EXTENSION_URL} className="font-bold underline underline-offset-4">
                    Bonjaar-extensie
                  </a>{" "}
                  in Chrome op je computer.
                </>
              ) : (
                "De Bonjaar-extensie voor Chrome staat binnenkort in de Chrome Web Store."
              )}
            </p>
          </li>
          <li>
            <h3 className="sign text-3xl">2. Log in</h3>
            <p className="mt-3">Log in op ah.nl, zoals je altijd doet. Wij zien je wachtwoord niet.</p>
          </li>
          <li>
            <h3 className="sign text-3xl">3. Maak je jaar</h3>
            <p className="mt-3">
              Klik in de extensie op ‘Maak mijn jaar’. Met 200 bonnen duurt dat ongeveer een minuut.
            </p>
          </li>
        </ol>
      </section>

      <section className="bg-spinazie px-[6vw] py-24 text-melk">
        <h2 className="sign max-w-[16ch] text-[clamp(2.4rem,7vw,5.5rem)]">
          Je bonnen blijven in je browser
        </h2>
        <div className="mt-8 max-w-2xl space-y-4 text-lg leading-relaxed">
          <p>
            De extensie haalt je bonnen op met je eigen ah.nl-login en geeft ze door aan deze site, in
            je eigen browser. Daar rekenen we alles uit. We sturen je bonnen niet naar een server en
            bewaren ze niet. Sluit je Chrome, dan zijn ze weg. Alleen als je daar zelf voor kiest, sturen
            we iets door: je naam en vier scores voor een ranglijst, of de prijzen van je producten.
          </p>
          <p>
            Alleen aankopen waarbij je je Bonuskaart scande tellen mee. Online bestellingen zitten er
            nog niet in.
          </p>
        </div>
      </section>

      <footer className="flex flex-wrap justify-between gap-x-10 gap-y-4 bg-aubergine px-[6vw] py-10 text-melk">
        <p className="max-w-2xl">
          Bonjaar is een onafhankelijk project en is niet verbonden aan Albert Heijn.
        </p>
        <nav className="flex gap-6 font-bold underline underline-offset-4">
          <Link href="/prijzen">Prijzen</Link>
          <Link href="/ranglijst">Ranglijst</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </main>
  );
}

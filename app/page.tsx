import type { Metadata } from "next";
import Link from "next/link";
import { Grocery, type GroceryKind } from "@/components/groceries";
import { APP_STORE_ID, APP_STORE_URL, EXTENSION_URL } from "@/lib/site";

const ON_THE_BELT: GroceryKind[] = ["milk", "carrot", "bread", "can", "bottle", "cheese", "box", "jar", "divider"];

/** Safari on an iPhone shows a banner with the app. */
export const metadata: Metadata = { itunes: { appId: APP_STORE_ID } };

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
            <a href={APP_STORE_URL} className="rounded-full bg-aubergine px-7 py-4 text-melk">
              Download in de App Store
            </a>
            <Link href="/voorbeeld" className="underline underline-offset-4">
              Bekijk het voorbeeld
            </Link>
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
        <h3 className="sign mt-12 text-4xl">Op je iPhone</h3>
        <p className="mt-4 max-w-2xl text-lg leading-snug">
          Download de app en log in bij Albert Heijn. Je ziet dan al je jaren, zolang je bonnen nog in je
          account staan.
        </p>
        <a
          href={APP_STORE_URL}
          className="mt-6 inline-block rounded-full bg-aubergine px-7 py-4 text-lg font-bold text-melk"
        >
          Download in de App Store
        </a>
        <h3 className="sign mt-16 text-4xl">Op je computer</h3>
        <ol className="mt-8 grid max-w-5xl gap-10 text-lg leading-snug md:grid-cols-3">
          <li>
            <h4 className="sign text-2xl">1. Installeer</h4>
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
            <h4 className="sign text-2xl">2. Log in</h4>
            <p className="mt-3">Log in op ah.nl, zoals je altijd doet. Wij zien je wachtwoord niet.</p>
          </li>
          <li>
            <h4 className="sign text-2xl">3. Maak je jaar</h4>
            <p className="mt-3">
              Klik in de extensie op ‘Maak mijn jaar’. Met 200 bonnen duurt dat ongeveer een minuut.
            </p>
          </li>
        </ol>
      </section>

      <section className="bg-spinazie px-[6vw] py-24 text-melk">
        <h2 className="sign max-w-[16ch] text-[clamp(2.4rem,7vw,5.5rem)]">
          Je bonnen blijven bij jou
        </h2>
        <div className="mt-8 max-w-2xl space-y-4 text-lg leading-relaxed">
          <p>
            De app bewaart je bonnen alleen op je telefoon, tot je ze wist. Wij krijgen ze niet.
          </p>
          <p>
            De extensie haalt je bonnen op met je eigen ah.nl-login en geeft ze door aan deze site, in
            je eigen browser. Daar rekenen we alles uit. We sturen je bonnen niet naar een server en
            bewaren ze niet. Sluit je Chrome, dan zijn ze weg.
          </p>
          <p>
            Alleen als je daar zelf voor kiest, sturen we iets door: je naam en zeven scores voor een
            ranglijst, of de prijzen van je producten.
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

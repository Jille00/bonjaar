import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy | Bonjaar",
  description: "Wat Bonjaar met je kassabonnen doet, op deze site, in de extensie en in de app voor iPhone en Android.",
};

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="sign text-3xl">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-melk px-[6vw] pt-5 pb-24">
      <Link href="/" className="sign text-2xl">
        Bonjaar
      </Link>
      <article className="mt-16 max-w-2xl text-lg leading-relaxed">
        <h1 className="sign text-[clamp(2.6rem,8vw,5.5rem)]">Privacy</h1>
        <p className="mt-8">
          Bonjaar maakt een jaaroverzicht van je kassabonnen. Dat gebeurt in je eigen browser of op je
          eigen telefoon. Wij krijgen je bonnen niet te zien. Alleen als je daar zelf voor kiest, krijgen
          we iets: je gekozen naam en zeven scores voor de ranglijst of een groep vrienden, of de prijzen van je producten.
        </p>

        <Part title="Wat de extensie leest">
          <p>
            Pas als je akkoord gaat en op ‘Maak mijn jaar’ klikt, leest de extensie je kassabonnen op
            ah.nl, van het gekozen jaar en als je wilt ook van het jaar ervoor: de datum en tijd, het adres van de winkel, het totaalbedrag, de korting en de producten met aantal en
            bedrag. Daarna zoekt ze bij ah.nl de naam en categorie van die producten op.
          </p>
          <p>
            Ze gebruikt daarvoor de login die al in je browser staat. Je wachtwoord en inlogcookies
            leest of bewaart ze niet. Ze verandert niets aan je account.
          </p>
        </Part>

        <Part title="Waar je bonnen blijven">
          <p>
            De extensie bewaart je bonnen in het werkgeheugen van Chrome en geeft ze daar door aan deze
            site, die het overzicht in je browser uitrekent. De bonnen zelf worden niet naar ons of naar
            anderen gestuurd. Ze verdwijnen als je Chrome afsluit of in de extensie op ‘Wis mijn bonnen’ klikt.
          </p>
          <p>
            Alleen je keuzes en je akkoord blijven in de extensie staan, tot je haar verwijdert.
            De deelafbeelding wordt op je eigen apparaat gemaakt. Jij bepaalt of je die deelt.
          </p>
        </Part>

        <Part title="De app voor iPhone en Android">
          <p>
            In de app log je in op de echte pagina van Albert Heijn. De app leest daarna dezelfde
            gegevens als de extensie, maar dan van al je kassabonnen. Je wachtwoord bewaren we niet en je
            login wissen we zodra dat scherm sluit.
          </p>
          <p>
            Je bonnen staan versleuteld op je telefoon en komen niet in je reservekopie. De bonnen zelf
            worden niet naar ons of naar anderen gestuurd. Met ‘Wis alle bonnen’ of door de app te verwijderen zijn
            ze weg.
          </p>
        </Part>

        <Part title="De ranglijst">
          <p>
            Meedoen is een keuze. Doe je mee, dan bewaren we de naam die je kiest en per jaar zeven
            scores: hoe vaak je aan de kassa stond, in hoeveel winkels, je kortingspercentage, het
            aantal verschillende producten, welk deel van je boodschappen Nutri-Score A of B heeft, welk deel
            biologisch is en hoeveel tasjes je kocht. Iedereen kan die zien. Je bedragen, je winkels en je
            producten sturen we niet mee.
          </p>
          <p>
            Je staat erop tot je op ‘Haal mij eraf’ klikt. Dan wissen we je naam en scores van alle
            jaren. De sleutel daarvoor staat alleen in je browser of op je telefoon. Op een iPhone
            blijft hij bewaard als je de app verwijdert, zodat je jezelf later nog van de lijst kunt halen. Op
            Android verdwijnt hij samen met de app, dus haal jezelf er dan eerst af. Dat geldt ook voor
            groepen. Ben je de sleutel kwijt, mail ons dan.
          </p>
        </Part>

        <Part title="Groepen met vrienden">
          <p>
            Maak je een groep of doe je mee met een code, dan bewaren we de naam van de groep, jouw naam daarin en
            per jaar dezelfde zeven scores. Iedereen met de code kan die zien. Open je de groep later opnieuw, dan
            werken we je scores bij.
          </p>
          <p>
            Een groep staat los van de openbare ranglijst en van je andere groepen. Met ‘Verlaat de groep’ wissen we je
            naam en scores. Een groep die 400 dagen niet is gebruikt, verdwijnt vanzelf.
          </p>
        </Part>

        <Part title="Prijzen delen">
          <p>
            Ook dit is een keuze. Klik je op ‘Deel prijzen’, dan sturen we per product en per maand de naam,
            het productnummer, de categorie en de prijs. Datums, aantallen, winkels en je naam sturen we niet mee.
          </p>
          <p>
            We tellen alleen hoe vaak elke prijs is gedeeld. Wie wat deelde, bewaren we niet, dus we kunnen je
            prijzen er later ook niet uithalen. Een prijs is pas zichtbaar als minstens drie mensen hem deelden.
          </p>
          <p>
            Om niemand dubbel te tellen, bewaren we bij een willekeurige code welke maanden zijn gedeeld.
            Die code staat in je browser of app, hoort niet bij je naam op de ranglijst en is niet gekoppeld aan de
            prijzen.
          </p>
        </Part>

        <Part title="Misbruik voorkomen">
          <p>
            Voor de ranglijst, de groepen en het delen van prijzen gebruiken we een onherkenbaar gemaakte versie van je
            IP-adres om te tellen hoe vaak iemand iets opvraagt of stuurt. Die verdwijnt binnen een dag, behalve als je een
            naam meldt. Dan bewaren we hem bij die melding, zodat iedereen één keer telt. Kies je een
            andere naam nadat je naam is gemeld, dan bewaren we de oude naam met de meldingen, zodat die niet
            zomaar terugkomt. Haal je jezelf eraf, dan verdwijnt ook die. De gegevens van de
            ranglijst, de groepen en de gedeelde prijzen staan bij Upstash, onze databaseleverancier. Ze gaan
            altijd over een beveiligde verbinding.
          </p>
        </Part>

        <Part title="Deze site">
          <p>
            We plaatsen geen cookies en gebruiken geen statistieken of advertenties. Zoals bij elke
            site verwerkt onze hostingpartij technische gegevens, zoals je IP-adres, om de pagina te
            kunnen tonen en misbruik tegen te gaan.
          </p>
        </Part>

        <Part title="Regels van de Chrome Web Store">
          <p>
            Bonjaar gebruikt de gelezen gegevens alleen voor jouw jaaroverzicht, en voor de ranglijst, groepen en
            gedeelde prijzen als je daaraan meedoet. We verkopen ze
            niet en gebruiken ze niet voor advertenties of kredietbeoordeling. Het gebruik van deze
            gegevens voldoet aan het gebruikersgegevensbeleid van de Chrome Web Store, inclusief de
            vereisten voor beperkt gebruik (Limited Use).
          </p>
        </Part>

        <Part title="Vragen">
          <p>
            {CONTACT_EMAIL && (
              <>
                Mail naar{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold underline underline-offset-4">
                  {CONTACT_EMAIL}
                </a>
                .{" "}
              </>
            )}
            Je kunt ook een klacht indienen bij de Autoriteit Persoonsgegevens. Voor de gegevens die
            Albert Heijn over je bewaart, moet je bij Albert Heijn zijn. Bonjaar is niet aan Albert
            Heijn verbonden.
          </p>
        </Part>
      </article>
    </main>
  );
}

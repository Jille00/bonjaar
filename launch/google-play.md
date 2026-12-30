# Google Play

Texts for the first Android version, 1.3. The images are in `google-play/` and show made-up receipts and friends. The CBS line in the price chart is real. Limits and form questions were checked on 30 December 2026.

## Winkelvermelding

**App-naam** (30 tekens)

Bonjaar: jaar in kassabonnen

**Korte beschrijving** (80 tekens)

Je kassabonnen als jaaroverzicht, met je prijzen, je winkels en een ranglijst.

**Volledige beschrijving** (4000 tekens)

Hoe vaak stond jij dit jaar aan de kassa? Bonjaar maakt van je kassabonnen van Albert Heijn een jaaroverzicht om doorheen te tikken.

JE ZIET
• hoe vaak je ging, en op welke dag en welk uur je het liefst gaat
• al je winkels op de kaart van Nederland
• de producten die het vaakst op je band lagen
• waar je geld heen ging en hoeveel korting je pakte
• of je vaste boodschappen duurder of goedkoper werden
• welk type je bent: bonusjager, vroege vogel of toch een gewoontedier?

ALLE JAREN
Log in op de pagina van Albert Heijn en haal al je bonnen op. Daarna bekijk je ook eerdere jaren, zolang je bonnen nog in je account staan. Later haal je alleen de nieuwe op.

MIJN DATA
Zoek op wat je kocht, per product en per bon. Je ziet ook je uitgaven per maand, per schap, per winkel en per merk, en hoeveel van je boodschappen biologisch is of Nutri-Score A of B heeft.

PRIJZEN
Volg wat een mandje van € 100 je door de jaren heen kost, per schap en per product. Deel je prijzen als je wilt, zonder naam, en zie samen met anderen hoe hard de boodschappen stijgen. De cijfers van het CBS staan ernaast.

RANGLIJST
Doe mee als je wilt. Je kiest zelf een naam, en alleen die naam en zeven scores komen op de lijst. Je bedragen, winkels en producten niet. Je haalt jezelf er altijd weer af.

MET VRIENDEN
Maak een groep, deel de code en zie wie het vaakst aan de kassa stond.

JE BONNEN BLIJVEN OP JE TELEFOON
Bonjaar stuurt je bonnen nergens heen. Je logt in op de pagina van Albert Heijn zelf en we bewaren je wachtwoord niet. Je wist alle bonnen op je telefoon met één knop.

GOED OM TE WETEN
• Je hebt een account bij Albert Heijn nodig. Zonder account kun je het voorbeeld bekijken.
• Alleen aankopen in de winkel waarbij je je Bonuskaart scande tellen mee. Online bestellingen niet.

Bonjaar is een onafhankelijk project en is niet verbonden aan Albert Heijn.

**Releaseopmerkingen**

De eerste versie van Bonjaar voor Android.

**Instellingen**

- Standaardtaal: Nederlands
- App of game: app. Gratis. Landen: alleen Nederland, want de app leest bonnen van ah.nl
- Categorie: Winkelen
- Website: `https://bonjaar.vercel.app`
- Privacybeleid: `https://bonjaar.vercel.app/privacy`

## Afbeeldingen

| Bestand | Waarvoor | Alt-tekst |
|---|---|---|
| `icon-512.png` | App-icoon | |
| `feature-1024x500.png` | Functieafbeelding | Bonjaar: jouw jaar in kassabonnen, met boodschappen op een lopende band |
| `1.png` | Telefoon | 143 keer aan de kassa, gemiddeld elke 2,4 dagen |
| `2.png` | Telefoon | Prijzen: wat je vaste boodschappen kosten, met een grafiek naast de cijfers van het CBS |
| `3.png` | Telefoon | Ranglijst van een groep vrienden, met het aantal kassabezoeken |
| `4.png` | Telefoon | Kaart van Nederland met de acht winkels die je bezocht |
| `5.png` | Telefoon | De vijf producten die het vaakst op je band lagen |
| `6.png` | Telefoon | Dit jaar vergeleken met vorig jaar, in een tabel |
| `7.png` | Telefoon | Jouw type: het gewoontedier |
| `8.png` | Telefoon | Overzicht met al je jaren, je prijzen, je data en de ranglijst |

## App-toegang

Choose: all or some functionality is restricted. Google needs a way in, and the example is that way. Leave the username and password empty if the form allows it.

> Name: Example without an account
>
> Full use needs a personal customer account at Albert Heijn, a Dutch supermarket, with a loyalty card and two-step verification. We can't provide a test account. The complete story works without one:
> 1. Open the app and tap "Bekijk het voorbeeld" (View the example). It uses made-up receipts.
> 2. Tap "Start" and then "Verder" (Next) to go through all cards, including the map, prices, leaderboard and share image.
> 3. On the prices card, tap "Bekijk alle prijzen" (View all prices). On the leaderboard card, tap "Bekijk de ranglijst" (View the leaderboard).
>
> "Akkoord, haal mijn bonnen op" opens Albert Heijn's own login page (ah.nl) in a web view that can't leave ah.nl. The address is shown above it. After login, the app reads the person's own receipts in that same session. The app doesn't read or save the password, and the session is removed when the screen closes. Receipts are saved only on the phone, encrypted and outside of backups. "Wis alle bonnen" in the menu deletes them.
>
> Joining the leaderboard or a group is optional. Names are filtered, and every name of someone else has a flag button to report it.
>
> Bonjaar is an independent project. It isn't affiliated with or endorsed by Albert Heijn, and doesn't use its logo.

## Gegevensveiligheid

The receipts never leave the phone, so they don't count as collected. What people choose to share does.

- Does the app collect or share required user data types? **Yes**
- Is all data encrypted in transit? **Yes**
- Account creation: **the app doesn't let people create an account.** A name on the leaderboard has no login. If Google sees it as an account after all, the way to delete it is "Haal mij van de ranglijst" in the app, or a message to the address on the privacy page.
- Can people ask for their data to be deleted? **Yes**, for the leaderboard and groups. Shared prices can't be deleted, because nothing connects them to a person. The privacy page says so.

| Type | What it is | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|---|
| Personal info: Name | The chosen name on the leaderboard or in a group | Yes | No | Yes | App functionality |
| Personal info: User IDs | The random codes behind an entry and behind the shared months | Yes | No | Yes | App functionality |
| Financial info: Purchase history | The seven scores, and product prices per month | Yes | No | Yes | App functionality |
| App activity: Other user-generated content | The name of a group | Yes | No | Yes | App functionality |
| Device or other IDs | A hash of the IP address, against abuse | Yes | No | No | Fraud prevention, security and compliance |

None of it is only processed for a moment (ephemeral). "Shared" is No because other people only see what someone chose to show them, and Upstash and Vercel work for us as service providers.

Opening the leaderboard or everyone's prices already sends an IP address, also without joining. That's why the last one isn't optional.

## Andere vragen in Play Console

- **Ads:** no ads.
- **Advertising ID:** no.
- **Target audience:** 16 and older. Don't pick younger groups: then the rules for children's apps apply.
- **Content rating:** category "All other app types". No violence, sex, language, drugs or gambling. People can see each other's chosen names, so answer **Yes** to questions about users who interact or exchange content. Names can be reported and are filtered. The app doesn't share a location.
- **Financial features:** none.
- **Health features:** none.
- **Government app:** no.
- **News app:** no.

## Gesloten test

A new personal account needs a closed test with at least 12 people who stay opted in for 14 days in a row.

1. Make a closed test, upload `app-release.aab` (see `android/README.md`) and add a list with the Google addresses of at least 15 people.
2. Send them the opt-in link. They need an Android phone, and the same Google account on it.
3. Keep notes of what they say and what changed. Google asks about that when you apply for production.

Message for testers:

> Hoi! Ik heb Bonjaar gemaakt: een jaaroverzicht van je kassabonnen van Albert Heijn. De Android-versie is bijna klaar en ik zoek mensen die hem willen testen. Google vraagt dat testers 14 dagen achter elkaar meedoen.
>
> Wil je helpen? Stuur me dan het Gmail-adres dat op je telefoon staat. Je krijgt een link. Klik op meedoen, installeer de app, probeer hem uit en laat hem minstens twee weken staan. Alles wat gek is of niet werkt, hoor ik graag.
>
> Je bonnen blijven op je telefoon, ik krijg ze niet te zien.

## Als de app openbaar is

- Add the Google Play link next to the App Store link in `app/page.tsx` and `lib/site.ts`.
- Change "In de iPhone-app doe je mee met de code" in `components/groups.tsx`.

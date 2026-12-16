# Chrome Web Store listing

## Store listing tab

- **Language:** Nederlands
- **Title:** Bonjaar (from the manifest)
- **Images:** `screenshot-1` to `screenshot-5` (1280 x 800) and the small promo tile `promo-440x280.png`. The icon is in the zip.

**Description**

> Maak een jaaroverzicht van je eigen kassabonnen van ah.nl.
>
> Zie hoe vaak je boodschappen deed, op welk moment je meestal ging, welke producten het vaakst op de band lagen en hoeveel korting je pakte. Aan het eind krijg je een afbeelding om te delen, zonder bedragen, winkel of tijden.
>
> Zo werkt het:
> 1. Log in op ah.nl.
> 2. Klik op het icoon van Bonjaar en kies ‘Maak mijn jaar’.
> 3. Laat het tabblad open staan. Met 200 bonnen duurt het ongeveer een minuut. Vergelijk je met het jaar ervoor, dan duurt het langer.
>
> Je bonnen blijven in je browser en verdwijnen als je Chrome afsluit. Op de site kun je er zelf voor kiezen om scores of prijzen te delen. Anders krijgen wij niets.
>
> Alleen aankopen waarbij je je Bonuskaart scande tellen mee. Online bestellingen zitten er nog niet in.
>
> Bonjaar is een onafhankelijk project en is niet verbonden aan Albert Heijn.

## Privacy tab

**Single purpose**

> Bonjaar makes a year in review from the user's own receipts on ah.nl.

**Permission justifications**

| Permission | Text |
|---|---|
| `scripting` | Runs the script that reads the user's receipts in their open ah.nl tab, only after they click "Maak mijn jaar". |
| `storage` | Keeps the receipts in memory until Chrome closes so the result page can show them, and remembers the chosen year and the user's consent. |
| Host `https://www.ah.nl/*` | The receipts are on ah.nl and are read with the user's existing session. |
| Host of the Bonjaar site (content script) | Passes the receipts to the Bonjaar page in the same browser, which shows the year in review. |

**Remote code:** No, I am not using remote code.

**Data usage:** local processing also has to be disclosed. Suggested boxes, to compare with the wording in the dashboard:

- Website content: receipts with products, amounts and discounts.
- Financial and payment information: the receipts hold purchase history and amounts. No payment details are read.

Don't tick authentication information: the browser adds the session itself, and the extension never reads the password or cookies.

Then confirm the three statements on selling, unrelated use and creditworthiness. All three are true for this version.

**Privacy policy URL:** `https://bonjaar.vercel.app/privacy`

## Test instructions tab

> The extension needs an Albert Heijn (ah.nl) customer account with in-store receipts, so we cannot provide a test login. A full example of the result, with made-up data, is at https://bonjaar.vercel.app/voorbeeld.
>
> With an account: log in on https://www.ah.nl, click the Bonjaar icon, accept the consent screen and click "Maak mijn jaar". The extension reads the receipts and opens https://bonjaar.vercel.app/jaar with the result.

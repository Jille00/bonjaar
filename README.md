# Bonjaar

A year in review for Albert Heijn receipts. Not affiliated with Albert Heijn.

- `app/`, `components/`: the site. `/voorbeeld` shows made-up data, `/jaar` shows the visitor's own.
- `lib/wrapped/`: receipt types, statistics and sample data.
- `lib/leaderboard/`, `lib/groups/`, `lib/prices/`: what people choose to share, kept in Upstash Redis. `/ranglijst` and `/prijzen` show it.
- `app/api/cbs/`: the official food prices of Statistics Netherlands (CBS, CC BY 4.0), shown next to people's own.
- `extension/`: the Chrome extension that collects receipts. See its README.
- `ios/`: the iPhone app. See its README.
- `android/`: the Android app. See its README.
- `launch/`: Chrome Web Store texts and images.

```bash
npm run dev
npm test
npm run check-types
npm run lint
```

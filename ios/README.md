# Bonjaar for iPhone

People log in on ah.nl inside the app. The app then reads all their receipts in that page, saves them on the phone and shows a story for every year.

## Run it

1. Install XcodeGen: `brew install xcodegen`
2. In this folder, run `xcodegen generate` and open `Bonjaar.xcodeproj`.

Run `xcodegen generate` again after changing `project.yml` or adding a file. Every build runs `scripts/build-ios.mjs`, so changes in `lib/wrapped/` and `components/groceries.tsx` come along by themselves. That needs Node 24.

## Shared with the website

- `extension/collect.js` reads the receipts. The app bundles it unchanged.
- `scripts/build-ios.mjs`, with the help of `scripts/app-files.mjs`, turns `stats.ts`, `prices.ts`, `comparison.ts`, `archive.ts`, `sample.ts` and the grocery drawings into files for the app.

The slides exist three times: in `components/slides.tsx`, in `Bonjaar/Slides.swift` and in the Android app's `Slides.kt`. Change all of them. The same goes for the other screens of both apps.

## Privacy

The AH login is kept in memory and is gone when the login screen closes. Receipts are saved in one encrypted file on the phone, outside of backups, until the person chooses "Wis alle bonnen" or deletes the app. The receipts are never sent anywhere.

## Leaderboard and shared prices

Both live on the website (`app/api/ranglijst`, `app/api/groepen` and `app/api/prijzen`), and only get what people choose to share. To try the app against a local site, run this once
for the simulator: `xcrun simctl spawn booted defaults write com.jillevdt.bonjaar site http://localhost:3000`.
The site needs `KV_REST_API_URL` and `KV_REST_API_TOKEN` from an Upstash Redis database.

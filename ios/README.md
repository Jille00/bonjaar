# Bonjaar for iPhone

People log in on ah.nl inside the app. The app then reads their receipts in that page and shows their year.

## Run it

1. Install XcodeGen: `brew install xcodegen`
2. In this folder, run `xcodegen generate` and open `Bonjaar.xcodeproj`.

Run `xcodegen generate` again after changing `project.yml`, `lib/wrapped/` or `components/groceries.tsx`.

## Shared with the website

- `extension/collect.js` reads the receipts. The app bundles it unchanged.
- `scripts/build-ios.mjs` turns `stats.ts`, `sample.ts` and the grocery drawings into files for the app.

The slides exist twice: in `components/slides.tsx` and in `Bonjaar/Slides.swift`. Change both.

## Privacy

The AH login is kept in memory and is gone when the login screen closes. Receipts are never written to disk or sent anywhere.

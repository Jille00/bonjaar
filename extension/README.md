# Bonjaar-extensie

Reads the visitor's receipts on ah.nl and hands them to the site, inside the browser.

## Try it locally

1. Run `npm run dev` in the project root.
2. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick this folder.
3. Log in on ah.nl, click the Bonjaar icon and choose **Maak mijn jaar**.

## Publish

`npm run build:extension -- https://your-address` makes the store package in `dist/`, with the live address filled in.
The store texts and images are in `launch/`. Raise `version` in `manifest.json` for every update.

ah.nl's `/gql` endpoint is undocumented and can change. The queries are all in `collect.js`.

/** Settings that differ between local development and the live site. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
/** Set once the extension is in the Chrome Web Store. */
export const EXTENSION_URL = process.env.NEXT_PUBLIC_EXTENSION_URL;
/** The iPhone app. It's only in the Dutch App Store. */
export const APP_STORE_ID = "6848046021";
export const APP_STORE_URL = `https://apps.apple.com/nl/app/bonjaar/id${APP_STORE_ID}`;
/** Shown on the privacy page. Required before launch. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

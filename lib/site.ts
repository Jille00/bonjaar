/** Settings that differ between local development and the live site. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
/** Set once the extension is in the Chrome Web Store. */
export const EXTENSION_URL = process.env.NEXT_PUBLIC_EXTENSION_URL;
/** Shown on the privacy page. Required before launch. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

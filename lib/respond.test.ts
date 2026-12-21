import assert from "node:assert/strict";
import { test } from "node:test";
import { guarded } from "./respond.ts";

const handler = guarded(async () => Response.json({ ok: true }));
const status = async (method: string, headers: Record<string, string>) =>
  (await handler(new Request("https://bonjaar.test/api", { method, headers: { host: "bonjaar.test", ...headers } }))).status;
const json = { "content-type": "application/json" };

test("only takes changes from the site itself and from the app", async () => {
  assert.equal(await status("POST", { ...json, "sec-fetch-site": "same-origin" }), 200);
  assert.equal(await status("POST", { ...json, origin: "https://bonjaar.test" }), 200);
  // The iPhone app.
  assert.equal(await status("DELETE", json), 200);

  assert.equal(await status("POST", { ...json, "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await status("POST", { ...json, "sec-fetch-site": "same-site" }), 403);
  assert.equal(await status("POST", { ...json, origin: "https://evil.test" }), 403);
  assert.equal(await status("POST", { ...json, origin: "null" }), 403);
  assert.equal(await status("POST", { "content-type": "text/plain" }), 403);
  assert.equal(await status("GET", { "sec-fetch-site": "cross-site" }), 200);
});

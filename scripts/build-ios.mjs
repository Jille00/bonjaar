// Turns the website's statistics, example data and drawings into files the iPhone app can bundle.
// XcodeGen runs this, so the app and the website always share one source.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const output = join(root, "ios/Bonjaar/Generated");
rmSync(output, { recursive: true, force: true });

const catalog = join(output, "Groceries.xcassets");
mkdirSync(catalog, { recursive: true });
const info = { info: { author: "xcode", version: 1 } };
writeFileSync(join(catalog, "Contents.json"), JSON.stringify(info));

// JavaScriptCore runs plain scripts, so the module syntax goes. Both files only import types.
const script = ["stats", "sample"]
  .map((name) => stripTypeScriptTypes(readFileSync(join(root, `lib/wrapped/${name}.ts`), "utf8")))
  .join("\n")
  .replace(/^export /gm, "");
if (/^\s*import\b/m.test(script)) throw new Error("stats.ts and sample.ts may only import types");
writeFileSync(join(output, "wrapped.js"), script);

const drawings = readFileSync(join(root, "components/groceries.tsx"), "utf8");
const matches = [...drawings.matchAll(/^ {2}(\w+): \(\s*<>([\s\S]*?)<\/>\s*\),/gm)];
if (matches.length < 9) throw new Error(`Expected at least 9 drawings, found ${matches.length}`);
for (const [, name, shapes] of matches) {
  const folder = join(catalog, `${name}.imageset`);
  mkdirSync(folder);
  const svg = shapes
    .replace(/strokeWidth/g, "stroke-width")
    .replace(/strokeLinecap/g, "stroke-linecap")
    .trim();
  writeFileSync(
    join(folder, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="90" viewBox="0 0 80 90">${svg}</svg>`,
  );
  writeFileSync(
    join(folder, "Contents.json"),
    JSON.stringify({
      ...info,
      images: [{ idiom: "universal", filename: `${name}.svg` }],
      properties: { "preserves-vector-representation": true },
    }),
  );
}
console.log(`Generated the statistics script and ${matches.length} drawings`);

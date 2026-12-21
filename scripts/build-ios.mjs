// Turns the website's statistics, example data and drawings into files the iPhone app can bundle.
// XcodeGen runs this, so the app and the website always share one source.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const root = join(import.meta.dirname, "..");
const output = join(root, "ios/Bonjaar/Generated");
rmSync(output, { recursive: true, force: true });

const catalog = join(output, "Groceries.xcassets");
mkdirSync(catalog, { recursive: true });
const info = { info: { author: "xcode", version: 1 } };
writeFileSync(join(catalog, "Contents.json"), JSON.stringify(info));

// JavaScriptCore runs plain scripts, so the module syntax goes. The files only import types and each other.
const script = ["time", "prices", "comparison", "netherlands", "insights", "stats", "sample", "archive"]
  .map((name) => stripTypeScriptTypes(readFileSync(join(root, `lib/wrapped/${name}.ts`), "utf8")))
  .join("\n")
  // All files share one scope in the app, so imports from each other can go too.
  .replace(/^import \{[^}]*\} from "\.\/(time|prices|comparison|netherlands|insights|stats|sample)\.ts";$/gm, "")
  .replace(/^export /gm, "");
if (/^\s*import\b/m.test(script)) throw new Error("These files may only import types and each other");
// A mistake here would otherwise only show up on a phone.
const { visits } = JSON.parse(runInNewContext(`${script}\nJSON.stringify(computeStats(samplePayload()))`));
if (!(visits > 0)) throw new Error("The statistics script doesn't work");
writeFileSync(join(output, "wrapped.js"), script);

const { MAP_OUTLINE, MAP_WIDTH, MAP_HEIGHT } = await import("../lib/wrapped/netherlands.ts");
const saveDrawing = (name, width, height, shapes) => {
  const folder = join(catalog, `${name}.imageset`);
  mkdirSync(folder);
  writeFileSync(
    join(folder, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes}</svg>`,
  );
  writeFileSync(
    join(folder, "Contents.json"),
    JSON.stringify({
      ...info,
      images: [{ idiom: "universal", filename: `${name}.svg` }],
      properties: { "preserves-vector-representation": true },
    }),
  );
};
saveDrawing(
  "netherlands",
  MAP_WIDTH,
  MAP_HEIGHT,
  `<path d="${MAP_OUTLINE}" fill="#0f5b3e" stroke="#bfe05a" stroke-width="0.6" stroke-linejoin="round"/>`,
);

const drawings = readFileSync(join(root, "components/groceries.tsx"), "utf8");
const matches = [...drawings.matchAll(/^ {2}(\w+): \(\s*<>([\s\S]*?)<\/>\s*\),/gm)];
if (matches.length < 9) throw new Error(`Expected at least 9 drawings, found ${matches.length}`);
for (const [, name, shapes] of matches) {
  const svg = shapes
    .replace(/strokeWidth/g, "stroke-width")
    .replace(/strokeLinecap/g, "stroke-linecap")
    .trim();
  saveDrawing(name, 80, 90, svg);
}
console.log(`Generated the statistics script and ${matches.length} drawings`);

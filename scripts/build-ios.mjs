// Turns the website's statistics, example data and drawings into files the iPhone app can bundle.
// XcodeGen runs this, so the app and the website always share one source.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawings, statisticsScript } from "./app-files.mjs";

const output = join(import.meta.dirname, "../ios/Bonjaar/Generated");
rmSync(output, { recursive: true, force: true });

const catalog = join(output, "Groceries.xcassets");
mkdirSync(catalog, { recursive: true });
const info = { info: { author: "xcode", version: 1 } };
writeFileSync(join(catalog, "Contents.json"), JSON.stringify(info));

writeFileSync(join(output, "wrapped.js"), statisticsScript());

const images = await drawings();
for (const { name, width, height, shapes } of images) {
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
}
console.log(`Generated the statistics script and ${images.length} drawings`);

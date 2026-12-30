// Turns the website's statistics, example data and drawings into files the Android app can bundle.
// Gradle runs this on every build, so the app and the website always share one source.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawings, statisticsScript } from "./app-files.mjs";

const root = join(import.meta.dirname, "..");
const output = join(root, "android/app/generated/assets");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

writeFileSync(join(output, "wrapped.js"), statisticsScript());
// The same collection script as the Chrome extension.
copyFileSync(join(root, "extension/collect.js"), join(output, "collect.js"));

/** Android draws paths only, so circles and ellipses become two arcs. */
function toPath(tag, attributes) {
  if (tag === "path") return attributes.d;
  if (tag !== "circle" && tag !== "ellipse") throw new Error(`The Android app can't draw <${tag}> yet`);
  const [x, y] = [Number(attributes.cx), Number(attributes.cy)];
  const [rx, ry] = [Number(attributes.rx ?? attributes.r), Number(attributes.ry ?? attributes.r)];
  return `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;
}

const images = await drawings();
const result = Object.fromEntries(
  images.map(({ name, width, height, shapes }) => [
    name,
    {
      width,
      height,
      shapes: [...shapes.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, tag, text]) => {
        const attributes = Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
        return {
          path: toPath(tag, attributes),
          fill: attributes.fill ?? null,
          stroke: attributes.stroke ?? null,
          strokeWidth: Number(attributes["stroke-width"] ?? 0),
        };
      }),
    },
  ]),
);
writeFileSync(join(output, "drawings.json"), JSON.stringify(result));
console.log(`Generated the statistics script and ${images.length} drawings`);

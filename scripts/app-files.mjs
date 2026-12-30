// The website's statistics, example data and drawings, in a shape that both phone apps can bundle.
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const root = join(import.meta.dirname, "..");

/** One plain script. The files only import types and each other, so the module syntax can go. */
export function statisticsScript() {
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
  return script;
}

/** The map and the groceries, each with a name, a size and SVG shapes. */
export async function drawings() {
  const { MAP_OUTLINE, MAP_WIDTH, MAP_HEIGHT } = await import("../lib/wrapped/netherlands.ts");
  const map = {
    name: "netherlands",
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    shapes: `<path d="${MAP_OUTLINE}" fill="#0f5b3e" stroke="#bfe05a" stroke-width="0.6" stroke-linejoin="round"/>`,
  };
  const source = readFileSync(join(root, "components/groceries.tsx"), "utf8");
  const groceries = [...source.matchAll(/^ {2}(\w+): \(\s*<>([\s\S]*?)<\/>\s*\),/gm)].map(([, name, shapes]) => ({
    name,
    width: 80,
    height: 90,
    shapes: shapes
      .replace(/strokeWidth/g, "stroke-width")
      .replace(/strokeLinecap/g, "stroke-linecap")
      .trim(),
  }));
  if (groceries.length < 9) throw new Error(`Expected at least 9 groceries, found ${groceries.length}`);
  return [map, ...groceries];
}

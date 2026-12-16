// Refreshes the map in lib/wrapped/netherlands.ts: node scripts/build-map.mjs
// Store locations are from OpenStreetMap (ODbL), province borders from CBS and Kadaster through PDOK (CC BY 4.0).
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const PROVINCES =
  "https://service.pdok.nl/cbs/gebiedsindelingen/2025/wfs/v1_0?service=WFS&version=2.0.0&request=GetFeature&typeName=gebiedsindelingen:provincie_gegeneraliseerd&outputFormat=json&srsName=EPSG:4326";
// Albert Heijn and AH to go.
const STORES = `[out:json][timeout:90];area["ISO3166-1"="NL"][admin_level=2]->.nl;
nwr(area.nl)["brand:wikidata"~"^(Q1653985|Q77971185)$"];out center tags;`;

/** One unit is a hundredth of a degree of latitude, about 1.1 km. */
const SCALE = 100;
const WEST = 3.3;
const NORTH = 53.6;
const WIDTH = 245;
const HEIGHT = 290;
const project = (lon, lat) => [
  (lon - WEST) * Math.cos((52.2 * Math.PI) / 180) * SCALE,
  (NORTH - lat) * SCALE,
];

async function download(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}, try again later`);
  return response.json();
}

// Borders snap to a grid, so that neighbouring provinces keep sharing the same line.
const snap = (value) => Math.round(value * 2) / 2;

function ringPath(ring) {
  const points = [];
  for (const [lon, lat] of ring) {
    const [x, y] = project(lon, lat).map(snap);
    const [before, last] = [points.at(-2), points.at(-1)];
    if (last && last[0] === x && last[1] === y) continue;
    // Points halfway along a straight line add nothing.
    const straight =
      before && (last[0] - before[0]) * (y - last[1]) === (last[1] - before[1]) * (x - last[0]);
    if (straight) points.pop();
    points.push([x, y]);
  }
  // What is left of a small sandbank is a line or a dot.
  return points.length > 4 ? `M${points.map((p) => p.join(" ")).join("L")}Z` : "";
}

const provinces = await download(PROVINCES);
const outline = provinces.features
  .flatMap(({ geometry }) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates))
  .flat()
  .map(ringPath)
  .join("");

const { elements } = await download(OVERPASS, {
  method: "POST",
  headers: { "user-agent": "store-map-build/1.0" },
  body: new URLSearchParams({ data: STORES }),
});
const stores = new Map();
for (const { lat, lon, center, tags } of elements) {
  const code = tags["addr:postcode"]?.replace(/\s/g, "").toUpperCase();
  if (!/^\d{4}[A-Z]{2}$/.test(code ?? "")) continue;
  stores.set(code, project(lon ?? center.lon, lat ?? center.lat).map((v) => v.toFixed(1)).join(" "));
}
if (stores.size < 900) throw new Error(`Expected at least 900 stores, found ${stores.size}`);

writeFileSync(
  join(import.meta.dirname, "../lib/wrapped/netherlands.ts"),
  `// Made by scripts/build-map.mjs. Stores: © OpenStreetMap contributors (ODbL). Borders: CBS, Kadaster (CC BY 4.0).
export const MAP_WIDTH = ${WIDTH};
export const MAP_HEIGHT = ${HEIGHT};
/** Province borders as an SVG path. */
export const MAP_OUTLINE =
  "${outline}";
/** Postcode, x and y of every store. */
export const MAP_STORES =
  "${[...stores].sort().map(([code, at]) => `${code} ${at}`).join(",")}";
`,
);
console.log(`Saved ${stores.size} stores and ${Math.round(outline.length / 1024)} KB of borders`);

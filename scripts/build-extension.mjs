// Makes the package for the Chrome Web Store: npm run build:extension -- https://example.nl
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const address = process.argv[2];

let site;
try {
  site = new URL(address);
} catch {
  console.error("Give the live address, for example: npm run build:extension -- https://example.nl");
  process.exit(1);
}
if (site.protocol !== "https:") {
  console.error("The live address must start with https://");
  process.exit(1);
}

const folder = join(root, "dist/extension");
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
cpSync(join(root, "extension"), folder, {
  recursive: true,
  filter: (source) => !/README\.md$|\.DS_Store$/.test(source),
});

const manifestPath = join(folder, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.content_scripts[0].matches = [`${site.origin}/*`];
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const zip = join(root, `dist/bonjaar-${manifest.version}.zip`);
rmSync(zip, { force: true });
execFileSync("zip", ["-qr", zip, "."], { cwd: folder });
console.log(`Made ${zip} for ${site.origin}`);

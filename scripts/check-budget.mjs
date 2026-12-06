import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const home = await readFile(join(root, "dist", "index.html"));
const html = home.toString();
let total = gzipSync(home).length;
const parts = [["home html", gzipSync(home).length]];
for (const match of html.matchAll(/(?:href|src)="(\/[^"]+\.(?:css|js))"/g)) {
  const file = await readFile(join(root, "dist", match[1].replace(/^\//, "")));
  const size = gzipSync(file).length;
  parts.push([match[1], size]);
  total += size;
}
const font = await readFile(join(root, "public", "fonts", "barlow-condensed-800-latin.woff2"));
const fontSize = gzipSync(font).length;
parts.push(["font", fontSize]);
total += fontSize;
for (const [name, size] of parts) console.log(`${name}: ${size} bytes gzipped`);
console.log(`First load: ${total} bytes gzipped.`);
if (total > 100 * 1024) {
  console.error("First load is over the 100 KB cap.");
  process.exit(1);
}

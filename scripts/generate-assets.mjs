import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
import { counties } from "../src/lib/data.mjs";
import { countyHref, parkHref, trailHref } from "../src/lib/paths.mjs";
import { shortName, slugify } from "../src/lib/rules.mjs";
import { extraSearchRows, searchTermsForPage } from "../src/lib/trail-rules.mjs";
import { PARK_HUBS, segmentLabel, trailRecords } from "../src/lib/trails.mjs";

const countyRows = counties.map((county) => [
  county.county_name,
  countyHref(slugify(county.county_name)),
  "c",
  `${shortName(county.county_name)} ${county.county_seat}`.toLowerCase(),
]);
const trailRows = trailRecords().map((trail) => {
  const label = segmentLabel(trail.rule);
  const extra = searchTermsForPage(trail.rule.rule_id);
  return [label, trailHref(trail.slug), "t", `${label} ${trail.name} ${extra}`.toLowerCase()];
});
const parkRows = PARK_HUBS.map((hub) => [hub.title, parkHref(hub.slug), "p", hub.title.toLowerCase()]);
const rows = [
  ...countyRows,
  ...trailRows,
  ...parkRows,
  ...extraSearchRows([...countyRows, ...trailRows, ...parkRows].map((row) => row[0])),
];
await writeFile(new URL("../public/search.json", import.meta.url), JSON.stringify(rows));
console.log(`Search index ${JSON.stringify(rows).length} bytes, ${rows.length} rows.`);

await mkdir(new URL("../public/icons/", import.meta.url), { recursive: true });

const iconSvg = await readFile(new URL("../public/favicon.svg", import.meta.url));
const pin = iconSvg.toString().replace(/^[\s\S]*?<rect[\s\S]*?\/>/, "").replace("</svg>", "");
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#203731"/><svg x="108" y="108" width="864" height="864" viewBox="0 0 1080 1080">${pin}</svg></svg>`;

function raster(svg, size) {
  return new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
}

async function writePng(svg, file, size) {
  await writeFile(file, raster(svg, size));
}

await writePng(iconSvg, new URL("../public/icons/icon-192.png", import.meta.url), 192);
await writePng(iconSvg, new URL("../public/icons/icon-512.png", import.meta.url), 512);
await writePng(maskableSvg, new URL("../public/icons/icon-maskable-512.png", import.meta.url), 512);
await writePng(iconSvg, new URL("../public/apple-touch-icon.png", import.meta.url), 180);

function ico(images) {
  const count = images.length;
  const header = 6 + count * 16;
  let offset = header;
  const entries = [];
  const parts = [Buffer.alloc(header)];
  parts[0].writeUInt16LE(0, 0);
  parts[0].writeUInt16LE(1, 2);
  parts[0].writeUInt16LE(count, 4);
  images.forEach((image, index) => {
    const at = 6 + index * 16;
    parts[0][at] = image.size === 256 ? 0 : image.size;
    parts[0][at + 1] = image.size === 256 ? 0 : image.size;
    parts[0].writeUInt16LE(1, at + 4);
    parts[0].writeUInt16LE(32, at + 6);
    parts[0].writeUInt32LE(image.png.length, at + 8);
    parts[0].writeUInt32LE(offset, at + 12);
    offset += image.png.length;
    entries.push(image.png);
  });
  return Buffer.concat([parts[0], ...entries]);
}

const icoSizes = [16, 32, 48];
await writeFile(
  new URL("../public/favicon.ico", import.meta.url),
  ico(icoSizes.map((size) => ({ size, png: raster(iconSvg, size) }))),
);
console.log("Icons written.");

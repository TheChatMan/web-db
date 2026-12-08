import { mkdir, writeFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
import { counties } from "../src/lib/data.mjs";
import { countyHref, parkHref, trailHref } from "../src/lib/paths.mjs";
import { shortName, slugify } from "../src/lib/rules.mjs";
import { PARK_HUBS, segmentLabel, trailRecords } from "../src/lib/trails.mjs";

const rows = [
  ...counties.map((county) => [
    county.county_name,
    countyHref(slugify(county.county_name)),
    "c",
    `${shortName(county.county_name)} ${county.county_seat}`.toLowerCase(),
  ]),
  ...trailRecords().map((trail) => {
    const label = segmentLabel(trail.rule);
    return [label, trailHref(trail.slug), "t", `${label} ${trail.name}`.toLowerCase()];
  }),
  ...PARK_HUBS.map((hub) => [hub.title, parkHref(hub.slug), "p", hub.title.toLowerCase()]),
];
await writeFile(new URL("../public/search.json", import.meta.url), JSON.stringify(rows));
console.log(`Search index ${JSON.stringify(rows).length} bytes, ${rows.length} rows.`);

await mkdir(new URL("../public/icons/", import.meta.url), { recursive: true });

function png(svg, file) {
  return writeFile(file, new Resvg(svg).render().asPng());
}

const bolt = "M292 72 150 270h100l-28 170 188-230h-112z";
for (const size of [192, 512]) {
  await png(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#203731"/><path d="${bolt}" fill="#FFB612"/></svg>`,
    new URL(`../public/icons/icon-${size}.png`, import.meta.url),
  );
  await png(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#203731"/><path d="${bolt}" fill="#FFB612"/></svg>`,
    new URL(`../public/icons/icon-maskable-${size}.png`, import.meta.url),
  );
}
console.log("Icons written.");

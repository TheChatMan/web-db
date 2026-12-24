/**
 * Rebuild data/states/wi/county-paths.json from data/states/wi/wi-counties.geojson.
 *
 * The GeoJSON is a one-time extract of US Census Bureau cartographic
 * boundary file cb_2023_us_county_20m, STATEFP 55, projected and simplified
 * so later builds do not use the network:
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "55"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=42.5 +lat_2=47.5 +lat_0=45 +lon_0=-90 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/wi/wi-counties.geojson
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const geo = JSON.parse(await readFile(join(root, "data", "states", "wi", "wi-counties.geojson"), "utf8"));
const features = geo.features.map((feature) => {
  const geometry = feature.geometry;
  const rings = [];
  if (geometry.type === "Polygon") rings.push(...geometry.coordinates);
  else if (geometry.type === "MultiPolygon") {
    for (const polygon of geometry.coordinates) rings.push(...polygon);
  } else {
    throw new Error(geometry.type);
  }
  return {
    fips: feature.properties.GEOID,
    name: feature.properties.NAME,
    rings,
  };
});

let minx = Infinity;
let miny = Infinity;
let maxx = -Infinity;
let maxy = -Infinity;
for (const feature of features) {
  for (const ring of feature.rings) {
    for (const [x, y] of ring) {
      minx = Math.min(minx, x);
      miny = Math.min(miny, y);
      maxx = Math.max(maxx, x);
      maxy = Math.max(maxy, y);
    }
  }
}
const pad = 8000;
minx -= pad;
miny -= pad;
maxx += pad;
maxy += pad;
const width = maxx - minx;
const height = maxy - miny;
const viewWidth = 1000;
const viewHeight = (1000 * height) / width;
const sx = (x) => ((x - minx) / width) * viewWidth;
const sy = (y) => ((maxy - y) / height) * viewHeight;

const counties = features.map((feature) => {
  const parts = [];
  let cx = 0;
  let cy = 0;
  const ring0 = feature.rings[0];
  for (const [x, y] of ring0) {
    cx += sx(x);
    cy += sy(y);
  }
  cx /= ring0.length;
  cy /= ring0.length;
  let minbx = Infinity;
  let minby = Infinity;
  let maxbx = -Infinity;
  let maxby = -Infinity;
  for (const ring of feature.rings) {
    const cmds = ring.map(([x, y], index) => {
      const X = sx(x);
      const Y = sy(y);
      minbx = Math.min(minbx, X);
      minby = Math.min(minby, Y);
      maxbx = Math.max(maxbx, X);
      maxby = Math.max(maxby, Y);
      return `${index === 0 ? "M" : "L"}${X.toFixed(2)},${Y.toFixed(2)}`;
    });
    cmds.push("Z");
    parts.push(cmds.join(""));
  }
  return {
    fips: feature.fips,
    name: feature.name,
    d: parts.join(" "),
    cx: Number(cx.toFixed(2)),
    cy: Number(cy.toFixed(2)),
    bw: Number((maxbx - minbx).toFixed(2)),
    bh: Number((maxby - minby).toFixed(2)),
  };
});
counties.sort((a, b) => a.name.localeCompare(b.name));

const payload = {
  viewBox: `0 0 ${viewWidth.toFixed(2)} ${viewHeight.toFixed(2)}`,
  source: "US Census Bureau cartographic boundary cb_2023_us_county_20m, STATEFP 55, simplified",
  counties,
};
await writeFile(join(root, "data", "states", "wi", "county-paths.json"), `${JSON.stringify(payload, null, 2)}\n`);
console.log(`Wrote ${counties.length} county paths.`);

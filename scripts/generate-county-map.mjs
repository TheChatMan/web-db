/**
 * Rebuild county-paths.json and the simplified county map for one live state.
 *
 * Usage: npm run map -- wi
 *        npm run map -- il
 *        npm run map -- mi
 *        npm run map -- mn
 *        npm run map -- in
 *        npm run map -- ia
 *        npm run map -- oh
 *        npm run map -- mo
 *        npm run map -- ne
 *        npm run map -- nd
 *        npm run map -- sd
 *        npm run map -- ks
 *
 * The GeoJSON is a one-time extract of US Census Bureau cartographic
 * boundary file cb_2023_us_county_20m, projected and simplified so later
 * builds do not use the network:
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "55"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=42.5 +lat_2=47.5 +lat_0=45 +lon_0=-90 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/wi/wi-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "17"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=38 +lat_2=41.5 +lat_0=39.75 +lon_0=-89.5 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/il/il-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "26"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=42.8 +lat_2=47.2 +lat_0=45 +lon_0=-85.5 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/mi/mi-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "27"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=44 +lat_2=48 +lat_0=46 +lon_0=-94 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/mn/mn-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "18"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=38.5 +lat_2=41 +lat_0=39.75 +lon_0=-86.5 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/in/in-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "19"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=41 +lat_2=43 +lat_0=42 +lon_0=-93.5 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/ia/ia-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "39"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=39 +lat_2=41.5 +lat_0=40.25 +lon_0=-82.7 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/oh/oh-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "29"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=36.5 +lat_2=40 +lat_0=38.3 +lon_0=-92.5 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/mo/mo-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "31"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=40.5 +lat_2=42.5 +lat_0=41.5 +lon_0=-99.8 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/ne/ne-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "38"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=46.5 +lat_2=48.5 +lat_0=47.5 +lon_0=-100.4 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/nd/nd-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "46"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=43 +lat_2=45.5 +lat_0=44.2 +lon_0=-100.2 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/sd/sd-counties.geojson
 *
 *   npx mapshaper cb_2023_us_county_20m.shp \
 *     -filter 'STATEFP == "20"' \
 *     -simplify 8% keep-shapes \
 *     -proj "+proj=aea +lat_1=37.5 +lat_2=39.5 +lat_0=38.5 +lon_0=-98.4 +datum=WGS84" \
 *     -o format=geojson precision=50 data/states/ks/ks-counties.geojson
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const registry = JSON.parse(await readFile(join(root, "data", "states.json"), "utf8"));
const requested = String(process.argv[2] || "wi").trim().toLowerCase();
const state = (registry.states || []).find((row) => row.code === requested);
if (!state) throw new Error(`unknown state ${requested}`);
if (!state.map?.geojson || !state.map?.paths || !state.map?.simple) {
  throw new Error(`${requested} map config is incomplete`);
}

const dir = join(root, "data", "states", state.code);
const geo = JSON.parse(await readFile(join(dir, state.map.geojson), "utf8"));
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

const source = state.map.source
  || `US Census Bureau cartographic boundary cb_2023_us_county_20m, STATEFP ${state.map.statefp || ""}, simplified`.replace(/, STATEFP ,/, ",");
const payload = {
  viewBox: `0 0 ${viewWidth.toFixed(2)} ${viewHeight.toFixed(2)}`,
  source,
  counties,
};
await writeFile(join(dir, state.map.paths), `${JSON.stringify(payload, null, 2)}\n`);

const simple = {
  w: viewWidth,
  h: Number(viewHeight.toFixed(1)),
  counties: counties.map((county) => [county.fips, county.name, county.d]),
};
await writeFile(join(dir, state.map.simple), `${JSON.stringify(simple)}\n`);
console.log(`Wrote ${counties.length} county paths for ${state.name}.`);

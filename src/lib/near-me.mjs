import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stateData } from "./data.mjs";
import { countyHref, stateHref } from "./paths.mjs";
import { slugify } from "./rules.mjs";
import { liveStates, stateDir } from "./states.mjs";

const WGS84_A = 6378137;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);
const WGS84_E = Math.sqrt(WGS84_E2);

// Default matches the Wisconsin mapshaper projection in scripts/generate-county-map.mjs.
const WI_PROJ = { lat1: 42.5, lat2: 47.5, lat0: 45, lon0: -90 };

function mFn(sinPhi, cosPhi) {
  return cosPhi / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
}

function qFn(phi) {
  const sinPhi = Math.sin(phi);
  const eSin = WGS84_E * sinPhi;
  return (1 - WGS84_E2) * (sinPhi / (1 - WGS84_E2 * sinPhi * sinPhi) - (1 / (2 * WGS84_E)) * Math.log((1 - eSin) / (1 + eSin)));
}

function albersConstants(proj) {
  const AEA = {
    lat1: (Number(proj.lat1) * Math.PI) / 180,
    lat2: (Number(proj.lat2) * Math.PI) / 180,
    lat0: (Number(proj.lat0) * Math.PI) / 180,
    lon0: (Number(proj.lon0) * Math.PI) / 180,
  };
  const m1 = mFn(Math.sin(AEA.lat1), Math.cos(AEA.lat1));
  const m2 = mFn(Math.sin(AEA.lat2), Math.cos(AEA.lat2));
  const n = (m1 * m1 - m2 * m2) / (qFn(AEA.lat2) - qFn(AEA.lat1));
  const c = mFn(Math.sin(AEA.lat1), Math.cos(AEA.lat1)) ** 2 + n * qFn(AEA.lat1);
  const rho0 = (WGS84_A * Math.sqrt(c - n * qFn(AEA.lat0))) / n;
  return { AEA, n, c, rho0 };
}

export function invertAlbers(x, y, proj = WI_PROJ) {
  const { AEA, n, c, rho0 } = albersConstants(proj);
  const rho = Math.sign(n) * Math.hypot(x, rho0 - y);
  const theta = Math.atan2(x, rho0 - y);
  const q = (c - (rho * rho * n * n) / (WGS84_A * WGS84_A)) / n;
  let phi = Math.asin(Math.max(-1, Math.min(1, q / 2)));
  for (let i = 0; i < 12; i += 1) {
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const one = 1 - WGS84_E2 * sinPhi * sinPhi;
    const next = phi + ((one * one) / (2 * cosPhi)) * (q / (1 - WGS84_E2) - sinPhi / one + (1 / (2 * WGS84_E)) * Math.log((1 - WGS84_E * sinPhi) / (1 + WGS84_E * sinPhi)));
    if (Math.abs(next - phi) < 1e-12) {
      phi = next;
      break;
    }
    phi = next;
  }
  const lon = AEA.lon0 + theta / n;
  return [(lon * 180) / Math.PI, (phi * 180) / Math.PI];
}

function ringsFromGeometry(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

function roundCoord(value) {
  return Math.round(value * 1e5) / 1e5;
}

function bboxOf(points) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lon, lat] of points) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  return [roundCoord(west), roundCoord(south), roundCoord(east), roundCoord(north)];
}

function centroidOf(ring) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [x0, y0] = ring[j];
    const [x1, y1] = ring[i];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-12) {
    const lon = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
    const lat = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    return [roundCoord(lon), roundCoord(lat)];
  }
  return [roundCoord(cx / (3 * area)), roundCoord(cy / (3 * area))];
}

function countyIndex(counties, unit) {
  const byFips = new Map();
  const byName = new Map();
  for (const county of counties) {
    const slug = slugify(county.county_name, unit);
    byFips.set(String(county.fips_code), county);
    byName.set(String(county.county_name).toLowerCase(), county);
    byName.set(slug, county);
  }
  return { byFips, byName };
}

export function nearMePayload() {
  const states = [];
  for (const state of liveStates()) {
    const geoName = state.map && state.map.geojson;
    if (!geoName) continue;
    const geo = JSON.parse(readFileSync(join(stateDir(state.code), geoName), "utf8"));
    const pack = stateData(state.code);
    const index = countyIndex(pack.counties, state.jurisdiction_unit);
    const proj = state.map?.proj || WI_PROJ;
    const counties = [];
    const allPoints = [];
    for (const feature of geo.features || []) {
      const props = feature.properties || {};
      const county = index.byFips.get(String(props.GEOID || ""))
        || index.byName.get(String(props.NAMELSAD || "").toLowerCase())
        || index.byName.get(String(props.NAME || "").toLowerCase());
      if (!county) continue;
      const rings = ringsFromGeometry(feature.geometry).map((ring) => ring.map(([x, y]) => {
        const [lon, lat] = invertAlbers(x, y, proj);
        const point = [roundCoord(lon), roundCoord(lat)];
        allPoints.push(point);
        return point;
      }));
      if (!rings.length || !rings[0].length) continue;
      const slug = slugify(county.county_name, state.jurisdiction_unit);
      const [lon, lat] = centroidOf(rings[0]);
      counties.push({
        slug,
        name: county.county_name,
        href: countyHref(slug, undefined, state.code),
        lon,
        lat,
        bbox: bboxOf(rings.flat()),
        rings,
      });
    }
    counties.sort((a, b) => a.name.localeCompare(b.name));
    states.push({
      code: state.code,
      name: state.name,
      href: stateHref(state.code),
      bbox: bboxOf(allPoints),
      counties,
    });
  }
  return { states };
}

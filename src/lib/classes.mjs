/** Confident class sets only. Anything else is shown for every class. */

const CONFIDENT_ALL = new Set([
  "all",
  "all (motor-on)",
  "all (e-bikes & scooters)",
  "all e-bikes & e-scooters",
  "all e-bikes & micromobility devices",
  "e-bikes",
  "e-bike",
  "electric bicycles",
  "electric bicycle",
  "bicycles and e-bikes",
  "e-bikes and bicycles",
  "bicycles incl. e-bikes (via wis. stat. 346.02(4))",
]);

export function mapClasses(raw) {
  const text = String(raw || "").trim();
  const low = text.toLowerCase();
  if (!text) return { ids: [1, 2, 3], confident: false, text };

  if (/\ball classes\b/.test(low)) {
    return { ids: [1, 2, 3], confident: true, text };
  }
  if (/class\s*1\s*-\s*3\b/.test(low)) {
    return { ids: [1, 2, 3], confident: true, text };
  }

  const excluded = new Set();
  const mention = /\bclass\s*([123])\b((?:(?!\bclass\s*[123]\b)[^.]){0,80})/g;
  for (const match of low.matchAll(mention)) {
    if (/\bnot named\b/.test(match[2])) excluded.add(Number(match[1]));
  }

  const found = new Set();
  for (const n of [1, 2, 3]) {
    if (excluded.has(n)) continue;
    if (new RegExp(`\\bclass\\s*${n}\\b`).test(low)) found.add(n);
  }

  const tail = low.match(
    /\bclass\s*([123])\s*(?:,|and)\s*([123])(?:\s*(?:,|and)\s*([123]))?/,
  );
  if (tail) {
    for (const part of [tail[1], tail[2], tail[3]]) {
      if (!part) continue;
      const n = Number(part);
      if (!excluded.has(n)) found.add(n);
    }
  }

  if (found.size) {
    return { ids: [1, 2, 3].filter((n) => found.has(n)), confident: true, text };
  }

  if (CONFIDENT_ALL.has(low)) {
    return { ids: [1, 2, 3], confident: true, text };
  }

  return { ids: [1, 2, 3], confident: false, text };
}

export function classAttr(raw) {
  return mapClasses(raw).ids.join(" ");
}

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import theme from "../../design/states.json" with { type: "json" };
import { mapFills } from "./place.mjs";
import { STATE_GRID, gridStatus } from "./us-states.mjs";

const VERSION = "trailhead-og-5";
const primary = theme.states.wi.primary;
const accent = theme.states.wi.accent;
const ink = theme.neutrals.ink;
const cream = theme.neutrals.cream;
const BAND = {
  ok: { bg: theme.status.ok.fill, fg: "#FFFFFF" },
  cond: { bg: theme.status.cond.bg, fg: theme.status.cond.ink },
  no: { bg: theme.status.no.fill, fg: "#FFFFFF" },
  pend: { bg: theme.status.pend.bg, fg: theme.status.pend.ink },
};
const FILL = {
  ok: theme.status.ok.fill,
  cond: theme.status.cond.fill,
  no: theme.status.no.fill,
  pend: theme.status.pend.bg,
};

const fontPromise = readFile(join(process.cwd(), "design", "fonts", "barlow-condensed-800.ttf"));
const cacheDir = join(process.cwd(), "node_modules", ".cache", "webdb-og");
const mapCache = new Map();
let bolt;
let queue = Promise.resolve();

function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.then(
    () => {},
    () => {},
  );
  return run;
}

function box(style, children) {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        fontFamily: "Barlow Condensed",
        fontWeight: 800,
        ...style,
      },
      children,
    },
  };
}

function text(value, style) {
  return box(style, String(value));
}

function mapPng(highlight) {
  const key = highlight || "all";
  if (mapCache.has(key)) return mapCache.get(key);
  const rows = mapFills();
  const ordered = [
    ...rows.filter((row) => row.fips !== highlight),
    ...rows.filter((row) => row.fips === highlight),
  ];
  const paths = ordered
    .map((row) => {
      const selected = row.fips === highlight;
      const stroke = selected ? accent : cream;
      const width = selected ? 16 : 3;
      return `<path d="${row.d}" fill="${FILL[row.overall] || FILL.pend}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="554" viewBox="0 0 1000 1066.2">${paths}</svg>`;
  const png = new Resvg(svg).render().asPng();
  mapCache.set(key, png);
  return png;
}

function boltPng() {
  if (bolt) return bolt;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${accent}"/><path d="M13.5 2L5 13.5h6L10 22l9-12h-6.2z" fill="${ink}"/></svg>`;
  bolt = new Resvg(svg).render().asPng();
  return bolt;
}

function chips(items) {
  return box(
    { gap: 12, marginTop: 18 },
    (items || []).map((chip) => {
      const band = BAND[chip.key] || BAND.pend;
      return box(
        {
          width: 190,
          padding: "10px 12px",
          borderRadius: 14,
          background: band.bg,
          color: band.fg,
          border: `4px solid ${ink}`,
          flexDirection: "column",
        },
        [
          text(`CLASS ${chip.n}`, { fontSize: 28, letterSpacing: 0.5 }),
          text(chip.word, { fontSize: 22, marginTop: 4 }),
        ],
      );
    }),
  );
}

function cardTree(card) {
  const band = BAND[card.status] || BAND.pend;
  const headlineSize = String(card.headline || "").length > 22 ? 58 : String(card.headline || "").length > 16 ? 68 : 80;
  const showMap = card.kind === "county" || card.kind === "class";
  const map = showMap ? mapPng(card.fips) : null;
  const children = [
    box({ justifyContent: "space-between", alignItems: "center" }, [
      box({ alignItems: "center", gap: 12 }, [
        {
          type: "img",
          props: {
            src: `data:image/png;base64,${boltPng().toString("base64")}`,
            width: 52,
            height: 52,
          },
        },
        text("US eBike Database", { color: cream, fontSize: 40, letterSpacing: 1 }),
      ]),
    ]),
    text(card.kicker || "US eBike Database", {
      color: cream,
      fontSize: 22,
      letterSpacing: 2,
      marginTop: 22,
      textTransform: "uppercase",
    }),
    text(card.date ? `${card.dateLabel} ${card.date}` : "", {
      color: cream,
      fontSize: 22,
      marginTop: 4,
    }),
    text(card.headline, {
      color: accent,
      fontSize: card.kind === "class" ? 78 : headlineSize,
      lineHeight: 0.92,
      marginTop: 8,
      textTransform: "uppercase",
      maxWidth: showMap ? 700 : 1080,
    }),
  ];
  if (card.kind === "class") {
    children.push(
      text(card.sub || "", {
        color: cream,
        fontSize: 36,
        marginTop: 12,
      }),
    );
  } else if (card.chips) {
    children.push(chips(card.chips));
  } else if (card.sub) {
    children.push(text(card.sub, { color: cream, fontSize: 36, marginTop: 16 }));
  }
  if (card.kind === "progress") {
    children.push(tiles());
  }
  if (map) {
    children.push({
      type: "img",
      props: {
        src: `data:image/png;base64,${map.toString("base64")}`,
        width: 250,
        height: 266,
        style: {
          position: "absolute",
          right: 48,
          top: 120,
          background: "#FFFFFF",
          border: `4px solid ${ink}`,
          borderRadius: 18,
          padding: 8,
        },
      },
    });
  }
  const bandRow = box(
    {
      position: "absolute",
      left: 0,
      bottom: 0,
      width: 1200,
      height: 78,
      background: band.bg,
      color: band.fg,
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 48px",
      borderTop: `5px solid ${ink}`,
    },
    [
      text(card.band || "", { fontSize: 30, color: band.fg }),
      text(card.path || "", { fontSize: 22, color: band.fg, textTransform: "none" }),
    ],
  );
  return box(
    {
      width: 1200,
      height: 630,
      background: primary,
      color: cream,
      position: "relative",
    },
    [
      box(
        {
          width: 1200,
          height: 552,
          padding: "32px 48px 0",
          flexDirection: "column",
          position: "relative",
        },
        children,
      ),
      bandRow,
    ],
  );
}

function tiles() {
  return box(
    { position: "absolute", right: 48, top: 150, width: 420, height: 280 },
    STATE_GRID.map(([postal, , col, row]) => {
      const status = gridStatus(postal);
      const live = status === "live";
      const upcoming = status === "next";
      return box(
        {
          position: "absolute",
          left: col * 36,
          top: row * 32,
          width: 32,
          height: 28,
          borderRadius: 6,
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          background: live ? accent : "rgba(255,255,255,0.12)",
          color: live ? ink : cream,
          border: upcoming ? `2px dashed ${accent}` : "2px solid rgba(255,255,255,0.25)",
        },
        postal,
      );
    }),
  );
}

async function draw(card) {
  const font = await fontPromise;
  const svg = await satori(cardTree(card), {
    width: 1200,
    height: 630,
    fonts: [
      {
        name: "Barlow Condensed",
        data: font,
        weight: 800,
        style: "normal",
      },
    ],
  });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}

export function renderCard(card) {
  return enqueue(async () => {
    const key = createHash("sha256").update(VERSION).update(JSON.stringify(card)).digest("hex");
    const file = join(cacheDir, `${key}.png`);
    try {
      return await readFile(file);
    } catch {
      const png = await draw(card);
      await mkdir(cacheDir, { recursive: true });
      await writeFile(file, png);
      return png;
    }
  });
}

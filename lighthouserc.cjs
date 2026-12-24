const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const registry = JSON.parse(readFileSync(join(__dirname, "data", "states.json"), "utf8"));
const live = (registry.states || []).filter((state) => state.status === "live");
const urls = ["/", ...live.flatMap((state) => {
  const pending = state.code === "wi" ? "/wi/barron/" : state.code === "il" ? "/il/adams/" : state.code === "mi" ? "/mi/mackinac/" : state.code === "mn" ? "/mn/hennepin/" : state.code === "in" ? "/in/allen/" : state.code === "ia" ? "/ia/johnson/" : state.code === "oh" ? "/oh/franklin/" : state.code === "mo" ? "/mo/adair/" : state.code === "ne" ? "/ne/douglas/" : state.code === "nd" ? "/nd/cass/" : state.code === "sd" ? "/sd/pennington/" : state.code === "ks" ? "/ks/sedgwick/" : `/${state.code}/`;
  const sample = state.code === "wi" ? "/wi/waukesha/" : state.code === "il" ? "/il/cook/" : state.code === "mi" ? "/mi/oakland/" : state.code === "mn" ? "/mn/dakota/" : state.code === "in" ? "/in/hamilton/" : state.code === "ia" ? "/ia/dickinson/" : state.code === "oh" ? "/oh/cuyahoga/" : state.code === "mo" ? "/mo/jackson/" : state.code === "ne" ? "/ne/lancaster/" : state.code === "nd" ? "/nd/burleigh/" : state.code === "sd" ? "/sd/minnehaha/" : state.code === "ks" ? "/ks/johnson/" : `/${state.code}/`;
  return [`/${state.code}/`, sample, pending];
})];

module.exports = {
  ci: {
    collect: {
      staticDistDir: "./dist",
      numberOfRuns: 3,
      url: [...new Set(urls)],
      settings: {
        formFactor: "mobile",
        screenEmulation: {
          mobile: true,
          width: 390,
          height: 844,
          deviceScaleFactor: 2,
          disabled: false,
        },
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      },
    },
    assert: {
      aggregationMethod: "median",
      assertions: {
        "categories:performance": ["error", { minScore: 0.9 }],
        "categories:accessibility": ["error", { minScore: 0.9 }],
        "categories:best-practices": ["error", { minScore: 0.9 }],
        "categories:seo": ["error", { minScore: 0.9 }],
      },
    },
    upload: {
      target: "filesystem",
      outputDir: "./lhci-report",
    },
  },
};

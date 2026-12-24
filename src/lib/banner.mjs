import { describeClass } from "./answers.mjs";

export function latestDate(rules) {
  const dates = rules
    .map((rule) => String(rule.last_verified_date || "").trim())
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
  dates.sort();
  return dates.at(-1) || "";
}

export function classBanner(classId, localRules, pending, contextRules = [], options = {}) {
  const id = String(classId);
  if (pending) {
    const unit = String(options.unit || "County").toLowerCase();
    const line = `Pending verification. This ${unit} is still being checked. No ${unit} answer is shown.`;
    return {
      classId: id,
      key: "pend",
      headline: "Pending verification",
      detail: `This ${unit} is still being checked. No ${unit} answer is shown.`,
      line,
      answer: false,
    };
  }

  const facts = describeClass(id, localRules, contextRules, options);
  const { line, kinds } = facts;
  const detail = line.replace(/^Class \d: /, "").replace(/^Not sure: /, "");
  if (id === "unsure") {
    return {
      classId: id,
      key: "cond",
      headline: "Every rule below",
      detail,
      line,
      answer: true,
    };
  }

  // A ban plus a real riding allowance is mixed. A permit note or a
  // motorized-vehicle ban is not that allowance. One verdict that does not
  // cover every named place in the bucket is mixed too.
  const split = facts.split && !(kinds.size === 1 && kinds.has("no"));
  let key = "cond";
  let headline = "Read the rules";
  if (!kinds.size) {
    headline = "No clear local yes or no";
  } else if (split) {
    headline = "Mixed";
  } else if (kinds.size === 1 && kinds.has("yes")) {
    key = "ok";
    headline = "Yes";
  } else if (kinds.has("no") && facts.hasAllowance) {
    headline = "Mixed";
  } else if (kinds.has("no")) {
    key = "no";
    headline = "No";
  } else if (kinds.size === 1 && kinds.has("default")) {
    headline = "State law applies";
  } else if (kinds.size === 1 && kinds.has("qualified")) {
    headline = "See the conditions";
  } else {
    headline = "Yes, with limits";
  }

  return { classId: id, key, headline, detail, line, answer: true };
}

export function overallStatus(banners, pending) {
  if (pending) return { key: "pend", label: "Pending verification" };
  const keys = banners.map((banner) => banner.key);
  if (keys.every((key) => key === "ok")) return { key: "ok", label: "Yes" };
  if (keys.every((key) => key === "no")) return { key: "no", label: "No" };
  return { key: "cond", label: "Mixed: check your class" };
}

export const STATUS_WORD = {
  ok: "Yes",
  cond: "Yes, with limits",
  no: "No",
  pend: "Pending",
};

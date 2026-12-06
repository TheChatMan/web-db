/** How an `allowed` value may be spoken. Unknown and CONFLICT are not answers. */

export function verdict(allowed) {
  const value = String(allowed || "").trim();
  const low = value.toLowerCase();
  if (!value) return "unknown";
  if (low.includes("conflict")) return "unknown";
  if (low === "unknown" || low.startsWith("unknown")) return "unknown";
  if (low.startsWith("n/a")) return "na";
  if (low === "yes" || low.startsWith("yes")) return "yes";
  if (low === "no" || low.startsWith("no (" ) || low === "no" || low.startsWith("no")) return "no";
  if (low.startsWith("default state law")) return "default";
  if (low === "conditional" || low.startsWith("conditional")) return "conditional";
  return "qualified";
}

export function chipLabel(kind) {
  switch (kind) {
    case "yes":
      return "Allowed";
    case "no":
      return "Not allowed";
    case "conditional":
      return "Conditional";
    case "default":
      return "Default state law";
    case "na":
      return "Not applicable";
    case "qualified":
      return "Qualified";
    default:
      return "Not confirmed";
  }
}

export function isDecisive(kind) {
  return kind === "yes" || kind === "no" || kind === "conditional" || kind === "default" || kind === "qualified";
}

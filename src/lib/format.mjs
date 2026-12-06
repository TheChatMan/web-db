const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatShortDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!match) return String(iso || "").trim();
  const month = SHORT_MONTHS[Number(match[2]) - 1];
  if (!month) return String(iso).trim();
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

export function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!match) return String(iso || "").trim();
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return String(iso).trim();
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

export function trailLabel(name) {
  return String(name || "").replace(/^Wisconsin DNR\s*-\s*/, "");
}

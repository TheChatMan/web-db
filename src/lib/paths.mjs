export const SITE = "https://ebike.chatman.solutions";

export function ogImagePath(canonicalPath) {
  if (canonicalPath === "/") return "/og/home.png";
  return `/og${String(canonicalPath).replace(/\/$/, "")}.png`;
}

export function countyHref(slug, classId) {
  if (classId) return `/wi/${slug}/c${classId}/`;
  return `/wi/${slug}/`;
}

export function trailHref(slug, classId) {
  if (classId) return `/wi/trail/${slug}/c${classId}/`;
  return `/wi/trail/${slug}/`;
}

export function parkHref(slug) {
  return `/wi/park/${slug}/`;
}

export function absUrl(path) {
  return new URL(path, SITE).href;
}

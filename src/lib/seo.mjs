export function countyPageTitle(countyName) {
  return `${countyName} e-bike rules | US eBike Database`;
}

export function trailPageDescription(label, name, banner) {
  const detail = String(banner.detail || "").replace(/\s+/g, " ").trim();
  let text = `${label}: ${banner.headline}. ${detail}`.replace(/\s+/g, " ").trim();
  if (text.length > 160) {
    text = `${name}: ${banner.headline}. ${detail}`.replace(/\s+/g, " ").trim();
  }
  if (text.length > 160) {
    text = `${name}: ${banner.headline}. Citation and verified date are on this page.`;
  }
  if (text.length > 160) {
    text = `${banner.headline}. Citation and verified date are on this page.`;
  }
  if (text.length < 70) {
    text = `${text} The citation and last verified date are on this page.`;
  }
  return text;
}

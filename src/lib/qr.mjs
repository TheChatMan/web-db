import QRCode from "qrcode";

function escapeText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build-time QR SVG for a county canonical URL. No client library and no remote image. */
export async function qrMarkup(url) {
  const value = String(url || "").trim();
  if (!value.startsWith("https://") || /[<>"']/.test(value)) {
    throw new Error("QR URL rejected");
  }
  const raw = await QRCode.toString(value, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#14201C", light: "#FFFFFF" },
  });
  const svg = raw.replace(/^\s*<\?xml[^>]*>\s*/i, "").replace(/^\s*<!DOCTYPE[^>]*>\s*/i, "").trim();
  if (!svg.startsWith("<svg") || /<script|foreignObject|\son[a-z]+\s*=/i.test(svg)) {
    throw new Error("QR SVG rejected");
  }
  const safe = escapeText(value);
  return svg.replace(
    /^<svg\b([^>]*)>/,
    `<svg$1 role="img" aria-label="QR code for ${safe}"><title>${safe}</title>`,
  );
}

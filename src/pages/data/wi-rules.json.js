import { wiRulesExport } from "../../lib/rules-export.mjs";

export function GET() {
  return new Response(`${JSON.stringify(wiRulesExport(), null, 2)}\n`, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

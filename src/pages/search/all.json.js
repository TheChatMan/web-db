import { nationalSearchPayload } from "../../lib/search-index.mjs";

export function GET() {
  return new Response(JSON.stringify(nationalSearchPayload()), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

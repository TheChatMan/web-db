export const DISCLAIMER = "Posted signs and official sources control. This site is not legal advice.";

export const DISCLOSURE =
  "Disclosure: The creator of this site works for Wheel & Sprocket, a Wisconsin bike retailer. This site is independent and not sponsored by any retailer or brand.";

export const SCOPE =
  "Covers Wisconsin state law, DNR lands and county rules. City, village and town ordinances are not covered. Check local signs and your municipality.";

export function stateScope(state) {
  return state?.scope || SCOPE;
}

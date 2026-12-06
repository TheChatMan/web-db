import { cards } from "../../lib/og-cards.mjs";
import { renderCard } from "../../lib/og-render.mjs";

export function getStaticPaths() {
  return cards().map((card) => ({
    params: { slug: card.slug },
    props: { card },
  }));
}

export async function GET({ props }) {
  const png = await renderCard(props.card);
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

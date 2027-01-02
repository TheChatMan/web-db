import { searchPayload } from "../../lib/search-index.mjs";
import { liveStates } from "../../lib/states.mjs";

export function getStaticPaths() {
  return liveStates().map((state) => ({
    params: { state: state.code },
    props: { state },
  }));
}

export function GET({ props }) {
  return new Response(JSON.stringify(searchPayload(props.state.code)), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

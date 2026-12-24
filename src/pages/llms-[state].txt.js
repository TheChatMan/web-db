import { llmsStateTxt } from "../lib/llms.mjs";
import { liveStates } from "../lib/states.mjs";

export function getStaticPaths() {
  return liveStates().map((state) => ({
    params: { state: state.code },
    props: { state },
  }));
}

export function GET({ props }) {
  return new Response(llmsStateTxt(props.state.code), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

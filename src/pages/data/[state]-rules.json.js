import { stateRulesExport } from "../../lib/rules-export.mjs";
import { liveStates } from "../../lib/states.mjs";

export function getStaticPaths() {
  return liveStates().map((state) => ({
    params: { state: state.code },
    props: { state },
  }));
}

export function GET({ props }) {
  return new Response(`${JSON.stringify(stateRulesExport(props.state.code), null, 2)}\n`, {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

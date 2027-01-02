import { formatShortDate } from "./format.mjs";
import { snapshotDate, verifiedTotals } from "./place.mjs";
import { liveStates, unitPlural } from "./states.mjs";

function pageCard(slug, headline, path, alt, sub) {
  const checked = formatShortDate(snapshotDate());
  return {
    slug,
    kind: "page",
    kicker: "US eBike Database",
    headline,
    sub: sub || "E-bike rules",
    status: "ok",
    band: "ebike.chatman.solutions",
    path,
    dateLabel: "Checked",
    date: checked,
    alt,
  };
}

export function cards() {
  const live = liveStates();
  const primary = live[0];
  const totals = verifiedTotals(primary.code);
  const checked = formatShortDate(snapshotDate(primary.code));
  const list = [
    {
      slug: "home",
      kind: "page",
      kicker: live.length === 1 ? `${primary.name} first` : "US eBike Database",
      headline: "Can I ride here?",
      sub: live.length === 1
        ? `${totals.verified} of ${totals.total} ${unitPlural(primary.jurisdiction_unit, true)} verified`
        : `${live.length} live states`,
      status: "ok",
      band: live.length === 1
        ? `${totals.verified} of ${totals.total} ${unitPlural(primary.jurisdiction_unit, true)} verified`
        : `${live.length} live states`,
      path: "ebike.chatman.solutions",
      dateLabel: "Checked",
      date: checked,
      alt: live.length === 1
        ? `US eBike Database. Can I ride here? ${totals.verified} of ${totals.total} ${primary.name} ${unitPlural(primary.jurisdiction_unit, true)} verified.`
        : "US eBike Database. Can I ride here?",
    },
    {
      slug: "progress",
      kind: "progress",
      kicker: "Progress",
      headline: live.length === 1 ? `${primary.name} first. ${50 - live.length} to go.` : "Progress",
      sub: `${totals.verified} of ${totals.total} ${unitPlural(primary.jurisdiction_unit, true)} verified`,
      status: "ok",
      band: "Help us finish the map",
      path: "ebike.chatman.solutions/progress",
      dateLabel: "Checked",
      date: checked,
      alt: live.length === 1
        ? `${primary.name} first. ${50 - live.length} states to go. ${totals.verified} of ${totals.total} ${primary.name} ${unitPlural(primary.jurisdiction_unit, true)} verified.`
        : "US eBike Database progress.",
    },
    pageCard("how-we-verify", "How we verify", "ebike.chatman.solutions/how-we-verify", "How US eBike Database verifies e-bike rules"),
    pageCard("guides/ebike-classes", "Class 1, 2, and 3 guide", "ebike.chatman.solutions/guides/ebike-classes", "Class 1, 2, and 3 e-bike guide"),
    pageCard("changelog", "Changelog", "ebike.chatman.solutions/changelog", "US eBike Database changelog"),
    pageCard("contributors", "Contributors", "ebike.chatman.solutions/contributors", "US eBike Database contributors"),
    pageCard("sources", "Sources", "ebike.chatman.solutions/sources", "US eBike Database sources"),
    pageCard("report-error", "Report a change", "ebike.chatman.solutions/report-error", "Report a change to US eBike Database"),
    pageCard("contact", "Say hello", "ebike.chatman.solutions/contact", "Contact US eBike Database"),
    pageCard("thanks", "Thanks", "ebike.chatman.solutions/thanks", "US eBike Database report received"),
    pageCard("support", "Support the build", "ebike.chatman.solutions/support", "Support the US eBike Database build"),
    pageCard("about", "About US eBike Database", "ebike.chatman.solutions/about", "About US eBike Database"),
    pageCard("offline", "You are offline", "ebike.chatman.solutions/offline", "US eBike Database offline"),
    pageCard("pro", "E-Bike Rules Pro", "ebike.chatman.solutions/pro", "E-Bike Rules Pro is coming soon"),
  ];

  for (const state of live) {
    const stateTotals = verifiedTotals(state.code);
    const stateChecked = formatShortDate(snapshotDate(state.code));
    list.push({
      slug: state.code,
      kind: "page",
      kicker: state.name,
      headline: "E-bike rules map",
      sub: `${stateTotals.verified} verified. ${stateTotals.pending} pending.`,
      status: "cond",
      band: `Pick a ${state.jurisdiction_unit.toLowerCase()}`,
      path: `ebike.chatman.solutions/${state.code}`,
      dateLabel: "Checked",
      date: stateChecked,
      alt: `${state.name} e-bike rules map. ${stateTotals.verified} of ${stateTotals.total} ${unitPlural(state.jurisdiction_unit, true)} verified.`,
    });
    list.push(pageCard(
      `${state.code}/state-law`,
      `Statute and ${state.agency_label} rules`,
      `ebike.chatman.solutions/${state.code}/state-law`,
      `${state.name} e-bike statute and ${state.agency_label} rules | US eBike Database`,
      `${state.name} e-bike rules`,
    ));
  }

  return list;
}

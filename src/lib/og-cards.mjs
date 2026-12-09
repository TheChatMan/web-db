import { counties } from "./data.mjs";
import { formatShortDate } from "./format.mjs";
import { countyModel, snapshotDate, trailModel, verifiedTotals } from "./place.mjs";
import { PARK_HUBS, trailRecords } from "./trails.mjs";

function stamp(pending, iso) {
  return {
    dateLabel: pending ? "Checked" : "Verified",
    date: iso ? formatShortDate(iso) : "",
  };
}

function pageCard(slug, headline, path, alt) {
  const checked = formatShortDate(snapshotDate());
  return {
    slug,
    kind: "page",
    kicker: "US eBike Database",
    headline,
    sub: "Wisconsin e-bike rules",
    status: "ok",
    band: "ebike.chatman.solutions",
    path,
    dateLabel: "Checked",
    date: checked,
    alt,
  };
}

export function cards() {
  const totals = verifiedTotals();
  const checked = formatShortDate(snapshotDate());
  const list = [
    {
      slug: "home",
      kind: "page",
      kicker: "Wisconsin first",
      headline: "Can I ride here?",
      sub: `${totals.verified} of ${totals.total} counties verified`,
      status: "ok",
      band: `${totals.verified} of ${totals.total} counties verified`,
      path: "ebike.chatman.solutions",
      dateLabel: "Checked",
      date: checked,
      alt: `US eBike Database. Can I ride here? ${totals.verified} of ${totals.total} Wisconsin counties verified.`,
    },
    {
      slug: "wi",
      kind: "page",
      kicker: "Wisconsin",
      headline: "E-bike rules map",
      sub: `${totals.verified} verified. ${totals.pending} pending.`,
      status: "cond",
      band: "Pick a county",
      path: "ebike.chatman.solutions/wi",
      dateLabel: "Checked",
      date: checked,
      alt: `Wisconsin e-bike rules map. ${totals.verified} of ${totals.total} counties verified.`,
    },
    {
      slug: "progress",
      kind: "progress",
      kicker: "Progress",
      headline: "Wisconsin first. 49 to go.",
      sub: `${totals.verified} of ${totals.total} counties verified`,
      status: "ok",
      band: "Help us finish the map",
      path: "ebike.chatman.solutions/progress",
      dateLabel: "Checked",
      date: checked,
      alt: `Wisconsin first. 49 states to go. ${totals.verified} of ${totals.total} Wisconsin counties verified.`,
    },
    pageCard("wi/state-law", "Statute and DNR rules", "ebike.chatman.solutions/wi/state-law", "Wisconsin e-bike statute and DNR rules | US eBike Database"),
    pageCard("how-we-verify", "How we verify", "ebike.chatman.solutions/how-we-verify", "How US eBike Database verifies e-bike rules"),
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

  for (const county of counties) {
    const view = countyModel(county);
    const mark = stamp(view.model.pending, view.verified);
    const chips = view.classes.map((banner) => ({
      n: banner.classId,
      key: banner.key,
      word: banner.answer ? banner.headline : "Pending",
    }));
    list.push({
      slug: `wi/${view.slug}`,
      kind: "county",
      kicker: "E-bike rules, Wisconsin",
      headline: county.county_name,
      sub: view.model.pending ? "Pending verification" : view.overall.label,
      chips,
      status: view.overall.key,
      band: view.overall.label,
      path: `ebike.chatman.solutions/wi/${view.slug}`,
      ...mark,
      fips: county.fips_code,
      pending: view.model.pending,
      alt: view.model.pending
        ? `Pending verification for e-bike rules in ${county.county_name}, Wisconsin.`
        : `E-bike rules in ${county.county_name}, Wisconsin. ${view.overall.label}. ${mark.dateLabel} ${mark.date}.`,
    });
    for (const banner of view.classes) {
      list.push({
        slug: `wi/${view.slug}/c${banner.classId}`,
        kind: "class",
        kicker: `Class ${banner.classId}`,
        headline: banner.headline,
        sub: `${county.county_name}, Wisconsin`,
        status: banner.key,
        band: `Class ${banner.classId}: ${banner.headline}`,
        path: `ebike.chatman.solutions/wi/${view.slug}/c${banner.classId}`,
        ...mark,
        fips: county.fips_code,
        pending: view.model.pending,
        classId: banner.classId,
        alt: view.model.pending
          ? `Class ${banner.classId} in ${county.county_name}, Wisconsin: pending verification.`
          : `Class ${banner.classId} in ${county.county_name}, Wisconsin: ${banner.headline}. ${mark.dateLabel} ${mark.date}.`,
      });
    }
  }

  for (const record of trailRecords()) {
    const view = trailModel(record);
    const mark = stamp(false, view.verified);
    const chips = view.classes.map((banner) => ({
      n: banner.classId,
      key: banner.key,
      word: banner.headline,
    }));
    list.push({
      slug: `wi/trail/${record.slug}`,
      kind: "county",
      kicker: "State trail, Wisconsin",
      headline: record.name,
      sub: view.overall.label,
      chips,
      status: view.overall.key,
      band: view.overall.label,
      path: `ebike.chatman.solutions/wi/trail/${record.slug}`,
      ...mark,
      alt: `E-bike rules on ${record.name}, Wisconsin. ${view.overall.label}. Verified ${mark.date}.`,
    });
    for (const banner of view.classes) {
      list.push({
        slug: `wi/trail/${record.slug}/c${banner.classId}`,
        kind: "class",
        kicker: `Class ${banner.classId}`,
        headline: banner.headline,
        sub: record.name,
        status: banner.key,
        band: `Class ${banner.classId}: ${banner.headline}`,
        path: `ebike.chatman.solutions/wi/trail/${record.slug}/c${banner.classId}`,
        ...mark,
        classId: banner.classId,
        alt: `Class ${banner.classId} on ${record.name}, Wisconsin: ${banner.headline}. Verified ${mark.date}.`,
      });
    }
  }

  for (const hub of PARK_HUBS) {
    list.push(pageCard(
      `wi/park/${hub.slug}`,
      `${hub.title} segments`,
      `ebike.chatman.solutions/wi/park/${hub.slug}`,
      `${hub.title} lists each DNR bicycle-trail row on its own page.`,
    ));
  }

  return list;
}

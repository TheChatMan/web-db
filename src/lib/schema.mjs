import { SITE, absUrl } from "./paths.mjs";

export const ORG_ID = `${SITE}/#organization`;

export const SOCIAL_URLS = [
  "https://x.com/usebikedb",
  "https://www.instagram.com/usebikedb/",
  "https://www.linkedin.com/company/usebikedb/",
];

export function jsonLd(graph) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  }).replace(/</g, "\\u003c");
}

export function organization() {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "US eBike Database",
    url: `${SITE}/`,
    parentOrganization: {
      "@type": "Organization",
      name: "Chatman.Solutions",
      url: "https://chatman.solutions",
    },
    sameAs: SOCIAL_URLS,
  };
}

export function rulesDataset({ url, name, description, dateModified, temporalCoverage, exportPath }) {
  const data = {
    "@type": "Dataset",
    name,
    description,
    url,
    license: absUrl("/about/"),
    creator: {
      "@type": "Organization",
      name: "Chatman.Solutions",
      url: "https://chatman.solutions",
    },
    publisher: { "@id": ORG_ID },
    isAccessibleForFree: true,
    distribution: {
      "@type": "DataDownload",
      encodingFormat: "application/json",
      contentUrl: absUrl(exportPath || "/data/wi-rules.json"),
    },
  };
  if (dateModified) data.dateModified = dateModified;
  if (temporalCoverage) data.temporalCoverage = temporalCoverage;
  return data;
}

export function crumbList(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function webPage({ url, name, description, dateModified }) {
  const page = {
    "@type": "WebPage",
    url,
    name,
    description,
    isAccessibleForFree: true,
  };
  if (dateModified) page.dateModified = dateModified;
  return page;
}

export function countyPlace(name, stateName = "Wisconsin") {
  return {
    "@type": "AdministrativeArea",
    name,
    containedInPlace: {
      "@type": "State",
      name: stateName,
    },
  };
}

export function faq(questions) {
  return {
    "@type": "FAQPage",
    mainEntity: questions.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

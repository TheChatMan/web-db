export function jsonLd(graph) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  }).replace(/</g, "\\u003c");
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

export function countyPlace(name) {
  return {
    "@type": "AdministrativeArea",
    name,
    containedInPlace: {
      "@type": "State",
      name: "Wisconsin",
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

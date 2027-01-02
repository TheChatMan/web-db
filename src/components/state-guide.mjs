import { stateData } from "../lib/data.mjs";
import { groupName, isDisplayable } from "../lib/rules.mjs";

function textOf(rule) {
  return `${rule.location_type || ""} ${rule.rule_summary || ""} ${rule.conditions || ""}`;
}

function isDefinitionRule(rule) {
  const loc = String(rule.location_type || "").toLowerCase();
  const summary = String(rule.rule_summary || "");
  if (/\b(motor vehicle|vulnerable road user|applicability of bicycle law)\b/.test(loc)) return false;
  if (loc === "definition" || loc.startsWith("definition") || loc.includes("class system") || loc.includes("statutory status")) {
    return true;
  }
  if (/^defines\b/i.test(summary) && /e-bike|electric/i.test(summary)) return true;
  if (/three-class definitions/i.test(loc)) return true;
  return false;
}

function isHelmetRule(rule) {
  const loc = String(rule.location_type || "").toLowerCase();
  const summary = String(rule.rule_summary || "");
  if (loc.includes("helmet")) return true;
  if (/helmet-mounted lamp/i.test(summary) && !/no statewide helmet/i.test(summary)) return false;
  return /\bhelmets?\b/i.test(summary) && /(wear|wearing|required|requirement|no statewide helmet|no kentucky statute requiring helmets|no statewide e-bike helmet)/i.test(summary);
}

function hasOperatorAge(summary) {
  const text = String(summary || "");
  if (/\b(\d{1,2}|sixteen|fifteen|fourteen|eighteen|twelve|twenty-one) years of age or younger\b/i.test(text)) return true;
  if (/\bminimum age\b/i.test(text) && /\b(e-bike|electric|class|operat)/i.test(text)) return true;
  const re = /\b(?:under|younger than|at least|less than) (?:the age of )?(\d{1,2}|sixteen|fifteen|fourteen|eighteen|twelve|twenty-one)(?: years?(?: of age| old)?)?\b/gi;
  let match;
  while ((match = re.exec(text))) {
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 12).toLowerCase();
    if (/^\s*(cfr|feet|foot|mph|watts?|pounds?|inches|-)/.test(after)) continue;
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > 21) continue;
    return true;
  }
  return false;
}

function isAgeRule(rule) {
  const loc = String(rule.location_type || "").toLowerCase();
  const summary = String(rule.rule_summary || "");
  if (/scooter/.test(loc) && /not e-bike/.test(`${loc} ${summary}`)) return false;
  if (/\bage\b|minimum age/.test(loc)) return true;
  if (/definition|label|sales/.test(loc)) return false;
  return hasOperatorAge(summary) && /(operat|ride|passenger|class\s*(3|iii)|e-bike|electric bicycle|electric assisted)/i.test(summary);
}

function isLabelRule(rule) {
  const text = textOf(rule);
  return /label/i.test(text) && /(affix|permanent|classification|wattage)/i.test(text);
}

function isLicenseRule(rule) {
  const text = textOf(rule);
  return /(license|registration|title)/i.test(text) && /(not subject|no license|do not require|not required)/i.test(text);
}

export function stateLawRules(state) {
  return stateData(state.code).rules
    .filter(isDisplayable)
    .filter((rule) => groupName(rule, state) === "State");
}

export function stateGuideModel(state) {
  const rules = stateLawRules(state);
  const definitions = rules.filter(isDefinitionRule);
  const ages = rules.filter(isAgeRule);
  const helmets = rules.filter(isHelmetRule);
  const labels = rules.filter(isLabelRule);
  const licenses = rules.filter(isLicenseRule);
  return {
    definitions,
    ages,
    helmets,
    labels,
    licenses,
    highlights: rules.filter((rule) => (
      !isDefinitionRule(rule)
      && !isAgeRule(rule)
      && !isHelmetRule(rule)
      && !isLabelRule(rule)
      && !isLicenseRule(rule)
    )).slice(0, 3),
  };
}

function cite(rule) {
  return `${rule.rule_summary} Citation: ${rule.citation}.`;
}

export function stateGuideFaqs(state, model = stateGuideModel(state)) {
  const faqs = [];
  if (model.definitions.length) {
    faqs.push({
      question: `How does ${state.name} define an e-bike?`,
      answer: model.definitions.map(cite).join(" "),
    });
  } else if (state.class_statute_label) {
    faqs.push({
      question: `How does ${state.name} define an e-bike?`,
      answer: `${state.name} lists ${state.class_statute_label} as the class statute on this site. Open the ${state.name} state law page for the checked wording.`,
    });
  }
  if (model.ages.length) {
    faqs.push({
      question: `What age rules for e-bikes are listed for ${state.name}?`,
      answer: model.ages.map(cite).join(" "),
    });
  }
  if (model.helmets.length) {
    faqs.push({
      question: `What helmet rules for e-bikes are listed for ${state.name}?`,
      answer: model.helmets.map(cite).join(" "),
    });
  }
  faqs.push({
    question: `Where can I read the full ${state.name} e-bike statute and agency rules?`,
    answer: `The ${state.name} state law page lists the checked statute and ${state.agency_label} rules, with citations and verified dates. County, park, and trail pages can add local rules on top of that baseline.`,
  });
  return faqs;
}

export function classGuideFaqs() {
  return [
    {
      question: "What is a Class 1 e-bike?",
      answer: "Wisconsin defines Class 1 in Wis. Stat. 340.01(15ph): the motor assists only while pedaling and stops assisting at 20 mph. Other states publish their own class wording on each state law page.",
    },
    {
      question: "What is a Class 2 e-bike?",
      answer: "Wisconsin defines Class 2 in Wis. Stat. 340.01(15ph): the bike may be powered solely by the motor, and the motor stops assisting at 20 mph. Other states publish their own class wording on each state law page.",
    },
    {
      question: "What is a Class 3 e-bike?",
      answer: "Wisconsin defines Class 3 in Wis. Stat. 340.01(15ph): the motor assists only while pedaling and stops assisting at 28 mph. Wisconsin also bars a person under 16 from operating a Class 3 e-bike and requires a speedometer. Other states set their own Class 3 age and equipment rules.",
    },
    {
      question: "What motor wattage applies to these classes?",
      answer: "Wisconsin defines an electric bicycle as a bicycle with fully operative pedals and an electric motor of 750 watts or less. Many other live states use a 750 watt limit in their own wording. Oregon's current text sets no wattage limit. Montana uses a single-tier definition and does not use Class 1, Class 2, or Class 3. Alaska and Kentucky have no statewide three-class e-bike definition. Check the state page for the statute that applies.",
    },
    {
      question: "How do I find my bike's class?",
      answer: "Wisconsin requires manufacturers and distributors to permanently affix a label showing the class number, the speed at which the motor stops assisting, and the motor wattage. A person who modifies the e-bike to change class must affix a revised label. Other states list their own label rules on the state law page. If the label is missing, use Not sure on the class picker.",
    },
    {
      question: "How do state laws and county, park, or trail rules interact?",
      answer: "State law is the baseline. A county, park, or trail rule can add a local limit. In Wisconsin, a person may ride an e-bike with the power unit in operation on a municipal or county bikeway unless a local ordinance prohibits it, and DNR bikeways follow DNR rules. Each live state page states what that state's lookup covers. Check local signs.",
    },
    {
      question: "Where can I look up rules for my state?",
      answer: "This database covers 50 live states. Open a state map to pick a county, borough, or parish, or open that state's law page for the statute and agency rules.",
    },
  ];
}

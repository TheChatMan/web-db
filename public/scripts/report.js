(function () {
  var form = document.getElementById("report-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  var TIMEOUT_MS = 20000;
  var TIMEOUT_TEXT = "This is taking longer than usual. If you don't see a confirmation, try again later.";
  var params = new URLSearchParams(location.search);
  var preset = params.get("county");
  var rule = params.get("rule");
  var requestState = params.get("request") === "state";
  var county = form.querySelector("[name=county]");
  if (preset && county && Array.prototype.some.call(county.options, function (option) { return option.value === preset; })) {
    county.value = preset;
  }
  if (rule) form.querySelector("[name=rule_id]").value = rule;
  if (requestState) form.querySelector("[name=what_changed]").value = "state";

  function postForm(body, signal) {
    return fetch(form.getAttribute("action"), {
      method: "POST",
      body: body,
      redirect: "follow",
      credentials: "omit",
      signal: signal,
    }).then(function (response) {
      return response.json().then(
        function (data) {
          return { ok: !!(data && data.ok === true), data: data };
        },
        function () {
          return { ok: false, data: null };
        }
      );
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var data = new FormData(form);
    var what = String(data.get("what_changed") || "");
    var ruleId = String(data.get("rule_id") || "").trim();
    var message = String(data.get("message") || "").trim();
    var sourceLink = String(data.get("source_link") || "").trim();
    var credit = String(data.get("credit") || "").trim();
    var email = String(data.get("email") || "").trim();
    var subject = what === "state" ? "US eBike Database state request" : "US eBike Database error report";
    if (ruleId && !/^[A-Za-z0-9-]{1,32}$/.test(ruleId)) {
      status.textContent = "Rule ID can use letters, numbers, and hyphens, up to 32 characters.";
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      status.textContent = "Describe the change in 10 to 2,000 characters.";
      return;
    }
    if (sourceLink && (!/^https?:\/\//i.test(sourceLink) || sourceLink.length > 500)) {
      status.textContent = "Source link must start with http:// or https:// and stay under 500 characters.";
      return;
    }
    if (credit && !/^@?[A-Za-z0-9_]{1,32}$/.test(credit)) {
      status.textContent = "Use a handle with letters, numbers, or underscores.";
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = "Email needs a name, an @ sign, and a domain.";
      return;
    }
    if (String(data.get("_gotcha") || "").trim() !== "") {
      location.href = "/thanks/";
      return;
    }
    var place = String(data.get("county") || "");
    form.querySelector("[name=place]").value = place;
    var body = new URLSearchParams(new FormData(form));
    body.set("source", "report");
    body.set("form_type", "report");
    body.set("site", "usebikedb");
    body.set("county", place);
    body.set("place", place);
    body.set("what_changed", what);
    body.set("rule_id", ruleId);
    body.set("source_link", sourceLink);
    body.set("credit", credit);
    body.set("email", email);
    body.set("_gotcha", "");
    body.set("message", [
      "Site: US eBike Database",
      "Subject: " + subject,
      "What changed: " + what,
      "County: " + place,
      "Rule ID: " + ruleId,
      "Source link: " + sourceLink,
      "Credit: " + credit,
      "Email: " + email,
      "",
      message,
    ].join("\n"));
    status.textContent = "Sending.";
    var controller = new AbortController();
    var timer = window.setTimeout(function () {
      controller.abort();
    }, TIMEOUT_MS);
    postForm(body, controller.signal).then(function (sent) {
      window.clearTimeout(timer);
      if (!sent.ok) throw new Error("status");
      location.href = "/thanks/";
    }).catch(function (error) {
      window.clearTimeout(timer);
      var name = error && error.name;
      status.textContent = name === "TimeoutError" || name === "AbortError"
        ? TIMEOUT_TEXT
        : "The report did not send. Try again later.";
    });
  });
})();

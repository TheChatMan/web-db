(function () {
  var form = document.getElementById("report-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  var TIMEOUT_MS = 60000;
  var ENDPOINT = "https://formsubmit.co/ajax/f5e3fbe34f93d6f3de31b1617048d4ff";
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

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var data = new FormData(form);
    var what = String(data.get("what_changed") || "");
    var ruleId = String(data.get("rule_id") || "").trim();
    var message = String(data.get("message") || "").trim();
    var source = String(data.get("source_link") || "").trim();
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
    if (source && (!/^https?:\/\//i.test(source) || source.length > 500)) {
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
    if (String(data.get("_honey") || "").trim() !== "") {
      location.href = "/thanks/";
      return;
    }
    var place = String(data.get("county") || "");
    form.querySelector("[name=place]").value = place;
    form.querySelector("[name=_subject]").value = subject;
    var payload = {
      county: place,
      place: place,
      what_changed: what,
      rule_id: ruleId,
      message: message,
      source_link: source,
      credit: credit,
      email: email,
      _honey: "",
      _subject: subject,
      _template: data.get("_template"),
      _captcha: data.get("_captcha"),
      _next: data.get("_next"),
    };
    status.textContent = "Sending.";
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).then(function (response) {
      if (!response.ok) throw new Error("status");
      location.href = "/thanks/";
    }).catch(function (error) {
      var name = error && error.name;
      status.textContent = name === "TimeoutError" || name === "AbortError"
        ? TIMEOUT_TEXT
        : "The report did not send. Try again later.";
    });
  });
})();

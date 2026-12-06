(function () {
  var form = document.getElementById("report-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  var TIMEOUT_MS = 60000;
  var ENDPOINT = "https://formsubmit.co/ajax/f5e3fbe34f93d6f3de31b1617048d4ff";
  var TIMEOUT_TEXT = "This is taking longer than usual. If you don't see a confirmation, try again later.";

  var preset = new URLSearchParams(location.search).get("county");
  if (preset) {
    var select = form.querySelector("[name=county]");
    if (select && Array.prototype.some.call(select.options, function (option) { return option.value === preset; })) {
      select.value = preset;
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;

    var data = new FormData(form);
    var ruleId = String(data.get("rule_id") || "").trim();
    var message = String(data.get("message") || "").trim();
    var source = String(data.get("source_link") || "").trim();
    var email = String(data.get("email") || "").trim();

    if (ruleId && !/^[A-Za-z0-9-]{1,32}$/.test(ruleId)) {
      status.textContent = "Rule ID can use letters, numbers, and hyphens, up to 32 characters.";
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      status.textContent = "Describe what is wrong in 10 to 2,000 characters.";
      return;
    }
    if (source && (!/^https?:\/\//i.test(source) || source.length > 500)) {
      status.textContent = "Source link must start with http:// or https:// and stay under 500 characters.";
      return;
    }
    if (email.length > 200 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      status.textContent = "Email does not look complete.";
      return;
    }

    if (String(data.get("_honey") || "").trim() !== "") {
      location.href = "/report-error/thanks/";
      return;
    }

    var payload = {
      county: data.get("county"),
      rule_id: ruleId,
      message: message,
      source_link: source,
      email: email,
      _honey: "",
      _subject: data.get("_subject"),
      _template: data.get("_template"),
      _captcha: data.get("_captcha"),
      _next: data.get("_next"),
    };

    status.textContent = "Sending.";
    fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
      .then(function (response) {
        if (!response.ok) throw new Error("status");
        location.href = "/report-error/thanks/";
      })
      .catch(function (error) {
        var name = error && error.name;
        if (name === "TimeoutError" || name === "AbortError") {
          status.textContent = TIMEOUT_TEXT;
          return;
        }
        status.textContent = "The report did not send. Try again later.";
      });
  });
})();

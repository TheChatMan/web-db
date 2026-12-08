(function () {
  var form = document.getElementById("contact-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  var TIMEOUT_MS = 60000;
  var ENDPOINT = "https://formsubmit.co/ajax/f5e3fbe34f93d6f3de31b1617048d4ff";
  var TIMEOUT_TEXT = "This is taking longer than usual. If you don't see a confirmation, try again later.";
  var TOPICS = ["Correction", "County info", "Partnership", "Other"];
  var sending = false;

  function show(kind, text) {
    status.className = "form-status" + (kind ? " is-" + kind : "");
    status.textContent = text;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;
    if (!form.reportValidity()) return;
    var data = new FormData(form);
    var person = String(data.get("name") || "").trim();
    var email = String(data.get("email") || "").trim();
    var topic = String(data.get("topic") || "").trim();
    var message = String(data.get("message") || "").trim();
    if (!person || person.length > 200) {
      show("err", "Add your name, up to 200 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      show("err", "Email needs a name, an @ sign, and a domain.");
      return;
    }
    if (TOPICS.indexOf(topic) === -1) {
      show("err", "Pick a topic.");
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      show("err", "Write the note in 10 to 2,000 characters.");
      return;
    }
    if (String(data.get("_honey") || "").trim() !== "") {
      show("ok", "Sent. Your note is in the basket.");
      return;
    }
    var payload = {
      type: "contact",
      name: person,
      email: email,
      topic: topic,
      message: message,
      _honey: "",
      _subject: data.get("_subject"),
      _template: data.get("_template"),
      _captcha: data.get("_captcha"),
    };
    sending = true;
    show("wait", "Sending.");
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).then(function (response) {
      if (!response.ok) throw new Error("status");
      form.reset();
      show("ok", "Sent. Your note is in the basket.");
    }).catch(function (error) {
      var name = error && error.name;
      show("err", name === "TimeoutError" || name === "AbortError"
        ? TIMEOUT_TEXT
        : "The note did not send. Try again later.");
    }).then(function () {
      sending = false;
    });
  });
})();

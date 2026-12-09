(function () {
  var form = document.getElementById("contact-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  var TIMEOUT_MS = 20000;
  var TIMEOUT_TEXT = "This is taking longer than usual. If you don't see a confirmation, try again later.";
  var TOPICS = ["Correction", "County info", "Partnership", "Other"];
  var sending = false;

  function show(kind, text) {
    status.className = "form-status" + (kind ? " is-" + kind : "");
    status.textContent = text;
  }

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
    if (String(data.get("_gotcha") || "").trim() !== "") {
      show("ok", "Sent. Your note is in the basket.");
      return;
    }
    var params = new URLSearchParams(new FormData(form));
    params.set("name", person);
    params.set("email", email);
    params.set("topic", topic);
    params.set("source", "contact");
    params.set("form_type", "contact");
    params.set("site", "usebikedb");
    params.set("_gotcha", "");
    params.set("message", "Site: US eBike Database\nTopic: " + topic + "\n\n" + message);
    sending = true;
    show("wait", "Sending.");
    var controller = new AbortController();
    var timer = window.setTimeout(function () {
      controller.abort();
    }, TIMEOUT_MS);
    postForm(params, controller.signal).then(function (sent) {
      if (!sent.ok) throw new Error("status");
      form.reset();
      show("ok", "Sent. Your note is in the basket.");
    }).catch(function (error) {
      var name = error && error.name;
      show("err", name === "TimeoutError" || name === "AbortError"
        ? TIMEOUT_TEXT
        : "The note did not send. Try again later.");
    }).then(function () {
      window.clearTimeout(timer);
      sending = false;
    });
  });
})();

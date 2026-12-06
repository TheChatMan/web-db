(function () {
  var params = new URLSearchParams(location.search);
  var value = params.get("class");
  if (value !== "1" && value !== "2" && value !== "3") value = "unsure";

  document.querySelectorAll("[data-class]").forEach(function (el) {
    if (el.getAttribute("data-class") === value) el.setAttribute("aria-current", "true");
    else el.removeAttribute("aria-current");
  });

  document.querySelectorAll("[data-class-note]").forEach(function (el) {
    el.hidden = el.getAttribute("data-class-note") !== value;
  });

  document.querySelectorAll("[data-county-answer]").forEach(function (el) {
    el.hidden = el.getAttribute("data-answer") !== value;
  });

  document.querySelectorAll("[data-rule]").forEach(function (el) {
    if (value === "unsure") {
      el.hidden = false;
      return;
    }
    var classes = (el.getAttribute("data-classes") || "").split(/\s+/);
    el.hidden = classes.indexOf(value) === -1;
  });

  document.querySelectorAll("[data-carry]").forEach(function (el) {
    var href = el.getAttribute("href");
    if (!href) return;
    var url = new URL(href, location.origin);
    url.searchParams.set("class", value);
    el.setAttribute("href", url.pathname + url.search + url.hash);
  });

  var share = document.querySelector("[data-share]");
  if (share) {
    var shared = new URL(share.getAttribute("href") || location.href, location.origin);
    shared.searchParams.set("class", value);
    share.textContent = shared.href;
    share.setAttribute("href", shared.href);
  }
})();

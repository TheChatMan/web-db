(function () {
  var saved = null;
  try {
    saved = localStorage.getItem("webdb-class");
  } catch (error) {
    saved = null;
  }

  var place = document.body && document.body.getAttribute("data-place");
  var params = new URLSearchParams(location.search);
  var queryClass = params.get("class");
  if ((place === "county" || place === "trail") && (queryClass === "1" || queryClass === "2" || queryClass === "3")) {
    if (!/\/c[123]\/$/.test(location.pathname)) {
      location.replace(location.pathname + "c" + queryClass + "/" + location.hash);
      return;
    }
  }
  if ((place === "county" || place === "trail") && (saved === "2" || saved === "3") && !/\/c[123]\/$/.test(location.pathname)) {
    location.replace(location.pathname + "c" + saved + "/" + location.hash);
    return;
  }

  function applyMap(value) {
    if (value !== "1" && value !== "2" && value !== "3") return;
    document.querySelectorAll("[data-map-link]").forEach(function (link) {
      var key = link.getAttribute("data-c" + value) || "pend";
      var path = link.querySelector("[data-map-county]");
      if (path) path.setAttribute("class", "c s-" + key + (path.classList.contains("sel") ? " sel" : ""));
      var name = link.getAttribute("data-name") || "County";
      link.setAttribute("aria-label", name + ", " + key + " for class " + value);
    });
    var note = document.getElementById("map-class-note");
    if (note) note.textContent = "Colors show Class " + value + ". Stripes mean yes with limits. Dots mean no. Plain means pending.";
  }

  function filterRules(value) {
    document.querySelectorAll("[data-rule]").forEach(function (rule) {
      if (!value || value === "unsure") {
        rule.hidden = false;
        return;
      }
      var classes = (rule.getAttribute("data-classes") || "").split(/\s+/);
      rule.hidden = classes.indexOf(value) === -1;
    });
  }

  if (saved === "1" || saved === "2" || saved === "3") {
    document.querySelectorAll("button[data-class]").forEach(function (button) {
      var on = button.getAttribute("data-class") === saved;
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    applyMap(saved);
  }

  document.addEventListener("click", function (event) {
    var control = event.target.closest("[data-class]");
    if (!control) return;
    var value = control.getAttribute("data-class");
    if (value === "1" || value === "2" || value === "3") {
      try {
        localStorage.setItem("webdb-class", value);
      } catch (error) {
        value = value;
      }
    }
    if (value === "unsure") {
      var box = document.getElementById("how-to-tell");
      if (box) {
        event.preventDefault();
        box.open = true;
        if (box.scrollIntoView) box.scrollIntoView({ block: "nearest" });
      }
    }
    if (control.tagName === "BUTTON") {
      var picker = control.closest(".picker");
      if (picker) {
        picker.querySelectorAll(".cls").forEach(function (node) {
          var on = node === control;
          node.classList.toggle("on", on);
          if (node.tagName === "BUTTON") node.setAttribute("aria-pressed", on ? "true" : "false");
        });
      }
      applyMap(value);
      filterRules(value);
    }
    var link = event.target.closest("[data-map-link]");
    if (!link || !document.getElementById("county-sheet")) return;
    if (control) return;
    event.preventDefault();
    fillSheet(link);
  });

  document.querySelectorAll("[data-map-link]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (!document.getElementById("county-sheet")) return;
      event.preventDefault();
      fillSheet(link);
    });
  });

  function fillSheet(link) {
    var name = link.getAttribute("data-name") || "County";
    var slug = link.getAttribute("data-slug") || "";
    var pending = link.getAttribute("data-pending") === "1";
    var stateName = (document.getElementById("sheet-kicker") && document.getElementById("sheet-kicker").getAttribute("data-state-name")) || document.getElementById("sheet-kicker").textContent;
    var stateCode = (document.body && document.body.getAttribute("data-state")) || "wi";
    document.getElementById("sheet-kicker").textContent = pending ? "Pending verification" : stateName;
    document.getElementById("sheet-title").textContent = name;
    var full = document.getElementById("sheet-link");
    full.href = slug ? "/" + stateCode + "/" + slug + "/" : "/" + stateCode + "/#counties";
    full.textContent = "Full rules";
    var list = document.getElementById("sheet-classes");
    list.textContent = "";
    ["1", "2", "3"].forEach(function (id) {
      var item = document.createElement("li");
      var key = link.getAttribute("data-c" + id) || "pend";
      item.className = "st-" + key;
      var strong = document.createElement("b");
      strong.textContent = "Class " + id;
      var span = document.createElement("span");
      span.textContent = pending ? "Pending verification" : (link.getAttribute("data-w" + id) || "");
      item.appendChild(strong);
      item.appendChild(span);
      list.appendChild(item);
    });
    var meta = document.getElementById("sheet-meta");
    var date = link.getAttribute("data-date") || "";
    meta.textContent = pending ? "Pending verification. No county answer is shown." : (date ? "Verified " + date + "." : "");
    document.querySelectorAll("[data-map-county]").forEach(function (path) {
      path.classList.remove("sel");
    });
    var path = link.querySelector("[data-map-county]");
    if (path) path.classList.add("sel");
    var pin = document.getElementById("map-pin");
    var tip = document.getElementById("map-tip");
    if (pin) {
      pin.classList.remove("is-off");
      pin.setAttribute("transform", "translate(" + link.getAttribute("data-x") + " " + link.getAttribute("data-y") + ")");
    }
    if (tip) {
      tip.hidden = false;
      tip.textContent = name;
    }
  }
})();

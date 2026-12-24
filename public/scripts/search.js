(function () {
  var input = document.getElementById("county-search") || document.getElementById("map-search");
  var results = document.getElementById("search-results");
  var status = document.getElementById("search-status");
  var miss = document.getElementById("search-miss");
  var form = input && input.closest("form");
  if (!input || !results || !form) return;

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", results.id);
  results.setAttribute("role", "listbox");
  var active = -1;
  var indexPromise = null;
  var stateCode = (document.body && document.body.getAttribute("data-state")) || "wi";
  var stateRoot = "/" + stateCode + "/";

  function load() {
    if (!indexPromise) {
      indexPromise = fetch("/search/" + stateCode + ".json").then(function (response) {
        if (!response.ok) throw new Error("search");
        return response.json();
      });
    }
    return indexPromise;
  }

  function selectedClass() {
    var selected = document.querySelector(".picker .cls.on");
    var value = selected && selected.getAttribute("data-class");
    if (value !== "1" && value !== "2" && value !== "3") {
      try {
        value = localStorage.getItem("webdb-class");
      } catch (error) {
        value = "1";
      }
    }
    if (value !== "1" && value !== "2" && value !== "3") value = "1";
    return value;
  }

  function destination(url) {
    if (!url || url.indexOf(stateRoot) !== 0) return stateRoot;
    var path = url.replace(/\/?$/, "/");
    if (path.indexOf(stateRoot + "park/") === 0) return path;
    return path + "c" + selectedClass() + "/";
  }

  function kindLabel(kind) {
    if (kind === "t") return "Trail";
    if (kind === "p") return "Park";
    return "County";
  }

  function openDirectory() {
    var box = document.getElementById("county-directory");
    if (box) box.open = true;
  }

  function filterRows(query) {
    var count = 0;
    document.querySelectorAll("[data-search-row]").forEach(function (row) {
      var hay = (row.getAttribute("data-terms") || "") + " " + row.textContent.toLowerCase();
      var show = !query || hay.indexOf(query) !== -1;
      row.hidden = !show;
      if (show) count += 1;
    });
    document.querySelectorAll(".az-group").forEach(function (group) {
      var visible = group.querySelector("[data-search-row]:not([hidden])");
      group.hidden = Boolean(query) && !visible;
    });
    if (query) openDirectory();
    return count;
  }

  function setActive(next) {
    var options = results.querySelectorAll("[role='option']");
    active = next;
    options.forEach(function (option, index) {
      var on = index === active;
      option.classList.toggle("is-active", on);
      option.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (active >= 0 && options[active]) input.setAttribute("aria-activedescendant", options[active].id);
    else input.removeAttribute("aria-activedescendant");
  }

  function showMiss(query) {
    if (!miss) return;
    miss.hidden = false;
    miss.textContent = "No match for '" + query + "'. Which county is this in?";
  }

  function hideMiss() {
    if (miss) miss.hidden = true;
  }

  function render(rows, query) {
    results.textContent = "";
    active = -1;
    input.removeAttribute("aria-activedescendant");
    if (!query) {
      results.hidden = true;
      input.setAttribute("aria-expanded", "false");
      if (status) status.textContent = "";
      hideMiss();
      filterRows("");
      return 0;
    }
    var matches = rows.filter(function (row) {
      return (row[0] + " " + (row[3] || "")).toLowerCase().indexOf(query) !== -1;
    }).slice(0, 8);
    matches.forEach(function (row, index) {
      var item = document.createElement("li");
      item.id = "search-opt-" + index;
      item.setAttribute("role", "option");
      var link = document.createElement("a");
      link.href = destination(row[1]);
      link.textContent = row[0];
      var kind = document.createElement("span");
      kind.textContent = kindLabel(row[2]);
      link.appendChild(kind);
      item.appendChild(link);
      results.appendChild(item);
    });
    results.hidden = matches.length === 0;
    input.setAttribute("aria-expanded", matches.length ? "true" : "false");
    if (matches.length) {
      hideMiss();
      filterRows(query);
    } else {
      filterRows("");
      showMiss(query);
    }
    var listed = document.querySelectorAll("[data-search-row]:not([hidden])").length;
    if (status) status.textContent = (matches.length || listed) + " matches";
    return matches.length;
  }

  input.addEventListener("focus", function () {
    load().catch(function () {});
  });
  input.addEventListener("input", function () {
    var query = input.value.trim().toLowerCase();
    load().then(function (rows) {
      render(rows, query);
    }).catch(function () {
      filterRows(query);
    });
  });
  input.addEventListener("keydown", function (event) {
    var options = results.querySelectorAll("[role='option']");
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
      var next = event.key === "ArrowDown" ? active + 1 : active - 1;
      if (next < 0) next = options.length - 1;
      if (next >= options.length) next = 0;
      setActive(next);
    } else     if (event.key === "Enter" && active >= 0 && options[active]) {
      event.preventDefault();
      var chosen = options[active].querySelector("a");
      if (chosen) location.href = chosen.href;
    } else if (event.key === "Escape") {
      results.hidden = true;
      input.setAttribute("aria-expanded", "false");
      setActive(-1);
    }
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var raw = input.value.trim();
    var query = raw.toLowerCase();
    load().then(function (rows) {
      var count = render(rows, query);
      if (!query) {
        if (location.pathname === stateRoot || location.pathname === "/" + stateCode) {
          location.hash = "counties";
          openDirectory();
        } else location.href = stateRoot + "#counties";
        return;
      }
      if (!count) {
        if (input.id === "map-search") return;
        location.href = stateRoot + "?q=" + encodeURIComponent(raw) + "#counties";
        return;
      }
      var match = rows.find(function (row) {
        return (row[0] + " " + (row[3] || "")).toLowerCase().indexOf(query) !== -1;
      });
      location.href = match ? destination(match[1]) : stateRoot + "#counties";
    }).catch(function () {
      form.submit();
    });
  });

  var preset = new URLSearchParams(location.search).get("q");
  if (preset && input.id === "map-search") {
    input.value = preset;
    load().then(function (rows) {
      render(rows, preset.trim().toLowerCase());
    }).catch(function () {});
  }
})();

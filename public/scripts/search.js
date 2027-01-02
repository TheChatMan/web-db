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
  var rowsCache = null;
  var scopeAll = input.getAttribute("data-search-scope") === "all";
  var stateCode = (document.body && document.body.getAttribute("data-state")) || "wi";
  var stateRoot = "/" + stateCode + "/";
  var indexUrl = scopeAll ? "/search/all.json" : "/search/" + stateCode + ".json";

  function load() {
    if (!indexPromise) {
      indexPromise = fetch(indexUrl).then(function (response) {
        if (!response.ok) throw new Error("search");
        return response.json();
      }).then(function (payload) {
        rowsCache = expand(payload);
        return rowsCache;
      });
    }
    return indexPromise;
  }

  function expand(payload) {
    if (Array.isArray(payload)) {
      return payload.map(function (row) {
        return {
          title: row[0],
          sub: "",
          line: row[0],
          href: row[1],
          hash: "",
          kind: row[2] || "c",
          hay: (row[0] + " " + (row[3] || "")).toLowerCase(),
          name: String(row[0] || "").toLowerCase(),
          boost: row[2] === "t" ? 35 : row[2] === "p" ? 30 : 25,
          state: "",
        };
      });
    }
    var states = payload.s || [];
    var counties = payload.c || [];
    var out = [];
    counties.forEach(function (county) {
      var state = states[county[0]] || ["", "", "County"];
      var code = state[0];
      var name = county[2];
      var short = county[3] || name;
      out.push({
        title: name,
        sub: code.toUpperCase(),
        line: name + " · " + code.toUpperCase(),
        href: "/" + code + "/" + county[1] + "/",
        hash: "",
        kind: "c",
        hay: (name + " " + short + " " + (county[4] || "") + " " + code + " " + state[1]).toLowerCase(),
        name: short.toLowerCase(),
        boost: 25 + (county[5] ? 15 : 0),
        state: code,
      });
    });
    (payload.y || []).forEach(function (city) {
      var county = counties[city[0]];
      if (!county) return;
      var state = states[county[0]] || ["", "", "County"];
      var code = state[0];
      var st = code.toUpperCase();
      var title = city[1] + ", " + st;
      var sub = county[2];
      out.push({
        title: title,
        sub: sub,
        line: title + " · " + sub,
        href: "/" + code + "/" + county[1] + "/",
        hash: city[3] || "",
        kind: "y",
        hay: (city[1] + " " + title + " " + county[2] + " " + county[3] + " " + code + " " + state[1]).toLowerCase(),
        name: String(city[1] || "").toLowerCase(),
        boost: 10 + (city[2] ? 10 : 0) + (city[4] ? 30 : 0),
        state: code,
      });
    });
    (payload.p || []).forEach(function (park) {
      var state = states[park[0]] || ["", "", "County"];
      var code = state[0];
      out.push({
        title: park[1],
        sub: code.toUpperCase(),
        line: park[1] + " · " + code.toUpperCase(),
        href: "/" + code + "/park/" + park[2] + "/",
        hash: "",
        kind: "p",
        hay: (park[1] + " " + code + " " + state[1]).toLowerCase(),
        name: String(park[1] || "").toLowerCase(),
        boost: 30,
        state: code,
      });
    });
    (payload.t || []).forEach(function (trail) {
      var state = states[trail[0]] || ["", "", "County"];
      var code = state[0];
      out.push({
        title: trail[1],
        sub: code.toUpperCase(),
        line: trail[1] + " · " + code.toUpperCase(),
        href: trail[2],
        hash: "",
        kind: "t",
        hay: (trail[1] + " " + (trail[3] || "") + " " + code + " " + state[1]).toLowerCase(),
        name: String(trail[1] || "").toLowerCase(),
        boost: 35,
        state: code,
      });
    });
    return out;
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

  function destination(url, hash) {
    if (!url || url.charAt(0) !== "/") return scopeAll ? "/" : stateRoot;
    var href = url;
    var extra = hash ? "#" + hash : "";
    var cut = href.indexOf("#");
    if (cut !== -1) {
      extra = href.slice(cut);
      href = href.slice(0, cut);
    }
    var path = href.replace(/\/?$/, "/");
    if (/\/park\/[^/]+\/$/.test(path)) return path + extra;
    if (/\/c[123]\/$/.test(path)) return path + extra;
    return path + "c" + selectedClass() + "/" + extra;
  }

  function kindLabel(kind) {
    if (kind === "t") return "Trail";
    if (kind === "p") return "Park";
    if (kind === "y") return "City";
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

  function parseQuery(raw) {
    var query = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
    var state = "";
    var name = query;
    var comma = query.match(/^(.*?)(?:,\s*|\s+)([a-z]{2})$/);
    if (comma && comma[1]) {
      var code = comma[2];
      var known = false;
      (rowsCache || []).some(function (row) {
        if (row.state === code) known = true;
        return known;
      });
      if (known) {
        name = comma[1].replace(/,+$/, "").trim();
        state = code;
      }
    }
    return { query: query, name: name || query, state: state };
  }

  function scoreRow(row, parsed) {
    if (parsed.state && row.state && row.state !== parsed.state) return -1;
    var q = parsed.name;
    if (!q) return -1;
    var name = row.name;
    var hay = row.hay;
    var match = 0;
    if (name === q || row.title.toLowerCase() === parsed.query) match = 400;
    else if (name.indexOf(q) === 0 || row.title.toLowerCase().indexOf(q) === 0) match = 300;
    else if (hay.split(/[^a-z0-9]+/).some(function (word) { return word.indexOf(q) === 0; })) match = 200;
    else if (hay.indexOf(q) !== -1 || hay.indexOf(parsed.query) !== -1) match = 100;
    else return -1;
    return match + row.boost;
  }

  function rank(rows, raw) {
    var parsed = parseQuery(raw);
    var scored = [];
    for (var i = 0; i < rows.length; i += 1) {
      var score = scoreRow(rows[i], parsed);
      if (score < 0) continue;
      scored.push({ row: rows[i], score: score });
    }
    scored.sort(function (a, b) {
      return b.score - a.score || a.row.line.localeCompare(b.row.line);
    });
    return scored.slice(0, 8).map(function (item) { return item.row; });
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
    var matches = rank(rows, query);
    matches.forEach(function (row, index) {
      var item = document.createElement("li");
      item.id = "search-opt-" + index;
      item.setAttribute("role", "option");
      var link = document.createElement("a");
      link.href = destination(row.href, row.hash);
      var copy = document.createElement("span");
      copy.className = "hit-copy";
      var name = document.createElement("span");
      name.className = "hit-name";
      name.textContent = row.title;
      copy.appendChild(name);
      if (row.sub) {
        var sub = document.createElement("span");
        sub.className = "hit-sub";
        sub.textContent = " · " + row.sub;
        copy.appendChild(sub);
      }
      var kind = document.createElement("span");
      kind.className = "hit-kind";
      kind.textContent = kindLabel(row.kind);
      link.appendChild(copy);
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
    } else if (event.key === "Enter" && active >= 0 && options[active]) {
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
      var match = rank(rows, query)[0];
      location.href = match ? destination(match.href, match.hash) : stateRoot + "#counties";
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

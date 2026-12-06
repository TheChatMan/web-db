(function () {
  var input = document.getElementById("county-search") || document.getElementById("map-search");
  var results = document.getElementById("search-results");
  var status = document.getElementById("search-status");
  var form = input && input.closest("form");
  if (!input || !results || !form) return;

  var indexPromise = null;
  function load() {
    if (!indexPromise) {
      indexPromise = fetch("/search.json").then(function (response) {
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
    if (!url || url.indexOf("/wi/") !== 0) return "/wi/";
    return url.replace(/\/?$/, "/") + "c" + selectedClass() + "/";
  }

  function filterRows(query) {
    var count = 0;
    document.querySelectorAll("[data-search-row]").forEach(function (row) {
      var hay = (row.getAttribute("data-terms") || "") + " " + row.textContent.toLowerCase();
      var show = !query || hay.indexOf(query) !== -1;
      row.hidden = !show;
      if (show) count += 1;
    });
    return count;
  }

  function render(rows, query) {
    results.textContent = "";
    if (!query) {
      results.hidden = true;
      if (status) status.textContent = "";
      filterRows("");
      return;
    }
    var matches = rows.filter(function (row) {
      return (row[0] + " " + (row[3] || "")).toLowerCase().indexOf(query) !== -1;
    }).slice(0, 8);
    matches.forEach(function (row) {
      var item = document.createElement("li");
      var link = document.createElement("a");
      link.href = destination(row[1]);
      link.textContent = row[0];
      var kind = document.createElement("span");
      kind.textContent = row[2] === "t" ? "Trail" : "County";
      link.appendChild(kind);
      item.appendChild(link);
      results.appendChild(item);
    });
    results.hidden = matches.length === 0;
    var listed = filterRows(query);
    if (status) status.textContent = (matches.length || listed) + " matches";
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
  form.addEventListener("submit", function (event) {
    if (!indexPromise) return;
    event.preventDefault();
    var query = input.value.trim().toLowerCase();
    load().then(function (rows) {
      var match = rows.find(function (row) {
        return (row[0] + " " + (row[3] || "")).toLowerCase().indexOf(query) !== -1;
      });
      location.href = match ? destination(match[1]) : "/wi/";
    }).catch(function () {
      form.submit();
    });
  });
})();

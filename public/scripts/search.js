(function () {
  var input = document.getElementById("county-search");
  var status = document.getElementById("search-status");
  if (!input || !status) return;
  var rows = Array.prototype.slice.call(document.querySelectorAll("[data-search-row]"));
  input.addEventListener("input", function () {
    var query = input.value.trim().toLowerCase();
    var count = 0;
    rows.forEach(function (row) {
      var hay = (row.getAttribute("data-terms") || "") + " " + row.textContent.toLowerCase();
      var show = !query || hay.indexOf(query) !== -1;
      row.hidden = !show;
      if (show) count += 1;
    });
    status.textContent = query ? count + " matches" : "";
  });
})();

(function () {
  var button = document.getElementById("mode-toggle");
  if (!button) return;

  function label(mode) {
    button.setAttribute("aria-label", mode === "dark" ? "Light mode" : "Dark mode");
    button.setAttribute("aria-pressed", mode === "dark" ? "true" : "false");
  }

  label(document.documentElement.getAttribute("data-mode") || "light");

  button.addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-mode") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-mode", next);
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem("webdb-mode", next);
    } catch (error) {
      return;
    }
    label(next);
  });
})();

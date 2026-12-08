(function () {
  var select = document.getElementById("theme-select");
  if (!select) return;

  function current() {
    var theme = document.documentElement.getAttribute("data-mode");
    if (theme !== "team" && theme !== "light" && theme !== "dark") theme = "team";
    return theme;
  }

  function apply(theme, save) {
    document.documentElement.setAttribute("data-mode", theme);
    document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
    select.value = theme;
    if (!save) return;
    try {
      localStorage.setItem("webdb-theme", theme);
      localStorage.setItem("webdb-mode", theme);
    } catch (error) {
      return;
    }
  }

  apply(current(), false);
  select.addEventListener("change", function () {
    apply(select.value, true);
  });
})();

(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("webdb-theme");
  } catch (error) {
    theme = null;
  }
  if (theme !== "team" && theme !== "light" && theme !== "dark") {
    try {
      var older = localStorage.getItem("webdb-mode");
      if (older === "light" || older === "dark") theme = older;
    } catch (error) {
      theme = null;
    }
  }
  if (theme !== "team" && theme !== "light" && theme !== "dark") theme = "team";
  document.documentElement.setAttribute("data-mode", theme);
  document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
})();

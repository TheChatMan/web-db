(function () {
  var mode = null;
  try {
    mode = localStorage.getItem("webdb-mode");
  } catch (error) {
    mode = null;
  }
  if (mode !== "dark" && mode !== "light") {
    mode = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.setAttribute("data-mode", mode);
  document.documentElement.style.colorScheme = mode;
})();

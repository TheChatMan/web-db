(function () {
  var banner = document.getElementById("update-banner");
  var refresh = document.getElementById("update-refresh");
  if (!("serviceWorker" in navigator)) return;

  if (refresh) {
    refresh.addEventListener("click", function () {
      location.reload();
    });
  }

  var hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register("/sw.js").then(function (registration) {
    registration.addEventListener("updatefound", function () {
      var worker = registration.installing;
      if (!worker) return;
      worker.addEventListener("statechange", function () {
        if (worker.state === "activated" && hadController && banner) {
          banner.hidden = false;
        }
      });
    });
  }).catch(function () {});
})();

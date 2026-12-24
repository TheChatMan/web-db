(function () {
  var nearBtn = document.querySelector("[data-near-me]");
  var nearStatus = document.querySelector("[data-near-status]");
  var placeSelect = document.querySelector("[data-jump-place]");
  var directory = document.getElementById("county-directory");
  var liveDirectory = document.getElementById("live-states-directory");
  var payloadPromise = null;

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

  function withClass(url) {
    if (!url) return url;
    var path = url.replace(/\/?$/, "/");
    if (/\/c[123]\/$/.test(path)) return path;
    if (/\/park\//.test(path)) return path;
    if (/^\/[a-z]{2}\/$/.test(path)) return path;
    return path + "c" + selectedClass() + "/";
  }

  document.querySelectorAll("[data-jump-select]").forEach(function (select) {
    select.addEventListener("change", function () {
      var url = select.value;
      if (!url) return;
      location.href = select.hasAttribute("data-jump-place") ? withClass(url) : url;
    });
  });

  var browseForm = document.querySelector("[data-browse-counties]");
  var browseSelect = browseForm && browseForm.querySelector("select");

  function openBrowseCounties() {
    var url = browseSelect && browseSelect.value;
    if (!url) return;
    location.href = url;
  }

  if (browseForm) {
    browseForm.addEventListener("submit", function (event) {
      event.preventDefault();
      openBrowseCounties();
    });
  }
  if (browseSelect) {
    browseSelect.addEventListener("change", openBrowseCounties);
  }

  function openFromHash() {
    var hash = location.hash.replace(/^#/, "");
    if (!hash) return;
    if (directory && (hash === "counties" || hash === "county-directory" || hash.indexOf("county-") === 0 || hash.indexOf("county-directory-letter-") === 0)) {
      directory.open = true;
    }
    if (liveDirectory && (hash === "live-states" || hash === "live-states-directory")) {
      liveDirectory.open = true;
    }
  }

  if (directory) {
    directory.addEventListener("toggle", function () {
      if (directory.open && location.hash === "#counties") return;
    });
  }
  window.addEventListener("hashchange", openFromHash);
  openFromHash();

  function setStatus(text) {
    if (!nearStatus) return;
    nearStatus.hidden = !text;
    nearStatus.textContent = text || "";
  }

  function loadPayload() {
    if (!payloadPromise) {
      payloadPromise = fetch("/near-me.json").then(function (response) {
        if (!response.ok) throw new Error("near-me");
        return response.json();
      });
    }
    return payloadPromise;
  }

  function inBbox(lon, lat, bbox) {
    return bbox && lon >= bbox[0] && lat >= bbox[1] && lon <= bbox[2] && lat <= bbox[3];
  }

  function inRing(lon, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      var xi = ring[i][0];
      var yi = ring[i][1];
      var xj = ring[j][0];
      var yj = ring[j][1];
      var intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-15) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function inCounty(lon, lat, county) {
    if (!inBbox(lon, lat, county.bbox)) return false;
    var rings = county.rings || [];
    if (!rings.length) return false;
    if (!inRing(lon, lat, rings[0])) return false;
    for (var i = 1; i < rings.length; i += 1) {
      if (inRing(lon, lat, rings[i])) return false;
    }
    return true;
  }

  function nearestCounty(lon, lat, counties) {
    var best = null;
    var bestDist = Infinity;
    counties.forEach(function (county) {
      var dx = (county.lon - lon) * Math.cos((lat * Math.PI) / 180);
      var dy = county.lat - lat;
      var dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = county;
      }
    });
    return bestDist <= 0.02 ? best : null;
  }

  function matchPlace(lat, lon, payload) {
    var states = (payload && payload.states) || [];
    for (var s = 0; s < states.length; s += 1) {
      var state = states[s];
      var counties = state.counties || [];
      for (var c = 0; c < counties.length; c += 1) {
        if (inCounty(lon, lat, counties[c])) {
          return { state: state, county: counties[c] };
        }
      }
      if (inBbox(lon, lat, state.bbox)) {
        var near = nearestCounty(lon, lat, counties);
        if (near) return { state: state, county: near };
      }
    }
    return null;
  }

  function failMessage(error) {
    if (!navigator.geolocation) return "Location is not available on this device. Search or pick a county instead.";
    if (error && error.code === 1) return "Location permission was denied. Search or pick a county instead.";
    if (error && error.code === 3) return "Location lookup timed out. Search or pick a county instead.";
    return "Location is unavailable. Search or pick a county instead.";
  }

  if (nearBtn) {
    nearBtn.addEventListener("click", function () {
      setStatus("Looking up your location.");
      if (!navigator.geolocation) {
        setStatus(failMessage());
        return;
      }
      navigator.geolocation.getCurrentPosition(function (position) {
        var lat = position.coords.latitude;
        var lon = position.coords.longitude;
        loadPayload().then(function (payload) {
          var match = matchPlace(lat, lon, payload);
          if (!match) {
            setStatus("You are outside the live states. Search or pick a live state instead.");
            return;
          }
          setStatus("Opening " + match.county.name + ".");
          location.href = withClass(match.county.href);
        }).catch(function () {
          setStatus("Location lookup is unavailable. Search or pick a county instead.");
        });
      }, function (error) {
        setStatus(failMessage(error));
      }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    });
  }

  if (placeSelect) {
    placeSelect.setAttribute("data-ready", "1");
  }
})();

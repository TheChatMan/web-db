(function () {
  function toast(message) {
    var node = document.querySelector("[data-toast]");
    var text = document.querySelector("[data-toast-text]");
    if (!node || !text) return;
    text.textContent = message;
    node.hidden = false;
  }

  function copy(url, copiedText) {
    function done(ok) {
      toast(ok ? (copiedText || "Link copied") : "Copy this link: " + url);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        done(true);
      }).catch(function () {
        done(fallback(url));
      });
      return;
    }
    done(fallback(url));
  }

  function fallback(url) {
    var area = document.createElement("textarea");
    area.value = url;
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  document.querySelectorAll("[data-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      copy(button.getAttribute("data-url") || location.href, button.getAttribute("data-copied"));
    });
  });

  document.querySelectorAll("[data-share]").forEach(function (button) {
    button.addEventListener("click", function () {
      import("/scripts/share.js").then(function (mod) {
        return mod.shareAnswer(button, copy);
      }).catch(function () {
        copy(button.getAttribute("data-url") || location.href);
      });
    });
  });
})();

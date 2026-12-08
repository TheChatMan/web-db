function cssColor(name, fallback) {
  var value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function wrap(ctx, text, max, size) {
  var words = String(text || "").split(/\s+/);
  var lines = [];
  var line = "";
  ctx.font = "800 " + size + "px \"Barlow Condensed\", sans-serif";
  words.forEach(function (word) {
    var next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function icon(ctx, status, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = cssColor("--onc", "#ffffff");
  ctx.fillStyle = cssColor("--onc", "#ffffff");
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (status === "ok") {
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(-12, 36);
    ctx.lineTo(52, -40);
    ctx.stroke();
  } else if (status === "no") {
    ctx.beginPath();
    ctx.moveTo(-36, -36);
    ctx.lineTo(36, 36);
    ctx.moveTo(36, -36);
    ctx.lineTo(-36, 36);
    ctx.stroke();
  } else if (status === "pend") {
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-30, -70);
    ctx.lineTo(30, -70);
    ctx.lineTo(8, 0);
    ctx.lineTo(30, 70);
    ctx.lineTo(-30, 70);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 42, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export async function shareAnswer(button, copy) {
  var url = button.getAttribute("data-url") || location.href;
  var status = button.getAttribute("data-status") || "cond";
  try {
    await document.fonts.load("800 160px \"Barlow Condensed\"");
  } catch (error) {
    status = status;
  }
  var canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  var ctx = canvas.getContext("2d");
  var primary = cssColor("--st-primary", "#203731");
  var accent = cssColor("--st-accent", "#FFB612");
  var cream = cssColor("--n-cream", "#FBF7EA");
  var ink = cssColor("--n-ink", "#14201C");
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = accent;
  ctx.fillRect(70, 70, 84, 84);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(118, 82);
  ctx.lineTo(92, 122);
  ctx.lineTo(112, 122);
  ctx.lineTo(104, 150);
  ctx.lineTo(138, 108);
  ctx.lineTo(116, 108);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.font = "800 64px \"Barlow Condensed\", sans-serif";
  ctx.fillText("US eBike Database", 176, 132);
  var kind = button.getAttribute("data-kind");
  var headline = kind === "progress" ? "49 TO GO" : (button.getAttribute("data-class-label") || "Class") + "?";
  ctx.fillStyle = accent;
  ctx.font = "800 150px \"Barlow Condensed\", sans-serif";
  ctx.fillText(headline.toUpperCase(), 70, 340);
  var key = status === "ok" ? "--ok" : status === "no" ? "--no" : status === "pend" ? "--pend" : "--cond";
  var bg = cssColor(key + "-bg", "#FDEBD3");
  var fg = cssColor(key + "-ink", "#14201C");
  var fill = cssColor(key, "#B45309");
  roundRect(ctx, 70, 400, 940, 250, 28, bg);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(210, 525, 78, 0, Math.PI * 2);
  ctx.fill();
  icon(ctx, status, 210, 525);
  ctx.fillStyle = fg;
  ctx.font = "800 92px \"Barlow Condensed\", sans-serif";
  var lines = wrap(ctx, button.getAttribute("data-headline") || "", 620, 92);
  lines.forEach(function (line, index) {
    ctx.fillText(line, 320, 490 + index * 90);
  });
  ctx.fillStyle = cream;
  ctx.font = "800 54px \"Barlow Condensed\", sans-serif";
  ctx.fillText(button.getAttribute("data-place") || "Wisconsin", 70, 760);
  ctx.font = "800 36px \"Barlow Condensed\", sans-serif";
  ctx.fillStyle = accent;
  ctx.fillText("ebike.chatman.solutions", 70, 980);
  ctx.fillStyle = cream;
  ctx.font = "800 32px \"Barlow Condensed\", sans-serif";
  var stamp = (button.getAttribute("data-stamp") || "Verified") + " " + (button.getAttribute("data-date") || "");
  ctx.fillText(stamp, 70, 900);

  var blob = await new Promise(function (resolve) {
    canvas.toBlob(resolve, "image/png");
  });
  var file = new File([blob], "ebike-answer.png", { type: "image/png" });
  var shareData = {
    files: [file],
    title: button.getAttribute("data-title") || "US eBike Database",
    text: button.getAttribute("data-text") || "",
    url: url,
  };
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share(shareData);
      return;
    }
  } catch (error) {
    if (error && error.name === "AbortError") return;
  }
  copy(url);
  var link = document.querySelector("[data-download]");
  if (link && blob) {
    link.href = URL.createObjectURL(blob);
    link.hidden = false;
  }
}

function roundRect(ctx, x, y, w, h, r, color) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

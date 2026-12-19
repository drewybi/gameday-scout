(function (global) {
  const W = 1080;
  const H = 1350;

  function hexToRgb(hex) {
    const n = String(hex || "#003B9D").replace("#", "");
    const full = n.length === 3 ? n.split("").map((c) => c + c).join("") : n;
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function shade(hex, amt) {
    const { r, g, b } = hexToRgb(hex);
    const c = (v) => Math.max(0, Math.min(255, v + amt));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  }

  function splitHeadline(headline, goldFrom) {
    const h = String(headline || "").trim();
    const g = String(goldFrom || "").trim();
    if (g && h.toUpperCase().endsWith(g.toUpperCase())) {
      return {
        white: h.slice(0, h.length - g.length).trim(),
        gold: h.slice(h.length - g.length).trim(),
      };
    }
    const words = h.split(/\s+/).filter(Boolean);
    if (words.length <= 1) return { white: "", gold: h };
    const cut = Math.max(1, Math.ceil(words.length / 2));
    return { white: words.slice(0, cut).join(" "), gold: words.slice(cut).join(" ") };
  }

  function wrapText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStripes(ctx, primary) {
    ctx.save();
    ctx.strokeStyle = rgba("#ffffff", 0.045);
    ctx.lineWidth = 18;
    for (let x = -H; x < W + H; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
    }
    ctx.restore();
    void primary;
  }

  function drawLogo(ctx, img, x, y, w, h, clubName, accent) {
    if (img && img.complete && img.naturalWidth) {
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x, y + (h - dh) / 2, dw, dh);
      return;
    }
    roundRect(ctx, x, y, w, h, 12);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = "#00235E";
    ctx.font = '800 28px "Barlow Condensed", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const initials = String(clubName || "Club")
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 3)
      .toUpperCase();
    ctx.fillText(initials, x + w / 2, y + h / 2 + 1);
  }

  function fixtureLine(fixture) {
    const round = String(fixture.roundOpponent || "").replace(/\s+vs\s+/i, "  •  VS ");
    const bits = [
      round.toUpperCase(),
      String(fixture.dateTime || "").toUpperCase(),
      String(fixture.venue || "")
        .replace(/\s+·\s+Home/i, "")
        .replace(/\s+·\s+Away/i, "")
        .toUpperCase(),
    ].filter(Boolean);
    return bits.join("   •   ");
  }

  async function loadImage(src) {
    if (!src) return null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    try {
      await img.decode();
      return img;
    } catch (_err) {
      return null;
    }
  }

  async function ensureFonts() {
    if (!document.fonts) return;
    await Promise.all([
      document.fonts.load('800 64px "Barlow Condensed"'),
      document.fonts.load('italic 800 92px "Barlow Condensed"'),
      document.fonts.load('italic 900 108px "Barlow Condensed"'),
      document.fonts.load('700 28px "Barlow Condensed"'),
      document.fonts.load('600 28px Inter'),
      document.fonts.load('500 30px Inter'),
    ]);
    await document.fonts.ready;
  }

  function drawSlide(canvas, payload) {
    const ctx = canvas.getContext("2d");
    const { club, fixture, key, index, logoImg } = payload;
    const primary = club.primaryColor || "#003B9D";
    const accent = club.accentColor || "#FFCC00";
    const navy = shade(primary, -40);
    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, rgba("#ffffff", 0.05));
    grad.addColorStop(1, rgba(navy, 0.28));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    drawStripes(ctx, primary);

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, W, 16);

    drawLogo(ctx, logoImg, 48, 42, 118, 92, club.name, accent);

    ctx.fillStyle = "#fff";
    ctx.font = '800 42px "Barlow Condensed", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(String(club.name || "CLUB").toUpperCase(), 180, 82);
    ctx.fillStyle = accent;
    ctx.font = '700 26px "Barlow Condensed", sans-serif';
    ctx.fillText(String(fixture.teamDivision || club.teamLabel || "").toUpperCase(), 180, 116);

    roundRect(ctx, 860, 52, 168, 64, 32);
    ctx.fillStyle = rgba("#001845", 0.35);
    ctx.fill();
    ctx.strokeStyle = rgba("#ffffff", 0.18);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '800 34px "Barlow Condensed", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(`${String(index + 1).padStart(2, "0")}  /  05`, 944, 94);

    ctx.strokeStyle = rgba("#ffffff", 0.18);
    ctx.beginPath();
    ctx.moveTo(48, 156);
    ctx.lineTo(1032, 156);
    ctx.stroke();

    ctx.fillStyle = "#d7e6ff";
    ctx.font = '700 24px "Barlow Condensed", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(fixtureLine(fixture), 540, 198);

    ctx.beginPath();
    ctx.moveTo(48, 220);
    ctx.lineTo(1032, 220);
    ctx.stroke();

    const cat = String(key.category || "KEY").toUpperCase();
    ctx.font = '800 26px "Barlow Condensed", sans-serif';
    const catW = Math.min(420, ctx.measureText(cat).width + 36);
    roundRect(ctx, 56, 248, catW, 46, 10);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = navy;
    ctx.textAlign = "left";
    ctx.fillText(cat, 74, 280);

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.font = 'italic 800 280px "Barlow Condensed", sans-serif';
    ctx.textAlign = "right";
    ctx.strokeText(String(index + 1).padStart(2, "0"), 1040, 470);
    ctx.restore();

    ctx.fillStyle = "#8ec4ff";
    ctx.font = '700 28px "Barlow Condensed", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("GAMEDAY SCOUT  ·  KEY", 56, 340);

    const parts = splitHeadline(key.headline, key.goldFrom);
    ctx.font = 'italic 800 92px "Barlow Condensed", sans-serif';
    const whiteLines = wrapText(ctx, parts.white.toUpperCase(), 960);
    const goldLines = wrapText(ctx, parts.gold.toUpperCase(), 960);
    let y = 430;
    ctx.fillStyle = "#fff";
    whiteLines.forEach((line) => {
      ctx.fillText(line, 56, y);
      y += 92;
    });
    ctx.fillStyle = accent;
    goldLines.forEach((line) => {
      ctx.fillText(line, 56, y);
      y += 92;
    });

    const noteTop = Math.max(y + 8, 620);
    ctx.fillStyle = rgba("#7eb6ff", 0.95);
    ctx.fillRect(56, noteTop, 8, 86);
    ctx.fillStyle = "#eef4ff";
    ctx.font = '500 30px Inter, sans-serif';
    const noteLines = wrapText(ctx, key.note || "", 920).slice(0, 3);
    noteLines.forEach((line, i) => {
      ctx.fillText(line, 84, noteTop + 32 + i * 36);
    });

    if (key.diagram && key.diagram !== "none") {
      global.GDSDiagrams.drawCourt(
        ctx,
        150,
        790,
        780,
        400,
        key.diagram,
        key.labels || {},
        { primary, accent }
      );
    }

    ctx.strokeStyle = rgba("#ffffff", 0.18);
    ctx.beginPath();
    ctx.moveTo(48, 1224);
    ctx.lineTo(1032, 1224);
    ctx.stroke();

    drawLogo(ctx, logoImg, 48, 1244, 78, 62, club.name, accent);
    ctx.fillStyle = "#fff";
    ctx.font = '800 26px "Barlow Condensed", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(String(club.name || "CLUB").toUpperCase(), 138, 1284);
    ctx.fillStyle = rgba("#ffffff", 0.35);
    ctx.fillText("|", 430, 1284);
    ctx.fillStyle = "#fff";
    ctx.fillText("GAMEDAY ", 456, 1284);
    const gw = ctx.measureText("GAMEDAY ").width;
    ctx.fillStyle = accent;
    ctx.fillText("SCOUT", 456 + gw, 1284);
    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.font = '800 26px "Barlow Condensed", sans-serif';
    ctx.fillText(`KEY ${String(index + 1).padStart(2, "0")} OF 05`, 1032, 1284);
  }

  async function renderSlideCanvas(payload) {
    await ensureFonts();
    const canvas = document.createElement("canvas");
    drawSlide(canvas, payload);
    return canvas;
  }

  async function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error("PNG export failed."));
        else resolve(blob);
      }, "image/png");
    });
  }

  async function renderAll(club, fixture, keys, logoImg) {
    await ensureFonts();
    const slides = [];
    for (let i = 0; i < keys.length; i += 1) {
      const canvas = document.createElement("canvas");
      drawSlide(canvas, { club, fixture, key: keys[i], index: i, logoImg });
      const blob = await canvasToPngBlob(canvas);
      slides.push({ canvas, blob, index: i });
    }
    return slides;
  }

  global.GDSSlides = {
    W,
    H,
    splitHeadline,
    loadImage,
    ensureFonts,
    drawSlide,
    renderSlideCanvas,
    canvasToPngBlob,
    renderAll,
  };
})(window);

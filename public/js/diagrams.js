(function (global) {
  const DIAGRAMS = [
    { id: "tipoff", name: "Tip-Off Pressure", labels: ["a", "b", "c", "d", "e"] },
    { id: "force-left", name: "Force Left / No Middle", labels: ["a", "b", "c"] },
    { id: "transition", name: "Transition Push", labels: ["a", "b", "c"] },
    { id: "boxout", name: "Paint Box-Out", labels: ["a", "b", "c", "d"] },
    { id: "sprint-back", name: "Sprint Back / Next Play", labels: ["a", "b", "c"] },
    { id: "open-court", name: "Open Court", labels: [] },
    { id: "none", name: "None", labels: [] },
  ];

  function lab(labels, key, fallback) {
    const v = labels && labels[key] != null ? String(labels[key]).trim() : "";
    return v || fallback;
  }

  function courtLines(ctx, x, y, w, h, full) {
    ctx.save();
    ctx.strokeStyle = "rgba(210, 226, 255, 0.55)";
    ctx.lineWidth = Math.max(1.4, w * 0.006);
    ctx.strokeRect(x, y, w, h);
    if (full) {
      ctx.beginPath();
      ctx.moveTo(x, y + h / 2);
      ctx.lineTo(x + w, y + h / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 0.12, 0, Math.PI * 2);
      ctx.stroke();
      drawHalf(ctx, x, y, w, h / 2, false);
      drawHalf(ctx, x, y + h / 2, w, h / 2, true);
    } else {
      drawHalf(ctx, x, y, w, h, true);
    }
    ctx.restore();
  }

  function drawHalf(ctx, x, y, w, h, hoopBottom) {
    const hoopY = hoopBottom ? y + h - h * 0.08 : y + h * 0.08;
    const dir = hoopBottom ? -1 : 1;
    ctx.beginPath();
    ctx.arc(x + w / 2, hoopY, w * 0.035, 0, Math.PI * 2);
    ctx.stroke();
    const keyW = w * 0.36;
    const keyH = h * 0.38;
    const keyX = x + (w - keyW) / 2;
    const keyY = hoopBottom ? y + h - keyH : y;
    ctx.strokeRect(keyX, keyY, keyW, keyH);
    ctx.beginPath();
    ctx.arc(x + w / 2, hoopBottom ? keyY : keyY + keyH, keyW * 0.42, hoopBottom ? Math.PI : 0, hoopBottom ? 0 : Math.PI, !hoopBottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, hoopY, w * 0.42, hoopBottom ? Math.PI * 1.08 : 0.08, hoopBottom ? Math.PI * 1.92 : Math.PI - 0.08);
    ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.setLineDash([]);
    void dir;
  }

  function player(ctx, px, py, r, fill, text, textColor) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.font = `800 ${Math.round(r * 1.05)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(text), px, py + 0.5);
  }

  function arrow(ctx, x1, y1, x2, y2, color, width) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 12 * Math.cos(ang - 0.4), y2 - 12 * Math.sin(ang - 0.4));
    ctx.lineTo(x2 - 12 * Math.cos(ang + 0.4), y2 - 12 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function caption(ctx, text, x, y, color, size) {
    ctx.fillStyle = color;
    ctx.font = `800 ${size}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawCourt(ctx, x, y, w, h, diagram, labels, colors) {
    const gold = (colors && colors.accent) || "#FFCC00";
    const primary = (colors && colors.primary) || "#003B9D";
    ctx.save();
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = shade(primary, -18);
    ctx.fill();
    ctx.strokeStyle = "rgba(180, 210, 255, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();

    if (diagram === "none") {
      caption(ctx, "NO DIAGRAM", x + w / 2, y + h / 2, "rgba(255,255,255,0.45)", Math.round(h * 0.12));
      ctx.restore();
      return;
    }

    const pad = w * 0.08;
    const full = diagram === "transition" || diagram === "sprint-back";
    const cx = x + pad;
    const cy = y + pad * 0.7;
    const cw = w - pad * 2;
    const ch = h - pad * 1.35;
    courtLines(ctx, cx, cy, cw, ch, full);

    const r = Math.max(11, w * 0.038);

    if (diagram === "tipoff" || diagram === "open-court") {
      if (diagram === "tipoff") {
        const pts = [
          [0.5, 0.28, lab(labels, "a", "1")],
          [0.32, 0.42, lab(labels, "b", "2")],
          [0.68, 0.42, lab(labels, "c", "3")],
          [0.38, 0.62, lab(labels, "d", "4")],
          [0.62, 0.62, lab(labels, "e", "5")],
        ];
        pts.forEach(([px, py, t]) => player(ctx, cx + cw * px, cy + ch * py, r, gold, t, "#00235E"));
        caption(ctx, "TIP-OFF PRESSURE", x + w / 2, y + h - 14, gold, Math.round(h * 0.08));
      } else {
        caption(ctx, "OPEN COURT", x + w / 2, y + h - 14, gold, Math.round(h * 0.08));
      }
    }

    if (diagram === "force-left") {
      const p12 = [cx + cw * 0.56, cy + ch * 0.24];
      const dfd = [cx + cw * 0.48, cy + ch * 0.4];
      const help = [cx + cw * 0.22, cy + ch * 0.7];
      player(ctx, p12[0], p12[1], r, "#F4F7FC", lab(labels, "a", "12"), "#00235E");
      player(ctx, dfd[0], dfd[1], r * 0.92, gold, lab(labels, "b", "D"), "#00235E");
      player(ctx, help[0], help[1], r, gold, lab(labels, "c", "0"), "#00235E");
      ctx.strokeStyle = gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p12[0] - 8, p12[1] + 10);
      ctx.quadraticCurveTo(cx + cw * 0.28, cy + ch * 0.42, help[0] + 8, help[1] - 12);
      ctx.stroke();
      arrow(ctx, help[0] + 18, help[1] - 22, help[0] + 4, help[1] - 8, gold, 4);
      caption(ctx, "FORCE LEFT", cx + cw * 0.28, cy + ch * 0.2, gold, Math.round(h * 0.075));
      caption(ctx, "SIDELINE HELP", help[0] + 8, help[1] + r + 14, "#fff", Math.round(h * 0.065));
      const nx = cx + cw * 0.62;
      const ny = cy + ch * 0.58;
      ctx.beginPath();
      ctx.arc(nx, ny, r * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = "#ff4d4d";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(nx - r * 0.7, ny + r * 0.7);
      ctx.lineTo(nx + r * 0.7, ny - r * 0.7);
      ctx.stroke();
      caption(ctx, "NO MIDDLE", nx + 6, ny - r - 12, "#ff6b6b", Math.round(h * 0.07));
    }

    if (diagram === "transition") {
      player(ctx, cx + cw * 0.5, cy + ch * 0.78, r, gold, lab(labels, "a", "1"), "#00235E");
      player(ctx, cx + cw * 0.28, cy + ch * 0.62, r, gold, lab(labels, "b", "3"), "#00235E");
      player(ctx, cx + cw * 0.72, cy + ch * 0.62, r, gold, lab(labels, "c", "4"), "#00235E");
      arrow(ctx, cx + cw * 0.5, cy + ch * 0.7, cx + cw * 0.5, cy + ch * 0.22, gold, 4);
      arrow(ctx, cx + cw * 0.3, cy + ch * 0.56, cx + cw * 0.3, cy + ch * 0.2, "#fff", 3);
      arrow(ctx, cx + cw * 0.7, cy + ch * 0.56, cx + cw * 0.7, cy + ch * 0.2, "#fff", 3);
      caption(ctx, "PUSH PACE", x + w / 2, y + 16, gold, Math.round(h * 0.08));
    }

    if (diagram === "boxout") {
      player(ctx, cx + cw * 0.5, cy + ch * 0.7, r, gold, lab(labels, "a", "24"), "#00235E");
      player(ctx, cx + cw * 0.34, cy + ch * 0.58, r, "#F4F7FC", lab(labels, "b", "4"), "#00235E");
      player(ctx, cx + cw * 0.66, cy + ch * 0.58, r, "#F4F7FC", lab(labels, "c", "5"), "#00235E");
      player(ctx, cx + cw * 0.5, cy + ch * 0.48, r, "#F4F7FC", lab(labels, "d", "3"), "#00235E");
      caption(ctx, "BOX OUT", x + w / 2, y + h - 14, gold, Math.round(h * 0.08));
    }

    if (diagram === "sprint-back") {
      player(ctx, cx + cw * 0.28, cy + ch * 0.28, r, gold, lab(labels, "a", "1"), "#00235E");
      player(ctx, cx + cw * 0.5, cy + ch * 0.24, r, gold, lab(labels, "b", "2"), "#00235E");
      player(ctx, cx + cw * 0.72, cy + ch * 0.28, r, gold, lab(labels, "c", "3"), "#00235E");
      arrow(ctx, cx + cw * 0.28, cy + ch * 0.36, cx + cw * 0.28, cy + ch * 0.82, gold, 4);
      arrow(ctx, cx + cw * 0.5, cy + ch * 0.32, cx + cw * 0.5, cy + ch * 0.82, gold, 4);
      arrow(ctx, cx + cw * 0.72, cy + ch * 0.36, cx + cw * 0.72, cy + ch * 0.82, gold, 4);
      caption(ctx, "SPRINT BACK", x + w / 2, y + h - 14, gold, Math.round(h * 0.08));
    }

    ctx.restore();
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

  function shade(hex, amt) {
    const n = hex.replace("#", "");
    const num = parseInt(n.length === 3 ? n.split("").map((c) => c + c).join("") : n, 16);
    let r = (num >> 16) + amt;
    let g = ((num >> 8) & 255) + amt;
    let b = (num & 255) + amt;
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    return `rgb(${r},${g},${b})`;
  }

  function courtSvg(diagram, labels, colors) {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 200;
    const ctx = canvas.getContext("2d");
    drawCourt(ctx, 0, 0, 320, 200, diagram, labels || {}, colors || {});
    return canvas.toDataURL("image/png");
  }

  global.GDSDiagrams = { DIAGRAMS, drawCourt, courtSvg, lab };
})(window);

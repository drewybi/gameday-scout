(function (global) {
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

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fixtureLine(fixture) {
    return [fixture.roundOpponent, fixture.dateTime, fixture.venue]
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join("  ·  ");
  }

  function logoHtml(club) {
    if (club.logoUrl) {
      return `<img class="deck-logo" src="${escapeHtml(club.logoUrl)}" alt="${escapeHtml(club.name)} logo" />`;
    }
    const initials = String(club.name || "Club")
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return `<div class="deck-fallback">${escapeHtml(initials)}</div>`;
  }

  function slideHtml(payload) {
    const { club, fixture, key, index } = payload;
    const parts = splitHeadline(key.headline, key.goldFrom);
    const n = String(index + 1).padStart(2, "0");
    return `
      <article class="deck-slide" data-index="${index}">
        <div class="deck-goldbar"></div>
        <header class="deck-head">
          ${logoHtml(club)}
          <div>
            <b>${escapeHtml(club.name)}</b>
            <small>${escapeHtml(fixture.teamDivision || club.teamLabel || "")}</small>
          </div>
        </header>
        <p class="deck-fixture">${escapeHtml(fixtureLine(fixture))}</p>
        <div class="deck-body">
          <span class="deck-cat">${escapeHtml(key.category || "KEY")}</span>
          <h1>
            ${parts.white ? `<span class="white">${escapeHtml(parts.white)}</span>` : ""}
            ${parts.gold ? `<span class="gold">${escapeHtml(parts.gold)}</span>` : ""}
          </h1>
          <div class="deck-note">
            <i></i>
            <p>${escapeHtml(key.note || "")}</p>
          </div>
        </div>
        <footer class="deck-foot">
          <span>${escapeHtml(club.name)}</span>
          <strong>Key ${n} of 05</strong>
        </footer>
      </article>
    `;
  }

  global.GDSSlides = { splitHeadline, slideHtml, fixtureLine, escapeHtml };
})(window);

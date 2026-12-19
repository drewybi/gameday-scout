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

  function pad(n) {
    return String(n).padStart(2, "0");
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
    const { club, fixture, key, index, total } = payload;
    const parts = splitHeadline(key.headline, key.goldFrom);
    const n = pad(index + 1);
    const of = pad(total || index + 1);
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
            ${parts.gold ? `<span class="gold">${escapeHtml(parts.gold)}</span>` : `<span class="gold">${escapeHtml(key.headline || "UNTITLED SLIDE")}</span>`}
          </h1>
          <div class="deck-note">
            <i></i>
            <p>${escapeHtml(key.note || "Add a short coaching note.")}</p>
          </div>
        </div>
        <footer class="deck-foot">
          <span>${escapeHtml(club.name)}</span>
          <strong>Slide ${n} of ${of}</strong>
        </footer>
      </article>
    `;
  }

  function checkinSlideHtml(payload) {
    const { club, fixture, checkins, checkinCount, rosterCount, index, total, interactive } = payload;
    const n = pad((index || 0) + 1);
    const of = pad(total || (index || 0) + 1);
    const rows = (checkins || []).map((player) => {
      const on = Boolean(player.checkedIn);
      const label = `${player.number ? `#${player.number} ` : ""}${player.name}`;
      if (!interactive) {
        return `
          <div class="checkin-row ${on ? "on" : ""}">
            <span class="checkin-box">${on ? "✓" : ""}</span>
            <b>${escapeHtml(label)}</b>
            <em>${on ? "👍" : ""}</em>
          </div>
        `;
      }
      return `
        <button class="checkin-row ${on ? "on" : ""}" type="button" data-player="${escapeHtml(player.id)}" aria-pressed="${on}">
          <span class="checkin-box">${on ? "✓" : ""}</span>
          <b>${escapeHtml(label)}</b>
          <em>👍</em>
        </button>
      `;
    }).join("") || `<p class="checkin-empty">No players on this team list yet.</p>`;
    return `
      <article class="deck-slide checkin-slide" data-index="${index}">
        <div class="deck-goldbar"></div>
        <header class="deck-head">
          ${logoHtml(club)}
          <div>
            <b>${escapeHtml(club.name)}</b>
            <small>${escapeHtml(fixture.teamDivision || club.teamLabel || "")}</small>
          </div>
        </header>
        <p class="deck-fixture">${escapeHtml(fixtureLine(fixture))}</p>
        <div class="deck-body checkin-body">
          <span class="deck-cat">TEAM CHECK-IN</span>
          <h1>
            <span class="white">READ THE</span>
            <span class="gold">SCOUT</span>
          </h1>
          <p class="checkin-count" id="checkinCount">${Number(checkinCount || 0)} / ${Number(rosterCount || 0)} Players Confirmed</p>
          <div class="checkin-list" id="checkinList">${rows}</div>
        </div>
        <footer class="deck-foot">
          <span>${escapeHtml(club.name)}</span>
          <strong>Slide ${n} of ${of}</strong>
        </footer>
      </article>
    `;
  }

  global.GDSSlides = { splitHeadline, slideHtml, checkinSlideHtml, fixtureLine, escapeHtml, pad };
})(window);

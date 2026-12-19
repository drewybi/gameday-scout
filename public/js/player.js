(function () {
  const root = document.getElementById("playerRoot");
  const slug = location.pathname.split("/").filter(Boolean).pop();
  let index = 0;
  let deck = null;
  let startX = 0;
  let tracking = false;
  let pollTimer = null;

  function slideTotal() {
    return (deck.keys || []).length + (deck.includeCheckin ? 1 : 0);
  }

  function applyTheme(club) {
    document.documentElement.style.setProperty("--club", club.primaryColor || "#003B9D");
    document.documentElement.style.setProperty("--gold", club.accentColor || "#FFCC00");
    document.querySelector('meta[name="theme-color"]').setAttribute("content", club.primaryColor || "#00235E");
    document.title = `${club.name} · ${deck.fixture.roundOpponent || "GameDay Scout"}`;
  }

  function render() {
    const total = slideTotal();
    root.className = "player";
    root.style.setProperty("--slides", String(total));
    root.innerHTML = `
      <div class="progress-wrap">
        <div class="progress" id="progress">
          ${Array.from({ length: total }, (_, i) => `<button type="button" data-go="${i}" class="${i === index ? "on" : ""}" aria-label="Slide ${i + 1}"></button>`).join("")}
        </div>
        <b id="progressLabel">01 / ${GDSSlides.pad(total)}</b>
      </div>
      <div class="stage" id="stage">
        <div class="track" id="track">
          ${deck.keys.map((key, i) => GDSSlides.slideHtml({ club: deck.club, fixture: deck.fixture, key, index: i, total })).join("")}
          ${deck.includeCheckin ? GDSSlides.checkinSlideHtml({
            club: deck.club,
            fixture: deck.fixture,
            checkins: deck.checkins,
            checkinCount: deck.checkinCount,
            rosterCount: deck.rosterCount,
            index: deck.keys.length,
            total,
            interactive: true,
          }) : ""}
        </div>
        <button class="tap prev" type="button" aria-label="Previous slide"></button>
        <button class="tap next" type="button" aria-label="Next slide"></button>
      </div>
    `;
    bind();
    go(index, false);
  }

  function go(next, animate) {
    const total = slideTotal();
    index = Math.max(0, Math.min(total - 1, next));
    const track = document.getElementById("track");
    if (!track) return;
    track.style.transition = animate === false ? "none" : "transform 0.28s ease";
    track.style.transform = `translateX(-${index * 100}%)`;
    document.querySelectorAll("#progress button").forEach((btn, i) => btn.classList.toggle("on", i === index));
    const label = document.getElementById("progressLabel");
    if (label) label.textContent = `${GDSSlides.pad(index + 1)} / ${GDSSlides.pad(total)}`;
    const onCheckin = deck.includeCheckin && index === deck.keys.length;
    document.querySelectorAll(".tap").forEach((el) => {
      el.style.pointerEvents = onCheckin ? "none" : "auto";
    });
  }

  function onStart(x) {
    startX = x;
    tracking = true;
  }

  function onEnd(x) {
    if (!tracking) return;
    tracking = false;
    const dx = x - startX;
    if (Math.abs(dx) < 40) return;
    go(index + (dx < 0 ? 1 : -1));
  }

  function paintCheckins(data) {
    deck.checkins = data.checkins;
    deck.checkinCount = data.checkinCount;
    deck.rosterCount = data.rosterCount;
    const count = document.getElementById("checkinCount");
    if (count) count.textContent = `${data.checkinCount} / ${data.rosterCount} Players Confirmed`;
    (data.checkins || []).forEach((player) => {
      const row = document.querySelector(`[data-player="${player.id}"]`);
      if (!row) return;
      row.classList.toggle("on", Boolean(player.checkedIn));
      row.setAttribute("aria-pressed", player.checkedIn ? "true" : "false");
      const box = row.querySelector(".checkin-box");
      if (box) box.textContent = player.checkedIn ? "✓" : "";
    });
  }

  async function toggleCheckin(playerId) {
    const res = await fetch(`/api/public/games/${encodeURIComponent(slug)}/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Could not save check-in.");
    paintCheckins(data);
  }

  function bind() {
    document.querySelector(".tap.prev").addEventListener("click", () => go(index - 1));
    document.querySelector(".tap.next").addEventListener("click", () => go(index + 1));
    document.querySelectorAll("[data-go]").forEach((btn) => {
      btn.addEventListener("click", () => go(Number(btn.dataset.go)));
    });
    document.querySelectorAll("[data-player]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleCheckin(btn.dataset.player).catch((err) => {
          root.dataset.error = err.message;
        });
      });
    });
    const stage = document.getElementById("stage");
    stage.addEventListener("touchstart", (e) => onStart(e.changedTouches[0].clientX), { passive: true });
    stage.addEventListener("touchend", (e) => onEnd(e.changedTouches[0].clientX), { passive: true });
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      if (e.target.closest("[data-player]")) return;
      onStart(e.clientX);
    });
    stage.addEventListener("pointerup", (e) => {
      if (e.pointerType === "touch") return;
      if (e.target.closest("[data-player]")) return;
      onEnd(e.clientX);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (!deck) return;
    if (e.key === "ArrowRight" || e.key === " ") {
      e.preventDefault();
      go(index + 1);
    }
    if (e.key === "ArrowLeft") go(index - 1);
  });

  function startPoll() {
    clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/public/games/${encodeURIComponent(slug)}/checkins`);
        if (!res.ok) return;
        paintCheckins(await res.json());
      } catch (_err) {
        // keep the last known check-in state if a poll fails
      }
    }, 3000);
  }

  fetch(`/api/public/g/${encodeURIComponent(slug)}`)
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "This player link is not available.");
      deck = data;
      applyTheme(deck.club);
      render();
      startPoll();
    })
    .catch((err) => {
      root.className = "player-error";
      root.textContent = err.message;
    });
})();

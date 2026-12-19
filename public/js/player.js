(function () {
  const root = document.getElementById("playerRoot");
  const slug = location.pathname.split("/").filter(Boolean).pop();
  let index = 0;
  let deck = null;
  let startX = 0;
  let tracking = false;

  function applyTheme(club) {
    document.documentElement.style.setProperty("--club", club.primaryColor || "#003B9D");
    document.documentElement.style.setProperty("--gold", club.accentColor || "#FFCC00");
    document.querySelector('meta[name="theme-color"]').setAttribute("content", club.primaryColor || "#00235E");
    document.title = `${club.name} · ${deck.fixture.roundOpponent || "GameDay Scout"}`;
  }

  function render() {
    root.className = "player";
    root.innerHTML = `
      <div class="progress-wrap">
        <div class="progress" id="progress">
          ${deck.keys.map((_, i) => `<button type="button" data-go="${i}" class="${i === index ? "on" : ""}" aria-label="Key ${i + 1}"></button>`).join("")}
        </div>
        <b id="progressLabel">01 / 05</b>
      </div>
      <div class="stage" id="stage">
        <div class="track" id="track">
          ${deck.keys.map((key, i) => GDSSlides.slideHtml({ club: deck.club, fixture: deck.fixture, key, index: i })).join("")}
        </div>
        <button class="tap prev" type="button" aria-label="Previous key"></button>
        <button class="tap next" type="button" aria-label="Next key"></button>
      </div>
    `;
    bind();
    go(index, false);
  }

  function go(next, animate) {
    index = Math.max(0, Math.min(4, next));
    const track = document.getElementById("track");
    if (!track) return;
    track.style.transition = animate === false ? "none" : "transform 0.28s ease";
    track.style.transform = `translateX(-${index * 100}%)`;
    document.querySelectorAll("#progress button").forEach((btn, i) => btn.classList.toggle("on", i === index));
    const label = document.getElementById("progressLabel");
    if (label) label.textContent = `${String(index + 1).padStart(2, "0")} / 05`;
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

  function bind() {
    document.querySelector(".tap.prev").addEventListener("click", () => go(index - 1));
    document.querySelector(".tap.next").addEventListener("click", () => go(index + 1));
    document.querySelectorAll("[data-go]").forEach((btn) => {
      btn.addEventListener("click", () => go(Number(btn.dataset.go)));
    });
    const stage = document.getElementById("stage");
    stage.addEventListener("touchstart", (e) => onStart(e.changedTouches[0].clientX), { passive: true });
    stage.addEventListener("touchend", (e) => onEnd(e.changedTouches[0].clientX), { passive: true });
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      onStart(e.clientX);
    });
    stage.addEventListener("pointerup", (e) => {
      if (e.pointerType === "touch") return;
      onEnd(e.clientX);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === " ") {
      e.preventDefault();
      go(index + 1);
    }
    if (e.key === "ArrowLeft") go(index - 1);
  });

  fetch(`/api/public/g/${encodeURIComponent(slug)}`)
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "This player link is not available.");
      deck = data;
      applyTheme(deck.club);
      render();
    })
    .catch((err) => {
      root.className = "player-error";
      root.textContent = err.message;
    });
})();

(function () {
  const CATEGORIES = [
    "ENERGY · TIP-OFF",
    "DEFENCE · SCOUT",
    "TRANSITION",
    "REBOUNDING",
    "MINDSET · Q4",
    "OFFENCE",
    "SPECIAL SITUATIONS",
  ];

  const state = {
    user: null,
    club: null,
    nights: [],
    nightId: null,
    fixture: null,
    keys: null,
    defaults: null,
    step: 2,
    openKey: -1,
    previewIndex: 0,
    publicSlug: null,
    playerPath: null,
    dirty: false,
  };

  const $ = (id) => document.getElementById(id);
  const loginView = $("loginView");
  const appView = $("appView");

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  async function api(path, opts) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(opts && opts.headers) },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed.");
    return data;
  }

  function showLogin() {
    document.body.className = "login-page";
    loginView.hidden = false;
    appView.hidden = true;
    appView.innerHTML = "";
    setAuthTab("signin");
  }

  function showApp() {
    document.body.className = "app-page";
    loginView.hidden = true;
    appView.hidden = false;
    applyClubTheme();
    renderApp();
    window.scrollTo(0, 0);
  }

  function applyClubTheme() {
    const root = document.documentElement;
    root.style.setProperty("--club", state.club.primaryColor || "#003B9D");
    root.style.setProperty("--gold", state.club.accentColor || "#FFCC00");
    const navy = shade(state.club.primaryColor || "#003B9D", -42);
    root.style.setProperty("--club-navy", navy);
    document.querySelector('meta[name="theme-color"]').setAttribute("content", navy);
  }

  function shade(hex, amt) {
    const n = String(hex || "#003B9D").replace("#", "");
    const num = parseInt(n, 16);
    const c = (v) => Math.max(0, Math.min(255, v + amt));
    const r = c((num >> 16) & 255);
    const g = c((num >> 8) & 255);
    const b = c(num & 255);
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  function logoHtml(cls) {
    if (state.club.logoUrl) {
      return `<img class="${cls || "club-logo"}" src="${state.club.logoUrl}" alt="${escapeHtml(state.club.name)} logo" />`;
    }
    const initials = state.club.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
    return `<div class="club-fallback">${initials}</div>`;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  async function boot() {
    bindLogin();
    try {
      const me = await api("/api/auth/me");
      if (me.user) {
        await enterWorkspace();
      } else {
        showLogin();
      }
    } catch (_err) {
      showLogin();
    }
  }

  function bindLogin() {
    const tabs = $("authTabs");
    tabs.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-tab]");
      if (!btn) return;
      setAuthTab(btn.dataset.tab);
    });
    $("headerSignIn").addEventListener("click", () => $("signInEmail").focus());
    document.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = $(btn.dataset.toggle);
        input.type = input.type === "password" ? "text" : "password";
      });
    });
    $("signInForm").addEventListener("submit", onSignIn);
    $("signUpForm").addEventListener("submit", onSignUp);
    $("demoBtn").addEventListener("click", onDemo);
    $("forgotLink").addEventListener("click", () => setAuthTab("forgot"));
    $("backToSignIn").addEventListener("click", () => setAuthTab("signin"));
    $("forgotForm").addEventListener("submit", onForgot);
  }

  function setAuthTab(tab) {
    $("authTabs").classList.toggle("hidden", tab === "forgot");
    $("signInForm").classList.toggle("hidden", tab !== "signin");
    $("signUpForm").classList.toggle("hidden", tab !== "signup");
    $("forgotForm").classList.toggle("open", tab === "forgot");
    $("authTabs").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    if (tab === "signup") {
      $("authTitle").textContent = "Create Account";
      $("authSub").textContent = "Start your club workspace";
    } else if (tab === "forgot") {
      $("authTitle").textContent = "Reset Password";
      $("authSub").textContent = "We’ll create a reset code for this device";
    } else {
      $("authTitle").textContent = "Coach Sign In";
      $("authSub").textContent = "Sign in to your club workspace";
    }
  }

  async function onSignIn(e) {
    e.preventDefault();
    $("signInError").textContent = "";
    try {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: $("signInEmail").value,
          password: $("signInPassword").value,
          remember: $("keepSignedIn").checked,
        }),
      });
      await enterWorkspace();
    } catch (err) {
      $("signInError").textContent = err.message;
    }
  }

  async function onSignUp(e) {
    e.preventDefault();
    $("signUpError").textContent = "";
    try {
      await api("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          name: $("signUpName").value,
          clubName: $("signUpClub").value,
          email: $("signUpEmail").value,
          password: $("signUpPassword").value,
          remember: true,
        }),
      });
      await enterWorkspace();
    } catch (err) {
      $("signUpError").textContent = err.message;
    }
  }

  async function onDemo() {
    $("signInError").textContent = "";
    try {
      await api("/api/auth/demo", { method: "POST", body: "{}" });
      await enterWorkspace();
    } catch (err) {
      $("signInError").textContent = err.message;
    }
  }

  async function onForgot(e) {
    e.preventDefault();
    $("forgotError").textContent = "";
    try {
      if ($("resetFields").hidden) {
        const data = await api("/api/auth/forgot", {
          method: "POST",
          body: JSON.stringify({ email: $("forgotEmail").value }),
        });
        $("forgotNote").textContent = data.resetCode
          ? `${data.message} Code: ${data.resetCode}`
          : data.message;
        if (data.resetCode) {
          $("resetFields").hidden = false;
          $("forgotSubmit").textContent = "Update password";
        }
      } else {
        const data = await api("/api/auth/reset", {
          method: "POST",
          body: JSON.stringify({
            email: $("forgotEmail").value,
            code: $("resetCode").value,
            password: $("resetPassword").value,
          }),
        });
        $("forgotNote").textContent = data.message;
        setAuthTab("signin");
      }
    } catch (err) {
      $("forgotError").textContent = err.message;
    }
  }

  async function enterWorkspace() {
    const data = await api("/api/workspace");
    state.user = data.user;
    state.club = data.club;
    state.nights = data.nights;
    state.defaults = data.defaults;
    if (data.current) {
      state.nightId = data.current.id;
      state.fixture = data.current.fixture;
      state.keys = data.current.keys;
      state.publicSlug = data.current.publicSlug || null;
      state.playerPath = data.current.playerPath || null;
    } else {
      state.nightId = null;
      state.fixture = clone(data.defaults.fixture);
      state.keys = clone(data.defaults.keys);
      state.publicSlug = null;
      state.playerPath = null;
    }
    state.step = 2;
    state.dirty = false;
    showApp();
  }

  function renderApp() {
    appView.innerHTML = `
      <div class="app-shell">
        <header class="app-header">
          <div class="app-header-row">
            ${logoHtml()}
            <div class="app-brand">
              <small>${escapeHtml(state.club.name)} · ${escapeHtml((state.fixture.teamDivision || state.club.teamLabel || "").split("·")[0].trim())}</small>
              <b>GameDay <span>Scout</span></b>
            </div>
            <button class="coach-chip" id="coachMenu" type="button"><i>${escapeHtml((state.user.name || "C")[0].toUpperCase())}</i> Coach</button>
          </div>
        </header>
        <div class="steps">
          <button class="step ${state.step === 1 ? "on" : ""}" data-step="1" type="button"><span class="n">1</span> Fixture</button>
          <button class="step ${state.step === 2 ? "on" : ""}" data-step="2" type="button"><span class="n">2</span> 5 Keys</button>
          <button class="step ${state.step === 3 ? "on" : ""}" data-step="3" type="button"><span class="n">3</span> Share</button>
        </div>
        <div class="step-line"></div>
        <main class="app-main">
          <div class="app-layout ${state.step === 3 ? "share-mode" : ""}">
            <div>
              ${state.step === 1 ? fixtureStep() : ""}
              ${state.step === 2 ? keysStep() : ""}
              ${state.step === 3 ? shareStep() : ""}
            </div>
            <aside class="desktop-preview">${state.step === 3 ? "" : previewAside()}</aside>
          </div>
        </main>
        <div class="cta-bar">
          ${state.step < 3
            ? `<button type="button" id="primaryCta">${state.step === 1 ? "Continue to 5 Keys →" : "Publish & Copy Player Link →"}</button>`
            : `<button type="button" id="copyCta">Copy Player Link</button>`}
        </div>
      </div>
      ${menuDrawer()}
      ${nightsDrawer()}
      ${settingsModal()}
    `;
    bindApp();
    paintAside();
    window.scrollTo(0, 0);
  }

  function fixtureStep() {
    return `
      <button class="fixture-bar" id="toggleFixture" type="button">
        <div class="fixture-ico">▣</div>
        <div>
          <small>Fixture</small>
          <b>${escapeHtml(state.fixture.roundOpponent)}</b>
          <span class="meta">${escapeHtml(state.fixture.dateTime)} · ${escapeHtml(state.fixture.venue)}</span>
        </div>
        <span class="chev">▾</span>
      </button>
      <div class="fixture-edit open" id="fixtureEdit">
        <div><label>Team / Division</label><input data-fix="teamDivision" value="${escapeHtml(state.fixture.teamDivision)}" /></div>
        <div><label>Round & Opponent</label><input data-fix="roundOpponent" value="${escapeHtml(state.fixture.roundOpponent)}" /></div>
        <div><label>Date / Time</label><input data-fix="dateTime" value="${escapeHtml(state.fixture.dateTime)}" /></div>
        <div><label>Venue</label><input data-fix="venue" value="${escapeHtml(state.fixture.venue)}" /></div>
      </div>
    `;
  }

  function keysStep() {
    return `
      <button class="fixture-bar" id="toggleFixture" type="button">
        <div class="fixture-ico">▣</div>
        <div>
          <small>Fixture</small>
          <b>${escapeHtml(state.fixture.roundOpponent)}</b>
          <span class="meta">${escapeHtml(state.fixture.dateTime)} · ${escapeHtml(state.fixture.venue)}</span>
        </div>
        <span class="chev">▾</span>
      </button>
      <div class="fixture-edit" id="fixtureEdit">
        <div><label>Team / Division</label><input data-fix="teamDivision" value="${escapeHtml(state.fixture.teamDivision)}" /></div>
        <div><label>Round & Opponent</label><input data-fix="roundOpponent" value="${escapeHtml(state.fixture.roundOpponent)}" /></div>
        <div><label>Date / Time</label><input data-fix="dateTime" value="${escapeHtml(state.fixture.dateTime)}" /></div>
        <div><label>Venue</label><input data-fix="venue" value="${escapeHtml(state.fixture.venue)}" /></div>
      </div>
      <div class="keys-head">
        <h2>Your 5 Keys for Tonight</h2>
        <button class="voice-btn" id="voiceBtn" type="button">Voice Dictate All 5</button>
      </div>
      <div class="key-list">
        ${state.keys.map((key, i) => keyCard(key, i)).join("")}
      </div>
    `;
  }

  function keyCard(key, i) {
    const open = state.openKey === i;
    return `
      <article class="key-card ${open ? "open" : ""}" data-key="${i}">
        <div class="key-top" data-open="${i}">
          <div class="key-num">${i + 1}</div>
          <div>
            <h3>${escapeHtml(key.headline || "Untitled key")}</h3>
            <p>${escapeHtml(key.note || "Add a 1–2 sentence coaching note.")}</p>
          </div>
          <span class="cat-pill">${escapeHtml((key.category || "KEY").split("·")[0].trim())} ▾</span>
        </div>
        <div class="key-edit">
          <div>
            <label>Category</label>
            <select data-field="category">
              ${CATEGORIES.map((c) => `<option ${c === key.category ? "selected" : ""}>${c}</option>`).join("")}
              ${CATEGORIES.includes(key.category) ? "" : `<option selected>${escapeHtml(key.category)}</option>`}
            </select>
          </div>
          <div>
            <label>Custom category</label>
            <input data-field="categoryCustom" value="${escapeHtml(key.category)}" />
          </div>
          <div>
            <label>Headline</label>
            <input data-field="headline" value="${escapeHtml(key.headline)}" />
          </div>
          <div>
            <label>Gold emphasis (end of headline)</label>
            <input data-field="goldFrom" value="${escapeHtml(key.goldFrom || "")}" placeholder="e.g. ON #12" />
          </div>
          <div>
            <label>Coaching note</label>
            <textarea data-field="note">${escapeHtml(key.note)}</textarea>
          </div>
        </div>
      </article>
    `;
  }

  function playerUrl() {
    if (!state.playerPath) return "";
    return `${location.origin}${state.playerPath}`;
  }

  function shareStep() {
    const url = playerUrl();
    return `
      <div class="share-layout">
        <div class="share-panel">
          <p class="share-kicker">Publish & Copy Player Link</p>
          <h2>Send tonight’s 5 keys</h2>
          <p>Players open one link and swipe through the club-branded deck. No login required.</p>
          <label>Player link</label>
          <input id="playerLink" readonly value="${escapeHtml(url || "Publish to create a link")}" />
          <div class="share-actions">
            <button class="gold-btn" id="copyLink" type="button">Copy Player Link</button>
            <button class="ghost-btn" id="previewPlayer" type="button">Preview Player View</button>
            <button class="ghost-btn" id="shareLink" type="button">Share Link</button>
            <button class="ghost-btn" id="backKeys" type="button">Edit Keys</button>
          </div>
          <p class="share-status" id="copyStatus"></p>
        </div>
        <div class="coach-preview-phone" id="coachPreview"></div>
      </div>
    `;
  }

  function previewAside() {
    return `
      <div class="panel" style="padding:12px">
        <div class="keys-head" style="margin-top:0"><h2>Live Player Preview</h2></div>
        <div class="coach-preview-phone" id="asidePreview"></div>
      </div>
    `;
  }

  function menuDrawer() {
    return `
      <div class="drawer" id="menuDrawer">
        <div class="drawer-box">
          <h2>Coach Menu</h2>
          <div class="menu-list">
            <button type="button" id="menuSave">Save Game Night</button>
            <button type="button" id="menuNights">Saved Game Nights</button>
            <button type="button" id="menuClear">Clear / New Game</button>
            <button type="button" id="menuSettings">Club Settings</button>
            <button type="button" id="menuLogout">Sign Out</button>
            <button type="button" id="menuClose">Close</button>
          </div>
        </div>
      </div>
    `;
  }

  function nightsDrawer() {
    return `
      <div class="drawer" id="nightsDrawer">
        <div class="drawer-box">
          <h2>Saved Game Nights</h2>
          ${state.nights.map((n) => `
            <div class="night-card">
              <b>${escapeHtml(n.title)}</b>
              <span>${escapeHtml(n.fixture.roundOpponent || "")} · ${escapeHtml(n.fixture.dateTime || "")}</span>
              <div class="night-acts">
                <button class="tiny-btn" data-open-night="${n.id}" type="button">Open</button>
                <button class="tiny-btn" data-dup-night="${n.id}" type="button">Duplicate</button>
              </div>
            </div>
          `).join("") || "<p>No saved nights yet.</p>"}
          <button class="ghost-btn" id="closeNights" type="button">Close</button>
        </div>
      </div>
    `;
  }

  function settingsModal() {
    return `
      <div class="modal" id="settingsModal">
        <div class="modal-box settings-form">
          <h2>Club Settings</h2>
          <label>Club name</label>
          <input id="setName" value="${escapeHtml(state.club.name)}" />
          <label style="margin-top:8px">Team label</label>
          <input id="setTeam" value="${escapeHtml(state.club.teamLabel)}" />
          <label style="margin-top:8px">Primary colour</label>
          <input id="setPrimary" type="color" value="${escapeHtml(state.club.primaryColor)}" />
          <label style="margin-top:8px">Accent colour</label>
          <input id="setAccent" type="color" value="${escapeHtml(state.club.accentColor)}" />
          <label style="margin-top:8px">Club logo</label>
          <input id="setLogo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" />
          <div class="toolbar-row">
            <button class="gold-btn" id="saveSettings" type="button">Save Branding</button>
            <button class="ghost-btn" id="resetLogo" type="button">Restore Default Logo</button>
            <button class="ghost-btn" id="closeSettings" type="button">Close</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindApp() {
    appView.querySelectorAll("[data-step]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = Number(btn.dataset.step);
        if (next === 3) {
          try {
            await publishNight();
          } catch (err) {
            toast(err.message);
            return;
          }
        }
        state.step = next;
        renderApp();
      });
    });
    $("coachMenu").addEventListener("click", () => $("menuDrawer").classList.add("open"));
    $("menuClose").addEventListener("click", () => $("menuDrawer").classList.remove("open"));
    $("menuSave").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      saveNight();
    });
    $("menuClear").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      clearGame();
    });
    $("menuNights").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      $("nightsDrawer").classList.add("open");
    });
    $("menuSettings").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      $("settingsModal").classList.add("open");
    });
    $("menuLogout").addEventListener("click", logout);
    $("closeNights") && $("closeNights").addEventListener("click", () => $("nightsDrawer").classList.remove("open"));
    $("closeSettings").addEventListener("click", () => $("settingsModal").classList.remove("open"));
    $("saveSettings").addEventListener("click", saveSettings);
    $("resetLogo").addEventListener("click", resetLogo);
    $("setLogo").addEventListener("change", uploadLogo);

    const fixtureToggle = $("toggleFixture");
    if (fixtureToggle) {
      fixtureToggle.addEventListener("click", () => $("fixtureEdit").classList.toggle("open"));
    }
    appView.querySelectorAll("[data-fix]").forEach((input) => {
      input.addEventListener("input", () => {
        state.fixture[input.dataset.fix] = input.value;
        state.dirty = true;
        const bar = document.querySelector(".fixture-bar b");
        const meta = document.querySelector(".fixture-bar .meta");
        if (bar) bar.textContent = state.fixture.roundOpponent;
        if (meta) meta.textContent = `${state.fixture.dateTime} · ${state.fixture.venue}`;
        paintAside();
      });
    });

    if ($("primaryCta")) {
      $("primaryCta").addEventListener("click", async () => {
        if (state.step === 1) {
          state.step = 2;
          renderApp();
          return;
        }
        await publishAndCopy();
      });
    }
    if ($("copyCta")) $("copyCta").addEventListener("click", () => copyPlayerLink());
    if ($("copyLink")) $("copyLink").addEventListener("click", () => copyPlayerLink());
    if ($("previewPlayer")) $("previewPlayer").addEventListener("click", previewPlayer);
    if ($("shareLink")) $("shareLink").addEventListener("click", sharePlayerLink);
    if ($("voiceBtn")) $("voiceBtn").addEventListener("click", dictateKeys);
    if ($("backKeys")) $("backKeys").addEventListener("click", () => { state.step = 2; renderApp(); });

    appView.querySelectorAll("[data-open]").forEach((el) => {
      el.addEventListener("click", () => {
        state.openKey = Number(el.dataset.open);
        state.previewIndex = state.openKey;
        renderApp();
      });
    });
    appView.querySelectorAll(".key-card").forEach((card) => {
      const i = Number(card.dataset.key);
      card.querySelectorAll("[data-field]").forEach((input) => {
        input.addEventListener("input", () => {
          const field = input.dataset.field;
          if (field === "categoryCustom") state.keys[i].category = input.value;
          else state.keys[i][field] = input.value;
          state.dirty = true;
          const title = card.querySelector("h3");
          const note = card.querySelector("p");
          if (field === "headline" && title) title.textContent = input.value;
          if (field === "note" && note) note.textContent = input.value;
          paintAside();
        });
        input.addEventListener("change", () => {
          if (input.dataset.field === "category") {
            state.keys[i].category = input.value;
            state.dirty = true;
            paintAside();
          }
        });
      });
    });

    appView.querySelectorAll("[data-open-night]").forEach((btn) => {
      btn.addEventListener("click", () => openNight(btn.dataset.openNight));
    });
    appView.querySelectorAll("[data-dup-night]").forEach((btn) => {
      btn.addEventListener("click", () => duplicateNight(btn.dataset.dupNight));
    });
  }

  function paintAside() {
    if (!state.keys || !state.club) return;
    const idx = state.openKey >= 0 ? state.openKey : state.previewIndex || 0;
    const html = GDSSlides.slideHtml({
      club: state.club,
      fixture: state.fixture,
      key: state.keys[idx] || state.keys[0],
      index: idx,
    });
    ["asidePreview", "coachPreview"].forEach((id) => {
      const el = $(id);
      if (el) el.innerHTML = html;
    });
  }

  function applyNight(night) {
    state.nightId = night.id;
    state.fixture = night.fixture;
    state.keys = night.keys;
    state.publicSlug = night.publicSlug || null;
    state.playerPath = night.playerPath || null;
  }

  async function ensureSavedNight() {
    const payload = {
      title: state.fixture.roundOpponent || "Game night",
      fixture: state.fixture,
      keys: state.keys,
    };
    const data = state.nightId
      ? await api(`/api/nights/${state.nightId}`, { method: "PUT", body: JSON.stringify(payload) })
      : await api("/api/nights", { method: "POST", body: JSON.stringify(payload) });
    applyNight(data.night);
    return data.night;
  }

  async function publishNight() {
    await ensureSavedNight();
    const data = await api(`/api/nights/${state.nightId}/publish`, {
      method: "POST",
      body: JSON.stringify({
        title: state.fixture.roundOpponent || "Game night",
        fixture: state.fixture,
        keys: state.keys,
      }),
    });
    applyNight(data.night);
    const ws = await api("/api/workspace");
    state.nights = ws.nights;
    state.dirty = false;
    return data.night;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch (_err) {
      // Fall through to a selectable field copy when clipboard permission is blocked.
    }
    const input = $("playerLink");
    if (input) {
      input.focus();
      input.select();
      input.setSelectionRange(0, input.value.length);
      if (document.execCommand("copy")) return;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw new Error("Could not copy the player link.");
  }

  function markCopied() {
    ["copyLink", "copyCta"].forEach((id) => {
      const btn = $(id);
      if (!btn) return;
      btn.dataset.label = btn.dataset.label || btn.textContent;
      btn.textContent = "Copied!";
      clearTimeout(btn._t);
      btn._t = setTimeout(() => {
        btn.textContent = btn.dataset.label;
      }, 1800);
    });
    if ($("copyStatus")) $("copyStatus").textContent = "Copied!";
    toast("Player link copied.");
  }

  async function copyPlayerLink() {
    try {
      if (!state.playerPath) await publishNight();
      const url = playerUrl();
      if ($("playerLink")) $("playerLink").value = url;
      await copyText(url);
      markCopied();
    } catch (err) {
      toast(err.message);
    }
  }

  async function publishAndCopy() {
    try {
      await publishNight();
      state.step = 3;
      renderApp();
      await copyPlayerLink();
    } catch (err) {
      toast(err.message);
    }
  }

  function previewPlayer() {
    if (!state.playerPath) {
      toast("Publish the player link first.");
      return;
    }
    window.open(state.playerPath, "_blank", "noopener");
  }

  async function sharePlayerLink() {
    try {
      if (!state.playerPath) await publishNight();
      const url = playerUrl();
      const title = `${state.club.name} · ${state.fixture.roundOpponent || "GameDay Scout"}`;
      if (navigator.share) {
        await navigator.share({ url, title });
        toast("Player link ready to share.");
        return;
      }
      await copyText(url);
      markCopied();
    } catch (err) {
      if (err && err.name === "AbortError") return;
      toast(err.message || "Could not share the player link.");
    }
  }

  function clearGame() {
    state.fixture = {
      teamDivision: state.club.teamLabel || "",
      roundOpponent: "",
      dateTime: "",
      venue: "",
    };
    state.keys = [0, 1, 2, 3, 4].map((i) => ({
      category: CATEGORIES[i] || "OFFENCE",
      headline: "",
      goldFrom: "",
      note: "",
    }));
    state.nightId = null;
    state.publicSlug = null;
    state.playerPath = null;
    state.dirty = true;
    renderApp();
    toast("Cleared for a new game.");
  }

  async function saveNight() {
    try {
      const payload = {
        title: state.fixture.roundOpponent || "Game night",
        fixture: state.fixture,
        keys: state.keys,
      };
      const data = state.nightId
        ? await api(`/api/nights/${state.nightId}`, { method: "PUT", body: JSON.stringify(payload) })
        : await api("/api/nights", { method: "POST", body: JSON.stringify(payload) });
      applyNight(data.night);
      const ws = await api("/api/workspace");
      state.nights = ws.nights;
      state.dirty = false;
      toast("Game night saved.");
    } catch (err) {
      toast(err.message);
    }
  }

  async function openNight(id) {
    const data = await api(`/api/nights/${id}`);
    applyNight(data.night);
    $("nightsDrawer").classList.remove("open");
    renderApp();
    toast("Opened saved game night.");
  }

  async function duplicateNight(id) {
    const data = await api(`/api/nights/${id}/duplicate`, { method: "POST", body: "{}" });
    const ws = await api("/api/workspace");
    state.nights = ws.nights;
    applyNight(data.night);
    renderApp();
    toast("Duplicated last game night.");
  }

  async function saveSettings() {
    try {
      const data = await api("/api/workspace/branding", {
        method: "PUT",
        body: JSON.stringify({
          name: $("setName").value,
          teamLabel: $("setTeam").value,
          primaryColor: $("setPrimary").value,
          accentColor: $("setAccent").value,
        }),
      });
      state.club = data.club;
      state.fixture.teamDivision = state.fixture.teamDivision || state.club.teamLabel;
      applyClubTheme();
      renderApp();
      toast("Club branding saved.");
    } catch (err) {
      toast(err.message);
    }
  }

  async function uploadLogo(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const dataUrl = await readFile(file);
    try {
      const data = await api("/api/workspace/logo", {
        method: "POST",
        body: JSON.stringify({ dataUrl }),
      });
      state.club = data.club;
      renderApp();
      toast("Club logo updated.");
    } catch (err) {
      toast(err.message);
    }
  }

  async function resetLogo() {
    const data = await api("/api/workspace/logo/reset", { method: "POST", body: "{}" });
    state.club = data.club;
    renderApp();
    toast("Default logo restored.");
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
    state.user = null;
    showLogin();
  }

  function dictateKeys() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = $("voiceBtn");
    if (!Speech) {
      toast("This browser doesn’t support speech recognition. Type the 5 keys instead.");
      return;
    }
    const rec = new Speech();
    rec.lang = "en-AU";
    rec.interimResults = false;
    rec.continuous = false;
    btn.classList.add("listening");
    btn.textContent = "Listening…";
    rec.onresult = (event) => {
      const text = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      applyDictation(text);
    };
    rec.onerror = () => toast("Couldn’t hear that clearly. Try again or type the keys.");
    rec.onend = () => {
      btn.classList.remove("listening");
      btn.textContent = "Voice Dictate All 5";
    };
    rec.start();
  }

  function applyDictation(text) {
    const cleaned = String(text || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return;
    let chunks = cleaned
      .split(/(?:key\s*(?:number\s*)?[1-5]|number\s*[1-5]|first|second|third|fourth|fifth)[:.\-]?\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (chunks.length < 2) {
      chunks = cleaned.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    }
    chunks.slice(0, 5).forEach((chunk, i) => {
      const words = chunk.split(" ");
      const headline = words.slice(0, Math.min(6, words.length)).join(" ").toUpperCase();
      state.keys[i].headline = headline;
      state.keys[i].goldFrom = words.slice(Math.ceil(Math.min(6, words.length) / 2)).join(" ").toUpperCase();
      state.keys[i].note = chunk;
    });
    state.dirty = true;
    renderApp();
    toast("Filled keys from dictation. Edit anything that needs a tighter headline.");
  }

  boot();
})();

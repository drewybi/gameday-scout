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
    roster: [],
    nights: [],
    nightId: null,
    fixture: null,
    keys: null,
    gameRoster: [],
    includeCheckin: true,
    checkins: [],
    checkinCount: 0,
    rosterCount: 0,
    defaults: null,
    view: "library",
    step: 2,
    openKey: -1,
    previewIndex: 0,
    publicSlug: null,
    playerPath: null,
    dirty: false,
    saveState: "saved",
  };

  const $ = (id) => document.getElementById(id);
  const loginView = $("loginView");
  const appView = $("appView");
  let saveTimer = null;
  let checkinTimer = null;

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
    stopCheckinPoll();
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

  function slideTotal() {
    return (state.keys || []).length + (state.includeCheckin ? 1 : 0);
  }

  function newPlayerId() {
    return `player_${Math.random().toString(36).slice(2, 10)}`;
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

  async function refreshWorkspace() {
    const data = await api("/api/workspace");
    state.user = data.user;
    state.club = data.club;
    state.roster = data.roster || [];
    state.nights = data.nights || [];
    state.defaults = data.defaults;
    return data;
  }

  async function enterWorkspace() {
    await refreshWorkspace();
    state.view = "library";
    state.nightId = null;
    state.dirty = false;
    state.saveState = "saved";
    showApp();
    startCheckinPoll();
  }

  function saveLabel() {
    if (state.saveState === "saving") return "Saving…";
    if (state.saveState === "dirty") return "Unsaved";
    return "Saved";
  }

  function renderApp() {
    appView.innerHTML = `
      <div class="app-shell ${state.view === "library" ? "library-shell" : ""}">
        <header class="app-header">
          <div class="app-header-row">
            ${logoHtml()}
            <div class="app-brand">
              <small>${escapeHtml(state.club.name)} · ${escapeHtml((state.club.teamLabel || "").split("·")[0].trim())}</small>
              <b>GameDay <span>Scout</span></b>
            </div>
            ${state.view === "editor" ? `<span class="save-pill ${state.saveState}" id="savePill">${saveLabel()}</span>` : ""}
            <button class="coach-chip" id="coachMenu" type="button"><i>${escapeHtml((state.user.name || "C")[0].toUpperCase())}</i> Coach</button>
          </div>
        </header>
        ${state.view === "library" ? libraryView() : editorView()}
      </div>
      ${menuDrawer()}
      ${settingsModal()}
      ${rosterModal()}
    `;
    bindApp();
    if (state.view === "editor") paintAside();
    window.scrollTo(0, 0);
  }

  function libraryView() {
    return `
      <main class="app-main library-main">
        <div class="library-head">
          <div>
            <p class="share-kicker">Coach Game Library</p>
            <h2>Saved games</h2>
          </div>
          <button class="gold-btn library-create" id="createGame" type="button">Create New Game</button>
        </div>
        <div class="library-tools">
          <button class="ghost-btn" id="openRoster" type="button">Team List / Roster</button>
        </div>
        <div class="library-list">
          ${state.nights.map((n) => libraryCard(n)).join("") || "<p class='empty-note'>No saved games yet. Create this week’s scout to get started.</p>"}
        </div>
      </main>
    `;
  }

  function libraryCard(n) {
    const read = n.includeCheckin ? `${n.checkinCount}/${n.rosterCount} read` : "Check-in off";
    const heading = n.fixture.roundOpponent || n.title || "Untitled game";
    const showTitle = n.title && n.title !== heading;
    return `
      <article class="night-card library-card" data-night-card="${n.id}">
        <div>
          <b>${escapeHtml(heading)}</b>
          ${showTitle ? `<span>${escapeHtml(n.title)}</span>` : ""}
          <span>${escapeHtml(n.fixture.dateTime || "No date")} · ${n.slideCount} slide${n.slideCount === 1 ? "" : "s"}</span>
          <span class="library-status">${n.published ? "Published" : "Draft"} · ${escapeHtml(read)}</span>
        </div>
        <div class="night-acts">
          <button class="tiny-btn" data-open-night="${n.id}" type="button">Open</button>
          <button class="tiny-btn" data-dup-night="${n.id}" type="button">Duplicate</button>
          <button class="tiny-btn danger" data-del-night="${n.id}" type="button">Delete</button>
        </div>
      </article>
    `;
  }

  function editorView() {
    return `
      <div class="steps">
        <button class="step ${state.step === 1 ? "on" : ""}" data-step="1" type="button"><span class="n">1</span> Fixture</button>
        <button class="step ${state.step === 2 ? "on" : ""}" data-step="2" type="button"><span class="n">2</span> Slides</button>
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
          ? `<button type="button" id="primaryCta">${state.step === 1 ? "Continue to Slides →" : "Publish & Copy Player Link →"}</button>`
          : `<button type="button" id="copyCta">Copy Player Link</button>`}
      </div>
    `;
  }

  function fixtureStep() {
    return `
      <button class="ghost-btn" id="backLibrary" type="button">← Game Library</button>
      <div class="fixture-edit open" id="fixtureEdit" style="margin-top:12px">
        <div><label>Team / Division</label><input data-fix="teamDivision" value="${escapeHtml(state.fixture.teamDivision)}" /></div>
        <div><label>Round & Opponent</label><input data-fix="roundOpponent" value="${escapeHtml(state.fixture.roundOpponent)}" /></div>
        <div><label>Date / Time</label><input data-fix="dateTime" value="${escapeHtml(state.fixture.dateTime)}" /></div>
        <div><label>Venue</label><input data-fix="venue" value="${escapeHtml(state.fixture.venue)}" /></div>
      </div>
    `;
  }

  function keysStep() {
    const count = slideTotal();
    return `
      <button class="ghost-btn" id="backLibrary" type="button">← Game Library</button>
      <button class="fixture-bar" id="toggleFixture" type="button" style="margin-top:10px">
        <div class="fixture-ico">▣</div>
        <div>
          <small>Fixture</small>
          <b>${escapeHtml(state.fixture.roundOpponent || "New game")}</b>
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
        <h2>Your ${count} slide${count === 1 ? "" : "s"} for tonight</h2>
        <button class="voice-btn" id="voiceBtn" type="button">Voice Dictate</button>
      </div>
      <div class="key-list">
        ${state.keys.map((key, i) => keyCard(key, i)).join("")}
      </div>
      <button class="gold-btn add-slide" id="addSlide" type="button">+ Add Slide</button>
      <section class="panel roster-panel">
        <div class="keys-head">
          <h2>Team List</h2>
          <button class="ghost-btn" id="openRoster" type="button">Edit Saved Roster</button>
        </div>
        <label class="toggle-row">
          <input id="includeCheckin" type="checkbox" ${state.includeCheckin ? "checked" : ""} />
          Include Team Check-In Slide at end
        </label>
        <div class="game-roster">
          ${state.gameRoster.map((p, i) => `
            <div class="roster-row">
              <input data-roster-name="${i}" value="${escapeHtml(p.name)}" placeholder="Player name" />
              <input data-roster-number="${i}" value="${escapeHtml(p.number)}" placeholder="#" />
              <button class="tiny-btn" data-roster-remove="${i}" type="button">Remove</button>
            </div>
          `).join("") || "<p class='empty-note'>Add players so the check-in slide has a team list.</p>"}
        </div>
        <button class="ghost-btn" id="addGamePlayer" type="button">+ Add Player</button>
        ${checkinPanel()}
      </section>
    `;
  }

  function checkinPanel() {
    if (!state.includeCheckin) return "";
    return `
      <div class="checkin-coach">
        <div class="keys-head">
          <h2>Read receipts · ${state.checkinCount}/${state.rosterCount || state.gameRoster.length}</h2>
          <button class="ghost-btn" id="resetCheckins" type="button">Reset Check-ins</button>
        </div>
        <div class="receipt-list">
          ${(state.checkins.length ? state.checkins : state.gameRoster.map((p) => ({ ...p, checkedIn: false }))).map((p) => `
            <div class="receipt-row ${p.checkedIn ? "on" : ""}">
              <span>${p.checkedIn ? "👍" : "·"}</span>
              <b>${escapeHtml((p.number ? `#${p.number} ` : "") + p.name)}</b>
              <em>${p.checkedIn ? "Read" : "Waiting"}</em>
            </div>
          `).join("")}
        </div>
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
            <h3>${escapeHtml(key.headline || "Untitled slide")}</h3>
            <p>${escapeHtml(key.note || "Add a 1–2 sentence coaching note.")}</p>
          </div>
          <span class="cat-pill">${escapeHtml((key.category || "KEY").split("·")[0].trim())} ▾</span>
        </div>
        <div class="slide-tools">
          <button class="tiny-btn" data-move-up="${i}" type="button" ${i === 0 ? "disabled" : ""}>Up</button>
          <button class="tiny-btn" data-move-down="${i}" type="button" ${i === state.keys.length - 1 ? "disabled" : ""}>Down</button>
          <button class="tiny-btn danger" data-remove-slide="${i}" type="button" ${state.keys.length <= 1 ? "disabled" : ""}>Remove</button>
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
          <h2>Send tonight’s scout</h2>
          <p>Players open one link and swipe through ${slideTotal()} club-branded slide${slideTotal() === 1 ? "" : "s"}. No login required.</p>
          <label>Player link</label>
          <input id="playerLink" readonly value="${escapeHtml(url || "Publish to create a link")}" />
          <div class="share-actions">
            <button class="gold-btn" id="copyLink" type="button">Copy Player Link</button>
            <button class="ghost-btn" id="previewPlayer" type="button">Preview Player View</button>
            <button class="ghost-btn" id="shareLink" type="button">Share Link</button>
            <button class="ghost-btn" id="backKeys" type="button">Edit Slides</button>
            <button class="ghost-btn" id="backLibrary" type="button">Game Library</button>
          </div>
          <p class="share-status" id="copyStatus"></p>
          ${checkinPanel()}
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
            <button type="button" id="menuLibrary">Game Library</button>
            <button type="button" id="menuCreate">Create New Game</button>
            <button type="button" id="menuRoster">Team List / Roster</button>
            <button type="button" id="menuSave">Save Game</button>
            <button type="button" id="menuSettings">Club Settings</button>
            <button type="button" id="menuLogout">Sign Out</button>
            <button type="button" id="menuClose">Close</button>
          </div>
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

  function rosterModal() {
    return `
      <div class="modal" id="rosterModal">
        <div class="modal-box settings-form">
          <h2>Saved Team Roster</h2>
          <p class="empty-note">This list carries into every new game. You can still edit players on a single game.</p>
          <div id="accountRoster">
            ${state.roster.map((p, i) => `
              <div class="roster-row">
                <input data-acc-name="${i}" value="${escapeHtml(p.name)}" placeholder="Player name" />
                <input data-acc-number="${i}" value="${escapeHtml(p.number)}" placeholder="#" />
                <button class="tiny-btn" data-acc-remove="${i}" type="button">Remove</button>
              </div>
            `).join("") || "<p class='empty-note'>No saved players yet.</p>"}
          </div>
          <div class="toolbar-row">
            <button class="ghost-btn" id="addAccountPlayer" type="button">+ Add Player</button>
            <button class="gold-btn" id="saveRoster" type="button">Save Roster</button>
            <button class="ghost-btn" id="closeRoster" type="button">Close</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindApp() {
    $("coachMenu").addEventListener("click", () => $("menuDrawer").classList.add("open"));
    $("menuClose").addEventListener("click", () => $("menuDrawer").classList.remove("open"));
    $("menuLibrary").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      showLibrary();
    });
    $("menuCreate").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      createGame();
    });
    $("menuRoster").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      $("rosterModal").classList.add("open");
    });
    $("menuSave").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      saveNight(true);
    });
    $("menuSettings").addEventListener("click", () => {
      $("menuDrawer").classList.remove("open");
      $("settingsModal").classList.add("open");
    });
    $("menuLogout").addEventListener("click", logout);
    $("closeSettings").addEventListener("click", () => $("settingsModal").classList.remove("open"));
    $("saveSettings").addEventListener("click", saveSettings);
    $("resetLogo").addEventListener("click", resetLogo);
    $("setLogo").addEventListener("change", uploadLogo);
    $("closeRoster").addEventListener("click", () => $("rosterModal").classList.remove("open"));
    $("saveRoster").addEventListener("click", saveAccountRoster);
    $("addAccountPlayer").addEventListener("click", () => {
      collectAccountRoster();
      state.roster.push({ id: newPlayerId(), name: "", number: "" });
      renderApp();
      $("rosterModal").classList.add("open");
    });
    appView.querySelectorAll("[data-acc-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        collectAccountRoster();
        state.roster.splice(Number(btn.dataset.accRemove), 1);
        renderApp();
        $("rosterModal").classList.add("open");
      });
    });

    if ($("createGame")) $("createGame").addEventListener("click", createGame);
    if ($("openRoster")) $("openRoster").addEventListener("click", () => $("rosterModal").classList.add("open"));
    if ($("backLibrary")) $("backLibrary").addEventListener("click", showLibrary);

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

    const fixtureToggle = $("toggleFixture");
    if (fixtureToggle) {
      fixtureToggle.addEventListener("click", () => $("fixtureEdit").classList.toggle("open"));
    }
    appView.querySelectorAll("[data-fix]").forEach((input) => {
      input.addEventListener("input", () => {
        state.fixture[input.dataset.fix] = input.value;
        markDirty();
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
    if ($("addSlide")) $("addSlide").addEventListener("click", addSlide);
    if ($("includeCheckin")) {
      $("includeCheckin").addEventListener("change", () => {
        state.includeCheckin = $("includeCheckin").checked;
        markDirty();
        renderApp();
      });
    }
    if ($("addGamePlayer")) {
      $("addGamePlayer").addEventListener("click", () => {
        state.gameRoster.push({ id: newPlayerId(), name: "", number: "" });
        markDirty();
        renderApp();
      });
    }
    if ($("resetCheckins")) $("resetCheckins").addEventListener("click", resetCheckins);

    appView.querySelectorAll("[data-open]").forEach((el) => {
      el.addEventListener("click", () => {
        state.openKey = Number(el.dataset.open);
        state.previewIndex = state.openKey;
        renderApp();
      });
    });
    appView.querySelectorAll("[data-move-up]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        moveSlide(Number(btn.dataset.moveUp), -1);
      });
    });
    appView.querySelectorAll("[data-move-down]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        moveSlide(Number(btn.dataset.moveDown), 1);
      });
    });
    appView.querySelectorAll("[data-remove-slide]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeSlide(Number(btn.dataset.removeSlide));
      });
    });
    appView.querySelectorAll(".key-card").forEach((card) => {
      const i = Number(card.dataset.key);
      card.querySelectorAll("[data-field]").forEach((input) => {
        input.addEventListener("input", () => {
          const field = input.dataset.field;
          if (field === "categoryCustom") state.keys[i].category = input.value;
          else state.keys[i][field] = input.value;
          markDirty();
          const title = card.querySelector("h3");
          const note = card.querySelector("p");
          if (field === "headline" && title) title.textContent = input.value;
          if (field === "note" && note) note.textContent = input.value;
          paintAside();
        });
        input.addEventListener("change", () => {
          if (input.dataset.field === "category") {
            state.keys[i].category = input.value;
            markDirty();
            paintAside();
          }
        });
      });
    });
    appView.querySelectorAll("[data-roster-name]").forEach((input) => {
      input.addEventListener("input", () => {
        const player = state.gameRoster[Number(input.dataset.rosterName)];
        if (!player) return;
        player.name = input.value;
        markDirty();
      });
    });
    appView.querySelectorAll("[data-roster-number]").forEach((input) => {
      input.addEventListener("input", () => {
        const player = state.gameRoster[Number(input.dataset.rosterNumber)];
        if (!player) return;
        player.number = input.value;
        markDirty();
      });
    });
    appView.querySelectorAll("[data-roster-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.gameRoster.splice(Number(btn.dataset.rosterRemove), 1);
        markDirty();
        renderApp();
      });
    });

    appView.querySelectorAll("[data-open-night]").forEach((btn) => {
      btn.addEventListener("click", () => openNight(btn.dataset.openNight));
    });
    appView.querySelectorAll("[data-dup-night]").forEach((btn) => {
      btn.addEventListener("click", () => duplicateNight(btn.dataset.dupNight));
    });
    appView.querySelectorAll("[data-del-night]").forEach((btn) => {
      btn.addEventListener("click", () => deleteNight(btn.dataset.delNight));
    });
  }

  function paintAside() {
    if (!state.keys || !state.club) return;
    const total = slideTotal();
    const idx = state.openKey >= 0 ? state.openKey : state.previewIndex || 0;
    const html = GDSSlides.slideHtml({
      club: state.club,
      fixture: state.fixture,
      key: state.keys[idx] || state.keys[0],
      index: idx,
      total,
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
    state.gameRoster = night.roster || [];
    state.includeCheckin = night.includeCheckin !== false;
    state.checkins = night.checkins || [];
    state.checkinCount = night.checkinCount || 0;
    state.rosterCount = night.rosterCount || (night.roster || []).length;
    state.publicSlug = night.publicSlug || null;
    state.playerPath = night.playerPath || null;
  }

  function nightPayload() {
    return {
      title: state.fixture.roundOpponent || "Game night",
      fixture: state.fixture,
      keys: state.keys,
      roster: state.gameRoster.filter((p) => String(p.name || "").trim()),
      includeCheckin: state.includeCheckin,
    };
  }

  function markDirty() {
    state.dirty = true;
    state.saveState = "dirty";
    const pill = $("savePill");
    if (pill) {
      pill.textContent = saveLabel();
      pill.className = `save-pill ${state.saveState}`;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNight(false), 700);
  }

  function setSaveState(next) {
    state.saveState = next;
    const pill = $("savePill");
    if (pill) {
      pill.textContent = saveLabel();
      pill.className = `save-pill ${state.saveState}`;
    }
  }

  function overlayOpen() {
    return ["rosterModal", "settingsModal", "menuDrawer"].some((id) => $(id) && $(id).classList.contains("open"));
  }

  function isEditingField() {
    const el = document.activeElement;
    return Boolean(el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
  }

  function paintReceipts() {
    const heading = document.querySelector(".checkin-coach h2");
    if (heading) {
      heading.textContent = `Read receipts · ${state.checkinCount}/${state.rosterCount || state.gameRoster.length}`;
    }
    const list = document.querySelector(".receipt-list");
    if (!list) return;
    const players = state.checkins.length
      ? state.checkins
      : state.gameRoster.map((p) => ({ ...p, checkedIn: false }));
    list.innerHTML = players.map((p) => `
      <div class="receipt-row ${p.checkedIn ? "on" : ""}">
        <span>${p.checkedIn ? "👍" : "·"}</span>
        <b>${escapeHtml((p.number ? `#${p.number} ` : "") + p.name)}</b>
        <em>${p.checkedIn ? "Read" : "Waiting"}</em>
      </div>
    `).join("");
  }

  function paintLibraryCounts() {
    state.nights.forEach((n) => {
      const card = document.querySelector(`[data-night-card="${n.id}"] .library-status`);
      if (!card) return;
      const read = n.includeCheckin ? `${n.checkinCount}/${n.rosterCount} read` : "Check-in off";
      card.textContent = `${n.published ? "Published" : "Draft"} · ${read}`;
    });
  }

  async function ensureSavedNight() {
    const pending = clone(state.gameRoster.filter((p) => !String(p.name || "").trim()));
    const payload = nightPayload();
    const data = state.nightId
      ? await api(`/api/nights/${state.nightId}`, { method: "PUT", body: JSON.stringify(payload) })
      : await api("/api/nights", { method: "POST", body: JSON.stringify(payload) });
    applyNight(data.night);
    pending.forEach((player) => {
      if (!state.gameRoster.some((row) => row.id === player.id)) state.gameRoster.push(player);
    });
    return data.night;
  }

  async function publishNight() {
    await ensureSavedNight();
    const data = await api(`/api/nights/${state.nightId}/publish`, {
      method: "POST",
      body: JSON.stringify(nightPayload()),
    });
    applyNight(data.night);
    await refreshWorkspace();
    state.dirty = false;
    setSaveState("saved");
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

  async function showLibrary() {
    if (state.view === "editor" && state.dirty) await saveNight(false);
    await refreshWorkspace();
    state.view = "library";
    state.nightId = null;
    renderApp();
  }

  async function createGame() {
    try {
      const data = await api("/api/nights", {
        method: "POST",
        body: JSON.stringify({
          title: "New game",
          fixture: {
            teamDivision: state.club.teamLabel || "",
            roundOpponent: "",
            dateTime: "",
            venue: "",
          },
          keys: [
            { category: "ENERGY · TIP-OFF", headline: "", goldFrom: "", note: "" },
            { category: "DEFENCE · SCOUT", headline: "", goldFrom: "", note: "" },
            { category: "TRANSITION", headline: "", goldFrom: "", note: "" },
          ],
          roster: state.roster,
          includeCheckin: true,
        }),
      });
      applyNight(data.night);
      await refreshWorkspace();
      state.view = "editor";
      state.step = 1;
      state.openKey = -1;
      state.dirty = false;
      state.saveState = "saved";
      renderApp();
      toast("New game created with your saved roster.");
    } catch (err) {
      toast(err.message);
    }
  }

  function addSlide() {
    state.keys.push({
      category: "OFFENCE",
      headline: "",
      goldFrom: "",
      note: "",
    });
    state.openKey = state.keys.length - 1;
    state.previewIndex = state.openKey;
    markDirty();
    renderApp();
  }

  function removeSlide(index) {
    if (state.keys.length <= 1) {
      toast("Keep at least 1 slide.");
      return;
    }
    state.keys.splice(index, 1);
    state.openKey = Math.min(index, state.keys.length - 1);
    state.previewIndex = state.openKey;
    markDirty();
    renderApp();
  }

  function moveSlide(index, dir) {
    const next = index + dir;
    if (next < 0 || next >= state.keys.length) return;
    const [item] = state.keys.splice(index, 1);
    state.keys.splice(next, 0, item);
    state.openKey = next;
    state.previewIndex = next;
    markDirty();
    renderApp();
  }

  async function saveNight(showToast) {
    if (state.view !== "editor" || !state.keys) return;
    try {
      setSaveState("saving");
      await ensureSavedNight();
      await refreshWorkspace();
      state.dirty = false;
      setSaveState("saved");
      if (showToast) toast("Game saved.");
    } catch (err) {
      setSaveState("dirty");
      if (showToast) toast(err.message);
    }
  }

  async function openNight(id) {
    const data = await api(`/api/nights/${id}`);
    applyNight(data.night);
    state.view = "editor";
    state.step = 2;
    state.openKey = -1;
    state.dirty = false;
    state.saveState = "saved";
    renderApp();
  }

  async function duplicateNight(id) {
    const data = await api(`/api/nights/${id}/duplicate`, { method: "POST", body: "{}" });
    await refreshWorkspace();
    applyNight(data.night);
    state.view = "editor";
    state.step = 2;
    state.dirty = false;
    state.saveState = "saved";
    renderApp();
    toast("Duplicated into a new editable game.");
  }

  async function deleteNight(id) {
    if (!window.confirm("Delete this game? This cannot be undone.")) return;
    try {
      await api(`/api/nights/${id}`, { method: "DELETE" });
      await refreshWorkspace();
      if (state.nightId === id) {
        state.view = "library";
        state.nightId = null;
      }
      renderApp();
      toast("Game deleted.");
    } catch (err) {
      toast(err.message);
    }
  }

  function collectAccountRoster() {
    state.roster = state.roster.map((player, i) => ({
      id: player.id || newPlayerId(),
      name: ($(`accountRoster`) && appView.querySelector(`[data-acc-name="${i}"]`)
        ? appView.querySelector(`[data-acc-name="${i}"]`).value
        : player.name),
      number: (appView.querySelector(`[data-acc-number="${i}"]`)
        ? appView.querySelector(`[data-acc-number="${i}"]`).value
        : player.number),
    }));
  }

  async function saveAccountRoster() {
    collectAccountRoster();
    try {
      const data = await api("/api/workspace/roster", {
        method: "PUT",
        body: JSON.stringify({ roster: state.roster }),
      });
      state.roster = data.roster;
      $("rosterModal").classList.remove("open");
      renderApp();
      toast("Team roster saved.");
    } catch (err) {
      toast(err.message);
    }
  }

  async function resetCheckins() {
    if (!state.nightId) return;
    if (!window.confirm("Reset all player check-ins for this game?")) return;
    try {
      const data = await api(`/api/nights/${state.nightId}/checkins/reset`, { method: "POST", body: "{}" });
      applyNight(data.night);
      await refreshWorkspace();
      renderApp();
      toast("Check-ins reset.");
    } catch (err) {
      toast(err.message);
    }
  }

  function startCheckinPoll() {
    stopCheckinPoll();
    checkinTimer = setInterval(async () => {
      try {
        if (state.view === "library") {
          const data = await api("/api/nights");
          const changed = JSON.stringify(data.nights.map((n) => [n.id, n.checkinCount, n.published, n.slideCount, n.title]))
            !== JSON.stringify(state.nights.map((n) => [n.id, n.checkinCount, n.published, n.slideCount, n.title]));
          if (changed) {
            state.nights = data.nights;
            if (state.view === "library" && !overlayOpen()) {
              if (document.querySelectorAll("[data-night-card]").length === state.nights.length) paintLibraryCounts();
              else renderApp();
            }
          }
        } else if (state.nightId && state.includeCheckin) {
          const data = await api(`/api/nights/${state.nightId}/checkins`);
          const changed = data.checkinCount !== state.checkinCount
            || JSON.stringify(data.checkins) !== JSON.stringify(state.checkins);
          if (changed) {
            state.checkins = data.checkins;
            state.checkinCount = data.checkinCount;
            state.rosterCount = data.rosterCount;
            if (state.step === 2 || state.step === 3) paintReceipts();
          }
        }
      } catch (_err) {
        // keep the last known receipts if a poll fails
      }
    }, 3500);
  }

  function stopCheckinPoll() {
    clearInterval(checkinTimer);
    checkinTimer = null;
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
      if (state.fixture) state.fixture.teamDivision = state.fixture.teamDivision || state.club.teamLabel;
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
      toast("This browser doesn’t support speech recognition. Type the slides instead.");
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
    rec.onerror = () => toast("Couldn’t hear that clearly. Try again or type the slides.");
    rec.onend = () => {
      btn.classList.remove("listening");
      btn.textContent = "Voice Dictate";
    };
    rec.start();
  }

  function applyDictation(text) {
    const cleaned = String(text || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return;
    let chunks = cleaned
      .split(/(?:key\s*(?:number\s*)?\d+|slide\s*\d+|number\s*\d+|first|second|third|fourth|fifth)[:.\-]?\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (chunks.length < 2) {
      chunks = cleaned.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    }
    chunks.forEach((chunk, i) => {
      if (!state.keys[i]) {
        state.keys.push({ category: "OFFENCE", headline: "", goldFrom: "", note: "" });
      }
      const words = chunk.split(" ");
      const headline = words.slice(0, Math.min(6, words.length)).join(" ").toUpperCase();
      state.keys[i].headline = headline;
      state.keys[i].goldFrom = words.slice(Math.ceil(Math.min(6, words.length) / 2)).join(" ").toUpperCase();
      state.keys[i].note = chunk;
    });
    markDirty();
    renderApp();
    toast("Filled slides from dictation. Edit anything that needs a tighter headline.");
  }

  boot();
})();

"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const { DatabaseSync } = require("node:sqlite");

const ROOT = __dirname;
const DATA_DIR = path.resolve(process.env.DATA_DIR || "./data");
const DB_PATH = path.join(DATA_DIR, "gameday.sqlite");
const PUBLIC_DIR = path.join(ROOT, "public");
const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";
const COOKIE = "gds_session";
const SESSION_SHORT_MS = 12 * 60 * 60 * 1000;
const SESSION_LONG_MS = 30 * 24 * 60 * 60 * 1000;
const BRAVES_LOGO = "/assets/braves-logo-original-hires.png";

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS clubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  team_label TEXT NOT NULL,
  primary_color TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  logo_path TEXT,
  logo_data TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  club_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (club_id) REFERENCES clubs(id)
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS game_nights (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  fixture_json TEXT NOT NULL,
  keys_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (club_id) REFERENCES clubs(id)
);
CREATE TABLE IF NOT EXISTS reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
`);

function nowIso() {
  return new Date().toISOString();
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}

function sampleKeys() {
  return [
    {
      category: "ENERGY · TIP-OFF",
      headline: "WIN THE FIRST 3 MINUTES",
      goldFrom: "FIRST 3 MINUTES",
      note: "Set the defensive tone from tip-off. High hands, loud talk, zero easy layups.",
    },
    {
      category: "DEFENCE · SCOUT",
      headline: "NO MIDDLE ON #12",
      goldFrom: "ON #12",
      note: "Force her left toward the sideline help. Tag early if she splits the screen.",
    },
    {
      category: "TRANSITION",
      headline: "PUSH PACE OFF MISSES",
      goldFrom: "OFF MISSES",
      note: "Outlet fast, eyes up the floor. Beat their bigs back before they set the zone.",
    },
    {
      category: "REBOUNDING",
      headline: "BOX OUT #24 EVERY SHOT",
      goldFrom: "EVERY SHOT",
      note: "Hit first, then pursue. No second-chance putbacks in the paint.",
    },
    {
      category: "MINDSET · Q4",
      headline: "NEXT-PLAY MENTALITY",
      goldFrom: "MENTALITY",
      note: "Flush turnovers in 2 seconds. Sprint back, communicate, back your teammate.",
    },
  ];
}

function sampleFixture() {
  return {
    teamDivision: "U16 GIRLS · VJBL",
    roundOpponent: "Rd 8 vs Nunawading",
    dateTime: "Fri 7:30 PM",
    venue: "Red Energy Arena · Home",
  };
}

function sampleRoster() {
  return [
    { id: "braves_04", name: "Ava Chen", number: "4" },
    { id: "braves_05", name: "Mia Thompson", number: "5" },
    { id: "braves_06", name: "Sophie Walsh", number: "6" },
    { id: "braves_07", name: "Isla Nguyen", number: "7" },
    { id: "braves_08", name: "Ruby Patterson", number: "8" },
    { id: "braves_09", name: "Chloe Martin", number: "9" },
    { id: "braves_10", name: "Ella Brooks", number: "10" },
    { id: "braves_11", name: "Harper Singh", number: "11" },
    { id: "braves_12", name: "Zoe Mitchell", number: "12" },
    { id: "braves_14", name: "Lily Anderson", number: "14" },
  ];
}

function blankKeys(count) {
  const n = Math.max(1, count || 3);
  return Array.from({ length: n }, (_, i) => ({
    category: ["ENERGY · TIP-OFF", "DEFENCE · SCOUT", "TRANSITION", "REBOUNDING", "MINDSET · Q4"][i] || "OFFENCE",
    headline: "",
    goldFrom: "",
    note: "",
  }));
}

function tableColumns(table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
}

function migrate() {
  const nightCols = tableColumns("game_nights");
  if (!nightCols.includes("public_slug")) {
    db.exec("ALTER TABLE game_nights ADD COLUMN public_slug TEXT");
  }
  if (!nightCols.includes("roster_json")) {
    db.exec("ALTER TABLE game_nights ADD COLUMN roster_json TEXT");
  }
  if (!nightCols.includes("include_checkin")) {
    db.exec("ALTER TABLE game_nights ADD COLUMN include_checkin INTEGER NOT NULL DEFAULT 1");
  }
  const userCols = tableColumns("users");
  if (!userCols.includes("roster_json")) {
    db.exec("ALTER TABLE users ADD COLUMN roster_json TEXT");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_game_nights_slug ON game_nights(public_slug)");
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkins (
      id TEXT PRIMARY KEY,
      night_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      checked_in INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(night_id, player_id),
      FOREIGN KEY (night_id) REFERENCES game_nights(id)
    )
  `);
}

function makeSlug() {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(8);
  let slug = "";
  for (let i = 0; i < 8; i += 1) slug += alphabet[bytes[i] % alphabet.length];
  return slug;
}

function ensureSlug(nightId, preferred) {
  const row = db.prepare("SELECT public_slug FROM game_nights WHERE id = ?").get(nightId);
  if (!row) return null;
  if (row.public_slug) return row.public_slug;
  const candidates = preferred ? [preferred] : [];
  for (let i = 0; i < 8; i += 1) candidates.push(makeSlug());
  for (const slug of candidates) {
    try {
      db.prepare("UPDATE game_nights SET public_slug = ? WHERE id = ? AND public_slug IS NULL").run(
        slug,
        nightId
      );
      const next = db.prepare("SELECT public_slug FROM game_nights WHERE id = ?").get(nightId);
      if (next && next.public_slug) return next.public_slug;
    } catch (_err) {
      // slug collision, try another
    }
  }
  throw new Error("Could not publish a player link.");
}

function stripStoredDiagrams() {
  const rows = db.prepare("SELECT id, keys_json FROM game_nights").all();
  const update = db.prepare("UPDATE game_nights SET keys_json = ? WHERE id = ?");
  for (const row of rows) {
    try {
      update.run(JSON.stringify(textKeys(JSON.parse(row.keys_json))), row.id);
    } catch (_err) {
      // keep original keys if a night cannot be rewritten
    }
  }
}

function parseRoster(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    return sanitizeRoster(Array.isArray(list) ? list : []);
  } catch (_err) {
    return [];
  }
}

function checkinSummary(nightId, roster) {
  const rows = db
    .prepare("SELECT player_id, checked_in FROM checkins WHERE night_id = ?")
    .all(nightId);
  const checked = new Set(rows.filter((r) => r.checked_in).map((r) => r.player_id));
  const players = (roster || []).map((player) => ({
    ...player,
    checkedIn: checked.has(player.id),
  }));
  return {
    players,
    checkedInCount: players.filter((p) => p.checkedIn).length,
    rosterCount: players.length,
  };
}

function ensureBravesDemo() {
  const roster = sampleRoster();
  const user = db.prepare("SELECT id, roster_json FROM users WHERE id = ?").get("user_braves_coach");
  if (user && !user.roster_json) {
    db.prepare("UPDATE users SET roster_json = ? WHERE id = ?").run(JSON.stringify(roster), user.id);
  }
  const night = db.prepare("SELECT id, roster_json FROM game_nights WHERE id = ?").get("night_braves_rd8");
  if (!night) return;
  ensureSlug("night_braves_rd8", "braves-rd8");
  if (!night.roster_json) {
    db.prepare("UPDATE game_nights SET roster_json = ?, include_checkin = 1 WHERE id = ?").run(
      JSON.stringify(roster),
      night.id
    );
    const created = nowIso();
    const insert = db.prepare(
      "INSERT OR IGNORE INTO checkins (id, night_id, player_id, checked_in, updated_at) VALUES (?, ?, ?, ?, ?)"
    );
    roster.slice(0, 6).forEach((player) => {
      insert.run(id("check"), night.id, player.id, 1, created);
    });
  }
}

function seed() {
  const existing = db.prepare("SELECT id FROM clubs WHERE id = ?").get("club_braves");
  if (existing) {
    ensureSlug("night_braves_rd8", "braves-rd8");
    stripStoredDiagrams();
    ensureBravesDemo();
    return;
  }

  const created = nowIso();
  db.prepare(
    `INSERT INTO clubs (id, name, team_label, primary_color, accent_color, logo_path, logo_data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    "club_braves",
    "Bendigo Braves",
    "U16 GIRLS · VJBL",
    "#003B9D",
    "#FFCC00",
    BRAVES_LOGO,
    null,
    created
  );

  const passwordHash = bcrypt.hashSync("BravesCoach26!", 10);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, club_id, roster_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    "user_braves_coach",
    "coach@bendigobraves.com.au",
    passwordHash,
    "Braves Coach",
    "club_braves",
    JSON.stringify(sampleRoster()),
    created
  );

  db.prepare(
    `INSERT INTO game_nights (id, club_id, user_id, title, fixture_json, keys_json, public_slug, roster_json, include_checkin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    "night_braves_rd8",
    "club_braves",
    "user_braves_coach",
    "Rd 8 vs Nunawading",
    JSON.stringify(sampleFixture()),
    JSON.stringify(sampleKeys()),
    "braves-rd8",
    JSON.stringify(sampleRoster()),
    1,
    created,
    created
  );
  ensureBravesDemo();
}

migrate();
seed();
stripStoredDiagrams();
ensureBravesDemo();

function publicClub(club) {
  if (!club) return null;
  return {
    id: club.id,
    name: club.name,
    teamLabel: club.team_label,
    primaryColor: club.primary_color,
    accentColor: club.accent_color,
    logoUrl: club.logo_data || club.logo_path || null,
    isBraves: club.id === "club_braves",
  };
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    clubId: user.club_id,
  };
}

function textKeys(keys) {
  return (Array.isArray(keys) ? keys : []).map((key, i) => ({
    category: String(key.category || `KEY ${i + 1}`),
    headline: String(key.headline || ""),
    goldFrom: String(key.goldFrom || ""),
    note: String(key.note || ""),
  }));
}

function parseNight(row) {
  const keys = textKeys(JSON.parse(row.keys_json));
  const roster = parseRoster(row.roster_json);
  const includeCheckin = row.include_checkin !== 0;
  const receipts = checkinSummary(row.id, roster);
  const fixture = JSON.parse(row.fixture_json);
  return {
    id: row.id,
    title: row.title,
    fixture,
    keys,
    roster,
    includeCheckin,
    publicSlug: row.public_slug || null,
    playerPath: row.public_slug ? `/g/${row.public_slug}` : null,
    published: Boolean(row.public_slug),
    slideCount: keys.length + (includeCheckin ? 1 : 0),
    checkinCount: receipts.checkedInCount,
    rosterCount: receipts.rosterCount,
    checkins: receipts.players,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function libraryNight(row) {
  const night = parseNight(row);
  return {
    id: night.id,
    title: night.title,
    fixture: night.fixture,
    publicSlug: night.publicSlug,
    playerPath: night.playerPath,
    published: night.published,
    slideCount: night.slideCount,
    keyCount: night.keys.length,
    includeCheckin: night.includeCheckin,
    checkinCount: night.checkinCount,
    rosterCount: night.rosterCount,
    createdAt: night.createdAt,
    updatedAt: night.updatedAt,
  };
}

function coachRoster(user) {
  return parseRoster(user && user.roster_json);
}

function setSessionCookie(res, sessionId, remember) {
  res.cookie(COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: remember ? SESSION_LONG_MS : SESSION_SHORT_MS,
  });
}

function createSession(userId, remember) {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const created = Date.now();
  const expires = created + (remember ? SESSION_LONG_MS : SESSION_SHORT_MS);
  db.prepare(
    "INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(sessionId, userId, expires, created);
  return sessionId;
}

function getAuth(req) {
  const sessionId = req.cookies[COOKIE];
  if (!sessionId) return null;
  const session = db.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId);
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    return null;
  }
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id);
  if (!user) return null;
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(user.club_id);
  return { session, user, club };
}

function requireAuth(req, res, next) {
  const auth = getAuth(req);
  if (!auth) return res.status(401).json({ error: "Sign in required." });
  req.auth = auth;
  next();
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function sanitizeColor(value, fallback) {
  const v = String(value || "").trim();
  return /^#[0-9A-Fa-f]{6}$/.test(v) ? v.toUpperCase() : fallback;
}

function sanitizeKeys(keys) {
  if (!Array.isArray(keys) || keys.length < 1) {
    throw new Error("Add at least 1 slide.");
  }
  if (keys.length > 30) {
    throw new Error("A scout can have up to 30 slides.");
  }
  return keys.map((key, i) => ({
    category: String(key.category || `KEY ${i + 1}`).slice(0, 40),
    headline: String(key.headline || "").slice(0, 80),
    goldFrom: String(key.goldFrom || "").slice(0, 80),
    note: String(key.note || "").slice(0, 220),
  }));
}

function sanitizeRoster(roster) {
  if (!Array.isArray(roster)) return [];
  return roster.slice(0, 30).map((player, i) => ({
    id: String(player.id || `player_${i + 1}`).slice(0, 40),
    name: String(player.name || "").trim().slice(0, 60),
    number: String(player.number || "").trim().slice(0, 4),
  })).filter((player) => player.name);
}

function sanitizeFixture(fixture) {
  const f = fixture || {};
  return {
    teamDivision: String(f.teamDivision || "").slice(0, 60),
    roundOpponent: String(f.roundOpponent || "").slice(0, 60),
    dateTime: String(f.dateTime || "").slice(0, 40),
    venue: String(f.venue || "").slice(0, 80),
  };
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "6mb" }));
app.use(cookieParser());
app.use(express.static(PUBLIC_DIR, { extensions: ["html"] }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "gameday-scout" });
});

app.get("/api/auth/me", (req, res) => {
  const auth = getAuth(req);
  if (!auth) return res.json({ user: null, club: null });
  res.json({ user: publicUser(auth.user), club: publicClub(auth.club) });
});

app.post("/api/auth/signup", (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 80);
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const clubName = String(req.body.clubName || "").trim().slice(0, 80);
  const remember = Boolean(req.body.remember);

  if (!name) return res.status(400).json({ error: "Enter your name." });
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email." });
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }
  if (!clubName) return res.status(400).json({ error: "Enter your club name." });
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
    return res.status(409).json({ error: "That email already has an account. Sign in instead." });
  }

  const created = nowIso();
  const clubId = id("club");
  const userId = id("user");
  db.prepare(
    `INSERT INTO clubs (id, name, team_label, primary_color, accent_color, logo_path, logo_data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(clubId, clubName, "SENIOR · LOCAL", "#003B9D", "#FFCC00", null, null, created);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, club_id, roster_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, email, bcrypt.hashSync(password, 10), name, clubId, JSON.stringify([]), created);

  const fixture = {
    teamDivision: "SENIOR · LOCAL",
    roundOpponent: "Rd 1 vs Opponent",
    dateTime: "Sat 6:00 PM",
    venue: "Home Court",
  };
  const keys = sampleKeys().map((k) => ({ ...k }));
  db.prepare(
    `INSERT INTO game_nights (id, club_id, user_id, title, fixture_json, keys_json, public_slug, roster_json, include_checkin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id("night"),
    clubId,
    userId,
    fixture.roundOpponent,
    JSON.stringify(fixture),
    JSON.stringify(keys),
    null,
    JSON.stringify([]),
    1,
    created,
    created
  );

  const sessionId = createSession(userId, remember);
  setSessionCookie(res, sessionId, remember);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(clubId);
  res.json({ user: publicUser(user), club: publicClub(club) });
});

app.post("/api/auth/login", (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const remember = Boolean(req.body.remember);
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }
  const sessionId = createSession(user.id, remember);
  setSessionCookie(res, sessionId, remember);
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(user.club_id);
  res.json({ user: publicUser(user), club: publicClub(club) });
});

app.post("/api/auth/demo", (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get("user_braves_coach");
  if (!user) return res.status(500).json({ error: "Demo workspace is not seeded." });
  const sessionId = createSession(user.id, true);
  setSessionCookie(res, sessionId, true);
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(user.club_id);
  res.json({ user: publicUser(user), club: publicClub(club) });
});

app.post("/api/auth/logout", (req, res) => {
  const sessionId = req.cookies[COOKIE];
  if (sessionId) db.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});

app.post("/api/auth/forgot", (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email." });
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user) {
    return res.json({
      ok: true,
      message: "If that email is registered, a reset code is ready on this device.",
    });
  }
  const code = String(crypto.randomInt(100000, 999999));
  db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(user.id);
  db.prepare(
    "INSERT INTO reset_tokens (id, user_id, code_hash, expires_at) VALUES (?, ?, ?, ?)"
  ).run(id("reset"), user.id, bcrypt.hashSync(code, 8), Date.now() + 15 * 60 * 1000);
  res.json({
    ok: true,
    message: "Reset code created. This club hub shows the code on screen because email is not connected.",
    resetCode: code,
  });
});

app.post("/api/auth/reset", (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = String(req.body.code || "").trim();
  const password = String(req.body.password || "");
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email." });
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user) return res.status(400).json({ error: "Reset code is invalid or expired." });
  const token = db
    .prepare("SELECT * FROM reset_tokens WHERE user_id = ? ORDER BY expires_at DESC")
    .get(user.id);
  if (!token || token.expires_at < Date.now() || !bcrypt.compareSync(code, token.code_hash)) {
    return res.status(400).json({ error: "Reset code is invalid or expired." });
  }
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    bcrypt.hashSync(password, 10),
    user.id
  );
  db.prepare("DELETE FROM reset_tokens WHERE user_id = ?").run(user.id);
  res.json({ ok: true, message: "Password updated. Sign in with your new password." });
});

app.get("/api/workspace", requireAuth, (req, res) => {
  const nights = db
    .prepare("SELECT * FROM game_nights WHERE club_id = ? ORDER BY updated_at DESC")
    .all(req.auth.club.id)
    .map(libraryNight);
  const latest = db
    .prepare("SELECT * FROM game_nights WHERE club_id = ? ORDER BY updated_at DESC")
    .get(req.auth.club.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user.id);
  res.json({
    user: publicUser(req.auth.user),
    club: publicClub(req.auth.club),
    roster: coachRoster(user),
    nights,
    current: latest ? parseNight(latest) : null,
    defaults: { fixture: sampleFixture(), keys: sampleKeys(), roster: coachRoster(user) },
  });
});

app.put("/api/workspace/roster", requireAuth, (req, res) => {
  try {
    const roster = sanitizeRoster(req.body.roster);
    db.prepare("UPDATE users SET roster_json = ? WHERE id = ?").run(
      JSON.stringify(roster),
      req.auth.user.id
    );
    res.json({ roster });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not save roster." });
  }
});

app.put("/api/workspace/branding", requireAuth, (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 80);
  const teamLabel = String(req.body.teamLabel || "").trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: "Club name is required." });
  const primary = sanitizeColor(req.body.primaryColor, req.auth.club.primary_color);
  const accent = sanitizeColor(req.body.accentColor, req.auth.club.accent_color);
  db.prepare(
    "UPDATE clubs SET name = ?, team_label = ?, primary_color = ?, accent_color = ? WHERE id = ?"
  ).run(name, teamLabel || req.auth.club.team_label, primary, accent, req.auth.club.id);
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(req.auth.club.id);
  res.json({ club: publicClub(club) });
});

app.post("/api/workspace/logo", requireAuth, (req, res) => {
  const dataUrl = String(req.body.dataUrl || "");
  if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/.test(dataUrl)) {
    return res.status(400).json({ error: "Upload a PNG, JPG, WEBP, or SVG logo." });
  }
  if (dataUrl.length > 5_500_000) {
    return res.status(400).json({ error: "Logo file is too large." });
  }
  db.prepare("UPDATE clubs SET logo_data = ?, logo_path = NULL WHERE id = ?").run(
    dataUrl,
    req.auth.club.id
  );
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(req.auth.club.id);
  res.json({ club: publicClub(club) });
});

app.post("/api/workspace/logo/reset", requireAuth, (req, res) => {
  if (req.auth.club.id === "club_braves") {
    db.prepare("UPDATE clubs SET logo_data = NULL, logo_path = ? WHERE id = ?").run(
      BRAVES_LOGO,
      req.auth.club.id
    );
  } else {
    db.prepare("UPDATE clubs SET logo_data = NULL, logo_path = NULL WHERE id = ?").run(
      req.auth.club.id
    );
  }
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(req.auth.club.id);
  res.json({ club: publicClub(club) });
});

app.get("/api/nights", requireAuth, (req, res) => {
  const nights = db
    .prepare("SELECT * FROM game_nights WHERE club_id = ? ORDER BY updated_at DESC")
    .all(req.auth.club.id)
    .map(libraryNight);
  res.json({ nights });
});

app.post("/api/nights", requireAuth, (req, res) => {
  try {
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.user.id);
    const fixture = sanitizeFixture(
      req.body.fixture || {
        teamDivision: req.auth.club.team_label || "",
        roundOpponent: "",
        dateTime: "",
        venue: "",
      }
    );
    const keys = sanitizeKeys(req.body.keys || blankKeys(3));
    const roster = sanitizeRoster(req.body.roster || coachRoster(user));
    const includeCheckin = req.body.includeCheckin === false ? 0 : 1;
    const title = String(req.body.title || fixture.roundOpponent || "New game").slice(0, 80);
    const created = nowIso();
    const nightId = id("night");
    db.prepare(
      `INSERT INTO game_nights (id, club_id, user_id, title, fixture_json, keys_json, public_slug, roster_json, include_checkin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      nightId,
      req.auth.club.id,
      req.auth.user.id,
      title,
      JSON.stringify(fixture),
      JSON.stringify(keys),
      null,
      JSON.stringify(roster),
      includeCheckin,
      created,
      created
    );
    const row = db.prepare("SELECT * FROM game_nights WHERE id = ?").get(nightId);
    res.json({ night: parseNight(row) });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not save game night." });
  }
});

app.get("/api/nights/:id", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  res.json({ night: parseNight(row) });
});

app.put("/api/nights/:id", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  try {
    const fixture = sanitizeFixture(req.body.fixture || JSON.parse(row.fixture_json));
    const keys = sanitizeKeys(req.body.keys || JSON.parse(row.keys_json));
    const roster = sanitizeRoster(req.body.roster || parseRoster(row.roster_json));
    const includeCheckin =
      req.body.includeCheckin === undefined ? (row.include_checkin !== 0 ? 1 : 0) : req.body.includeCheckin ? 1 : 0;
    const title = String(req.body.title || fixture.roundOpponent || row.title).slice(0, 80);
    const updated = nowIso();
    db.prepare(
      "UPDATE game_nights SET title = ?, fixture_json = ?, keys_json = ?, roster_json = ?, include_checkin = ?, updated_at = ? WHERE id = ?"
    ).run(title, JSON.stringify(fixture), JSON.stringify(keys), JSON.stringify(roster), includeCheckin, updated, row.id);
    const next = db.prepare("SELECT * FROM game_nights WHERE id = ?").get(row.id);
    res.json({ night: parseNight(next) });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not update game night." });
  }
});

app.post("/api/nights/:id/duplicate", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  const created = nowIso();
  const nightId = id("night");
  const title = `${row.title} copy`.slice(0, 80);
  let fixture = {};
  try {
    fixture = JSON.parse(row.fixture_json) || {};
  } catch (_err) {
    fixture = {};
  }
  if (fixture.roundOpponent) {
    fixture.roundOpponent = `${fixture.roundOpponent} copy`.slice(0, 60);
  }
  db.prepare(
    `INSERT INTO game_nights (id, club_id, user_id, title, fixture_json, keys_json, public_slug, roster_json, include_checkin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nightId,
    req.auth.club.id,
    req.auth.user.id,
    title,
    JSON.stringify(sanitizeFixture(fixture)),
    row.keys_json,
    null,
    row.roster_json || JSON.stringify([]),
    row.include_checkin !== 0 ? 1 : 0,
    created,
    created
  );
  const next = db.prepare("SELECT * FROM game_nights WHERE id = ?").get(nightId);
  res.json({ night: parseNight(next) });
});

app.post("/api/nights/:id/publish", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  try {
    if (req.body && (req.body.fixture || req.body.keys || req.body.roster || req.body.includeCheckin !== undefined)) {
      const fixture = sanitizeFixture(req.body.fixture || JSON.parse(row.fixture_json));
      const keys = sanitizeKeys(req.body.keys || JSON.parse(row.keys_json));
      const roster = sanitizeRoster(req.body.roster || parseRoster(row.roster_json));
      const includeCheckin =
        req.body.includeCheckin === undefined ? (row.include_checkin !== 0 ? 1 : 0) : req.body.includeCheckin ? 1 : 0;
      const title = String(req.body.title || fixture.roundOpponent || row.title).slice(0, 80);
      db.prepare(
        "UPDATE game_nights SET title = ?, fixture_json = ?, keys_json = ?, roster_json = ?, include_checkin = ?, updated_at = ? WHERE id = ?"
      ).run(title, JSON.stringify(fixture), JSON.stringify(keys), JSON.stringify(roster), includeCheckin, nowIso(), row.id);
    }
    const slug = ensureSlug(row.id);
    const next = db.prepare("SELECT * FROM game_nights WHERE id = ?").get(row.id);
    res.json({ night: parseNight(next), playerPath: `/g/${slug}` });
  } catch (err) {
    res.status(400).json({ error: err.message || "Could not publish player link." });
  }
});

function publicNightBySlug(slug) {
  return db.prepare("SELECT * FROM game_nights WHERE public_slug = ?").get(String(slug || "").trim().toLowerCase());
}

app.get("/api/public/g/:slug", (req, res) => {
  const row = publicNightBySlug(req.params.slug);
  if (!row) return res.status(404).json({ error: "This player link is not available." });
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(row.club_id);
  const night = parseNight(row);
  res.json({
    slug: night.publicSlug,
    title: night.title,
    club: publicClub(club),
    fixture: night.fixture,
    keys: night.keys,
    roster: night.roster,
    includeCheckin: night.includeCheckin,
    slideCount: night.slideCount,
    checkins: night.checkins,
    checkinCount: night.checkinCount,
    rosterCount: night.rosterCount,
  });
});

app.get("/api/public/games/:slug/checkins", (req, res) => {
  const row = publicNightBySlug(req.params.slug);
  if (!row) return res.status(404).json({ error: "This player link is not available." });
  const night = parseNight(row);
  res.json({
    checkins: night.checkins,
    checkinCount: night.checkinCount,
    rosterCount: night.rosterCount,
  });
});

app.post("/api/public/games/:slug/checkin", (req, res) => {
  const row = publicNightBySlug(req.params.slug);
  if (!row) return res.status(404).json({ error: "This player link is not available." });
  const night = parseNight(row);
  if (!night.includeCheckin) {
    return res.status(400).json({ error: "This scout does not include a team check-in slide." });
  }
  const playerId = String(req.body.playerId || "").trim();
  const player = night.roster.find((p) => p.id === playerId);
  if (!player) return res.status(400).json({ error: "Player not found on this team list." });
  const existing = db
    .prepare("SELECT * FROM checkins WHERE night_id = ? AND player_id = ?")
    .get(row.id, playerId);
  const nextChecked =
    req.body.checkedIn === undefined ? !(existing && existing.checked_in) : Boolean(req.body.checkedIn);
  const updated = nowIso();
  if (existing) {
    db.prepare("UPDATE checkins SET checked_in = ?, updated_at = ? WHERE id = ?").run(
      nextChecked ? 1 : 0,
      updated,
      existing.id
    );
  } else {
    db.prepare(
      "INSERT INTO checkins (id, night_id, player_id, checked_in, updated_at) VALUES (?, ?, ?, ?, ?)"
    ).run(id("check"), row.id, playerId, nextChecked ? 1 : 0, updated);
  }
  const fresh = parseNight(db.prepare("SELECT * FROM game_nights WHERE id = ?").get(row.id));
  res.json({
    playerId,
    checkedIn: nextChecked,
    checkins: fresh.checkins,
    checkinCount: fresh.checkinCount,
    rosterCount: fresh.rosterCount,
  });
});

app.get("/api/nights/:id/checkins", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  const night = parseNight(row);
  res.json({
    checkins: night.checkins,
    checkinCount: night.checkinCount,
    rosterCount: night.rosterCount,
  });
});

app.post("/api/nights/:id/checkins/reset", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  db.prepare("DELETE FROM checkins WHERE night_id = ?").run(row.id);
  const night = parseNight(db.prepare("SELECT * FROM game_nights WHERE id = ?").get(row.id));
  res.json({ night, checkins: night.checkins, checkinCount: 0, rosterCount: night.rosterCount });
});

app.delete("/api/nights/:id", requireAuth, (req, res) => {
  const row = db
    .prepare("SELECT * FROM game_nights WHERE id = ? AND club_id = ?")
    .get(req.params.id, req.auth.club.id);
  if (!row) return res.status(404).json({ error: "Game night not found." });
  db.prepare("DELETE FROM checkins WHERE night_id = ?").run(row.id);
  db.prepare("DELETE FROM game_nights WHERE id = ?").run(row.id);
  res.json({ ok: true });
});

app.get("/g/:slug", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "player.html"));
});

app.get("/{*path}", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`GameDay Scout running on http://${HOST}:${PORT}`);
});

const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const Database = require("better-sqlite3");

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;
const PRODUCTS_FILE = path.join(__dirname, "products.json");
const ASSETS_DIR = path.join(__dirname, "assets");
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, "clemi.db");
const SITE_CONFIG_FILE = path.join(__dirname, "site-config.js");

// Preia configuratia de fidelitate din site-config.js (surse de adevăr pentru frontend).
let SITE_CONFIG_SERVER = {};
try {
  const raw = fs.readFileSync(SITE_CONFIG_FILE, "utf8");
  // site-config.js contine un obiect JS literal (fara ghilimele pe chei), nu JSON strict.
  // Evaluam intr-un context izolat pentru a extrage window.SITE_CONFIG.
  const wrapper = "return (function(window) { " + raw + " return window.SITE_CONFIG || {}; })(window);";
  const fn = new Function("window", wrapper);
  SITE_CONFIG_SERVER = fn({});
} catch (err) {
  console.warn("Nu am putut citi site-config.js pentru fidelitate:", err);
}

// Date de autentificare locale (le poți schimba aici oricând)
const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "clemi2026";

const sessions = new Set();

// Simple rate limiter for login attempts
var loginAttempts = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const attempts = loginAttempts.get(ip) || [];
  // Keep only attempts from last 15 minutes
  const recentAttempts = attempts.filter(t => now - t < 15 * 60 * 1000);
  
  if (recentAttempts.length >= 5) {
    return false; // Too many attempts
  }
  
  recentAttempts.push(now);
  loginAttempts.set(ip, recentAttempts);
  return true;
}

if (!fs.existsSync(ASSETS_DIR)) {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Baza de date persistenta pentru codurile castigate (fisier portabil SQLite).
const db = new Database(DB_FILE);
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");
db.exec(`
  CREATE TABLE IF NOT EXISTS prize_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    prize_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    prize_ro TEXT NOT NULL,
    prize_en TEXT NOT NULL,
    created_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    used_at TEXT,
    used_by TEXT,
    client_ip TEXT,
    device TEXT,
    whatsapp_clicked_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_prize_codes_created_at ON prize_codes (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_prize_codes_used ON prize_codes (used);
`);

// Migrare automata pentru bazele de date existente (pastreaza codurile deja generate).
function ensureColumn(table, column, definition) {
  const columns = db.prepare("PRAGMA table_info(" + table + ")").all();
  const exists = columns.some(function (col) {
    return col.name === column;
  });
  if (!exists) {
    db.exec("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
  }
}

ensureColumn("prize_codes", "device", "TEXT");
ensureColumn("prize_codes", "whatsapp_clicked_at", "TEXT");
ensureColumn("prize_codes", "ref", "TEXT");
ensureColumn("prize_codes", "device_id", "TEXT");

db.exec(`
  CREATE TABLE IF NOT EXISTS surprise_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL DEFAULT 'joc',
    offer_ro TEXT NOT NULL DEFAULT '',
    offer_en TEXT NOT NULL DEFAULT '',
    details_ro TEXT NOT NULL DEFAULT '',
    details_en TEXT NOT NULL DEFAULT '',
    secret_word TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  );
`);

ensureColumn("surprise_config", "details_ro", "TEXT NOT NULL DEFAULT ''");
ensureColumn("surprise_config", "details_en", "TEXT NOT NULL DEFAULT ''");

// --- Tabele fidelitate ---
db.exec(`
  CREATE TABLE IF NOT EXISTS loyalty_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL DEFAULT '',
    device_id TEXT NOT NULL DEFAULT '',
    stamps INTEGER NOT NULL DEFAULT 0,
    stamps_total INTEGER NOT NULL DEFAULT 0,
    rewards_earned INTEGER NOT NULL DEFAULT 0,
    rewards_redeemed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_stamp_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX IF NOT EXISTS idx_loyalty_cards_phone ON loyalty_cards (phone);
  CREATE INDEX IF NOT EXISTS idx_loyalty_cards_card_id ON loyalty_cards (card_id);
  CREATE INDEX IF NOT EXISTS idx_loyalty_cards_device_id ON loyalty_cards (device_id);

  CREATE TABLE IF NOT EXISTS loyalty_stamps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL,
    stamp_no INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    staff_note TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_loyalty_stamps_card_id ON loyalty_stamps (card_id);
`);

ensureColumn("loyalty_cards", "device_id", "TEXT NOT NULL DEFAULT ''");
ensureColumn("loyalty_cards", "is_active", "INTEGER NOT NULL DEFAULT 1");
ensureColumn("loyalty_stamps", "staff_note", "TEXT NOT NULL DEFAULT ''");

const SURPRISE_MODES = ["joc", "gratuit", "reducere"];
const OFFER_PRIZE_IDS = ["gratuit", "reducere"];

function sanitizeRef(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
}

function sanitizeDeviceId(value) {
  return String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 64);
}

function sanitizePhone(value) {
  return String(value || "")
    .trim()
    .replace(/[^\d+]/g, "")
    .slice(0, 20);
}

function generateCardId() {
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return "LOYAL-" + suffix;
}

function getLoyaltyConfig() {
  const loyalty = (SITE_CONFIG_SERVER && SITE_CONFIG_SERVER.loyalty) || {};
  return {
    stampsForReward: Number(loyalty.stampsForReward) || 5,
    rewardNameRo: loyalty.rewardNameRo || "Shaorma gratis",
    rewardNameEn: loyalty.rewardNameEn || "Free shaorma",
    rewardCodeTag: loyalty.rewardCodeTag || "LOYAL",
    eligibleRo: loyalty.eligibleRo || "",
    eligibleEn: loyalty.eligibleEn || ""
  };
}

function sanitizeOfferStyle(css) {
  const allowed = {
    color: /^#(e6392f|ffc93c|ffffff|111111)$/i,
    "font-size": /^(1\.4em|1\.9em)$/,
    "text-align": /^(left|center)$/,
    "font-weight": /^(bold|700)$/,
    "font-style": /^italic$/,
    "text-decoration": /^underline$/
  };
  const keep = [];
  const re = /([a-z-]+)\s*:\s*([^;]+)/gi;
  let m;
  while ((m = re.exec(String(css || "")))) {
    const prop = m[1].toLowerCase();
    const val = m[2].trim();
    if (allowed[prop] && allowed[prop].test(val)) {
      keep.push(prop + ":" + val);
    }
  }
  return keep.join(";");
}

function cleanOfferText(value) {
  let s = String(value || "");
  s = s.replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  s = s.replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta)[^>]*>/gi, "");
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/(?:href|src|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(
    /<\s*(\/?)\s*([a-z0-9]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi,
    (match, slash, tag, attrs) => {
      const name = String(tag || "").toLowerCase();
      if (!/^(b|strong|i|em|u|br|span|div|p)$/.test(name)) {
        return "";
      }
      if (slash) {
        return "</" + name + ">";
      }
      if (name === "br") {
        return "<br>";
      }
      const styles = [];
      const sm = String(attrs || "").match(/style\s*=\s*("([^"]*)"|'([^']*)')/i);
      if (sm) {
        const cleaned = sanitizeOfferStyle(sm[2] || sm[3] || "");
        if (cleaned) {
          styles.push(cleaned);
        }
      }
      const am = String(attrs || "").match(/\salign\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (am) {
        const a = String(am[2] || am[3] || am[4] || "").toLowerCase();
        if (a === "left" || a === "center") {
          styles.push("text-align:" + a);
        }
      }
      if (styles.length) {
        return "<" + name + ' style="' + styles.join(";") + '">';
      }
      return "<" + name + ">";
    }
  );
  return s.trim();
}

function getSurpriseConfig() {
  const row = db.prepare("SELECT * FROM surprise_config WHERE id = 1").get();
  if (!row) {
    return { mode: "joc", offerRo: "", offerEn: "", detailsRo: "", detailsEn: "", secretWord: "", updatedAt: "" };
  }
  return {
    mode: SURPRISE_MODES.indexOf(row.mode) !== -1 ? row.mode : "joc",
    offerRo: row.offer_ro || "",
    offerEn: row.offer_en || "",
    detailsRo: row.details_ro || "",
    detailsEn: row.details_en || "",
    secretWord: row.secret_word || "",
    updatedAt: row.updated_at || ""
  };
}

function saveSurpriseConfig(cfg) {
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO surprise_config (id, mode, offer_ro, offer_en, details_ro, details_en, secret_word, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET mode = excluded.mode, offer_ro = excluded.offer_ro, offer_en = excluded.offer_en, " +
      "details_ro = excluded.details_ro, details_en = excluded.details_en, " +
      "secret_word = excluded.secret_word, updated_at = excluded.updated_at"
  ).run(cfg.mode, cfg.offerRo, cfg.offerEn, cfg.detailsRo || "", cfg.detailsEn || "", cfg.secretWord, now);
  return now;
}

function offerPrize(cfg) {
  return {
    id: "gratuit",
    codeTag: "GRATIS",
    symbol: "🎁",
    ro: cfg.offerRo || "Ofertă gratuită Shaorma La Clemi!",
    en: cfg.offerEn || "Free Shaorma La Clemi offer!"
  };
}

function findExistingOfferCode(deviceId, ip) {
  const day = new Date().toISOString().slice(0, 10);
  const inOfferMode =
    "prize_id IN ('" + OFFER_PRIZE_IDS.join("','") + "')";
  if (deviceId) {
    return (
      db
        .prepare(
          "SELECT * FROM prize_codes WHERE device_id = ? AND " +
            inOfferMode +
            " AND substr(created_at, 1, 10) = ? ORDER BY created_at DESC LIMIT 1"
        )
        .get(deviceId, day) || null
    );
  }
  if (ip) {
    return (
      db
        .prepare(
          "SELECT * FROM prize_codes WHERE client_ip = ? AND " +
            inOfferMode +
            " AND substr(created_at, 1, 10) = ? ORDER BY created_at DESC LIMIT 1"
        )
        .get(ip, day) || null
    );
  }
  return null;
}

const PRIZES = [
  {
    id: "sauce",
    symbol: "🧄",
    weight: 0.6,
    codeTag: "SOS",
    ro: "Ai câștigat: Sos la alegere GRATIS!",
    en: "You won: FREE sauce of your choice!"
  },
  {
    id: "disc5",
    symbol: "🍟",
    weight: 0.3,
    codeTag: "5OFF",
    ro: "Ai câștigat: 5% REDUCERE la comandă!",
    en: "You won: 5% OFF your order!"
  },
  {
    id: "jackpot",
    symbol: "🌯",
    weight: 0.1,
    codeTag: "10OFF",
    ro: "JACKPOT! 10% REDUCERE + Sos Gratis!",
    en: "JACKPOT! 10% OFF + Free Sauce!"
  }
];

function pickWeightedPrize() {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i < PRIZES.length; i += 1) {
    acc += PRIZES[i].weight;
    if (r < acc) {
      return PRIZES[i];
    }
  }
  return PRIZES[0];
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const insertCode = db.prepare(
  "INSERT INTO prize_codes (code, prize_id, symbol, prize_ro, prize_en, created_at, client_ip, device, ref, device_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
);
const findCode = db.prepare("SELECT 1 FROM prize_codes WHERE code = ?");

function generateUniqueCode(tag) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const bytes = crypto.randomBytes(8);
    let suffix = "";
    for (let i = 0; i < 8; i += 1) {
      suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    const code = "CLEMI-" + tag + "-" + suffix;
    if (!findCode.get(code)) {
      return code;
    }
  }
  return "CLEMI-" + tag + "-" + Date.now().toString(36).toUpperCase();
}

const SPIN_LIMIT_PER_HOUR = Number(process.env.SPIN_LIMIT_PER_HOUR) || 60;
const spinAttempts = new Map();

function checkSpinRateLimit(ip) {
  const now = Date.now();
  const recent = (spinAttempts.get(ip) || []).filter(function (t) {
    return now - t < 60 * 60 * 1000;
  });
  if (recent.length >= SPIN_LIMIT_PER_HOUR) {
    spinAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  spinAttempts.set(ip, recent);
  return true;
}

function getClientIp(req) {
  return req.ip || (req.connection && req.connection.remoteAddress) || "";
}

function detectBrowser(ua) {
  if (/Edg\/|EdgA\/|EdgiOS\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera Mini|Opera Mobi/i.test(ua)) return "Opera";
  if (/SamsungBrowser/i.test(ua)) return "Samsung Internet";
  if (/Firefox\/|FxiOS/i.test(ua)) return "Firefox";
  if (/CriOS/i.test(ua)) return "Chrome";
  if (/Chrome\//i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua)) return "Safari";
  return "Browser necunoscut";
}

function detectOs(ua) {
  if (/Windows Phone/i.test(ua)) return "Windows Phone";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "SO necunoscut";
}

function detectAndroidVendor(ua) {
  if (/Samsung|SAMSUNG|SM-[A-Z0-9]/i.test(ua)) return "Samsung";
  if (/Pixel/i.test(ua)) return "Google Pixel";
  if (/Xiaomi|Redmi|POCO/i.test(ua)) return "Xiaomi";
  if (/Huawei|HONOR/i.test(ua)) return "Huawei";
  if (/OnePlus/i.test(ua)) return "OnePlus";
  if (/OPPO|CPH\d/i.test(ua)) return "OPPO";
  if (/vivo/i.test(ua)) return "Vivo";
  if (/Moto|motorola/i.test(ua)) return "Motorola";
  return "";
}

function describeDevice(userAgent) {
  const ua = String(userAgent || "").trim();
  if (!ua) {
    return "Necunoscut";
  }

  const os = detectOs(ua);
  const browser = detectBrowser(ua);
  const isTablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && /Mobile|iPhone|iPod|Android|Windows Phone/i.test(ua);

  if (isTablet) {
    if (os === "iOS") {
      return "Tabletă: iPad (iOS) - " + browser;
    }
    return "Tabletă: Android - " + browser;
  }

  if (isMobile) {
    if (os === "iOS") {
      return "Mobil: iPhone (iOS) - " + browser;
    }
    if (os === "Android") {
      const vendor = detectAndroidVendor(ua);
      return "Mobil: Android" + (vendor ? " (" + vendor + ")" : "") + " - " + browser;
    }
    return "Mobil: " + os + " - " + browser;
  }

  return "PC: " + os + " - " + browser;
}

const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    cb(null, ASSETS_DIR);
  },
  filename: function (_req, file, cb) {
    const ext = path.extname(file.originalname || ".jpg").toLowerCase();
    const base = path
      .basename(file.originalname || "produs", ext)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 40);
    cb(null, `${base || "produs"}-${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (_req, file, cb) {
    const allowed = /\.(jpg|jpeg|png|webp|svg)$/i;
    if (allowed.test(file.originalname || "")) {
      cb(null, true);
    } else {
      cb(new Error("Format imagine neacceptat. Folosește JPG, PNG, WEBP sau SVG."));
    }
  }
});

app.use(express.json({ limit: "2mb" }));

function getSessionToken(req) {
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/(?:^|;\s*)clemi_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function requireAuth(req, res, next) {
  const token = getSessionToken(req);
  if (token && sessions.has(token)) {
    return next();
  }
  return res.status(401).json({ error: "Neautentificat" });
}

app.get("/api/auth/status", (req, res) => {
  const token = getSessionToken(req);
  res.json({ authenticated: Boolean(token && sessions.has(token)) });
});

app.post("/api/login", (req, res) => {
  const ip = req.ip || req.connection.remoteAddress;
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: "Prea multe încercări de login. Vă rugăm să încercați din nou în câteva minute." });
  }
  const { username, password } = req.body || {};
  if (username === ADMIN_USER && password === ADMIN_PASSWORD) {
    const token = crypto.randomBytes(24).toString("hex");
    sessions.add(token);
    const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https";
    res.setHeader(
      "Set-Cookie",
      `clemi_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax` +
        (isSecure ? "; Secure" : "")
    );
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: "Utilizator sau parolă incorectă." });
});

app.post("/api/logout", (req, res) => {
  const token = getSessionToken(req);
  if (token) {
    sessions.delete(token);
  }
  res.setHeader("Set-Cookie", "clemi_session=; HttpOnly; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/products", (_req, res) => {
  try {
    const raw = fs.readFileSync(PRODUCTS_FILE, "utf8");
    res.json(JSON.parse(raw));
  } catch (err) {
    res.status(500).json({ error: "Nu am putut citi products.json" });
  }
});

app.put("/api/products", requireAuth, (req, res) => {
  const data = req.body;
  if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
    return res.status(400).json({ error: "Structură invalidă pentru products.json" });
  }
  try {
    fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(data, null, 2), "utf8");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Nu am putut salva products.json" });
  }
});

// Configuratia paginii /surpriza/ (mod: joc | gratuit | reducere).
app.get("/api/surprise/config", (req, res) => {
  const cfg = getSurpriseConfig();
  const token = getSessionToken(req);
  const authenticated = Boolean(token && sessions.has(token));
  res.json({
    mode: cfg.mode,
    offerRo: cfg.offerRo,
    offerEn: cfg.offerEn,
    detailsRo: cfg.detailsRo,
    detailsEn: cfg.detailsEn,
    secretRequired: Boolean(cfg.secretWord),
    secretWord: authenticated ? cfg.secretWord : null,
    updatedAt: cfg.updatedAt || null
  });
});

app.put("/api/surprise/config", requireAuth, (req, res) => {
  const body = req.body || {};
  const mode = SURPRISE_MODES.indexOf(body.mode) !== -1 ? body.mode : "joc";
  const savedAt = saveSurpriseConfig({
    mode,
    offerRo: cleanOfferText(body.offerRo),
    offerEn: cleanOfferText(body.offerEn),
    detailsRo: cleanOfferText(body.detailsRo),
    detailsEn: cleanOfferText(body.detailsEn),
    secretWord: String(body.secretWord || "").trim().slice(0, 60)
  });
  res.json({ ok: true, updatedAt: savedAt });
});

app.post("/api/upload", requireAuth, upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Nicio imagine selectată." });
  }
  res.json({ ok: true, path: `assets/${req.file.filename}` });
});

// Rotire publica: premiul si codul sunt generate pe server, apoi salvate in SQLite.
app.post("/api/spin", (req, res) => {
  const ip = getClientIp(req);
  if (!checkSpinRateLimit(ip)) {
    return res.status(429).json({ error: "Prea multe rotiri. Încearcă din nou mai târziu." });
  }

  const body = req.body || {};
  const ref = sanitizeRef(body.ref);
  const deviceId = sanitizeDeviceId(body.deviceId);
  const prize = pickWeightedPrize();
  const createdAt = new Date().toISOString();
  const code = generateUniqueCode(prize.codeTag);
  const device = describeDevice(req.headers["user-agent"]);

  try {
    insertCode.run(code, prize.id, prize.symbol, prize.ro, prize.en, createdAt, ip, device, ref, deviceId);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut salva codul câștigat." });
  }

  res.json({
    ok: true,
    code,
    prizeId: prize.id,
    symbol: prize.symbol,
    prizeRo: prize.ro,
    prizeEn: prize.en,
    createdAt,
    device,
    ref
  });
});

// Revendicare cod pentru ofertele /surpriza/ (doar modul gratuit).
app.post("/api/surprise/claim", (req, res) => {
  const cfg = getSurpriseConfig();
  if (cfg.mode !== "gratuit") {
    const claimErrors = {
      joc: "Modul activ este jocul. Folosește rotirea.",
      reducere:
        "Modul activ este reducerea. Nu se generează cod: profită direct de ofertă."
    };
    return res.status(400).json({ error: claimErrors[cfg.mode] || claimErrors.joc });
  }

  const body = req.body || {};
  const ref = sanitizeRef(body.ref);
  const deviceId = sanitizeDeviceId(body.deviceId);
  const givenSecret = String(body.secretWord || "").trim();
  const ip = getClientIp(req);

  if (cfg.secretWord) {
    if (!givenSecret) {
      return res
        .status(403)
        .json({ error: "Introdu cuvântul secret pentru a revendica oferta.", reason: "secret-required" });
    }
    if (givenSecret.toLowerCase() !== cfg.secretWord.toLowerCase()) {
      return res
        .status(403)
        .json({ error: "Cuvântul secret este incorect.", reason: "secret-invalid" });
    }
  }

  const existing = findExistingOfferCode(deviceId, ip);
  if (existing) {
    return res.json({
      ok: true,
      alreadyClaimed: true,
      code: existing.code,
      prizeId: existing.prize_id,
      symbol: existing.symbol,
      prizeRo: existing.prize_ro,
      prizeEn: existing.prize_en,
      createdAt: existing.created_at,
      device: existing.device || null,
      ref: existing.ref || null
    });
  }

  const prize = offerPrize(cfg);
  const createdAt = new Date().toISOString();
  const code = generateUniqueCode(prize.codeTag);
  const device = describeDevice(req.headers["user-agent"]);

  try {
    insertCode.run(code, prize.id, prize.symbol, prize.ro, prize.en, createdAt, ip, device, ref, deviceId);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut salva codul ofertei." });
  }

  res.json({
    ok: true,
    alreadyClaimed: false,
    code,
    prizeId: prize.id,
    symbol: prize.symbol,
    prizeRo: prize.ro,
    prizeEn: prize.en,
    createdAt,
    device,
    ref
  });
});

// Marcaj public: clientul a apasat butonul de revendicare pe WhatsApp.
app.post("/api/codes/:code/claim-click", (req, res) => {
  const code = String(req.params.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "Cod lipsă." });
  }

  const clickedAt = new Date().toISOString();
  db.prepare(
    "UPDATE prize_codes SET whatsapp_clicked_at = ? WHERE code = ? AND whatsapp_clicked_at IS NULL"
  ).run(clickedAt, code);

  const row = db.prepare("SELECT whatsapp_clicked_at FROM prize_codes WHERE code = ?").get(code);
  if (!row) {
    return res.status(404).json({ error: "Codul nu există." });
  }

  res.json({ ok: true, code, whatsappClickedAt: row.whatsapp_clicked_at });
});

app.get("/api/codes", requireAuth, (req, res) => {
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "all");
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isNaN(parsedLimit) ? 500 : parsedLimit, 1), 2000);

  const where = [];
  const params = [];
  if (status === "used") {
    where.push("used = 1");
  } else if (status === "unused") {
    where.push("used = 0");
  }
  if (q) {
    where.push("(code LIKE ? OR prize_ro LIKE ? OR prize_en LIKE ? OR used_by LIKE ? OR device LIKE ? OR ref LIKE ?)");
    const like = "%" + q + "%";
    params.push(like, like, like, like, like, like);
  }
  const whereSql = where.length ? " WHERE " + where.join(" AND ") : "";

  let rows;
  try {
    rows = db
      .prepare("SELECT * FROM prize_codes" + whereSql + " ORDER BY created_at DESC LIMIT ?")
      .all(...params, limit);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut citi codurile." });
  }

  const stats = db
    .prepare("SELECT COUNT(*) AS total, COALESCE(SUM(used), 0) AS used FROM prize_codes")
    .get();

  res.json({
    codes: rows.map(function (row) {
      return {
        id: row.id,
        code: row.code,
        prizeId: row.prize_id,
        symbol: row.symbol,
        prizeRo: row.prize_ro,
        prizeEn: row.prize_en,
        createdAt: row.created_at,
        device: row.device || null,
        ref: row.ref || null,
        whatsappClickedAt: row.whatsapp_clicked_at || null,
        used: Boolean(row.used),
        usedAt: row.used_at,
        usedBy: row.used_by
      };
    }),
    stats: {
      total: stats.total,
      used: stats.used,
      unused: stats.total - stats.used
    }
  });
});

app.post("/api/codes/:code/use", requireAuth, (req, res) => {
  const code = String(req.params.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "Cod lipsă." });
  }

  const usedBy = String((req.body && req.body.usedBy) || "").trim().slice(0, 120) || null;
  const usedAt = new Date().toISOString();
  const result = db
    .prepare("UPDATE prize_codes SET used = 1, used_at = ?, used_by = ? WHERE code = ? AND used = 0")
    .run(usedAt, usedBy, code);

  if (result.changes === 0) {
    const existing = db.prepare("SELECT used_at FROM prize_codes WHERE code = ?").get(code);
    if (!existing) {
      return res.status(404).json({ error: "Codul nu există." });
    }
    return res.status(409).json({ error: "Codul a fost deja marcat ca folosit.", usedAt: existing.used_at });
  }

  const row = db.prepare("SELECT * FROM prize_codes WHERE code = ?").get(code);
  res.json({ ok: true, code: row.code, used: true, usedAt: row.used_at, usedBy: row.used_by });
});

// ========================================================================
// API: Fidelitate (card digital, stamp-uri, redeem)
// ========================================================================

app.get("/api/loyalty/config", (_req, res) => {
  res.json(getLoyaltyConfig());
});

// Obtine sau creeaza cardul curent al dispozitivului (dupa deviceId).
app.get("/api/loyalty/card", (req, res) => {
  const deviceId = sanitizeDeviceId(req.query.deviceId || "");
  if (!deviceId) {
    return res.status(400).json({ error: "deviceId obligatoriu." });
  }

  let row = db
    .prepare("SELECT * FROM loyalty_cards WHERE device_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1")
    .get(deviceId);

  if (!row) {
    const now = new Date().toISOString();
    const cardId = generateCardId();
    try {
      db.prepare(
        "INSERT INTO loyalty_cards (card_id, phone, customer_name, device_id, stamps, stamps_total, rewards_earned, rewards_redeemed, created_at, is_active) VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?, 1)"
      ).run(cardId, "", "", deviceId, now);
      row = {
        card_id: cardId,
        phone: "",
        customer_name: "",
        device_id: deviceId,
        stamps: 0,
        stamps_total: 0,
        rewards_earned: 0,
        rewards_redeemed: 0,
        created_at: now,
        last_stamp_at: null,
        is_active: 1
      };
    } catch (err) {
      return res.status(500).json({ error: "Nu am putut crea cardul de fidelitate." });
    }
  }

  res.json({
    cardId: row.card_id,
    phone: row.phone || "",
    customerName: row.customer_name || "",
    deviceId: row.device_id,
    stamps: row.stamps || 0,
    stampsTotal: row.stamps_total || 0,
    rewardsEarned: row.rewards_earned || 0,
    rewardsRedeemed: row.rewards_redeemed || 0,
    createdAt: row.created_at,
    lastStampAt: row.last_stamp_at || null,
    isActive: Boolean(row.is_active)
  });
});

// Leaga un numar de telefon de cardul curent (obligatoriu la prima vizita).
app.post("/api/loyalty/card/link", (req, res) => {
  const body = req.body || {};
  const deviceId = sanitizeDeviceId(body.deviceId || "");
  const phone = sanitizePhone(body.phone || "");
  const customerName = String(body.customerName || "").trim().slice(0, 120);

  if (!deviceId) {
    return res.status(400).json({ error: "deviceId obligatoriu." });
  }
  if (!phone) {
    return res.status(400).json({ error: "Telefonul este obligatoriu." });
  }

  // Verifica daca telefonul este deja alocat unui alt card activ.
  const existingByPhone = db
    .prepare("SELECT * FROM loyalty_cards WHERE phone = ? AND is_active = 1 LIMIT 1")
    .get(phone);
  if (existingByPhone && String(existingByPhone.device_id) !== deviceId) {
    return res.status(409).json({ error: "Acest numar de telefon este deja asociat unui alt card." });
  }

  let row = db
    .prepare("SELECT * FROM loyalty_cards WHERE device_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1")
    .get(deviceId);

  const now = new Date().toISOString();
  if (!row) {
    const cardId = generateCardId();
    try {
      db.prepare(
        "INSERT INTO loyalty_cards (card_id, phone, customer_name, device_id, stamps, stamps_total, rewards_earned, rewards_redeemed, created_at, is_active) VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?, 1)"
      ).run(cardId, phone, customerName, deviceId, now);
      row = {
        card_id: cardId,
        phone,
        customer_name: customerName,
        device_id: deviceId,
        stamps: 0,
        stamps_total: 0,
        rewards_earned: 0,
        rewards_redeemed: 0,
        created_at: now,
        last_stamp_at: null,
        is_active: 1
      };
    } catch (err) {
      return res.status(500).json({ error: "Nu am putut crea cardul." });
    }
  } else {
    try {
      db.prepare(
        "UPDATE loyalty_cards SET phone = ?, customer_name = CASE WHEN ? <> '' THEN ? ELSE customer_name END WHERE card_id = ?"
      ).run(phone, customerName, customerName, row.card_id);
    } catch (err) {
      // Ignore update errors on older DBs.
    }
    row = db.prepare("SELECT * FROM loyalty_cards WHERE card_id = ?").get(row.card_id);
  }

  res.json({
    ok: true,
    cardId: row.card_id,
    phone: row.phone || "",
    customerName: row.customer_name || "",
    deviceId: row.device_id,
    stamps: row.stamps || 0
  });
});

// Transfera cardul pe un dispozitiv nou (admin autentificat).
app.post("/api/loyalty/card/transfer", requireAuth, (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const newDeviceId = sanitizeDeviceId(body.deviceId || "");
  const rawPhone = sanitizePhone(body.phone || "");

  if (!cardId || !newDeviceId) {
    return res.status(400).json({ error: "cardId si deviceId sunt obligatorii." });
  }

  const row = db
    .prepare("SELECT * FROM loyalty_cards WHERE card_id = ? AND is_active = 1 LIMIT 1")
    .get(cardId);
  if (!row) {
    return res.status(404).json({ error: "Cardul nu a fost gasit." });
  }

  const deviceOwner = db
    .prepare("SELECT card_id FROM loyalty_cards WHERE device_id = ? AND is_active = 1 AND card_id != ? LIMIT 1")
    .get(newDeviceId, cardId);
  if (deviceOwner) {
    return res.status(409).json({ error: "Acest dispozitiv este deja asociat altui card." });
  }

  const nextPhone = rawPhone || row.phone || "";
  if (nextPhone) {
    const phoneOwner = db
      .prepare("SELECT card_id FROM loyalty_cards WHERE phone = ? AND is_active = 1 AND card_id != ? LIMIT 1")
      .get(nextPhone, cardId);
    if (phoneOwner) {
      return res.status(409).json({ error: "Acest numar de telefon este deja asociat altui card." });
    }
  }

  try {
    db.prepare("UPDATE loyalty_cards SET device_id = ?, phone = ? WHERE card_id = ?")
      .run(newDeviceId, nextPhone, cardId);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut transfera cardul." });
  }

  const updated = db.prepare("SELECT * FROM loyalty_cards WHERE card_id = ?").get(cardId);
  res.json({
    ok: true,
    cardId: updated.card_id,
    phone: updated.phone || "",
    customerName: updated.customer_name || "",
    deviceId: updated.device_id,
    stamps: updated.stamps || 0,
    stampsTotal: updated.stamps_total || 0,
    rewardsEarned: updated.rewards_earned || 0,
    rewardsRedeemed: updated.rewards_redeemed || 0
  });
});

// Adauga o stampă pe un card (doar personal autentificat).
app.post("/api/loyalty/stamp", requireAuth, (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const phone = sanitizePhone(body.phone || "");
  const staffNote = String(body.staffNote || "").trim().slice(0, 200);

  if (!cardId && !phone) {
    return res.status(400).json({ error: "cardId sau telefon obligatoriu." });
  }

  let row;
  if (cardId) {
    row = db.prepare("SELECT * FROM loyalty_cards WHERE card_id = ? AND is_active = 1 LIMIT 1").get(cardId);
  }
  if (!row && phone) {
    row = db.prepare("SELECT * FROM loyalty_cards WHERE phone = ? AND is_active = 1 LIMIT 1").get(phone);
  }
  if (!row) {
    return res.status(404).json({ error: "Cardul nu a fost gasit." });
  }

  const now = new Date().toISOString();
  const newStamps = Number(row.stamps || 0) + 1;
  const newTotal = Number(row.stamps_total || 0) + 1;

  // Numarul de stamp in acest card (pentru audit).
  const stampCountRow = db.prepare("SELECT COUNT(*) AS cnt FROM loyalty_stamps WHERE card_id = ?").get(row.card_id);
  const stampNo = Number(stampCountRow.cnt || 0) + 1;

  try {
    db.prepare(
      "UPDATE loyalty_cards SET stamps = ?, stamps_total = ?, last_stamp_at = ? WHERE card_id = ?"
    ).run(newStamps, newTotal, now, row.card_id);

    db.prepare(
      "INSERT INTO loyalty_stamps (card_id, stamp_no, created_at, staff_note) VALUES (?, ?, ?, ?)"
    ).run(row.card_id, stampNo, now, staffNote);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut adauga stampatura." });
  }

  row = db.prepare("SELECT * FROM loyalty_cards WHERE card_id = ?").get(row.card_id);

  res.json({
    ok: true,
    cardId: row.card_id,
    phone: row.phone || "",
    stamps: row.stamps || 0,
    stampsTotal: row.stamps_total || 0,
    lastStampAt: row.last_stamp_at,
    stampNo
  });
});

// Lista cardurilor (doar personal autentificat), cu cautare.
app.get("/api/loyalty/cards", requireAuth, (req, res) => {
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "all");
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isNaN(parsedLimit) ? 100 : parsedLimit, 1), 1000);

  const where = [];
  const params = [];
  if (status === "active") {
    where.push("is_active = 1");
  } else if (status === "inactive") {
    where.push("is_active = 0");
  }
  if (q) {
    where.push("(phone LIKE ? OR card_id LIKE ? OR customer_name LIKE ?)");
    const like = "%" + q + "%";
    params.push(like, like, like);
  }
  const whereSql = where.length ? " WHERE " + where.join(" AND ") : "";

  let rows;
  try {
    rows = db
      .prepare(
        "SELECT * FROM loyalty_cards" + whereSql + " ORDER BY last_stamp_at DESC, created_at DESC LIMIT ?"
      )
      .all(...params, limit);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut citi cardurile." });
  }

  res.json({
    cards: rows.map(function (row) {
      return {
        cardId: row.card_id,
        phone: row.phone || "",
        customerName: row.customer_name || "",
        deviceId: row.device_id || "",
        stamps: row.stamps || 0,
        stampsTotal: row.stamps_total || 0,
        rewardsEarned: row.rewards_earned || 0,
        rewardsRedeemed: row.rewards_redeemed || 0,
        createdAt: row.created_at,
        lastStampAt: row.last_stamp_at || null,
        isActive: Boolean(row.is_active)
      };
    })
  });
});

// Redeem recompensa (shaorma gratis) - DOAR dupa verificare deviceId.
app.post("/api/loyalty/redeem", (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const deviceId = sanitizeDeviceId(body.deviceId || "");

  if (!cardId || !deviceId) {
    return res.status(400).json({ error: "cardId si deviceId sunt obligatorii." });
  }

  const cfg = getLoyaltyConfig();
  const row = db.prepare("SELECT * FROM loyalty_cards WHERE card_id = ? AND is_active = 1 LIMIT 1").get(cardId);
  if (!row) {
    return res.status(404).json({ error: "Cardul nu a fost gasit." });
  }

  if (String(row.device_id) !== deviceId) {
    return res.status(403).json({ error: "Dispozitivul nu coincide cu cardul. Verificati telefonul si cereti transfer dispozitiv in panoul admin." });
  }

  if (Number(row.stamps || 0) < cfg.stampsForReward) {
    return res.status(400).json({
      error: "Stamp-uri insuficiente.",
      stamps: row.stamps,
      needed: cfg.stampsForReward
    });
  }

  // Genereaza cod unic de recompensa in prize_codes.
  const prize = {
    id: "loyalty_reward",
    symbol: "🌯",
    codeTag: cfg.rewardCodeTag,
    ro: cfg.rewardNameRo,
    en: cfg.rewardNameEn
  };
  const now = new Date().toISOString();
  const ip = getClientIp(req);
  const device = describeDevice(req.headers["user-agent"]);

  let code;
  try {
    code = generateUniqueCode(prize.codeTag);
    insertCode.run(code, prize.id, prize.symbol, prize.ro, prize.en, now, ip, device, null, deviceId);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut genera codul de recompensa." });
  }

  // Resetare stamp-uri dupa redeem.
  const newStamps = Number(row.stamps || 0) - cfg.stampsForReward;
  try {
    db.prepare(
      "UPDATE loyalty_cards SET stamps = ?, rewards_earned = rewards_earned + 1, rewards_redeemed = rewards_redeemed + 1 WHERE card_id = ?"
    ).run(newStamps, cardId);
  } catch (err) {
    return res.status(500).json({ error: "Nu am putut actualiza cardul dupa redeem." });
  }

  res.json({
    ok: true,
    code,
    prizeId: prize.id,
    symbol: prize.symbol,
    prizeRo: prize.ro,
    prizeEn: prize.en,
    createdAt: now,
    stampsRemaining: newStamps
  });
});

app.get("/admin", (req, res, next) => {
  if (req.path === "/admin/") {
    return next();
  }
  res.redirect(302, "/admin/");
});

app.get("/admin/", (_req, res) => {
  res.sendFile(path.join(__dirname, "admin", "index.html"));
});

// Nu expune baza de date sau fisierele de server prin hosting-ul static.
app.use(function (req, res, next) {
  const blocked =
    /^\/(data|node_modules)(\/|$)/i.test(req.path) ||
    /^\/(server\.js|package(-lock)?\.json|firebase\.json|\.firebaserc|\.git)(\/|$)/i.test(req.path);
  if (blocked) {
    return res.status(404).end();
  }
  next();
});

app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`\n  Shaorma La Clemi - Server local pornit!`);
  console.log(`  Site principal: http://localhost:${PORT}`);
  console.log(`  Panou Admin:    http://localhost:${PORT}/admin`);
  console.log(`  Login implicit: ${ADMIN_USER} / ${ADMIN_PASSWORD}\n`);
});

const crypto = require("crypto");
const path = require("path");
const express = require("express");
const multer = require("multer");
const admin = require("firebase-admin");
const { onRequest } = require("firebase-functions/v2/https");

admin.initializeApp();

const db = admin.firestore();
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(express.json({ limit: "1mb" }));

const SEED_MENU = require("./products.json");

const CODES_COLLECTION = "prize_codes";
const LIMITS_COLLECTION = "spin_limits";
const LOYALTY_CARDS_COLLECTION = "loyalty_cards";
const LOYALTY_STAMPS_COLLECTION = "loyalty_stamps";
const MENU_DOC = db.collection("settings").doc("menu");
const SURPRISE_DOC = db.collection("settings").doc("surprise");

const SURPRISE_MODES = ["joc", "gratuit", "reducere"];
const OFFER_PRIZE_IDS = ["gratuit", "reducere"];

// Config fidelitate (trebuie sa coincida cu site-config.js).
const LOYALTY_CONFIG = {
  stampsForReward: 5,
  rewardNameRo: "Shaorma gratis",
  rewardNameEn: "Free shaorma",
  rewardCodeTag: "LOYAL",
  eligibleRo: "Valabil exclusiv pentru comenzile ridicate personal în locație. Comenzile de livrare (Glovo, Bolt Food, Wolt etc.) nu acumulează stamp-uri.",
  eligibleEn: "Valid exclusively for orders picked up in person at the location. Delivery orders (Glovo, Bolt Food, Wolt etc.) do not accumulate stamps."
};

const SPIN_WINDOW_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Limita de rotiri / IP.
// Pentru probe este 100 rotiri / 24h.
// DUPA TESTE: schimba valoarea in 1 (aici) SAU, mai simplu, pune
// SPIN_LIMIT_PER_24H=1 in functions/.env si ruleaza din nou deploy-ul.
// ---------------------------------------------------------------------------
const SPIN_LIMIT_PER_24H = Number(process.env.SPIN_LIMIT_PER_24H) || 100;

const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "clemi2026";
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || "clemi-dev-session-secret-change-me";
const SESSION_COOKIE = "__session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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

function sanitizePhone(value) {
  return String(value || "")
    .trim()
    .replace(/[^\d+]/g, "")
    .slice(0, 20);
}

function sanitizeDeviceId(value) {
  return String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 64);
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

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return String(forwarded).split(",")[0].trim();
  }
  return req.ip || (req.socket && req.socket.remoteAddress) || "";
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

function hashIp(ip) {
  return crypto.createHash("sha256").update(String(ip || "unknown")).digest("hex");
}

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

function normalizeSurpriseConfig(data) {
  const source = data || {};
  return {
    mode: SURPRISE_MODES.indexOf(source.mode) !== -1 ? source.mode : "joc",
    offerRo: cleanOfferText(source.offerRo),
    offerEn: cleanOfferText(source.offerEn),
    detailsRo: cleanOfferText(source.detailsRo),
    detailsEn: cleanOfferText(source.detailsEn),
    secretWord: String(source.secretWord || "").trim().slice(0, 60),
    updatedAt: String(source.updatedAt || "")
  };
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

async function findExistingOfferCode(deviceId, ip) {
  const today = new Date().toISOString().slice(0, 10);
  let snap;

  if (deviceId) {
    snap = await db
      .collection(CODES_COLLECTION)
      .where("deviceId", "==", deviceId)
      .limit(100)
      .get();
  } else if (ip) {
    snap = await db
      .collection(CODES_COLLECTION)
      .where("clientIp", "==", ip)
      .limit(100)
      .get();
  } else {
    return null;
  }

  const offerIds = OFFER_PRIZE_IDS.reduce(function (acc, id) {
    acc[id] = true;
    return acc;
  }, {});

  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 1) {
    const row = docs[i].data() || {};
    if (!offerIds[row.prizeId]) continue;
    if (String(row.createdAt || "").slice(0, 10) !== today) continue;
    return Object.assign({ id: docs[i].id }, row);
  }
  return null;
}

async function enforceSpinLimit(ip) {
  const ref = db.collection(LIMITS_COLLECTION).doc(hashIp(ip));

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const data = snap.exists ? snap.data() : null;

    let windowStartMs = data && data.windowStartMs ? Number(data.windowStartMs) : now;
    let count = data && typeof data.count === "number" ? data.count : 0;

    if (now - windowStartMs >= SPIN_WINDOW_MS) {
      windowStartMs = now;
      count = 0;
    }

    if (count >= SPIN_LIMIT_PER_24H) {
      return {
        allowed: false,
        resetAt: windowStartMs + SPIN_WINDOW_MS,
        remaining: 0
      };
    }

    count += 1;
    tx.set(
      ref,
      {
        ipHash: hashIp(ip),
        windowStartMs,
        count,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );

    return {
      allowed: true,
      resetAt: windowStartMs + SPIN_WINDOW_MS,
      remaining: SPIN_LIMIT_PER_24H - count
    };
  });
}

async function createPrizeCode(prize, ip, device, createdAt, extra) {
  const extraData = extra || {};
  const baseData = {
    prizeId: prize.id,
    symbol: prize.symbol,
    prizeRo: prize.ro,
    prizeEn: prize.en,
    createdAt,
    clientIp: ip,
    device,
    ref: extraData.ref || null,
    deviceId: extraData.deviceId || null,
    used: false,
    usedAt: null,
    usedBy: null,
    whatsappClickedAt: null
  };

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const bytes = crypto.randomBytes(8);
    let suffix = "";
    for (let i = 0; i < 8; i += 1) {
      suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    const code = "CLEMI-" + prize.codeTag + "-" + suffix;
    const ref = db.collection(CODES_COLLECTION).doc(code);

    try {
      await ref.create(Object.assign({ code }, baseData));
      return code;
    } catch (err) {
      if (err && err.code === 6) {
        continue;
      }
      throw err;
    }
  }

  const fallback = "CLEMI-" + prize.codeTag + "-" + Date.now().toString(36).toUpperCase();
  await db.collection(CODES_COLLECTION).doc(fallback).create(Object.assign({ code: fallback }, baseData));
  return fallback;
}

// ---------------------------------------------------------------------------
// Autentificare admin (cookie semnat, fara stare pe server).
// ---------------------------------------------------------------------------

function signSession(payload) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
}

function createSessionToken() {
  const payload = Buffer.from(
    JSON.stringify({ u: ADMIN_USER, exp: Date.now() + SESSION_TTL_MS })
  ).toString("base64url");
  return payload + "." + signSession(payload);
}

function verifySessionToken(token) {
  if (!token) return false;
  const parts = String(token).split(".");
  if (parts.length !== 2) return false;

  const expected = Buffer.from(signSession(parts[0]));
  const received = Buffer.from(parts[1]);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return payload.u === ADMIN_USER && typeof payload.exp === "number" && payload.exp > Date.now();
  } catch (err) {
    return false;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  header.split(";").forEach(function (part) {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(value);
      } catch (err) {
        cookies[key] = value;
      }
    }
  });
  return cookies;
}

function getSessionToken(req) {
  return parseCookies(req)[SESSION_COOKIE] || null;
}

function requireAuth(req, res, next) {
  if (verifySessionToken(getSessionToken(req))) {
    return next();
  }
  return res.status(401).json({ error: "Neautentificat" });
}

const loginAttempts = new Map();

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const attempts = (loginAttempts.get(ip) || []).filter(function (t) {
    return now - t < 15 * 60 * 1000;
  });
  if (attempts.length >= 5) {
    loginAttempts.set(ip, attempts);
    return false;
  }
  attempts.push(now);
  loginAttempts.set(ip, attempts);
  return true;
}

function sessionCookie(req, token, maxAgeSeconds) {
  const secure = req.secure || req.headers["x-forwarded-proto"] === "https";
  return (
    SESSION_COOKIE +
    "=" +
    encodeURIComponent(token) +
    "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
    maxAgeSeconds +
    (secure ? "; Secure" : "")
  );
}

app.get("/api/auth/status", function (req, res) {
  res.json({ authenticated: verifySessionToken(getSessionToken(req)) });
});

app.post("/api/login", function (req, res) {
  const ip = getClientIp(req);
  if (!checkLoginRateLimit(ip)) {
    return res.status(429).json({
      error: "Prea multe încercări de login. Încearcă din nou în câteva minute."
    });
  }

  const body = req.body || {};
  if (body.username === ADMIN_USER && body.password === ADMIN_PASSWORD) {
    const token = createSessionToken();
    res.setHeader("Set-Cookie", sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)));
    return res.json({ ok: true });
  }

  return res.status(401).json({ error: "Utilizator sau parolă incorectă." });
});

app.post("/api/logout", function (req, res) {
  res.setHeader("Set-Cookie", sessionCookie(req, "", 0));
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Meniu (produse) - Firestore, cu fallback pe produsele initiale.
// ---------------------------------------------------------------------------

app.get("/api/products", async function (_req, res) {
  try {
    const snap = await MENU_DOC.get();
    if (snap.exists && snap.data() && snap.data().menu) {
      return res.json(snap.data().menu);
    }
  } catch (err) {
    console.error("Nu am putut citi meniul din Firestore:", err);
  }
  return res.json(SEED_MENU);
});

app.put("/api/products", requireAuth, async function (req, res) {
  const data = req.body;
  if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
    return res.status(400).json({ error: "Structură invalidă pentru meniu." });
  }

  try {
    await MENU_DOC.set(
      { menu: data, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("Nu am putut salva meniul:", err);
    res.status(500).json({ error: "Nu am putut salva meniul." });
  }
});

// ---------------------------------------------------------------------------
// Configuratia paginii /surpriza/ (mod: joc | gratuit | reducere).
// ---------------------------------------------------------------------------

app.get("/api/surprise/config", async function (req, res) {
  try {
    const snap = await SURPRISE_DOC.get();
    const cfg = normalizeSurpriseConfig(snap.exists ? snap.data() : null);
    const authenticated = verifySessionToken(getSessionToken(req));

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
  } catch (err) {
    console.error("Nu am putut citi configurația surprizei:", err);
    res.status(500).json({ error: "Nu am putut citi configurația surprizei." });
  }
});

app.put("/api/surprise/config", requireAuth, async function (req, res) {
  const body = req.body || {};
  const config = {
    mode: SURPRISE_MODES.indexOf(body.mode) !== -1 ? body.mode : "joc",
    offerRo: cleanOfferText(body.offerRo),
    offerEn: cleanOfferText(body.offerEn),
    detailsRo: cleanOfferText(body.detailsRo),
    detailsEn: cleanOfferText(body.detailsEn),
    secretWord: String(body.secretWord || "").trim().slice(0, 60),
    updatedAt: new Date().toISOString()
  };

  try {
    await SURPRISE_DOC.set(config, { merge: true });
    res.json({ ok: true, updatedAt: config.updatedAt });
  } catch (err) {
    console.error("Nu am putut salva configurația surprizei:", err);
    res.status(500).json({ error: "Nu am putut salva configurația surprizei." });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (_req, file, cb) {
    if (/\.(jpg|jpeg|png|webp|svg)$/i.test(file.originalname || "")) {
      cb(null, true);
    } else {
      cb(new Error("Format imagine neacceptat. Folosește JPG, PNG, WEBP sau SVG."));
    }
  }
});

app.post("/api/upload", requireAuth, upload.single("image"), async function (req, res) {
  if (!req.file) {
    return res.status(400).json({ error: "Nicio imagine selectată." });
  }

  try {
    const ext = path.extname(req.file.originalname || ".jpg").toLowerCase();
    const base = path
      .basename(req.file.originalname || "produs", ext)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 40) || "produs";
    const filename = "menu/" + base + "-" + Date.now() + ext;
    const bucket = admin.storage().bucket();
    const token = crypto.randomUUID();
    const file = bucket.file(filename);

    await file.save(req.file.buffer, {
      resumable: false,
      metadata: {
        contentType: req.file.mimetype || "image/jpeg",
        metadata: { firebaseStorageDownloadTokens: token }
      }
    });

    const url =
      "https://firebasestorage.googleapis.com/v0/b/" +
      bucket.name +
      "/o/" +
      encodeURIComponent(filename) +
      "?alt=media&token=" +
      token;

    res.json({ ok: true, path: url });
  } catch (err) {
    console.error("Nu am putut încărca imaginea:", err);
    res.status(500).json({ error: "Nu am putut încărca imaginea." });
  }
});

// ---------------------------------------------------------------------------
// Joc: rotire, coduri, tracking WhatsApp.
// ---------------------------------------------------------------------------

app.post("/api/spin", async function (req, res) {
  const ip = getClientIp(req);
  const body = req.body || {};
  const ref = sanitizeRef(body.ref);
  const deviceId = sanitizeDeviceId(body.deviceId);

  try {
    const limit = await enforceSpinLimit(ip);
    if (!limit.allowed) {
      const minutes = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 60000));
      return res.status(429).json({
        error:
          "Ai atins limita de " +
          SPIN_LIMIT_PER_24H +
          " rotiri în 24h. Revino peste aproximativ " +
          minutes +
          " minute."
      });
    }

    const prize = pickWeightedPrize();
    const createdAt = new Date().toISOString();
    const device = describeDevice(req.headers["user-agent"]);
    const code = await createPrizeCode(prize, ip, device, createdAt, { ref, deviceId });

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
  } catch (err) {
    console.error("Eroare la rotire:", err);
    res.status(500).json({ error: "Nu am putut salva codul câștigat." });
  }
});

// Revendicare cod pentru ofertele /surpriza/ (mod gratuit | reducere).
app.post("/api/surprise/claim", async function (req, res) {
  const body = req.body || {};
  const ip = getClientIp(req);
  const ref = sanitizeRef(body.ref);
  const deviceId = sanitizeDeviceId(body.deviceId);
  const givenSecret = String(body.secretWord || "").trim();

  let cfg;
  try {
    const snap = await SURPRISE_DOC.get();
    cfg = normalizeSurpriseConfig(snap.exists ? snap.data() : null);
  } catch (err) {
    console.error("Nu am putut citi configurația surprizei:", err);
    return res.status(500).json({ error: "Nu am putut citi configurația surprizei." });
  }

  if (cfg.mode !== "gratuit") {
    const claimErrors = {
      joc: "Modul activ este jocul. Folosește rotirea.",
      reducere:
        "Modul activ este reducerea. Nu se generează cod: profită direct de ofertă."
    };
    return res.status(400).json({ error: claimErrors[cfg.mode] || claimErrors.joc });
  }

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

  try {
    const existing = await findExistingOfferCode(deviceId, ip);
    if (existing) {
      return res.json({
        ok: true,
        alreadyClaimed: true,
        code: existing.code,
        prizeId: existing.prizeId,
        symbol: existing.symbol,
        prizeRo: existing.prizeRo,
        prizeEn: existing.prizeEn,
        createdAt: existing.createdAt,
        device: existing.device || null,
        ref: existing.ref || null
      });
    }

    const prize = offerPrize(cfg);
    const createdAt = new Date().toISOString();
    const device = describeDevice(req.headers["user-agent"]);
    const code = await createPrizeCode(prize, ip, device, createdAt, { ref, deviceId });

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
  } catch (err) {
    console.error("Eroare la revendicarea ofertei:", err);
    res.status(500).json({ error: "Nu am putut salva codul ofertei." });
  }
});

app.post("/api/codes/:code/claim-click", async function (req, res) {
  const code = String(req.params.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "Cod lipsă." });
  }

  const ref = db.collection(CODES_COLLECTION).doc(code);

  try {
    const result = await db.runTransaction(async function (tx) {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { notFound: true };
      }

      const data = snap.data() || {};
      if (data.whatsappClickedAt) {
        return { clickedAt: data.whatsappClickedAt };
      }

      const clickedAt = new Date().toISOString();
      tx.update(ref, { whatsappClickedAt: clickedAt });
      return { clickedAt };
    });

    if (result.notFound) {
      return res.status(404).json({ error: "Codul nu există." });
    }

    res.json({ ok: true, code, whatsappClickedAt: result.clickedAt });
  } catch (err) {
    console.error("Eroare la claim-click:", err);
    res.status(500).json({ error: "Nu am putut salva ora apăsării." });
  }
});

app.get("/api/codes", requireAuth, async function (req, res) {
  const q = String(req.query.q || "").trim().toLowerCase();
  const status = String(req.query.status || "all");
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isNaN(parsedLimit) ? 500 : parsedLimit, 1), 2000);

  try {
    const snap = await db
      .collection(CODES_COLLECTION)
      .orderBy("createdAt", "desc")
      .limit(2000)
      .get();

    let rows = snap.docs.map(function (doc) {
      return Object.assign({ id: doc.id }, doc.data());
    });

    if (status === "used") {
      rows = rows.filter(function (row) {
        return Boolean(row.used);
      });
    } else if (status === "unused") {
      rows = rows.filter(function (row) {
        return !row.used;
      });
    }

    if (q) {
      rows = rows.filter(function (row) {
        return [row.code, row.prizeRo, row.prizeEn, row.usedBy, row.device, row.ref].some(function (value) {
          return String(value || "").toLowerCase().indexOf(q) !== -1;
        });
      });
    }

    const totalAgg = await db.collection(CODES_COLLECTION).count().get();
    const usedAgg = await db
      .collection(CODES_COLLECTION)
      .where("used", "==", true)
      .count()
      .get();
    const total = totalAgg.data().count;
    const used = usedAgg.data().count;

    res.json({
      codes: rows.slice(0, limit).map(function (row) {
        return {
          id: row.id,
          code: row.code,
          prizeId: row.prizeId,
          symbol: row.symbol,
          prizeRo: row.prizeRo,
          prizeEn: row.prizeEn,
          createdAt: row.createdAt,
          device: row.device || null,
          ref: row.ref || null,
          whatsappClickedAt: row.whatsappClickedAt || null,
          used: Boolean(row.used),
          usedAt: row.usedAt || null,
          usedBy: row.usedBy || null
        };
      }),
      stats: {
        total,
        used,
        unused: total - used
      }
    });
  } catch (err) {
    console.error("Eroare la listarea codurilor:", err);
    res.status(500).json({ error: "Nu am putut citi codurile." });
  }
});

app.post("/api/codes/:code/use", requireAuth, async function (req, res) {
  const code = String(req.params.code || "").trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: "Cod lipsă." });
  }

  const usedBy =
    String((req.body && req.body.usedBy) || "").trim().slice(0, 120) || null;
  const ref = db.collection(CODES_COLLECTION).doc(code);

  try {
    const result = await db.runTransaction(async function (tx) {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        return { notFound: true };
      }

      const data = snap.data() || {};
      if (data.used) {
        return { alreadyUsed: true, usedAt: data.usedAt || null };
      }

      const usedAt = new Date().toISOString();
      tx.update(ref, { used: true, usedAt, usedBy });
      return { usedAt, usedBy };
    });

    if (result.notFound) {
      return res.status(404).json({ error: "Codul nu există." });
    }
    if (result.alreadyUsed) {
      return res
        .status(409)
        .json({ error: "Codul a fost deja marcat ca folosit.", usedAt: result.usedAt });
    }

    res.json({ ok: true, code, used: true, usedAt: result.usedAt, usedBy: result.usedBy });
  } catch (err) {
    console.error("Eroare la marcarea codului:", err);
    res.status(500).json({ error: "Nu am putut marca codul ca folosit." });
  }
});

// ========================================================================
// API: Fidelitate (Firestore)
// ========================================================================

app.get("/api/loyalty/config", async (_req, res) => {
  res.json(LOYALTY_CONFIG);
});

app.get("/api/loyalty/card", async (req, res) => {
  const deviceId = sanitizeDeviceId(req.query.deviceId || "");
  if (!deviceId) {
    return res.status(400).json({ error: "deviceId obligatoriu." });
  }

  try {
    const snap = await db
      .collection(LOYALTY_CARDS_COLLECTION)
      .where("deviceId", "==", deviceId)
      .where("isActive", "==", true)
      .get();

    if (!snap.empty) {
      const doc = snap.docs[0];
      const row = doc.data();
      return res.json({
        cardId: row.cardId,
        phone: row.phone || "",
        customerName: row.customerName || "",
        deviceId: row.deviceId,
        stamps: row.stamps || 0,
        stampsTotal: row.stampsTotal || 0,
        rewardsEarned: row.rewardsEarned || 0,
        rewardsRedeemed: row.rewardsRedeemed || 0,
        createdAt: row.createdAt || null,
        lastStampAt: row.lastStampAt || null,
        isActive: Boolean(row.isActive)
      });
    }

    const now = new Date().toISOString();
    const cardId = generateCardId();
    const cardData = {
      cardId,
      phone: "",
      customerName: "",
      deviceId,
      stamps: 0,
      stampsTotal: 0,
      rewardsEarned: 0,
      rewardsRedeemed: 0,
      createdAt: now,
      lastStampAt: null,
      isActive: true
    };
    await db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId).set(cardData);
    return res.json(cardData);
  } catch (err) {
    console.error("Eroare la carte fidelitate:", err);
    return res.status(500).json({ error: "Nu am putut obtine cardul de fidelitate." });
  }
});

app.post("/api/loyalty/card/link", async (req, res) => {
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

  try {
    const phoneSnap = await db
      .collection(LOYALTY_CARDS_COLLECTION)
      .where("phone", "==", phone)
      .where("isActive", "==", true)
      .get();
    for (const doc of phoneSnap.docs) {
      const row = doc.data();
      if (row.deviceId !== deviceId) {
        return res.status(409).json({ error: "Acest numar de telefon este deja asociat unui alt card." });
      }
    }

    const cardSnap = await db
      .collection(LOYALTY_CARDS_COLLECTION)
      .where("deviceId", "==", deviceId)
      .where("isActive", "==", true)
      .get();

    const now = new Date().toISOString();
    let cardId;
    let row;

    if (!cardSnap.empty) {
      const doc = cardSnap.docs[0];
      cardId = doc.id;
      const nextName = customerName || String(doc.data().customerName || "");
      await doc.ref.update({ phone, customerName: nextName });
      row = { ...doc.data(), phone, customerName: nextName };
    } else {
      cardId = generateCardId();
      row = {
        cardId,
        phone,
        customerName,
        deviceId,
        stamps: 0,
        stampsTotal: 0,
        rewardsEarned: 0,
        rewardsRedeemed: 0,
        createdAt: now,
        lastStampAt: null,
        isActive: true
      };
      await db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId).set(row);
    }

    return res.json({
      ok: true,
      cardId: row.cardId,
      phone: row.phone || "",
      customerName: row.customerName || "",
      deviceId: row.deviceId,
      stamps: row.stamps || 0
    });
  } catch (err) {
    console.error("Eroare la link telefon:", err);
    return res.status(500).json({ error: "Nu am putut liga telefonul." });
  }
});

app.post("/api/loyalty/card/transfer", requireAuth, async (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const newDeviceId = sanitizeDeviceId(body.deviceId || "");
  const rawPhone = sanitizePhone(body.phone || "");

  if (!cardId || !newDeviceId) {
    return res.status(400).json({ error: "cardId si deviceId sunt obligatorii." });
  }

  try {
    const docRef = db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId);
    const doc = await docRef.get();
    if (!doc.exists || !doc.data().isActive) {
      return res.status(404).json({ error: "Cardul nu a fost gasit." });
    }

    const row = doc.data();
    const deviceSnap = await db
      .collection(LOYALTY_CARDS_COLLECTION)
      .where("deviceId", "==", newDeviceId)
      .where("isActive", "==", true)
      .get();
    if (deviceSnap.docs.some(function (d) { return d.id !== cardId; })) {
      return res.status(409).json({ error: "Acest dispozitiv este deja asociat altui card." });
    }

    const nextPhone = rawPhone || row.phone || "";
    if (nextPhone) {
      const phoneSnap = await db
        .collection(LOYALTY_CARDS_COLLECTION)
        .where("phone", "==", nextPhone)
        .where("isActive", "==", true)
        .get();
      if (phoneSnap.docs.some(function (d) { return d.id !== cardId; })) {
        return res.status(409).json({ error: "Acest numar de telefon este deja asociat altui card." });
      }
    }

    await docRef.update({ deviceId: newDeviceId, phone: nextPhone });

    return res.json({
      ok: true,
      cardId,
      phone: nextPhone,
      customerName: row.customerName || "",
      deviceId: newDeviceId,
      stamps: row.stamps || 0,
      stampsTotal: row.stampsTotal || 0,
      rewardsEarned: row.rewardsEarned || 0,
      rewardsRedeemed: row.rewardsRedeemed || 0
    });
  } catch (err) {
    console.error("Eroare la transferul cardului:", err);
    return res.status(500).json({ error: "Nu am putut transfera cardul." });
  }
});

app.post("/api/loyalty/stamp", requireAuth, async (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const phone = sanitizePhone(body.phone || "");
  const staffNote = String(body.staffNote || "").trim().slice(0, 200);

  if (!cardId && !phone) {
    return res.status(400).json({ error: "cardId sau telefon obligatoriu." });
  }

  try {
    let docRef;
    let row;

    if (cardId) {
      const doc = await db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId).get();
      if (doc.exists && doc.data().isActive) {
        docRef = doc.ref;
        row = doc.data();
      }
    }
    if (!row && phone) {
      const snap = await db
        .collection(LOYALTY_CARDS_COLLECTION)
        .where("phone", "==", phone)
        .where("isActive", "==", true)
        .limit(1)
        .get();
      if (!snap.empty) {
        const d = snap.docs[0];
        docRef = d.ref;
        row = d.data();
      }
    }

    if (!row) {
      return res.status(404).json({ error: "Cardul nu a fost gasit." });
    }

    const now = new Date().toISOString();
    const newStamps = Number(row.stamps || 0) + 1;
    const newTotal = Number(row.stampsTotal || 0) + 1;

    const stampSnap = await db
      .collection(LOYALTY_STAMPS_COLLECTION)
      .where("cardId", "==", row.cardId)
      .get();
    const stampNo = stampSnap.size + 1;

    await db.runTransaction(async (tx) => {
      tx.update(docRef, {
        stamps: newStamps,
        stampsTotal: newTotal,
        lastStampAt: now
      });
      tx.set(db.collection(LOYALTY_STAMPS_COLLECTION).doc(), {
        cardId: row.cardId,
        stampNo,
        createdAt: now,
        staffNote
      });
    });

    row = (await docRef.get()).data();

    return res.json({
      ok: true,
      cardId: row.cardId,
      phone: row.phone || "",
      stamps: row.stamps || 0,
      stampsTotal: row.stampsTotal || 0,
      lastStampAt: row.lastStampAt,
      stampNo
    });
  } catch (err) {
    console.error("Eroare la adaugarea stampului:", err);
    return res.status(500).json({ error: "Nu am putut adauga stampatura." });
  }
});

app.get("/api/loyalty/cards", requireAuth, async (req, res) => {
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "all");
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(Number.isNaN(parsedLimit) ? 100 : parsedLimit, 1), 1000);

  try {
    let query = db.collection(LOYALTY_CARDS_COLLECTION);

    if (status === "active") {
      query = query.where("isActive", "==", true);
    } else if (status === "inactive") {
      query = query.where("isActive", "==", false);
    }

    const snap = await query.get();
    let rows = snap.docs.map(function (doc) {
      return Object.assign({ id: doc.id }, doc.data());
    });

    if (q) {
      const ql = q.toLowerCase();
      rows = rows.filter(function (row) {
        return (
          String(row.phone || "").toLowerCase().indexOf(ql) !== -1 ||
          String(row.cardId || "").toLowerCase().indexOf(ql) !== -1 ||
          String(row.customerName || "").toLowerCase().indexOf(ql) !== -1
        );
      });
    }

    rows.sort(function (a, b) {
      return new Date(b.lastStampAt || b.createdAt || 0) - new Date(a.lastStampAt || a.createdAt || 0);
    });

    return res.json({
      cards: rows.slice(0, limit).map(function (row) {
        return {
          cardId: row.cardId,
          phone: row.phone || "",
          customerName: row.customerName || "",
          deviceId: row.deviceId || "",
          stamps: row.stamps || 0,
          stampsTotal: row.stampsTotal || 0,
          rewardsEarned: row.rewardsEarned || 0,
          rewardsRedeemed: row.rewardsRedeemed || 0,
          createdAt: row.createdAt || null,
          lastStampAt: row.lastStampAt || null,
          isActive: Boolean(row.isActive)
        };
      })
    });
  } catch (err) {
    console.error("Eroare la listarea cardurilor:", err);
    return res.status(500).json({ error: "Nu am putut citi cardurile." });
  }
});

app.post("/api/loyalty/redeem", async (req, res) => {
  const body = req.body || {};
  const cardId = String(body.cardId || "").trim().toUpperCase();
  const deviceId = sanitizeDeviceId(body.deviceId || "");

  if (!cardId || !deviceId) {
    return res.status(400).json({ error: "cardId si deviceId sunt obligatorii." });
  }

  try {
    const doc = await db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId).get();
    if (!doc.exists) {
      return res.status(404).json({ error: "Cardul nu a fost gasit." });
    }

    const row = doc.data();
    if (!row.isActive) {
      return res.status(400).json({ error: "Cardul este inactiv." });
    }

    if (String(row.deviceId) !== deviceId) {
      return res.status(403).json({ error: "Dispozitivul nu coincide cu cardul. Verificati telefonul si cereti transfer dispozitiv in panoul admin." });
    }

    if (Number(row.stamps || 0) < LOYALTY_CONFIG.stampsForReward) {
      return res.status(400).json({
        error: "Stamp-uri insuficiente.",
        stamps: row.stamps,
        needed: LOYALTY_CONFIG.stampsForReward
      });
    }

    const prize = {
      id: "loyalty_reward",
      symbol: "🌯",
      codeTag: LOYALTY_CONFIG.rewardCodeTag,
      ro: LOYALTY_CONFIG.rewardNameRo,
      en: LOYALTY_CONFIG.rewardNameEn
    };
    const now = new Date().toISOString();
    const ip = getClientIp(req);
    const device = describeDevice(req.headers["user-agent"]);

    const code = await createPrizeCode(prize, ip, device, now, { ref: null, deviceId });

    const newStamps = Number(row.stamps || 0) - LOYALTY_CONFIG.stampsForReward;
    await db.collection(LOYALTY_CARDS_COLLECTION).doc(cardId).update({
      stamps: newStamps,
      rewardsEarned: Number(row.rewardsEarned || 0) + 1,
      rewardsRedeemed: Number(row.rewardsRedeemed || 0) + 1
    });

    return res.json({
      ok: true,
      code,
      prizeId: prize.id,
      symbol: prize.symbol,
      prizeRo: prize.ro,
      prizeEn: prize.en,
      createdAt: now,
      stampsRemaining: newStamps
    });
  } catch (err) {
    console.error("Eroare la redeem fidelitate:", err);
    return res.status(500).json({ error: "Nu am putut procesa recompensa." });
  }
});

app.use(function (err, req, res, next) {
  if (!err) {
    return next();
  }
  console.error("Eroare cerere:", err);
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 400;
  res.status(status).json({ error: err.message || "Cerere invalidă." });
});

exports.api = onRequest(
  {
    region: "europe-west1",
    memory: "256MiB",
    timeoutSeconds: 60,
    maxInstances: 10,
    invoker: "public"
  },
  app
);

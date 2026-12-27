import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import pino from "pino";
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion
} from "@whiskeysockets/baileys";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

const PORT = Number(process.env.PORT || 3000);
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const DATA_DIR = path.resolve(process.env.DATA_DIR || "./data/sessions");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "";
const MAX_SESSIONS = Math.max(1, Number(process.env.MAX_SESSIONS || 100));
const START_COOLDOWN_MS = Math.max(10000, Number(process.env.START_COOLDOWN_MS || 30000));
const sessions = new Map();
const lastStart = new Map();
const logger = pino({ level: process.env.LOG_LEVEL || "warn" });

app.use((req, res, next) => {
  const origin = req.headers.origin || "";
  if (origin && ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const safeId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

async function getUser(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: header },
      signal: controller.signal
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user?.id && safeId(user.id) ? user : null;
  } finally {
    clearTimeout(timeout);
  }
}

async function auth(req, res, next) {
  try {
    const user = await getUser(req);
    if (!user) return res.status(401).json({ error: "Session invalide ou expirée." });
    req.user = user;
    next();
  } catch {
    return res.status(503).json({ error: "Vérification du compte indisponible." });
  }
}

function getState(userId) {
  let state = sessions.get(userId);
  if (!state) {
    state = { sock: null, qr: null, status: "disconnected", lastError: null, starting: false };
    sessions.set(userId, state);
  }
  return state;
}

function activeCount() {
  return [...sessions.values()].filter(s =>
    ["connecting", "qr", "connected", "reconnecting"].includes(s.status)
  ).length;
}

async function startSession(userId) {
  const state = getState(userId);
  if (state.starting || ["connected", "qr", "connecting", "reconnecting"].includes(state.status)) return state;
  if (activeCount() >= MAX_SESSIONS) throw new Error("La capacité maximale de connexions est atteinte. Réessaie plus tard.");

  state.starting = true;
  state.status = "connecting";
  state.qr = null;
  state.lastError = null;

  try {
    const folder = path.join(DATA_DIR, userId);
    await fs.mkdir(folder, { recursive: true, mode: 0o700 });
    const { state: authState, saveCreds } = await useMultiFileAuthState(folder);
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({
      version,
      auth: authState,
      logger: logger.child({ userId }),
      printQRInTerminal: false,
      browser: ["EMPEREUR CRIMSON", "Chrome", "2.1.0"],
      syncFullHistory: false,
      markOnlineOnConnect: false
    });

    state.sock = sock;
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", update => {
      if (update.qr) {
        state.qr = update.qr;
        state.status = "qr";
      }
      if (update.connection === "open") {
        state.qr = null;
        state.status = "connected";
        state.lastError = null;
        state.starting = false;
      }
      if (update.connection === "close") {
        state.sock = null;
        state.starting = false;
        state.qr = null;
        const code = update.lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          state.status = "logged_out";
          state.lastError = "Session déconnectée. Relance une nouvelle connexion.";
          return;
        }
        state.status = "reconnecting";
        setTimeout(() => {
          if (sessions.get(userId) === state && state.status === "reconnecting") {
            startSession(userId).catch(error => {
              state.status = "error";
              state.lastError = "Reconnexion impossible. Réessaie depuis le tableau de bord.";
              logger.error({ userId, error: error.message }, "Reconnect failed");
            });
          }
        }, 3000);
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const message of messages) {
        if (!message.message || message.key.fromMe ||
            message.key.remoteJid === "status@broadcast" ||
            message.key.remoteJid?.endsWith("@g.us")) continue;

        const jid = message.key.remoteJid;
        const body = message.message.conversation ||
          message.message.extendedTextMessage?.text || "";
        const command = body.trim().toLowerCase();
        let answer = null;

        if (["!menu", "!help", "!aide"].includes(command)) {
          answer = "👑 EMPEREUR CRIMSON\n\n!menu — afficher les commandes\n!ping — vérifier le bot\n!info — informations";
        } else if (command === "!ping") {
          answer = "🏓 Pong ! EMPEREUR CRIMSON est connecté.";
        } else if (command === "!info") {
          answer = "EMPEREUR CRIMSON · Bot WhatsApp propulsé par Baileys.";
        }

        if (answer) {
          try { await sock.sendMessage(jid, { text: answer }); }
          catch (error) { logger.warn({ userId, error: error.message }, "Reply failed"); }
        }
      }
    });

    return state;
  } catch (error) {
    state.starting = false;
    state.status = "error";
    state.lastError = "Impossible de préparer la connexion WhatsApp.";
    throw error;
  }
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "empereur-crimson-baileys",
    activeSessions: activeCount(),
    capacity: MAX_SESSIONS
  });
});

app.post("/api/whatsapp/start", auth, async (req, res) => {
  const userId = req.user.id;
  const previous = lastStart.get(userId) || 0;
  if (Date.now() - previous < START_COOLDOWN_MS) {
    return res.status(429).json({ error: "Patiente quelques secondes avant de relancer." });
  }
  lastStart.set(userId, Date.now());
  try {
    const state = await startSession(userId);
    return res.json({ status: state.status, qr: state.qr });
  } catch (error) {
    logger.warn({ userId, error: error.message }, "Session start failed");
    return res.status(503).json({ error: error.message.includes("capacité") ? error.message : "Impossible de démarrer la session WhatsApp." });
  }
});

app.get("/api/whatsapp/status", auth, (req, res) => {
  const state = getState(req.user.id);
  res.json({ status: state.status, qr: state.qr, lastError: state.lastError });
});

app.post("/api/whatsapp/logout", auth, async (req, res) => {
  const userId = req.user.id;
  const state = sessions.get(userId);
  if (state?.sock) {
    try { await state.sock.logout(); } catch {}
  }
  sessions.delete(userId);
  lastStart.delete(userId);
  try { await fs.rm(path.join(DATA_DIR, userId), { recursive: true, force: true }); } catch {}
  return res.json({ ok: true, status: "disconnected" });
});

app.listen(PORT, "0.0.0.0", async () => {
  await fs.mkdir(DATA_DIR, { recursive: true });
  logger.info({ port: PORT }, "Baileys service ready");

  // Restore saved sessions after a host restart; no QR is needed for valid credentials.
  try {
    const entries = await fs.readdir(DATA_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !safeId(entry.name)) continue;
      startSession(entry.name).catch(error =>
        logger.warn({ userId: entry.name, error: error.message }, "Session restore failed")
      );
    }
  } catch (error) {
    logger.error({ error: error.message }, "Could not scan saved sessions");
  }
});

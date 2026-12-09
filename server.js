// Kleine relay-server voor de Lee-zaklamptest.
// - serveert de statische pagina's uit /public
// - gsm's (role "phone") sturen posities, de server stuurt ze door naar de projectie(s) (role "display")
// - de projectie kan berichten terugsturen naar één gsm (veld "to")
// - een tracker (role "tracker", camera achteraan) stuurt posities {t:"pos", id, x, z} door naar de projectie(s)
//   en (YOLO-tracker) {t:"people", list:[{tid, x, z, id|null}]} met alle personen in beeld
// - de projectie stuurt fysieke effecten {t:"fx", name, on} (tl, bel, nachtlamp, spot, lamp) door naar een fx-brug (role "fx"),
//   bv. tools/fx-bridge.js die een slimme stekker of Arduino aanstuurt
// - het admin panel (role "admin", /admin) ziet de status van de projectie en stuurt commando's {t:"admin", cmd, ...}
//   door naar de projectie(s); kick en recalib regelt de server zelf. Toegang: pincode ADMIN_PIN (env); zonder pincode
//   enkel vanaf deze laptop (localhost)
// Starten: npm install && npm start   (poort via PORT, max spelers via MAX_PLAYERS)

const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS || 6);
const PUBLIC = path.join(__dirname, "public");
const ADMIN_PIN = String(process.env.ADMIN_PIN || "");
const STARTED = Date.now();

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};
// ingesproken fragmenten van Lee: public/audio/<naam>.mp3 (of .m4a/.wav/.ogg). Wat er niet is, wordt overgeslagen.
const AUDIO_DIR = path.join(PUBLIC, "audio");
const AUDIO_EXT = [".mp3", ".m4a", ".aac", ".wav", ".ogg"];
function voiceList() {
  const out = {};
  try {
    for (const f of fs.readdirSync(AUDIO_DIR)) {
      const ext = path.extname(f).toLowerCase(), name = path.basename(f, path.extname(f));
      if (AUDIO_EXT.includes(ext) && !out[name]) out[name] = "/audio/" + encodeURIComponent(f);
    }
  } catch {}
  return out;
}

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/") url = "/index.html";
  if (url === "/display") url = "/display.html";
  if (url === "/tracker") url = "/tracker.html";
  if (url === "/admin") url = "/admin.html";
  if (url === "/qr.svg") {
    // QR-code van de gsm-url, server-side gemaakt (geen CDN nodig op de expo)
    const text = new URL(req.url, "http://x").searchParams.get("text") || "";
    return QRCode.toString(text.slice(0, 500), { type: "svg", margin: 1 })
      .then((svg) => {
        res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" });
        res.end(svg);
      })
      .catch(() => { res.writeHead(500); res.end(); });
  }
  if (url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, players: activeCount(), displays: displays.size, fx: fxClients.size }));
  }
  if (url === "/voices.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify(voiceList()));
  }
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403);
    return res.end();
  }
  // geluid: met Range-ondersteuning (Safari op iPhone speelt audio enkel af als de server stukjes kan sturen)
  if (AUDIO_EXT.includes(path.extname(file).toLowerCase())) {
    return fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end(); }
      const type = TYPES[path.extname(file).toLowerCase()], m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
      if (!m) {
        res.writeHead(200, { "Content-Type": type, "Content-Length": st.size, "Accept-Ranges": "bytes", "Cache-Control": "max-age=3600" });
        return fs.createReadStream(file).pipe(res);
      }
      let start = m[1] === "" ? Math.max(0, st.size - Number(m[2])) : Number(m[1]);
      let end = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Accept-Ranges": "bytes", "Cache-Control": "max-age=3600" });
      fs.createReadStream(file, { start, end }).pipe(res);
    });
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end("Niet gevonden");
    }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });

const COLORS = ["#ffb347", "#7fd3ff", "#ff7f9f", "#b8ff7f", "#d7a6ff", "#fff27f", "#7fffd4", "#ff9f5a"];
// Trackingkleuren: felle, ver uit elkaar liggende tinten die de camera goed kan onderscheiden
const HUES = [0, 120, 225, 55, 180, 300, 28, 265];
const displays = new Set();
const trackers = new Set();
const fxClients = new Set();
const admins = new Set();
const players = new Map(); // id -> { ws, color, hue }
let nextId = 1;

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}
// droppable = positie: mag overgeslagen worden als de projectie achterloopt (enkel de nieuwste telt)
function toDisplays(msg, droppable) {
  const s = JSON.stringify(msg);
  for (const d of displays) {
    if (d.readyState !== 1) continue;
    if (droppable && d.bufferedAmount > 16 * 1024) continue;
    d.send(s);
  }
}
function toTrackers(msg) {
  const s = JSON.stringify(msg);
  for (const t of trackers) if (t.readyState === 1) t.send(s);
}
function toFx(msg) {
  const s = JSON.stringify(msg);
  for (const f of fxClients) if (f.readyState === 1) f.send(s);
}
function toAdmins(msg) {
  const s = JSON.stringify(msg);
  for (const a of admins) if (a.readyState === 1 && a.bufferedAmount < 64 * 1024) a.send(s);
}
// de projectie stuurt enkel status als er een admin panel openstaat
function tellDisplaysAdmins() { toDisplays({ t: "admins", n: admins.size }); }
function serverInfo() {
  return { players: activeCount(), max: MAX_PLAYERS, displays: displays.size, fx: fxClients.size, trackers: trackers.size,
    admins: admins.size, uptime: Math.round((Date.now() - STARTED) / 1000) };
}

// ---------- toegang tot het admin panel ----------
// Met ADMIN_PIN: wie de juiste pincode geeft. Zonder: enkel vanaf deze laptop (localhost), zodat een publieke
// url (Render) nooit open staat. Te veel foute pogingen vanaf één adres = even geblokkeerd.
const pinFails = new Map(); // ip -> { n, until }
function isLocal(ip) { return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1"; }
function samePin(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function adminCheck(ip, pin) {
  const f = pinFails.get(ip);
  if (f && f.until > Date.now()) return "geblokkeerd";
  if (!ADMIN_PIN) return isLocal(ip) ? "" : "geen-pin";
  if (!pin) return "pin-nodig"; // de pagina vraagt nog om een pincode (telt niet als foute poging)
  if (samePin(pin || "", ADMIN_PIN)) { pinFails.delete(ip); return ""; }
  const n = (f && f.until <= Date.now() && f.n >= 5 ? 0 : f ? f.n : 0) + 1;
  pinFails.set(ip, { n, until: n >= 5 ? Date.now() + 5 * 60 * 1000 : 0 });
  return "fout";
}

function activeCount() {
  let n = 0;
  for (const p of players.values()) if (p.ws) n++;
  return n;
}
function pickColor() {
  const used = new Set([...players.values()].filter((p) => p.ws).map((p) => p.color));
  return COLORS.find((c) => !used.has(c)) || COLORS[Math.floor(Math.random() * COLORS.length)];
}
function pickHue() {
  const used = new Set([...players.values()].filter((p) => p.ws).map((p) => p.hue));
  const h = HUES.find((x) => !used.has(x));
  return h == null ? HUES[Math.floor(Math.random() * HUES.length)] : h;
}
function activePlayers() {
  return [...players.entries()].filter(([, p]) => p.ws).map(([id, p]) => ({ id, color: p.color, hue: p.hue }));
}

wss.on("connection", (ws, req) => {
  ws.role = null;
  ws.ip = (req && req.socket && req.socket.remoteAddress) || "";
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    // latency-meting: gsm stuurt ping, server antwoordt meteen
    if (msg.t === "ping") return send(ws, { t: "pong", c: msg.c });

    if (msg.t === "hello") {
      if (msg.role === "display") {
        ws.role = "display";
        displays.add(ws);
        send(ws, { t: "state", players: activePlayers(), max: MAX_PLAYERS });
        send(ws, { t: "admins", n: admins.size });
        console.log(`[display] verbonden (${displays.size} actief)`);
        return;
      }
      if (msg.role === "tracker") {
        ws.role = "tracker";
        trackers.add(ws);
        send(ws, { t: "state", players: activePlayers(), max: MAX_PLAYERS });
        console.log(`[tracker] verbonden (${trackers.size} actief)`);
        return;
      }

      if (msg.role === "admin") {
        const why = adminCheck(ws.ip, msg.pin);
        if (why) { send(ws, { t: "denied", why, pin: !!ADMIN_PIN }); return; }
        ws.role = "admin";
        admins.add(ws);
        send(ws, { t: "adminok", srv: serverInfo() });
        tellDisplaysAdmins();
        console.log(`[admin] verbonden (${admins.size} actief)`);
        return;
      }

      if (msg.role === "fx") {
        ws.role = "fx";
        fxClients.add(ws);
        console.log(`[fx] verbonden (${fxClients.size} actief)`);
        return;
      }

      // gsm: probeer bestaande id te hergebruiken (na herladen of wegvallen)
      let id = typeof msg.id === "string" ? msg.id : null;
      let p = id ? players.get(id) : null;
      const takeover = p && p.ws && p.ws !== ws;

      if (!takeover && !(p && p.ws === ws) && activeCount() >= MAX_PLAYERS) {
        send(ws, { t: "full", max: MAX_PLAYERS });
        return;
      }
      if (takeover) {
        const old = p.ws;
        p.ws = null;
        try { old.close(); } catch {}
      }
      if (!p) {
        id = "p" + nextId++;
        p = { color: pickColor(), hue: pickHue() };
        players.set(id, p);
      }
      p.ws = ws;
      ws.role = "phone";
      ws.playerId = id;
      send(ws, { t: "welcome", id, color: p.color, hue: p.hue, max: MAX_PLAYERS });
      toDisplays({ t: "join", id, color: p.color, hue: p.hue });
      toTrackers({ t: "join", id, color: p.color, hue: p.hue });
      console.log(`[gsm] ${id} verbonden (${activeCount()}/${MAX_PLAYERS})`);
      return;
    }

    if (ws.role === "phone") {
      // enkel gekende berichttypes doorsturen
      // p = x/y (oude modus), o = hoeken (straal-modus), again = opnieuw spelen
      // (p en o mogen een veld h hebben: 1 = vinger op het scherm, "vasthouden")
      if (msg.t === "p" || msg.t === "o") {
        // ontvangstbevestiging: de gsm stuurt nooit meer dan een paar onbevestigde posities,
        // zodat er op een trage verbinding geen wachtrij (= groeiende vertraging) ontstaat
        if (Number.isFinite(msg.s)) send(ws, { t: "k", s: msg.s });
        const { s: _seq, ...rest } = msg;
        toDisplays({ ...rest, id: ws.playerId }, true);
      } else if (msg.t === "tap" || msg.t === "cal" || msg.t === "idle" || msg.t === "again") {
        toDisplays({ ...msg, id: ws.playerId });
      }
      return;
    }

    if (ws.role === "tracker") {
      // kalibreren op het scherm: de tracker vraagt de projectie om even markers te tonen (en weer weg te halen),
      // en meldt kort wat hij vond (voor de HUD van de projectie)
      if (msg.t === "calib") { toDisplays({ t: "calib", on: !!msg.on }); return; }
      if (msg.t === "trackerinfo" && typeof msg.text === "string") { toDisplays({ t: "trackerinfo", text: msg.text.slice(0, 200) }); return; }
      if (msg.t === "pos" && players.has(msg.id) && Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
        toDisplays({ t: "pos", id: msg.id, x: msg.x, z: msg.z, src: msg.src === "manual" ? "manual" : "camera" });
      }
      // alle personen die de YOLO-tracker ziet; id = gekoppelde gsm of null (niet-gekoppeld = grijs op de minikaart)
      if (msg.t === "people" && Array.isArray(msg.list)) {
        const list = [];
        for (const e of msg.list.slice(0, 32)) {
          if (!e || !Number.isFinite(e.tid) || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
          list.push({ tid: e.tid, x: e.x, z: e.z, id: typeof e.id === "string" && players.has(e.id) ? e.id : null });
        }
        toDisplays({ t: "people", list });
      }
      return;
    }

    if (ws.role === "admin") {
      if (msg.t !== "admin" || typeof msg.cmd !== "string") return;
      // een speler verwijderen: verbinding sluiten en vergeten (een spookspeler maakt zo een plaats vrij)
      if (msg.cmd === "kick" && typeof msg.id === "string") {
        const p = players.get(msg.id);
        if (p) {
          const old = p.ws; players.delete(msg.id);
          if (old) { old.playerId = null; send(old, { t: "kicked" }); try { old.close(); } catch {} }
          toDisplays({ t: "leave", id: msg.id }); toTrackers({ t: "leave", id: msg.id });
          console.log(`[admin] ${msg.id} verwijderd`);
        }
        return;
      }
      // de camera-tracker opnieuw laten kalibreren op de markers van de projectie
      if (msg.cmd === "recalib") { toTrackers({ t: "recalib" }); return; }
      const { t: _t, ...rest } = msg;
      toDisplays({ t: "admin", ...rest });
      return;
    }

    // status van de projectie naar het admin panel (met wat de server zelf weet)
    if (ws.role === "display" && msg.t === "status") {
      if (admins.size) toAdmins({ ...msg, srv: serverInfo() });
      return;
    }

    if (ws.role === "display" && typeof msg.to === "string") {
      const p = players.get(msg.to);
      if (p) send(p.ws, msg);
      return;
    }
    // de projectie toont de kalibratiemarkers: hun plek (genormaliseerd) naar de tracker(s)
    if (ws.role === "display" && msg.t === "calibmarks" && Array.isArray(msg.marks)) {
      const marks = msg.marks.slice(0, 8).filter((m) => m && Number.isInteger(m.id) && Array.isArray(m.c) && m.c.length === 4
        && m.c.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)));
      toTrackers({ t: "calibmarks", marks });
      return;
    }
    // fysiek effect van de projectie: enkel naam + aan/uit doorgeven
    if (ws.role === "display" && msg.t === "fx" && typeof msg.name === "string") {
      toFx({ t: "fx", name: msg.name.slice(0, 32), on: !!msg.on });
    }
  });

  ws.on("close", () => {
    if (ws.role === "display") {
      displays.delete(ws);
      console.log(`[display] weg (${displays.size} actief)`);
    }
    if (ws.role === "fx") {
      fxClients.delete(ws);
      console.log(`[fx] weg (${fxClients.size} actief)`);
    }
    if (ws.role === "admin") {
      admins.delete(ws);
      tellDisplaysAdmins();
      console.log(`[admin] weg (${admins.size} actief)`);
    }
    if (ws.role === "tracker") {
      trackers.delete(ws);
      console.log(`[tracker] weg (${trackers.size} actief)`);
    }
    if (ws.role === "phone" && ws.playerId) {
      const p = players.get(ws.playerId);
      if (p && p.ws === ws) {
        p.ws = null;
        toDisplays({ t: "leave", id: ws.playerId });
        toTrackers({ t: "leave", id: ws.playerId });
        console.log(`[gsm] ${ws.playerId} weg (${activeCount()}/${MAX_PLAYERS})`);
      }
    }
  });
});

// dode verbindingen opruimen (bv. gsm die plots geen bereik meer heeft)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 10000);

server.listen(PORT, () => {
  console.log(`Lee-techtest draait op http://localhost:${PORT}`);
  console.log(`  projectie: http://localhost:${PORT}/display`);
  console.log(`  tracker:   http://localhost:${PORT}/tracker  (laptop met webcam achter de bezoekers)`);
  console.log(`  admin:     http://localhost:${PORT}/admin  (${ADMIN_PIN ? "met pincode" : "zonder ADMIN_PIN: enkel vanaf deze laptop"})`);
  console.log(`  gsm:       open de https-url van je tunnel op je gsm (zie README)`);
  console.log(`  max spelers: ${MAX_PLAYERS}`);
});

module.exports = server;

// fx-brug: zet de fysieke effecten van Lee om in echte acties (tl, bel, nachtlamp, spot, lamp; bij de black-out gaat alles uit).
// De projectie stuurt {t:"fx", name, on} naar de server; dit script luistert mee (role "fx")
// en roept per effect een url op (bv. een Shelly-stekker of een Arduino met wifi) of logt het gewoon.
//
// Gebruik:  node tools/fx-bridge.js                         (enkel loggen, verbindt met ws://localhost:3000)
//           node tools/fx-bridge.js tools/fx-config.json    (met jouw eigen urls, zie fx-config.example.json)
const fs = require("fs");
const WebSocket = require("ws");

const cfgPath = process.argv[2];
const cfg = cfgPath ? JSON.parse(fs.readFileSync(cfgPath, "utf8")) : {};
const SERVER = process.env.LEE_SERVER || cfg.server || "ws://localhost:3000";

async function act(name, on) {
  const rule = cfg[name];
  const url = rule && (on ? rule.on : rule.off);
  const stamp = new Date().toLocaleTimeString();
  if (!url) return console.log(`${stamp}  ${name} ${on ? "AAN" : "uit"}  (geen url ingesteld)`);
  try {
    const res = await fetch(url, { method: rule.method || "GET", signal: AbortSignal.timeout(3000) });
    console.log(`${stamp}  ${name} ${on ? "AAN" : "uit"}  -> ${url}  (${res.status})`);
  } catch (err) {
    console.log(`${stamp}  ${name} ${on ? "AAN" : "uit"}  -> ${url}  MISLUKT: ${err.message}`);
  }
}

let retry = 0;
function connect() {
  const ws = new WebSocket(SERVER);
  ws.on("open", () => { retry = 0; ws.send(JSON.stringify({ t: "hello", role: "fx" })); console.log(`fx-brug verbonden met ${SERVER}`); });
  ws.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === "fx") act(m.name, m.on);
  });
  ws.on("close", () => { setTimeout(connect, Math.min(4000, 300 * 2 ** retry++)); });
  ws.on("error", () => {});
}
connect();

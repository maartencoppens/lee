// Test van tools/fx-bridge.js: start de server, een nep-stekker (http) en de brug, en stuurt fx als projectie.
process.env.PORT = "0";
const assert = require("assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require("ws");
const server = require("../server");

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const port = server.address().port;
  const hits = [];
  const plug = http.createServer((req, res) => { hits.push(req.url); res.end("ok"); }).listen(0);
  await new Promise((r) => plug.once("listening", r));
  const pp = plug.address().port;
  const cfgFile = path.join(os.tmpdir(), "lee-fx-test.json");
  fs.writeFileSync(cfgFile, JSON.stringify({
    server: `ws://localhost:${port}`,
    lamp: { on: `http://localhost:${pp}/lamp/on`, off: `http://localhost:${pp}/lamp/off` },
  }));
  const bridge = spawn(process.execPath, [path.join(__dirname, "../tools/fx-bridge.js"), cfgFile], { stdio: ["ignore", "pipe", "inherit"] });
  let log = ""; bridge.stdout.on("data", (d) => (log += d));
  await new Promise((r) => { const i = setInterval(() => { if (log.includes("verbonden")) { clearInterval(i); r(); } }, 50); });

  const display = new WebSocket(`ws://localhost:${port}`);
  await new Promise((r) => display.on("open", r));
  display.send(JSON.stringify({ t: "hello", role: "display" }));
  display.send(JSON.stringify({ t: "fx", name: "lamp", on: true }));
  display.send(JSON.stringify({ t: "fx", name: "nachtlamp", on: true }));
  display.send(JSON.stringify({ t: "fx", name: "lamp", on: false }));
  await new Promise((r) => setTimeout(r, 600));
  assert.deepStrictEqual(hits, ["/lamp/on", "/lamp/off"], "lamp-urls opgeroepen");
  assert.ok(/nachtlamp AAN\s+\(geen url ingesteld\)/.test(log), "zonder url: enkel loggen");
  console.log("✓ alle fx-brug-tests geslaagd");
  bridge.kill(); display.close(); plug.close(); server.close();
  setTimeout(() => process.exit(0), 100);
})().catch((e) => { console.error(e); process.exit(1); });

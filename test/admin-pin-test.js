// Toegang tot het admin panel met een pincode (ADMIN_PIN): npm test
process.env.PORT = "0";
process.env.ADMIN_PIN = "4321";

const WebSocket = require("ws");
const assert = require("assert");
const server = require("../server");

function ask(url, pin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => reject(new Error("timeout")), 2000);
    ws.on("open", () => ws.send(JSON.stringify({ t: "hello", role: "admin", pin })));
    ws.on("message", (raw) => { clearTimeout(timer); const m = JSON.parse(raw); ws.close(); resolve(m); });
  });
}

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const url = `ws://localhost:${server.address().port}`;
  // met een pincode moet ook localhost ze geven
  const leeg = await ask(url, "");
  assert.deepStrictEqual([leeg.t, leeg.why, leeg.pin], ["denied", "pin-nodig", true], "zonder pincode geweigerd");
  for (let i = 0; i < 6; i++) await ask(url, ""); // de pagina openen zonder pincode telt niet als foute poging
  assert.strictEqual((await ask(url, "4321")).t, "adminok", "juiste pincode: binnen");
  for (let i = 0; i < 5; i++) assert.strictEqual((await ask(url, "0000")).why, "fout", "foute pincode");
  // na 5 foute pogingen: even geblokkeerd, ook met de juiste
  assert.strictEqual((await ask(url, "4321")).why, "geblokkeerd", "geblokkeerd na te veel foute pogingen");
  console.log("✓ alle admin-pincode-tests geslaagd");
  server.close();
  process.exit(0);
})().catch((e) => { console.error("✗", e.message); process.exit(1); });

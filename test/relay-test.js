// Snelle test van de relay-server zonder gsm: npm test
// Start de server op een vrije poort, verbindt een projectie en een paar "gsm's" en controleert de berichten.
process.env.PORT = process.env.PORT || "0";
process.env.MAX_PLAYERS = "2";

const WebSocket = require("ws");
const assert = require("assert");
const server = require("../server");

function client(url) {
  const ws = new WebSocket(url);
  const inbox = [];
  const waiters = [];
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    const w = waiters.findIndex((x) => x.pred(m));
    if (w >= 0) waiters.splice(w, 1)[0].resolve(m);
    else inbox.push(m);
  });
  ws.next = (pred, ms = 2000) =>
    new Promise((resolve, reject) => {
      const i = inbox.findIndex(pred);
      if (i >= 0) return resolve(inbox.splice(i, 1)[0]);
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      waiters.push({ pred, resolve: (m) => { clearTimeout(timer); resolve(m); } });
    });
  ws.sendJ = (m) => ws.send(JSON.stringify(m));
  return new Promise((r) => ws.on("open", () => r(ws)));
}

(async () => {
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  const url = `ws://localhost:${server.address().port}`;

  const display = await client(url);
  display.sendJ({ t: "hello", role: "display" });
  await display.next((m) => m.t === "state");

  const a = await client(url);
  a.sendJ({ t: "hello", role: "phone" });
  const wa = await a.next((m) => m.t === "welcome");
  assert.ok(wa.id && wa.color, "gsm A krijgt id en kleur");
  await display.next((m) => m.t === "join" && m.id === wa.id);

  // positie gaat van gsm naar projectie
  a.sendJ({ t: "p", x: 0.25, y: -0.5 });
  const pos = await display.next((m) => m.t === "p");
  assert.deepStrictEqual([pos.id, pos.x, pos.y], [wa.id, 0.25, -0.5], "positie doorgestuurd");

  // straal-modus: hoeken gaan van gsm naar projectie, en wa heeft een trackingkleur
  assert.ok(Number.isFinite(wa.hue), "gsm krijgt een trackingkleur");
  a.sendJ({ t: "o", yaw: 3.5, pitch: -2 });
  const o = await display.next((m) => m.t === "o");
  assert.deepStrictEqual([o.id, o.yaw, o.pitch], [wa.id, 3.5, -2], "hoeken doorgestuurd");

  // tracker: krijgt spelers met kleur en stuurt posities door
  const tr = await client(url);
  tr.sendJ({ t: "hello", role: "tracker" });
  const st = await tr.next((m) => m.t === "state");
  assert.strictEqual(st.players.find((pl) => pl.id === wa.id).hue, wa.hue, "tracker kent trackingkleur");
  tr.sendJ({ t: "pos", id: wa.id, x: 0.4, z: 2.1 });
  const ps = await display.next((m) => m.t === "pos");
  assert.deepStrictEqual([ps.id, ps.x, ps.z, ps.src], [wa.id, 0.4, 2.1, "camera"], "positie van tracker doorgestuurd");
  tr.sendJ({ t: "pos", id: "bestaat-niet", x: 0, z: 1 });
  tr.sendJ({ t: "pos", id: wa.id, x: 0, z: 1, src: "manual" });
  const ps2 = await display.next((m) => m.t === "pos");
  assert.deepStrictEqual([ps2.id, ps2.src], [wa.id, "manual"], "onbekende speler genegeerd, handmatig doorgegeven");

  // YOLO-tracker: lijst van alle personen; onbekende gsm-id wordt null, ongeldige getallen vallen weg
  tr.sendJ({ t: "people", list: [
    { tid: 3, x: 0.5, z: 2, id: wa.id },
    { tid: 4, x: -1, z: 3, id: null },
    { tid: 5, x: 1, z: 1, id: "bestaat-niet" },
    { tid: 6, x: "1", z: 1, id: null },
    { tid: 7, x: 1, z: null, id: null },
    { tid: 8, x: 1, z: 1e999, id: null },
    null,
  ] });
  const pp = await display.next((m) => m.t === "people");
  assert.deepStrictEqual(pp.list, [
    { tid: 3, x: 0.5, z: 2, id: wa.id },
    { tid: 4, x: -1, z: 3, id: null },
    { tid: 5, x: 1, z: 1, id: null },
  ], "people gefilterd doorgestuurd");
  tr.sendJ({ t: "people", list: "geen lijst" });
  a.sendJ({ t: "people", list: [{ tid: 1, x: 0, z: 1, id: null }] }); // een gsm mag geen people sturen
  tr.sendJ({ t: "people", list: [] });
  assert.deepStrictEqual((await display.next((m) => m.t === "people")).list, [], "enkel geldige people van de tracker");

  // ping/pong
  a.sendJ({ t: "ping", c: 123 });
  assert.strictEqual((await a.next((m) => m.t === "pong")).c, 123, "pong terug");

  // projectie kan iets naar één gsm sturen (verhaal: st, say, hint, end)
  display.sendJ({ t: "st", to: wa.id, room: 1, task: "x" });
  assert.strictEqual((await a.next((m) => m.t === "st")).room, 1, "st komt aan bij juiste gsm");
  display.sendJ({ t: "say", to: wa.id, who: "lee", text: "Wie ben jij?" });
  assert.strictEqual((await a.next((m) => m.t === "say")).who, "lee", "say komt aan");

  // ontvangstbevestiging: gsm krijgt k met hetzelfde volgnummer, de projectie krijgt geen volgnummer
  a.sendJ({ t: "o", yaw: 5, pitch: 1, s: 42 });
  assert.strictEqual((await a.next((m) => m.t === "k")).s, 42, "gsm krijgt bevestiging (k)");
  const o42 = await display.next((m) => m.t === "o" && m.yaw === 5);
  assert.strictEqual(o42.s, undefined, "volgnummer niet naar de projectie");

  // vasthouden (h) reist mee in p/o, en 'again' wordt doorgestuurd
  a.sendJ({ t: "o", yaw: 1, pitch: 2, h: 1 });
  assert.strictEqual((await display.next((m) => m.t === "o" && m.h === 1)).id, wa.id, "h reist mee");
  a.sendJ({ t: "again" });
  assert.strictEqual((await display.next((m) => m.t === "again")).id, wa.id, "again doorgestuurd");

  // fysieke effecten: projectie -> fx-brug (en niet naar gsm's)
  const fxc = await client(url);
  fxc.sendJ({ t: "hello", role: "fx" });
  await new Promise((r) => setTimeout(r, 50));
  display.sendJ({ t: "fx", name: "lamp", on: true, extra: "weg" });
  assert.deepStrictEqual(await fxc.next((m) => m.t === "fx"), { t: "fx", name: "lamp", on: true }, "fx naar de brug");
  a.sendJ({ t: "fx", name: "lamp", on: true });
  display.sendJ({ t: "fx", name: "nachtlamp", on: false });
  assert.strictEqual((await fxc.next((m) => m.t === "fx")).name, "nachtlamp", "gsm kan geen fx sturen");

  // limiet: max 2 spelers
  const b = await client(url);
  b.sendJ({ t: "hello", role: "phone" });
  const wb = await b.next((m) => m.t === "welcome");
  const c = await client(url);
  c.sendJ({ t: "hello", role: "phone" });
  assert.strictEqual((await c.next((m) => m.t === "full")).max, 2, "derde gsm krijgt 'full'");

  // herverbinden met dezelfde id behoudt kleur, ook als het 'vol' is
  const a2 = await client(url);
  a2.sendJ({ t: "hello", role: "phone", id: wa.id });
  const wa2 = await a2.next((m) => m.t === "welcome");
  assert.deepStrictEqual([wa2.id, wa2.color], [wa.id, wa.color], "zelfde id en kleur na herladen");

  // kalibreren op het scherm: tracker vraagt markers, projectie meldt waar ze staan, tracker meldt het resultaat
  tr.sendJ({ t: "calib", on: 1 });
  assert.strictEqual((await display.next((m) => m.t === "calib")).on, true, "calib van tracker naar projectie");
  display.sendJ({ t: "calibmarks", marks: [{ id: 0, c: [[-1, 1], [-0.8, 1], [-0.8, 0.6], [-1, 0.6]] }, { id: 1, c: "fout" }] });
  const cm = await tr.next((m) => m.t === "calibmarks");
  assert.deepStrictEqual(cm.marks.map((m) => m.id), [0], "calibmarks naar de tracker, ongeldige markers vallen weg");
  tr.sendJ({ t: "trackerinfo", text: "Gekalibreerd" });
  assert.strictEqual((await display.next((m) => m.t === "trackerinfo")).text, "Gekalibreerd", "trackerinfo naar de projectie");
  a.sendJ({ t: "calib", on: 1 }); // een gsm mag dat niet
  tr.sendJ({ t: "calib", on: 0 });
  assert.strictEqual((await display.next((m) => m.t === "calib")).on, false, "enkel de tracker kan kalibreren");

  // gsm weg -> projectie en tracker krijgen leave
  b.close();
  await display.next((m) => m.t === "leave" && m.id === wb.id);
  await tr.next((m) => m.t === "leave" && m.id === wb.id);

  // onbekende berichttypes worden niet doorgestuurd
  a2.sendJ({ t: "evil", x: 1 });
  a2.sendJ({ t: "p", x: 0, y: 0 });
  const nxt = await display.next((m) => m.t === "p" || m.t === "evil");
  assert.strictEqual(nxt.t, "p", "enkel gekende types doorgestuurd");

  // admin panel (zonder ADMIN_PIN: enkel vanaf localhost, zoals deze test)
  display.sendJ({ t: "status", players: [] }); // geen admin open: de server stuurt niets door
  const adm = await client(url);
  adm.sendJ({ t: "hello", role: "admin" });
  const aok = await adm.next((m) => m.t === "adminok");
  assert.strictEqual(aok.srv.displays, 1, "admin krijgt serverinfo");
  assert.strictEqual((await display.next((m) => m.t === "admins" && m.n === 1)).n, 1, "projectie weet dat er een admin is");
  display.sendJ({ t: "status", players: [{ id: wa.id }] });
  const sta = await adm.next((m) => m.t === "status");
  assert.ok(sta.srv && sta.players.length === 1, "status van projectie naar admin, met serverinfo");
  adm.sendJ({ t: "admin", cmd: "fx", name: "tl", on: true });
  assert.deepStrictEqual(await display.next((m) => m.t === "admin"), { t: "admin", cmd: "fx", name: "tl", on: true }, "admin-commando naar projectie");
  a2.sendJ({ t: "admin", cmd: "reset" }); // een gsm mag geen admin-commando's sturen
  a2.sendJ({ t: "status", players: [] }); // en geen status
  adm.sendJ({ t: "admin", cmd: "recalib" });
  assert.strictEqual((await tr.next((m) => m.t === "recalib")).t, "recalib", "herkalibreren naar de tracker");
  adm.sendJ({ t: "admin", cmd: "debug", on: true });
  assert.strictEqual((await display.next((m) => m.t === "admin")).cmd, "debug", "gsm kon niets via admin sturen");
  // speler verwijderen: gsm krijgt kicked, projectie en tracker leave
  adm.sendJ({ t: "admin", cmd: "kick", id: wa.id });
  await a2.next((m) => m.t === "kicked");
  await display.next((m) => m.t === "leave" && m.id === wa.id);
  await tr.next((m) => m.t === "leave" && m.id === wa.id);
  adm.close();
  assert.strictEqual((await display.next((m) => m.t === "admins")).n, 0, "admin weg: projectie stopt met status");

  console.log("✓ alle relay-tests geslaagd");
  for (const ws of [display, a, a2, c, tr, fxc]) ws.close();
  server.close();
  process.exit(0);
})().catch((e) => {
  console.error("✗", e.message);
  process.exit(1);
});

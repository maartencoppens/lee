// Test van de spellogica (public/lee-game.js) zonder gsm of projectie: npm test
// Speelt het hele verhaal na met "virtuele" spelers die richten, tikken, vasthouden en trekken.
const assert = require("assert");
const LeeGame = require("../public/lee-game.js");
const { ROOMS, CFG } = LeeGame;

const DT = 1 / 60;
function sim(opts) {
  const g = LeeGame.create(Object.assign({ cfg: { shardAspect: 4 / 3 } }, opts));
  const S = { g, t: 0, events: [] };
  S.step = (secs = DT) => {
    const n = Math.max(1, Math.round(secs / DT));
    for (let i = 0; i < n; i++) { S.t += DT * 1000; S.events.push(...g.frame(S.t, DT)); }
  };
  // richt speler id op een punt in een scherf
  S.aim = (id, shard, u, v, extra) => g.input(id, Object.assign({ hit: { shard, u, v }, hold: false, speed: 0, x: 0.5, y: 0.5 }, extra || {}));
  S.at = (id, shard, el, extra) => S.aim(id, shard, el.u, el.v, extra);
  S.tap = (id) => { g.tap(id); S.step(); };
  S.phone = (id, t) => S.events.filter((e) => e.kind === "phone" && e.to === id && (!t || e.msg.t === t)).map((e) => e.msg);
  S.lastSt = (id) => { const l = S.phone(id, "st"); return l[l.length - 1]; };
  S.fx = (name) => S.events.filter((e) => e.kind === "fx" && e.name === name);
  S.sounds = () => S.events.filter((e) => e.kind === "sound").map((e) => e.name);
  S.p = (id) => g.players.get(id);
  return S;
}

// helpers die één kamer uitspelen
function playGang(S, id) {
  for (const c of ROOMS.gang.candles) { S.at(id, "gang", c); S.tap(id); }
}
function playToren(S, id) {
  S.at(id, "toren", ROOMS.toren.web, { hold: true }); S.step(1.4);
  const r = ROOMS.toren.rope;
  S.aim(id, "toren", r.u, r.v, { hold: true }); S.step();
  for (let k = 1; k <= 12; k++) { S.aim(id, "toren", r.u, r.v + k * 0.02, { hold: true }); S.step(); }
  S.aim(id, "toren", r.u, r.v + 0.24); S.step();
}
function playSlaap(S, id) {
  S.at(id, "slaapzaal", ROOMS.slaapzaal.grendel); S.tap(id);
  const w = ROOMS.slaapzaal.window;
  S.aim(id, "slaapzaal", w.u, w.v, { hold: true }); S.step();
  for (let k = 1; k <= 12; k++) { S.aim(id, "slaapzaal", w.u - k * 0.02, w.v, { hold: true }); S.step(); }
  S.aim(id, "slaapzaal", w.u - 0.24, w.v); S.step();
}
function playKapel(S, id, secs = 4.2) {
  S.at(id, "kapel", ROOMS.kapel.glass, { speed: 0.05 }); S.step(secs);
}
function playPoort(S, id) {
  S.at(id, "poort", ROOMS.poort.doors, { hold: true }); S.step(2.7);
  S.at(id, "poort", ROOMS.poort.switch); S.tap(id);
  S.step(6.2);
}

let n = 0;
function test(name, fn) { fn(); n++; console.log("  ✓ " + name); }

test("start: verteller begint en de taak staat op de gsm", () => {
  const S = sim();
  S.g.join("p1", "#ffb347");
  assert.strictEqual(S.p("p1").started, false, "nog niet begonnen voor het kalibreren");
  S.g.start("p1"); S.step();
  const st = S.lastSt("p1");
  assert.strictEqual(st.roomId, "gang");
  assert.strictEqual(st.task, `Tik op de ${["", "een", "twee", "drie", "vier", "vijf"][ROOMS.gang.candles.length]} wandkaarsen.`);
  assert.ok(S.phone("p1", "say").some((m) => m.who === "verteller"));
});

test("gang: alle wandkaarsen aansteken geeft de laag 'licht' en brengt je naar de toren", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  S.at("p1", "gang", ROOMS.gang.candles[0]); S.tap("p1");
  assert.strictEqual(S.lastSt("p1").task, `Nog ${ROOMS.gang.candles.length - 1} kaarsen.`);
  S.tap("p1"); // dezelfde kaars nog eens telt niet
  assert.strictEqual(S.p("p1").gang.size, 1);
  playGang(S, "p1");
  assert.strictEqual(S.lastSt("p1").roomId, "toren");
  assert.deepStrictEqual(S.lastSt("p1").layers, ["licht"]);
  assert.ok(S.g.world.gang.candles.every((c) => c.litUntil > S.t), "kaarsen branden voor iedereen");
});

test("gang: elke geschilderde kaars is raakbaar, ook de kleine achteraan, en ze liggen ver genoeg uit elkaar", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  ROOMS.gang.candles.forEach((c, i) => { S.at("p1", "gang", c); S.tap("p1"); });
  assert.strictEqual(S.lastSt("p1").roomId, "toren", "alle kaarsen geraakt");
  const cs = ROOMS.gang.candles;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const d = Math.hypot(cs[i].u - cs[j].u, (cs[i].v - cs[j].v) * (4 / 3));
    assert.ok(d > Math.max(cs[i].r, cs[j].r), `kaars ${i + 1} en ${j + 1} niet te dicht bij elkaar (${d.toFixed(2)})`);
  }
  assert.strictEqual(LeeGame.TEXT.task.gang(0, 4), "Tik op de vier wandkaarsen.");
  assert.strictEqual(LeeGame.TEXT.task.gang(3, 4), "Nog 1 kaars.");
  assert.strictEqual(LeeGame.TEXT.task.gang(0), "Tik op de drie wandkaarsen.", "zonder aantal: drie (oude aanroep)");
});

test("aim-assist: net naast de kaars tikken telt, ver ernaast niet", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  const c = ROOMS.gang.candles[0];
  S.aim("p1", "gang", c.u + c.r + 0.04, c.v); S.tap("p1");
  assert.strictEqual(S.p("p1").gang.size, 1, "binnen de assist");
  const c2 = ROOMS.gang.candles[1];
  S.aim("p1", "gang", 0.5, 0.9); S.tap("p1"); // lege vloer, ver van elke kaars
  assert.strictEqual(S.p("p1").gang.size, 1, "te ver");
  S.aim("p1", "toren", c2.u, c2.v); S.tap("p1");
  assert.strictEqual(S.p("p1").gang.size, 1, "verkeerde scherf");
});

test("toren: eerst het web wegbranden, pas dan kan je aan het touw trekken", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1");
  const r = ROOMS.toren.rope;
  // touw zonder web weg: werkt niet
  S.aim("p1", "toren", r.u, r.v, { hold: true }); S.step();
  S.aim("p1", "toren", r.u, r.v + 0.25, { hold: true }); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "toren");
  // web: kort houden is niet genoeg
  S.at("p1", "toren", ROOMS.toren.web, { hold: true }); S.step(0.5);
  assert.ok(S.g.world.toren.webGoneUntil <= S.t);
  S.step(0.8);
  assert.ok(S.g.world.toren.webGoneUntil > S.t, "web weg na ±1,2 s houden");
  assert.strictEqual(S.lastSt("p1").task, LeeGame.TEXT.task.torenRope);
  // trekken zonder vast te houden telt niet
  S.aim("p1", "toren", r.u, r.v); S.step(); S.aim("p1", "toren", r.u, r.v + 0.25); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "toren");
  playToren(S, "p1");
  assert.strictEqual(S.lastSt("p1").roomId, "slaapzaal");
  assert.deepStrictEqual(S.lastSt("p1").layers, ["licht", "tril"]);
  assert.strictEqual(S.fx("bel").length, 1, "bel naar de box");
  assert.ok(S.sounds().includes("klok"));
});

test("slaapzaal: de vlam trilt harder bij de grendel, daarna luiken opzij duwen", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1"); playToren(S, "p1");
  const gr = ROOMS.slaapzaal.grendel;
  S.aim("p1", "slaapzaal", 0.15, 0.85); S.step(0.3);
  const far = S.p("p1").hint;
  S.aim("p1", "slaapzaal", gr.u - 0.05, gr.v); S.step(0.3);
  const near = S.p("p1").hint;
  assert.ok(near > far + 0.3, `dichtbij trilt harder (${far.toFixed(2)} → ${near.toFixed(2)})`);
  assert.ok(S.phone("p1", "hint").length >= 2, "trilsignaal naar de gsm");
  // luiken gaan niet open zonder grendel
  const w = ROOMS.slaapzaal.window;
  S.aim("p1", "slaapzaal", w.u, w.v, { hold: true }); S.step(); S.aim("p1", "slaapzaal", w.u - 0.3, w.v, { hold: true }); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "slaapzaal");
  playSlaap(S, "p1");
  assert.strictEqual(S.lastSt("p1").roomId, "kapel");
  assert.deepStrictEqual(S.lastSt("p1").layers, ["licht", "tril", "buig"]);
  assert.deepStrictEqual(S.fx("wind").map((e) => e.on), [true], "waaier aan");
  S.step(16);
  assert.deepStrictEqual(S.fx("wind").map((e) => e.on), [true, false], "waaier weer uit als de luiken dichtvallen");
});

test("slaapzaal: geschilderde grendel ligt op het raam en het duwen past in de scherf", () => {
  const { window: w, grendel: gr } = ROOMS.slaapzaal;
  assert.ok(Math.hypot(gr.u - w.u, gr.v - w.v) < w.r, "grendel zit op de luiken");
  // naar links of rechts opzij duwen moet binnen de scherf blijven
  assert.ok(w.u - CFG.sweepDist > 0.05 || w.u + CFG.sweepDist < 0.95, "genoeg ruimte om opzij te zwaaien");
  // naast de grendel tikken telt niet
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1"); playToren(S, "p1");
  S.aim("p1", "slaapzaal", gr.u - 0.15, gr.v); S.step(); S.tap("p1"); S.step();
  assert.strictEqual(S.p("p1").grendel, false, "mis = grendel blijft vast");
  S.aim("p1", "slaapzaal", gr.u, gr.v); S.step(); S.tap("p1"); S.step();
  assert.strictEqual(S.p("p1").grendel, true, "raak = grendel los");
});

test("kapel: elk geschilderd stukje glas telt, en de altaarkaarsen zijn apart aan te steken", () => {
  const K = ROOMS.kapel;
  assert.strictEqual(CFG.panes, K.panes.length, "één bezoeker per stukje glas");
  for (const pts of K.panes) for (const [u, v] of pts) assert.ok(u > 0.3 && u < 0.7 && v > 0.1 && v < 0.6, `stukje glas ligt in het raam (${u}, ${v})`);
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  K.altar.forEach((c, i) => { S.aim("p1", "kapel", c.u, c.v); S.step(); S.tap("p1"); S.step();
    assert.deepStrictEqual(S.g.world.kapel.altar.map((a) => a.litUntil > S.g.now()), K.altar.map((_, j) => j <= i), `kaars ${i + 1} apart aangestoken`); });
});

test("poort: geschilderde schakelaar ligt naast de deuren, niet erop", () => {
  const { doors: d, switch: sw } = ROOMS.poort;
  assert.ok(Math.hypot(sw.u - d.u, sw.v - d.v) > d.r, "schakelaar valt buiten de deuren");
  assert.ok(Math.abs(d.u - 0.5) < 0.02, "poort staat in het midden (kalibratiekruis)");
});

test("kapel: stilhouden op het glasraam; bewegen telt niet; samen gaat sneller", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  for (const f of [playGang, playToren, playSlaap]) f(S, "p1");
  const gl = ROOMS.kapel.glass;
  S.at("p1", "kapel", gl, { speed: 0.9 }); S.step(5);
  assert.strictEqual(S.lastSt("p1").roomId, "kapel", "bewegen = niet stil");
  S.at("p1", "kapel", gl, { speed: 0.05 }); S.step(3);
  assert.strictEqual(S.lastSt("p1").roomId, "kapel", "3 s alleen is te kort");
  S.step(1.2);
  assert.strictEqual(S.lastSt("p1").roomId, "poort");
  assert.deepStrictEqual(S.lastSt("p1").layers, ["licht", "tril", "buig", "kleur", "stem"]);
  assert.ok(S.phone("p1", "say").some((m) => m.who === "lee" && /habijt/.test(m.text)), "Lee spreekt voor het eerst");

  // samen: tweede vlam in de kapel → 2,5 s volstaat
  const S2 = sim(); for (const id of ["a", "b"]) { S2.g.join(id); S2.g.start(id); }
  for (const f of [playGang, playToren, playSlaap]) f(S2, "a");
  S2.at("a", "kapel", gl, { speed: 0.05 }); S2.at("b", "kapel", ROOMS.kapel.altar[0]); S2.step(2.7);
  assert.strictEqual(S2.lastSt("a").roomId, "poort", "met twee sneller");
});

test("altaarkaarsen: bonus voor iedereen, niet nodig om verder te gaan", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  S.at("p1", "kapel", ROOMS.kapel.altar[1]); S.tap("p1");
  assert.ok(S.g.world.kapel.altar[1].litUntil > S.t);
  assert.strictEqual(S.p("p1").gang.size, 0, "telt niet voor je gang");
});

test("poort: houden opent, schakelaar → echte lamp → eindscherm en een stukje glasraam", () => {
  const S = sim(); S.g.join("p1", "#7fd3ff"); S.g.start("p1");
  for (const f of [playGang, playToren, playSlaap, playKapel]) f(S, "p1");
  // schakelaar werkt niet zolang de poort dicht is
  S.at("p1", "poort", ROOMS.poort.switch); S.tap("p1");
  assert.strictEqual(S.fx("lamp").length, 0);
  S.at("p1", "poort", ROOMS.poort.doors, { hold: true }); S.step(1.5);
  assert.strictEqual(S.p("p1").poortOpen, false);
  S.step(1.2);
  assert.strictEqual(S.p("p1").poortOpen, true);
  assert.strictEqual(S.lastSt("p1").task, LeeGame.TEXT.task.poortSwitch);
  S.at("p1", "poort", ROOMS.poort.switch); S.tap("p1");
  assert.deepStrictEqual(S.fx("lamp").map((e) => e.on), [true], "echte lamp aan");
  assert.strictEqual(S.phone("p1", "end").length, 0, "eindscherm pas na de laatste woorden");
  S.step(6.2);
  const end = S.phone("p1", "end")[0];
  assert.ok(end, "eindscherm");
  assert.strictEqual(end.color, "#7fd3ff");
  assert.deepStrictEqual(S.g.world.panes, ["#7fd3ff"], "jouw kleur in het glasraam");
  assert.strictEqual(S.lastSt("p1").done, true);
  S.step(1.5);
  assert.deepStrictEqual(S.fx("lamp").map((e) => e.on), [true, false], "lamp weer uit");
});

test("poort: een tweede vlam op de poort versnelt", () => {
  const S = sim(); for (const id of ["a", "b"]) { S.g.join(id); S.g.start(id); }
  for (const f of [playGang, playToren, playSlaap, playKapel]) f(S, "a");
  S.at("a", "poort", ROOMS.poort.doors, { hold: true }); S.at("b", "poort", ROOMS.poort.doors); S.step(1.4);
  assert.strictEqual(S.p("a").poortOpen, true);
});

test("te snel bewegen dooft je kaars; aansteken aan de godslamp, een kaars of een andere vlam", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  S.aim("p1", "gang", 0.5, 0.5, { speed: 3 }); S.step(0.1);
  assert.strictEqual(S.p("p1").lit, true, "kort te snel = vergeven");
  S.step(0.3);
  assert.strictEqual(S.p("p1").lit, false, "lang te snel = uit");
  assert.strictEqual(S.lastSt("p1").task, LeeGame.TEXT.task.relight);
  // gedoofd: kaarsen aansteken lukt niet
  S.at("p1", "gang", ROOMS.gang.candles[0]); S.tap("p1");
  assert.strictEqual(S.p("p1").gang.size, 0);
  assert.strictEqual(S.p("p1").lit, false, "een niet-brandende kaars steekt je niet aan");
  S.at("p1", "gang", ROOMS.gang.godslamp); S.tap("p1");
  assert.strictEqual(S.p("p1").lit, true, "godslamp brandt altijd");
  // aan een andere speler
  S.g.join("p2"); S.g.start("p2");
  S.aim("p2", "gang", 0.5, 0.9, { speed: 3 }); S.step(0.5);
  assert.strictEqual(S.p("p2").lit, false);
  S.aim("p1", "toren", 0.5, 0.5, { x: 0.3, y: 0.5 }); S.aim("p2", "toren", 0.52, 0.5, { x: 0.31, y: 0.5 }); S.tap("p2");
  assert.strictEqual(S.p("p2").lit, true, "aangestoken aan de vlam van p1");
  // gedoofd behoud je je lagen
  playGang(S, "p1");
  S.aim("p1", "gang", 0.5, 0.5, { speed: 3 }); S.step(0.5);
  assert.deepStrictEqual(S.p("p1").layers, ["licht"]);
});

test("Lee vergeet: het web groeit terug, kaarsen doven, herinneringen vervagen", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1");
  S.at("p1", "toren", ROOMS.toren.web, { hold: true }); S.step(1.4);
  assert.ok(S.g.world.toren.webGoneUntil > S.t);
  const m = S.g.world.memory.gang;
  S.at("p1", "toren", { u: 0.1, v: 0.95 }); S.step(46);
  assert.ok(S.g.world.toren.webGoneUntil <= S.t, "web terug");
  assert.strictEqual(S.lastSt("p1").task, LeeGame.TEXT.task.torenWeb, "taak past zich aan");
  S.step(45);
  assert.ok(S.g.world.gang.candles.every((c) => c.litUntil <= S.t), "kaarsen uit");
  assert.ok(S.g.world.memory.gang < m, "herinnering vervaagt");
});

test("individueel: elke speler doet elke kamer zelf, ook als een ander ze al deed", () => {
  const S = sim(); for (const id of ["a", "b"]) { S.g.join(id); S.g.start(id); }
  playGang(S, "a");
  assert.strictEqual(S.lastSt("b").roomId, "gang", "b moet zelf nog");
  playGang(S, "b"); // kaarsen branden al: aantikken telt
  assert.strictEqual(S.lastSt("b").roomId, "toren");
  // web al weg door a: b kan meteen trekken
  playToren(S, "a");
  const r = ROOMS.toren.rope;
  S.aim("b", "toren", r.u, r.v, { hold: true }); S.step();
  for (let k = 1; k <= 12; k++) { S.aim("b", "toren", r.u, r.v + k * 0.02, { hold: true }); S.step(); }
  assert.strictEqual(S.lastSt("b").roomId, "slaapzaal");
});

test("herrichten laat je voortgang staan; opnieuw beginnen niet", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1");
  S.g.start("p1"); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "toren");
  S.g.again("p1"); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "gang");
  assert.deepStrictEqual(S.lastSt("p1").layers, []);
});

test("wegvallen en terugkomen: zelfde voortgang", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); playGang(S, "p1");
  S.g.leave("p1"); S.step(2);
  S.g.join("p1"); S.step();
  assert.strictEqual(S.lastSt("p1").roomId, "toren");
});

test("glasraam: blijft bewaard en loopt vol met kleuren", () => {
  const S = sim({ panes: ["#111111"] , cfg: { panes: 3 } });
  for (const [id, col] of [["a", "#aa0000"], ["b", "#00aa00"], ["c", "#0000aa"]]) {
    S.g.join(id, col); S.g.start(id);
    for (const f of [playGang, playToren, playSlaap, playKapel, playPoort]) f(S, id);
  }
  assert.deepStrictEqual(S.g.world.panes, ["#0000aa", "#aa0000", "#00aa00"], "vol: oudste stukje krijgt nieuwe kleur");
  assert.strictEqual(S.events.filter((e) => e.kind === "pane").length, 3);
});

test("lege ruimte: Lee valt in slaap", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step(1);
  assert.strictEqual(S.g.world.resting, false);
  S.g.leave("p1"); S.step(10);
  assert.strictEqual(S.g.world.resting, false, "nog even wakker");
  S.step(11);
  assert.strictEqual(S.g.world.resting, true);
  assert.strictEqual(S.events.filter((e) => e.kind === "rest").length, 1);
});

test("volledige run in ±3 minuten blijft haalbaar (som van de minimale handelingen)", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  const t0 = S.t;
  for (const f of [playGang, playToren, playSlaap, playKapel, playPoort]) f(S, "p1");
  assert.ok(S.lastSt("p1").done);
  const secs = (S.t - t0) / 1000;
  assert.ok(secs < 30, `pure handelingstijd ${secs.toFixed(1)} s laat ruim tijd om te zoeken en te lezen`);
});

test("gsm krijgt enkel een nieuwe toestand als er iets veranderd is", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1");
  S.aim("p1", "gang", 0.5, 0.5); S.step(2);
  assert.ok(S.phone("p1", "st").length <= 2, "geen spam");
});

test("voortgang bewaren en terugzetten (projectie herladen)", () => {
  const S = sim(); S.g.join("p1", "#aa0000"); S.g.start("p1"); playGang(S, "p1");
  S.at("p1", "toren", ROOMS.toren.web, { hold: true }); S.step(0.3);
  const snap = JSON.parse(JSON.stringify(S.g.snapshot()));
  const S2 = sim(); S2.g.restore(snap);
  S2.g.join("p1"); S2.step();
  assert.strictEqual(S2.lastSt("p1").roomId, "toren");
  assert.deepStrictEqual(S2.lastSt("p1").layers, ["licht"]);
  assert.strictEqual(S2.p("p1").color, "#aa0000");
  playToren(S2, "p1");
  assert.strictEqual(S2.lastSt("p1").roomId, "slaapzaal", "verder spelen na herstel");
  S2.g.restore({ players: [{ id: 5 }, { id: "x", room: 99 }] });
  assert.strictEqual(S2.p("x").room, 4, "rare waarden worden begrensd");
});

console.log(`✓ alle spel-tests geslaagd (${n})`);

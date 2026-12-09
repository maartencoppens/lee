// Test van de spellogica (public/lee-game.js) zonder gsm of projectie: npm test
// Speelt het hele verhaal ("foute herinneringen") na met virtuele spelers die richten, tikken en vasthouden.
const assert = require("assert");
const LeeGame = require("../public/lee-game.js");
const { ROOMS, CFG, ORDER, TEXT, FX_OF } = LeeGame;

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
  S.says = (id) => S.phone(id, "say").map((m) => m.text);
  S.fx = (name) => S.events.filter((e) => e.kind === "fx" && (!name || e.name === name));
  S.kinds = (kind) => S.events.filter((e) => e.kind === kind);
  S.sounds = () => S.events.filter((e) => e.kind === "sound").map((e) => e.name);
  S.p = (id) => g.players.get(id);
  return S;
}
// houd je vlam op de fout van je huidige kamer tot Lee kiest
// (aan de poort zonder sleutel: terug naar de slaapzaal en de sleutel nemen met een tik; dan het slot, dan het lokaal)
function fix(S, id) {
  const p = S.p(id), room = S.g.roomOf(p), t = S.g.targetOf(p);
  if (S.g.phaseOf(p) === "sleutel") { seeKey(S, id); S.tap(id); S.step(); return; }
  S.at(id, room, t, { hold: true }); S.step(CFG.fixS + 0.1);
  S.at(id, room, t, { hold: false }); S.step();
}
// de sleutel eerst in je bundel zien glinsteren (luikje open), dan tikken om hem te nemen
function seeKey(S, id) { S.at(id, "slaapzaal", ROOMS.slaapzaal.sleutel, { hold: true }); S.step(0.2); S.at(id, "slaapzaal", ROOMS.slaapzaal.sleutel); S.step(); }
function toPoort(S, id) { for (let i = 0; i < 4; i++) fix(S, id); }
function playAll(S, id) {
  toPoort(S, id); fix(S, id); fix(S, id); fix(S, id); // sleutel, slot, klas
  S.step(Object.values(CFG.climaxMs).reduce((a, b) => a + b, 0) / 1000 + 0.5);
}

let n = 0;
function test(name, fn) { fn(); n++; console.log("  ✓ " + name); }

test("start: Lee vraagt om hulp en haar twijfel over de gang staat op de gsm", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  assert.ok(S.says("p1").includes(TEXT.say.start));
  const st = S.lastSt("p1");
  assert.strictEqual(st.roomId, "gang"); assert.strictEqual(st.diary, TEXT.lee.gang); assert.strictEqual(st.task, "", "geen uitleg zolang je niet vastzit");
});

test("gang: vasthouden op de koude tl herstelt de herinnering, de tl gaat aan in de zaal en de kaarsen branden", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  assert.ok(!S.g.isFixed("gang"));
  fix(S, "p1");
  assert.strictEqual(S.g.roomOf(S.p("p1")), "toren", "door naar de toren");
  assert.ok(S.g.isFixed("gang"), "de gang klopt weer");
  assert.deepStrictEqual(S.fx("tl").map((e) => e.on), [true], "echte tl-buis aan");
  assert.ok(S.g.world.gang.candles.every((c) => c.litUntil > S.g.now()), "wandkaarsen branden");
  assert.ok(S.says("p1").includes(TEXT.fixed.gang), "Lee: zo was het");
  const ev = S.kinds("fixed")[0]; assert.strictEqual(ev.room, "gang"); assert.strictEqual(ev.fx, "tl");
  assert.strictEqual(S.lastSt("p1").diary, TEXT.lee.toren);
});

test("de fout vraagt vasthouden: tikken, ernaast schijnen of te kort houden herstelt niets", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  const w = ROOMS.gang.wrong;
  S.at("p1", "gang", w); S.tap("p1"); S.step(3);
  assert.strictEqual(S.g.roomOf(S.p("p1")), "gang", "enkel richten of tikken = niets");
  S.aim("p1", "gang", 0.5, 0.85, { hold: true }); S.step(3);
  assert.strictEqual(S.g.roomOf(S.p("p1")), "gang", "ernaast vasthouden = niets");
  S.aim("p1", "gang", 0.5, 0.85); S.step();
  S.at("p1", "gang", w, { hold: true }); S.step(CFG.fixS * 0.6);
  assert.ok(S.p("p1").progress > 0.5 && S.g.world.rooms.gang.doubt > 0.5, "Lee twijfelt (projectie laat het beeld flikkeren)");
  S.at("p1", "gang", w, { hold: false }); S.step(2);
  assert.strictEqual(S.p("p1").progress, 0, "loslaten: de twijfel zakt weer");
  assert.strictEqual(S.g.roomOf(S.p("p1")), "gang");
});

test("de zoem (geluid) wordt sterker als je dichterbij komt; de gsm reageert pas als de bundel er precies op valt", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.aim("p1", "gang", 0.9, 0.9); S.step(0.3); const far = S.p("p1").hint;
  S.at("p1", "gang", ROOMS.gang.wrong); S.step(0.3); const near = S.p("p1").hint;
  assert.ok(near === 1 && far < 0.5, `ver ${far}, dichtbij ${near}`);
  assert.ok(S.phone("p1", "hint").every((m) => m.v === 0), "met het luikje dicht: nog geen koude vonk");
  S.at("p1", "gang", ROOMS.gang.wrong, { hold: true }); S.step(0.3);
  const hints = S.phone("p1", "hint"); assert.ok(hints.length >= 2 && hints[hints.length - 1].v === 1);
  assert.ok(hints.every((m) => m.v === 0 || m.v === 1), "de gsm krijgt geen warm/koud, enkel raak of niet");
  S.aim("p1", "toren", 0.5, 0.5); S.step(0.3);
  assert.strictEqual(S.p("p1").hint, 0, "in een andere scherf voel je niets");
});

test("elke kamer haalt een ander voorwerp naar de echte zaal: tl, bel, nachtlamp, spot", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  toPoort(S, "p1");
  assert.deepStrictEqual(S.kinds("fixed").map((e) => [e.room, e.fx]), [["gang", "tl"], ["toren", "bel"], ["slaapzaal", "nachtlamp"], ["kapel", "spot"]]);
  for (const n of ["tl", "nachtlamp", "spot"]) assert.ok(S.g.world.fx[n] > S.g.now(), `${n} staat aan`);
  assert.ok(S.fx("bel").some((e) => e.on), "de schoolbel rinkelt");
  assert.strictEqual(S.g.roomOf(S.p("p1")), "poort");
  assert.strictEqual(S.lastSt("p1").diary, TEXT.lee.poortSleutel);
});

test("kapel: herstellen kleurt één stukje glasraam in jouw kleur, en je vlam krijgt jouw kleur", () => {
  const S = sim(); S.g.join("p1", "#3366ff"); S.g.start("p1"); S.step();
  for (let i = 0; i < 3; i++) fix(S, "p1");
  assert.strictEqual(S.g.world.panes.length, 0);
  fix(S, "p1");
  assert.deepStrictEqual(S.g.world.panes, ["#3366ff"]);
  assert.strictEqual(S.p("p1").pane, 0);
  assert.ok(S.lastSt("p1").colored, "vlam in jouw kleur");
  assert.ok(S.g.world.kapel.altar.every((c) => c.litUntil > S.g.now()), "altaarkaarsen branden (aansteekpunt)");
  assert.strictEqual(CFG.panes, ROOMS.kapel.panes.length, "één bezoeker per stukje glas");
});

test("poort: op slot; de sleutel hangt in de slaapzaal (terug zoeken), tik erop (naar je gsm), draai hem om in het slot", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  toPoort(S, "p1");
  assert.strictEqual(S.g.phaseOf(S.p("p1")), "sleutel");
  assert.strictEqual(S.g.targetShard(S.p("p1")), "slaapzaal", "de sleutel ligt niet aan de poort");
  S.at("p1", "poort", ROOMS.poort.slot, { hold: true }); S.step(CFG.fixS + 0.2);
  assert.ok(!S.p("p1").poortOpen, "zonder sleutel gaat het slot niet open");
  assert.ok(S.says("p1").includes(TEXT.locked) && S.sounds().includes("rammel"), "het slot rammelt: op slot");
  assert.strictEqual(S.p("p1").misses, 0, "proberen is geen foute gok");
  S.at("p1", "poort", ROOMS.poort.slot); S.step();
  S.at("p1", "poort", ROOMS.poort.slot, { hold: true }); S.step(0.2); S.at("p1", "poort", ROOMS.poort.slot); S.step();
  assert.ok(S.says("p1").includes(TEXT.near.poortSleutel), "tweede keer: Lee herinnert zich waar de sleutel hing");
  S.aim("p1", "slaapzaal", 0.5, 0.5); S.tap("p1"); assert.ok(!S.p("p1").hasKey, "naast de sleutel tikken helpt niet");
  seeKey(S, "p1"); S.tap("p1");
  assert.ok(S.p("p1").hasKey && S.lastSt("p1").key, "de sleutel zit op je gsm");
  assert.ok(S.kinds("key").length === 1 && S.g.world.poort.keyGoneUntil > S.g.now(), "weg van het bed");
  assert.strictEqual(S.lastSt("p1").diary, TEXT.lee.poortSlot);
  S.at("p1", "poort", ROOMS.poort.slot, { hold: true }); S.step(CFG.fixS / 2);
  assert.ok(S.g.world.poort.turn > 0.3 && !S.p("p1").poortOpen, "de sleutel draait al half om");
  S.step(CFG.fixS / 2 + 0.1); S.at("p1", "poort", ROOMS.poort.slot); S.step();
  assert.ok(S.p("p1").poortOpen && !S.p("p1").hasKey && S.kinds("poortOpen").length === 1, "poort open, de sleutel zit in het slot");
  assert.strictEqual(S.g.phaseOf(S.p("p1")), "klas");
  assert.strictEqual(S.lastSt("p1").diary, TEXT.lee.poortKlas);
  assert.ok(S.g.world.poort.openUntil > S.g.now());
  assert.ok(!S.g.world.climax, "nog geen climax");
});

test("wie de sleutel onderweg al ziet, neemt hem mee: aan de poort meteen het slot", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  fix(S, "p1"); // in de toren, maar je kijkt al eens rond in de slaapzaal
  seeKey(S, "p1"); S.tap("p1");
  assert.ok(S.p("p1").hasKey && S.g.roomOf(S.p("p1")) === "toren");
  assert.ok(S.says("p1").includes(TEXT.fixed.poortSleutel));
  for (let i = 0; i < 3; i++) fix(S, "p1");
  assert.strictEqual(S.g.phaseOf(S.p("p1")), "slot");
  assert.strictEqual(S.lastSt("p1").diary, TEXT.lee.poortSlot);
});

test("climax: het lokaal eruit → alles aan → overbelasting → zwart (alles uit) → terug in kaarslicht → einde", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  toPoort(S, "p1"); fix(S, "p1"); fix(S, "p1");
  S.events.length = 0;
  fix(S, "p1");
  assert.strictEqual(S.g.world.climax.phase, "vol");
  assert.ok(S.fx("lamp").some((e) => e.on), "de grote lamp gaat aan");
  for (const n of ["tl", "nachtlamp", "spot", "lamp"]) assert.ok(S.g.world.fx[n] > S.g.now(), `alles van vandaag staat aan: ${n}`);
  const M = CFG.climaxMs;
  S.step(M.vol / 1000 + 0.05);
  assert.strictEqual(S.g.world.climax.phase, "overbelast");
  assert.ok(S.says("p1").includes(TEXT.climax.overbelast));
  S.step(M.overbelast / 1000 + 0.05);
  assert.strictEqual(S.g.world.climax.phase, "zwart");
  assert.strictEqual(S.kinds("blackout").length, 1);
  for (const n of ["tl", "nachtlamp", "spot", "lamp"]) { assert.strictEqual(S.g.world.fx[n], 0, `${n} uit`); assert.ok(S.fx(n).some((e) => !e.on), `fx ${n} uit gestuurd`); }
  assert.ok(ORDER.every((k) => !S.g.isFixed(k)), "black-out: geen enkele herinnering");
  S.step(M.zwart / 1000 + 0.05);
  assert.strictEqual(S.g.world.climax.phase, "terug");
  assert.strictEqual(S.g.world.restored, 1, "de muur is blijvend een beetje meer hersteld");
  assert.ok(ORDER.every((k) => S.g.isFixed(k)), "alle herinneringen keren terug, juist");
  S.step(M.terug / 1000 + 0.1);
  assert.ok(S.says("p1").includes(TEXT.climax.terug1) && S.says("p1").includes(TEXT.climax.terug2), "Lee: beter, nog niet juist");
  assert.strictEqual(S.g.world.climax, null);
  assert.ok(S.p("p1").done);
  const end = S.phone("p1", "end")[0];
  assert.deepStrictEqual(end.lines, TEXT.end); assert.strictEqual(end.restored, 1); assert.strictEqual(end.pane, 0);
  assert.deepStrictEqual(S.kinds("climax").map((e) => e.phase), ["vol", "overbelast", "zwart", "terug", "klaar"]);
});

test("climax treft iedereen: tijdens overbelasting en black-out staat het spel van anderen even stil", () => {
  const S = sim(); for (const id of ["p1", "p2"]) { S.g.join(id); S.g.start(id); } S.step();
  toPoort(S, "p1"); fix(S, "p1"); fix(S, "p1"); fix(S, "p1");
  S.step(CFG.climaxMs.vol / 1000 + 0.05);
  assert.strictEqual(S.g.world.climax.phase, "overbelast");
  S.at("p2", "gang", ROOMS.gang.wrong, { hold: true }); S.step(CFG.fixS + 0.5);
  assert.strictEqual(S.g.roomOf(S.p("p2")), "gang", "p2 kan even niets herstellen");
  assert.strictEqual(S.lastSt("p2").task, "", "geen wacht-tekst: de kortsluiting hoort bij het verhaal");
  assert.strictEqual(S.lastSt("p2").diary, TEXT.climax.overbelast, "Lee raakt ook op de gsm van p2 overbelast");
  assert.strictEqual(S.lastSt("p2").climax, "overbelast");
  S.step((CFG.climaxMs.overbelast + CFG.climaxMs.zwart) / 1000);
  assert.strictEqual(S.g.world.climax.phase, "terug");
  S.at("p2", "gang", ROOMS.gang.wrong); S.step(0.2); // luikje even los
  S.at("p2", "gang", ROOMS.gang.wrong, { hold: true }); S.step(CFG.fixS + 0.1);
  assert.strictEqual(S.g.roomOf(S.p("p2")), "toren", "daarna speelt p2 gewoon verder");
});

test("twee bezoekers aan de poort: de tweede wacht tot de climax van de eerste voorbij is", () => {
  const S = sim(); for (const id of ["p1", "p2"]) { S.g.join(id); S.g.start(id); } S.step();
  toPoort(S, "p1"); toPoort(S, "p2"); fix(S, "p1"); fix(S, "p1");
  assert.ok(S.p("p2").poortOpen, "de poort is ook voor p2 open: p2 slaat sleutel en slot over");
  fix(S, "p1"); assert.strictEqual(S.g.world.climax.id, "p1");
  S.at("p2", "poort", ROOMS.poort.klas, { hold: true }); S.step(CFG.fixS + 0.5);
  assert.strictEqual(S.g.world.climax.id, "p1", "geen tweede climax tegelijk");
  S.at("p2", "poort", ROOMS.poort.klas);
  S.step(Object.values(CFG.climaxMs).reduce((a, b) => a + b, 0) / 1000);
  assert.ok(S.p("p1").done && !S.g.world.climax);
  fix(S, "p2"); assert.strictEqual(S.g.world.climax.id, "p2", "nu is het de beurt aan p2");
});

test("individueel: wie een kamer binnenkomt die net hersteld is, ziet Lee weer vergeten", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  fix(S, "p1"); assert.ok(S.g.isFixed("gang"));
  S.g.join("p2"); S.g.start("p2"); S.step();
  S.step(CFG.forgetOnEnterMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("gang"), "de fout glipt terug voor p2");
  fix(S, "p2"); assert.strictEqual(S.g.roomOf(S.p("p2")), "toren");
});

test("samen in één kamer: herstelt de ene, dan ziet de andere de fout snel terugkomen", () => {
  const S = sim(); for (const id of ["p1", "p2"]) { S.g.join(id); S.g.start(id); } S.step();
  fix(S, "p1"); assert.ok(S.g.isFixed("gang"), "eerst even juist (p2 ziet wat er gebeurde)");
  S.step(CFG.sharedFixMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("gang"), "daarna is de tl terug voor p2");
  fix(S, "p2"); assert.strictEqual(S.g.roomOf(S.p("p2")), "toren");
  assert.ok(S.g.isFixed("gang"), "nu niemand meer in de gang speelt, blijft ze juist");
  S.step(CFG.sharedFixMs / 1000 + 1);
  assert.ok(S.g.isFixed("gang"));
});

test("vier spelers verspreid over de muur spelen elk hun eigen verhaal uit", () => {
  const S = sim(), ids = ["p1", "p2", "p3", "p4"];
  for (const id of ids) { S.g.join(id); S.g.start(id); } S.step();
  // p1 loopt voor, p2 en p3 samen in de gang, p4 komt later
  fix(S, "p1"); fix(S, "p1");
  S.step(CFG.sharedFixMs / 1000 + 0.1);
  for (let r = 0; r < 4; r++) for (const id of ids) if (r < 2 || id !== "p1") fix(S, id);
  for (const id of ids) assert.strictEqual(S.g.roomOf(S.p(id)), "poort", id + " staat aan de poort");
  // om de beurt de climax
  for (const id of ids) {
    S.step(Object.values(CFG.climaxMs).reduce((a, b) => a + b, 0) / 1000 + 0.5);
    if (S.p(id).done) continue;
    while (!S.p(id).poortOpen) fix(S, id);
    fix(S, id); assert.strictEqual(S.g.world.climax && S.g.world.climax.id, id, id + " krijgt zijn climax");
  }
  S.step(Object.values(CFG.climaxMs).reduce((a, b) => a + b, 0) / 1000 + 0.5);
  for (const id of ids) assert.ok(S.p(id).done, id + " is klaar");
  assert.strictEqual(S.g.world.restored, 4);
});

test("na iemands climax ziet wie nog in een kamer speelt de fout weer, en wie aan het lokaal zat de open poort", () => {
  const S = sim(); for (const id of ["p1", "p2", "p3"]) { S.g.join(id); S.g.start(id); } S.step();
  toPoort(S, "p1"); toPoort(S, "p3"); fix(S, "p1"); fix(S, "p1"); fix(S, "p1"); // p3 staat mee aan de open poort
  S.step(Object.values(CFG.climaxMs).reduce((a, b) => a + b, 0) / 1000 + 0.1);
  assert.ok(S.p("p1").done);
  S.step(CFG.sharedFixMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("gang"), "de gang twijfelt weer voor p2");
  assert.ok(S.g.world.poort.openUntil > S.g.now() && !S.g.world.poort.klasGone, "het lokaal staat er weer voor p3");
  fix(S, "p3"); assert.strictEqual(S.g.world.climax.id, "p3");
});

test("zoeken: Lee kijkt enkel mee als je je licht stilhoudt", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.at("p1", "gang", ROOMS.gang.wrong, { hold: true, speed: 1.2 }); S.step(CFG.fixS + 0.5);
  assert.strictEqual(S.g.roomOf(S.p("p1")), "gang", "al bewegend herstel je niets");
  assert.strictEqual(S.p("p1").progress, 0);
  S.at("p1", "gang", ROOMS.gang.wrong); S.step(); // even los
  S.at("p1", "gang", ROOMS.gang.wrong, { hold: true }); S.step(CFG.fixS + 0.1);
  assert.strictEqual(S.g.roomOf(S.p("p1")), "toren", "stil: Lee kiest");
});

test("gokken kost iets: stil vasthouden op iets dat klopt, Lee zegt nee (je kaars dooft nooit)", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  const guess = () => { S.aim("p1", "gang", 0.2, 0.85, { hold: true }); S.step(CFG.missS + 0.1); S.aim("p1", "gang", 0.2, 0.85); S.step(); };
  guess(); assert.strictEqual(S.p("p1").misses, 1); assert.ok(S.says("p1").includes(TEXT.miss[0]));
  assert.strictEqual(S.phone("p1", "miss").length, 1, "de gsm sputtert");
  S.aim("p1", "gang", 0.2, 0.85, { hold: true }); S.step(CFG.missS * 3.5);
  assert.strictEqual(S.p("p1").misses, 2, "blijven liggen telt maar één keer: eerst loslaten");
  S.aim("p1", "gang", 0.2, 0.85); S.step();
  for (let i = 0; i < 4; i++) guess();
  assert.ok(S.p("p1").lit, "na veel foute gokken brandt je kaars nog");
  assert.ok(S.says("p1").includes(TEXT.miss[2]), "Lee wisselt haar antwoord af");
  fix(S, "p1"); assert.strictEqual(S.g.roomOf(S.p("p1")), "toren", "en je kan gewoon verder");
  // vlak naast de fout is geen gok, en een gok in een andere scherf ook niet
  const S2 = sim(); S2.g.join("p1"); S2.g.start("p1"); S2.step();
  S2.aim("p1", "gang", ROOMS.gang.wrong.u + ROOMS.gang.wrong.r + 0.07, ROOMS.gang.wrong.v, { hold: true }); S2.step(CFG.missS + 0.3);
  S2.aim("p1", "kapel", 0.5, 0.5, { hold: true }); S2.step(CFG.missS + 0.3);
  assert.strictEqual(S2.p("p1").misses, 0);
});

test("de lantaarn: dicht = brede gloed zonder koud licht, open (h) = smalle bundel die het toont; geen hitte", () => {
  assert.ok(CFG.slitScale > 1 && CFG.beamScale < 1 && CFG.beamScale < CFG.slitScale, "gloed breed, bundel smal");
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.at("p1", "gang", ROOMS.gang.wrong); S.step(CFG.fixS + 0.5);
  let hints = S.phone("p1", "hint");
  assert.ok(!hints.length || hints[hints.length - 1].v === 0, "in de dichte gloed zie je het koude licht niet");
  assert.strictEqual(S.g.roomOf(S.p("p1")), "gang", "met een dicht luikje laat je Lee niets zien");
  S.aim("p1", "gang", 0.85, 0.85, { hold: true, speed: 1 }); S.step(12);
  assert.ok(S.p("p1").beamOpen, "lang open: het luikje blijft open (geen hitte)");
  S.at("p1", "gang", ROOMS.gang.wrong, { hold: true }); S.step(0.3);
  hints = S.phone("p1", "hint"); assert.strictEqual(hints[hints.length - 1].v, 1, "in de bundel zie je het koude licht");
  S.step(CFG.fixS);
  assert.strictEqual(S.g.roomOf(S.p("p1")), "toren", "open op de fout = Lee kiest");
});

test("nooit het luikje geopend: na openNudgeMs vraagt Lee het één keer", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.aim("p1", "gang", 0.5, 0.5); S.step(CFG.openNudgeMs / 1000 + 0.2);
  assert.ok(S.says("p1").includes(TEXT.say.lantaarn));
  S.step(CFG.openNudgeMs / 1000 + 0.2);
  assert.strictEqual(S.says("p1").filter((t) => t === TEXT.say.lantaarn).length, 1, "maar één keer");
  const S2 = sim(); S2.g.join("p1"); S2.g.start("p1"); S2.step();
  S2.aim("p1", "gang", 0.5, 0.5, { hold: true }); S2.step(0.2); S2.aim("p1", "gang", 0.5, 0.5); S2.step(CFG.openNudgeMs / 1000 + 0.2);
  assert.ok(!S2.says("p1").includes(TEXT.say.lantaarn), "wie al opende, krijgt geen vraag");
});

test("de sleutel is verstopt: tikken helpt pas als je hem in je bundel zag glinsteren", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.at("p1", "slaapzaal", ROOMS.slaapzaal.sleutel); S.step(); S.tap("p1");
  assert.ok(!S.p("p1").hasKey, "enkel met de gloed op de sleutel tikken: niets");
  seeKey(S, "p1"); S.tap("p1"); assert.ok(S.p("p1").hasKey, "gezien in de bundel, dan tikken: genomen");
  const S2 = sim(); S2.g.join("p1"); S2.g.start("p1"); S2.step();
  seeKey(S2, "p1"); S2.step(CFG.keySeenMs / 1000 + 0.5); S2.tap("p1");
  assert.ok(!S2.p("p1").hasKey, "te lang geleden gezien: opnieuw met de bundel zoeken");
});

test("de sleutel: wie hem neemt, laat het bed even leeg; wie nog zoekt, ziet hem snel terug", () => {
  const S = sim(); for (const id of ["p1", "p2"]) { S.g.join(id); S.g.start(id); } S.step();
  seeKey(S, "p1"); S.tap("p1"); assert.ok(S.p("p1").hasKey);
  seeKey(S, "p2"); S.tap("p2"); assert.ok(!S.p("p2").hasKey, "even weg");
  S.step(CFG.sharedFixMs / 1000 + 0.1);
  seeKey(S, "p2"); S.tap("p2"); assert.ok(S.p("p2").hasKey, "hangt er weer voor p2");
});

test("donker: een kamer die Lee vergeet, zakt snel terug in het donker", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.at("p1", "gang", ROOMS.gang.wrong); S.step(3);
  assert.strictEqual(S.g.world.memory.gang, 0, "kijken alleen maakt de herinnering niet helderder");
  fix(S, "p1"); assert.ok(S.g.world.memory.gang > 0.9);
  S.step(CFG.fixedShowMs / 1000 + 2);
  assert.strictEqual(S.g.world.memory.gang, 0);
});

test("Lee vergeet: een herstelde herinnering blijft niet eeuwig juist", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  fix(S, "p1"); S.step(CFG.fixedShowMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("gang"));
});

test("je kaars dooft nooit: snel bewegen mag, er is niets om opnieuw aan te steken", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  S.aim("p1", "gang", 0.5, 0.8, { speed: 8 }); S.step(2);
  assert.ok(S.p("p1").lit, "na snel zwaaien brandt je kaars nog");
  assert.strictEqual(S.lastSt("p1").task, "", "geen uitleg over aansteken");
  assert.ok(!("relight" in TEXT.task) && !("snuffSpeed" in CFG), "aansteken en doven bestaan niet meer");
});

test("vastlopen: de fout wordt duidelijker, en pas op niveau 3 staat er uitleg op de gsm", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  const mem = () => S.kinds("memory").map((e) => [e.room, e.phase, e.level]);
  assert.deepStrictEqual(mem(), [["gang", "fout", 0]]);
  S.aim("p1", "gang", 0.5, 0.9);
  const G = CFG.helpGangMs;
  S.step(G[0] / 1000 + 0.1); assert.strictEqual(S.p("p1").help, 1);
  assert.ok(S.says("p1").includes(TEXT.near.gang), "niveau 1: Lee herinnert zich iets preciezer");
  S.step((G[1] - G[0]) / 1000); assert.strictEqual(S.p("p1").help, 2);
  assert.strictEqual(S.lastSt("p1").task, "", "nog geen uitleg");
  S.step((G[2] - G[1]) / 1000); assert.strictEqual(S.p("p1").help, 3);
  assert.strictEqual(S.lastSt("p1").task, TEXT.task.gang, "niveau 3: letterlijke uitleg");
  fix(S, "p1");
  assert.strictEqual(S.p("p1").help, 0); assert.strictEqual(S.lastSt("p1").task, "", "nieuwe kamer: opnieuw zonder uitleg");
  assert.deepStrictEqual(mem().slice(-1), [["toren", "fout", 0]]);
});

test("het glasraam loopt vol; is het vol, dan krijgt het oudste stukje de nieuwe kleur", () => {
  const panes = Array.from({ length: CFG.panes }, (_, i) => "#00000" + (i % 10));
  const S = sim({ panes }); S.g.join("p1", "#ff0000"); S.g.start("p1"); S.step();
  for (let i = 0; i < 4; i++) fix(S, "p1");
  assert.strictEqual(S.g.world.panes.length, CFG.panes);
  assert.strictEqual(S.g.world.panes[0], "#ff0000");
});

test("herstelde muur telt verder over herstarts (restored) en wordt bij elk einde groter", () => {
  const S = sim({ restored: 7 }); S.g.join("p1"); S.g.start("p1"); S.step();
  playAll(S, "p1");
  assert.strictEqual(S.g.world.restored, 8);
  assert.deepStrictEqual(S.kinds("restored").map((e) => e.n), [8]);
});

test("'Nog eens' begint opnieuw in de gang", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step(); playAll(S, "p1");
  assert.ok(S.p("p1").done);
  S.g.again("p1"); S.step();
  assert.ok(!S.p("p1").done && S.g.roomOf(S.p("p1")) === "gang" && S.p("p1").pane === -1);
});

test("ofwel op de muur, ofwel in de zaal: vergeet Lee de kamer, dan gaat het echte voorwerp uit", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  fix(S, "p1"); assert.ok(S.g.world.fx.tl > S.g.now(), "tl aan");
  S.g.join("p2"); S.g.start("p2"); S.step(CFG.forgetOnEnterMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("gang") && !(S.g.world.fx.tl > S.g.now()), "p2 komt binnen: de tl hangt weer op de muur, de echte is uit");
  fix(S, "p2"); assert.ok(S.g.world.fx.tl > S.g.now(), "p2 haalt hem er zelf uit: de echte tl gaat weer aan");
  assert.deepStrictEqual(S.fx("tl").map((e) => e.on), [true, false, true]);
  S.step(CFG.fixedShowMs / 1000 + 0.1);
  assert.ok(!(S.g.world.fx.tl > S.g.now()), "Lee vergeet na fixedShowMs: tl uit");
});

test("admin panel: testFix toont een kamer hersteld en zet het echte voorwerp aan, zonder speler", () => {
  const S = sim(); S.step();
  assert.ok(S.g.testFix("kapel"), "kapel hersteld");
  assert.ok(S.g.isFixed("kapel") && S.g.world.fx.spot > S.g.now(), "kapel juist, spot aan");
  assert.strictEqual(S.g.world.panes.length, 0, "geen stukje glasraam (geen bezoeker)");
  assert.ok(!S.g.testFix("bestaat-niet"), "onbekende kamer: niets");
  S.step(CFG.fixedShowMs / 1000 + 0.1);
  assert.ok(!S.g.isFixed("kapel") && !(S.g.world.fx.spot > S.g.now()), "daarna vergeet Lee weer: spot uit");
});

test("na de kortsluiting blijft alles van vandaag uit, ook al keren de herinneringen terug", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  playAll(S, "p1");
  for (const n of ["tl", "nachtlamp", "spot", "lamp"]) assert.ok(!(S.g.world.fx[n] > S.g.now()), n + " blijft uit");
});

test("vangnet: een echt voorwerp gaat na fxOnMs vanzelf uit", () => {
  const S = sim({ cfg: { shardAspect: 4 / 3, fxOnMs: 5000 } }); S.g.join("p1"); S.g.start("p1"); S.step();
  fix(S, "p1"); S.step(5.2);
  assert.deepStrictEqual(S.fx("tl").map((e) => e.on), [true, false]);
});

test("rust: niemand meer in het spel → Lee slaapt", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step(); S.g.leave("p1");
  S.step(CFG.restAfterMs / 1000 + 0.2);
  assert.ok(S.g.world.resting && S.kinds("rest").length === 1);
});

test("na het einde: wie klaar is houdt Lee niet wakker, en opnieuw aansteken begint een nieuwe run", () => {
  const S = sim(); S.g.join("p1"); S.g.start("p1"); S.step();
  playAll(S, "p1"); S.step(1);
  assert.ok(S.p("p1").done && S.p("p1").active, "klaar, gsm nog verbonden");
  S.step(CFG.restAfterMs / 1000 + 0.5);
  assert.ok(S.g.world.resting, "Lee valt in slaap, ook al staat de gsm nog op het eindscherm");
  S.g.start("p1"); S.step();
  assert.ok(!S.p("p1").done && S.p("p1").started && S.g.roomOf(S.p("p1")) === "gang", "opnieuw de kaars aansteken: terug in de gang");
  assert.ok(!S.g.world.resting, "Lee wordt weer wakker");
});

test("snapshot/restore: projectie herladen houdt de voortgang", () => {
  const S = sim(); S.g.join("p1", "#123456"); S.g.start("p1"); S.step(); for (let i = 0; i < 4; i++) fix(S, "p1");
  const snap = JSON.parse(JSON.stringify(S.g.snapshot()));
  const S2 = sim(); S2.g.restore(snap); S2.g.join("p1"); S2.step();
  assert.strictEqual(S2.g.roomOf(S2.p("p1")), "poort"); assert.strictEqual(S2.p("p1").pane, 0); assert.ok(S2.p("p1").colored);
  S2.g.restore({ players: [{ id: 5 }, { id: "x", room: 99 }, null] });
  assert.strictEqual(S2.p("x").room, 4, "rare waarden worden begrensd");
});

test("plekken: elke fout ligt in haar scherf en is groot genoeg om te raken", () => {
  for (const room of ORDER) {
    const w = room === "poort" ? ROOMS.poort.slot : ROOMS[room].wrong;
    if (room === "poort") for (const el of [ROOMS.slaapzaal.sleutel, ROOMS.poort.slot, ROOMS.poort.klas]) assert.ok(el.u > 0.05 && el.u < 0.95 && el.v > 0.05 && el.v < 0.95, "poort: " + el.kind);
    assert.ok(w && w.u > 0.05 && w.u < 0.95 && w.v > 0.05 && w.v < 0.95, room);
    assert.ok(w.r + CFG.assist >= 0.1, `${room}: raakbaar`);
    assert.ok(FX_OF[room], `${room}: heeft een echt voorwerp`);
  }
});

console.log(`✓ alle spel-tests geslaagd (${n})`);

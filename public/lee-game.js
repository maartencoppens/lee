// Spellogica van Lee: de verhaallijn, de kamers en de vlam van elke speler.
// Puur JavaScript zonder tekenen of netwerk, zodat het in de browser (window.LeeGame) en in Node
// (require, voor test/game-test.js) hetzelfde werkt.
//
// Verhaal (v2, "foute herinneringen"): Lee, het gebouw, haalt de tijden door elkaar. In haar herinneringen
// aan het klooster zitten dingen van de school van nu: koud, wit, elektrisch licht. Met je kaars zoek je wat
// niet klopt en houd je er je vlam op. Lee twijfelt, kiest, en het ding verlaat de herinnering: het gaat aan
// in de echte zaal (tl, schoolbel, nachtlampje, spot, lamp). Achter de poort zit een heel klaslokaal van vandaag.
// Als dat er ook uit is, staat alles van nu aan, en dan valt de stroom uit (de climax). Daarna keren de
// herinneringen terug in kaarslicht: beter, maar niet heel. Elke bezoeker die het einde haalt, herstelt
// de muur blijvend een beetje meer.
//
// Coördinaten: elke scherf heeft eigen coördinaten u (0..1 over de breedte) en v (0..1 over de hoogte).
// Afstanden en stralen (r) rekenen in scherfbreedtes. De projectie zet de lamp om naar { shard, u, v }.
(function (root) {
  "use strict";

  // Volgorde van het verhaal = volgorde op de muur (links → rechts).
  const ORDER = ["gang", "toren", "slaapzaal", "kapel", "poort"];
  const WALL = ["gang", "toren", "slaapzaal", "kapel", "poort"];
  const NAMES = { gang: "Kloostergang", toren: "Klokkentoren", slaapzaal: "Slaapzaal", kapel: "Kapel", poort: "Poort" };
  // welk echt voorwerp in de zaal aangaat als je de fout uit die kamer haalt
  const FX_OF = { gang: "tl", toren: "bel", slaapzaal: "nachtlamp", kapel: "spot", poort: "lamp" };
  const FX_NAMES = ["tl", "bel", "nachtlamp", "spot", "lamp"];
  // de climax, in volgorde (duur in CFG)
  const CLIMAX = ["vol", "overbelast", "zwart", "terug"];

  // Alle instelbare tijden en afstanden op één plek.
  const CFG = {
    shardAspect: 4 / 3,     // hoogte / breedte van een scherf (de projectie geeft de echte waarde door)
    assist: 0.06,           // aim-assist: zoveel scherfbreedte extra rond elk voorwerp
    snuffSpeed: 2.2,        // lampsnelheid (schermbreedtes per seconde) waarboven je kaars dooft…
    snuffTime: 0.25,        // …als je zo lang (s) te snel blijft bewegen
    relightDist: 0.06,      // afstand (schermbreedte) om je kaars aan een andere vlam aan te steken
    fixS: 2.0,              // zo lang (s) je vlam op een fout houden tot Lee kiest
    fixDecay: 0.7,          // zo snel zakt de twijfel weer als je loslaat (per s)
    fixedShowMs: 30000,     // zo lang blijft een herstelde herinnering juist (daarna vergeet Lee weer)
    forgetOnEnterMs: 1500,  // komt er iemand nieuw in de kamer, dan glipt de fout na zoveel ms terug
    sharedFixMs: 2500,      // speelt er nog iemand anders in die kamer, dan blijft de herinnering maar zo kort juist
    candleBurnMs: 90000,    // zo lang branden de wandkaarsen (gang) en altaarkaarsen (kapel) na een fix
    fxOnMs: 180000,         // vangnet: een echt voorwerp gaat sowieso uit na zoveel ms
    hintEveryMs: 120,       // "hoe dicht ben je bij de fout" naar de gsm hoogstens zo vaak
    hintRange: 0.55,        // vanaf deze afstand (scherfbreedte) begint je vlam het koude licht te voelen
    // climax (ms per fase): alles aan → overbelasting → zwart → terug in kaarslicht → eindscherm
    climaxMs: { vol: 2500, overbelast: 3000, zwart: 3500, terug: 7000 },
    restoreFull: 30,        // na zoveel bezoekers is de muur zo goed als heel (er blijft altijd een zweem)
    restAfterMs: 20000,     // geen spelers meer: na zoveel tijd valt Lee in slaap
    // hulp als je vastzit (ms zonder vooruitgang tot niveau 1 / 2 / 3): de fout flikkert en zoemt harder,
    // en pas op niveau 3 staat er een letterlijke uitleg op de gsm
    helpMs: [6000, 12000, 20000],
    helpGangMs: [4000, 8000, 13000], // de gang leert de regel: daar sneller
    helpRepeatMs: 14000,
    panes: 21,              // aantal stukjes in het glasraam (= ROOMS.kapel.panes.length, wordt onderaan gezet)
  };

  // Plaats van alles in de scherven (u, v) en de straal (r, in scherfbreedte).
  // wrong = de fout uit het heden in elke kamer (het koude, witte ding), op het voorwerp in <kamer>-fout.jpg
  // (controleer met L + O op de projectie). De eerste twee zijn duidelijk (de regel leren), daarna steeds
  // kleiner en subtieler. glow = hoe sterk de projectie er nog een koude gloed bij tekent (1 = vol).
  const ROOMS = {
    // public/shards/gang.jpg: wandkaarsen op geschilderde houders, rode lantaarn achteraan
    gang: {
      wrong: { u: 0.507, v: 0.176, r: 0.13, kind: "tl" },        // tl-armatuur tegen de balken (gang-fout.jpg)
      godslamp: { u: 0.519, v: 0.431, r: 0.06 },               // brandt altijd: hier steek je je kaars opnieuw aan
      candles: [                                               // lichten op als de gang hersteld is
        { u: 0.220, v: 0.440, r: 0.08, wick: { u: 0.220, v: 0.412 }, s: 1 },
        { u: 0.397, v: 0.490, r: 0.05, wick: { u: 0.397, v: 0.477 }, s: 0.45 },
        { u: 0.676, v: 0.500, r: 0.05, wick: { u: 0.676, v: 0.488 }, s: 0.45 },
        { u: 0.895, v: 0.455, r: 0.08, wick: { u: 0.895, v: 0.430 }, s: 1 },
      ],
    },
    // public/shards/toren.jpg: klok bovenaan in het midden
    toren: {
      wrong: { u: 0.723, v: 0.086, r: 0.06, kind: "schoolbel" }, // rode elektrische schoolbel tegen de balk (toren-fout.jpg)
      bell: { u: 0.568, v: 0.267, r: 0.17 },
    },
    // public/shards/slaapzaal.jpg: bedden links en rechts, raam achteraan
    slaapzaal: {
      wrong: { u: 0.154, v: 0.56, r: 0.06, kind: "ledkaars", glow: 0.6 }, // het kaarsje bij het bed links is een led-kaarsje, met koud licht op muur en kussen (slaapzaal-fout.jpg)
      window: { u: 0.68, v: 0.36, r: 0.18 },
    },
    // public/shards/kapel.jpg (versie 6/12): raam met drie spitse lancetten boven een altaar met drie kaarsen
    kapel: {
      wrong: { u: 0.318, v: 0.118, r: 0.07, kind: "spot", glow: 0.5 }, // moderne spot onder de balk, koude bundel op het altaar (kapel-fout.jpg)
      glass: { u: 0.503, v: 0.40, r: 0.17 },
      altar: [
        { u: 0.425, v: 0.64, r: 0.05, wick: { u: 0.425, v: 0.618 } },
        { u: 0.502, v: 0.63, r: 0.05, wick: { u: 0.502, v: 0.603 } },
        { u: 0.580, v: 0.64, r: 0.05, wick: { u: 0.580, v: 0.617 } },
      ],
      // de stukjes glas die de kleur van een bezoeker krijgen (u,v-hoekpunten), van onder naar boven:
      // drie lancetten met elk 4 ruitjes, dan het ruitje bovenaan in het midden, de twee spitse toppen en de top in het midden
      panes: [
        [[0.4, 0.512], [0.451, 0.512], [0.451, 0.573], [0.4, 0.573]],
        [[0.476, 0.512], [0.53, 0.512], [0.53, 0.573], [0.476, 0.573]],
        [[0.554, 0.512], [0.605, 0.512], [0.605, 0.573], [0.554, 0.573]],
        [[0.4, 0.455], [0.451, 0.455], [0.451, 0.512], [0.4, 0.512]],
        [[0.476, 0.455], [0.53, 0.455], [0.53, 0.512], [0.476, 0.512]],
        [[0.554, 0.455], [0.605, 0.455], [0.605, 0.512], [0.554, 0.512]],
        [[0.4, 0.396], [0.451, 0.396], [0.451, 0.455], [0.4, 0.455]],
        [[0.476, 0.396], [0.53, 0.396], [0.53, 0.455], [0.476, 0.455]],
        [[0.554, 0.396], [0.605, 0.396], [0.605, 0.455], [0.554, 0.455]],
        [[0.4, 0.338], [0.451, 0.338], [0.451, 0.396], [0.4, 0.396]],
        [[0.476, 0.338], [0.53, 0.338], [0.53, 0.396], [0.476, 0.396]],
        [[0.554, 0.338], [0.605, 0.338], [0.605, 0.396], [0.554, 0.396]],
        [[0.476, 0.278], [0.53, 0.278], [0.53, 0.338], [0.476, 0.338]],
        [[0.4, 0.338], [0.4, 0.31], [0.409, 0.289], [0.426, 0.274], [0.443, 0.289], [0.451, 0.31], [0.451, 0.338]],
        [[0.554, 0.338], [0.554, 0.31], [0.562, 0.289], [0.58, 0.274], [0.597, 0.289], [0.605, 0.31], [0.605, 0.338]],
        [[0.476, 0.278], [0.477, 0.252], [0.487, 0.235], [0.503, 0.224], [0.52, 0.235], [0.529, 0.252], [0.53, 0.278]],
      ],
    },
    // public/shards/poort.jpg (dicht, met badgelezer), poort-open.jpg (klas van vandaag), poort-toen.jpg (kloosterbinnenplaats)
    poort: {
      wrong: { u: 0.497, v: 0.53, r: 0.08, kind: "kier", glow: 0.5 }, // door de kier tussen de deuren valt koud tl-licht (poort-fout.jpg)
      klas: { u: 0.5, v: 0.53, r: 0.27, kind: "klas" },          // het klaslokaal achter de open poort (stap 2)
    },
  };

  // Alle teksten voor de gsm. Enkel Lee spreekt: haar twijfel is de hint.
  const TEXT = {
    // vaste zin onder je vlam (per stap)
    lee: {
      gang: "Mijn gang. 's Avonds brandden hier kaarsen… Wat zoemt daar zo koud?",
      toren: "Om negen uur luidde de klok. Of rinkelde ze? Ik weet het niet meer.",
      slaapzaal: "Hier sliepen ze, bij een kaarsje naast het bed. Maar één vlam beweegt niet…",
      kapel: "Het altaar stond altijd in kaarslicht. Wie schijnt daar zo koud op?",
      poortBadge: "Mijn poort. Door de kier scheen altijd warm licht. Waarom is het nu zo wit?",
      poortKlas: "Dit… is van nu. Hoe komt dit hier?",
    },
    // wat Lee zegt als je de fout gevonden hebt
    fixed: {
      gang: "Ja. Kaarsen. Zo was het.",
      toren: "Een klok. Natuurlijk was het een klok.",
      slaapzaal: "Een echte vlam. Zo sliepen ze.",
      kapel: "Enkel kaarslicht. Ik zie de kleuren in het raam weer.",
      poortBadge: "Ze gaat open… Daar komt dat koude licht vandaan.",
    },
    // letterlijke uitleg: enkel als je echt vastzit (hulpniveau 3), en bij een gedoofde kaars
    task: {
      gang: "Houd je vinger op het scherm en je vlam op de koude tl-lamp bovenaan.",
      toren: "Houd je vinger op het scherm en je vlam op de rode schoolbel naast de klok.",
      slaapzaal: "Houd je vinger op het scherm en je vlam op het kaarsje bij het bed links: het brandt koud.",
      kapel: "Houd je vinger op het scherm en je vlam op de spot tegen de balk, linksboven het raam.",
      poortBadge: "Houd je vinger op het scherm en je vlam op de witte kier tussen de deuren.",
      poortKlas: "Houd je vinger op het scherm en je vlam op het lokaal achter de poort.",
      relight: "Je kaars is uit. Richt op een vlam op de muur en tik om ze weer aan te steken.",
      end: "",
    },
    say: {
      start: "Help me. Ik weet niet meer wanneer ik ben.",
      snuffed: "Te snel. Je kaars is uit.",
      relit: "Je kaars brandt weer.",
    },
    climax: {
      overbelast: "Te veel… alles tegelijk…",
      zwart: "",
      terug1: "Alles wat niet klopte, was van jullie. Ik wilde jullie niet vergeten.",
      terug2: "Het is beter. Nog niet juist. Maar beter.",
    },
    end: [
      "Wat van vandaag is, staat nu naast je.",
      "Wat van toen is, brandt in je hand.",
      "Neem het mee.",
    ],
  };

  function create(opts) {
    opts = opts || {};
    const cfg = Object.assign({}, CFG, opts.cfg || {});
    const out = [];        // gebeurtenissen voor de projectie: phone / fx / sound / pane / fixed / climax / ...
    const players = new Map();
    let now = opts.now || 0;

    const rooms = {};
    for (const k of ORDER) rooms[k] = { fixedAt: -1e9, fixedUntil: 0, doubt: 0 };
    const world = {
      rooms,                                                    // per kamer: is de herinnering nu juist? hoeveel twijfel?
      gang: { candles: ROOMS.gang.candles.map(() => ({ litUntil: 0 })) },
      toren: { ringT: -1e9 },
      kapel: { altar: ROOMS.kapel.altar.map(() => ({ litUntil: 0 })) },
      poort: { openUntil: 0, klasGone: false },
      fx: Object.fromEntries(FX_NAMES.map((n) => [n, 0])),    // tot wanneer staat elk echt voorwerp aan (0 = uit)
      climax: null,                                             // { id, phase, t0 }
      panes: Array.isArray(opts.panes) ? opts.panes.slice(0, cfg.panes) : [],
      restored: Math.max(0, opts.restored | 0),                // hoeveel bezoekers de muur al herstelden
      memory: Object.fromEntries(ORDER.map((k) => [k, 0])),   // 0..1: hoe helder de herinnering is (voor de projectie)
      lastActive: 0,
      resting: true,
    };

    function emit(e) { out.push(e); }
    function toPhone(id, msg) { emit({ kind: "phone", to: id, msg }); }
    function sound(name) { emit({ kind: "sound", name }); }
    function fx(name, on) {
      if (name === "bel") { if (on) emit({ kind: "fx", name, on: true }); return; } // de bel rinkelt kort (de projectie zet ze weer uit)
      const was = world.fx[name] > now;
      world.fx[name] = on ? now + cfg.fxOnMs : 0;
      if (was !== on) emit({ kind: "fx", name, on });
    }
    function lee(p, text) { if (text) toPhone(p.id, { t: "say", who: "lee", text }); }
    function sayKey(p, key) { toPhone(p.id, { t: "say", who: "lee", text: TEXT.say[key] }); }

    // afstand tussen lamp en voorwerp, in scherfbreedtes (v wordt met de verhouding omgerekend)
    function dist(hit, el) { return Math.hypot(hit.u - el.u, (hit.v - el.v) * cfg.shardAspect); }
    function on(hit, shard, el, extra) {
      return !!hit && hit.shard === shard && dist(hit, el) <= el.r + (extra == null ? cfg.assist : extra);
    }
    function nearestIndex(hit, shard, list) {
      if (!hit || hit.shard !== shard) return -1;
      let best = -1, bd = Infinity;
      list.forEach((el, i) => { const d = dist(hit, el); if (d <= el.r + cfg.assist && d < bd) { bd = d; best = i; } });
      return best;
    }
    function roomOf(p) { return ORDER[Math.min(p.room, ORDER.length - 1)]; }
    const isFixed = (room) => rooms[room].fixedUntil > now;

    function newPlayer(id, color) {
      return {
        id, color: color || "#ffb347", active: true, started: false, done: false,
        room: 0, lit: true, fast: 0, tapPending: false, input: null,
        fix: 0, progress: 0, poortOpen: false, pane: -1, colored: false, waiting: false,
        hint: 0, hintSent: -1, progSent: -1, hintSentT: -1e9, lastSt: "", roomT: 0,
        phase: "", actT: 0, help: 0, helpT: 0,
      };
    }

    // welke stap ben je aan het doen? (alle kamers: "fout"; de poort heeft er twee)
    function phaseOf(p) {
      const room = roomOf(p);
      if (room === "poort") return p.poortOpen ? "klas" : "badge";
      return "fout";
    }
    function keyOf(p) { const room = roomOf(p); return room === "poort" ? (p.poortOpen ? "poortKlas" : "poortBadge") : room; }
    // waar zit de fout die deze speler nu moet vinden?
    function targetOf(p) { const room = roomOf(p); return room === "poort" && p.poortOpen ? ROOMS.poort.klas : ROOMS[room].wrong; }

    function stOf(p) {
      const room = roomOf(p), k = keyOf(p);
      let task = "", diary = "";
      if (p.done) task = TEXT.task.end;
      else if (world.climax && world.climax.id !== p.id && (world.climax.phase === "overbelast" || world.climax.phase === "zwart")) {
        // iemand anders zijn kortsluiting treft de hele zaal: Lee raakt overbelast, ook op jouw gsm
        if (world.climax.phase === "overbelast") diary = TEXT.climax.overbelast;
      }
      else if (!p.lit) task = TEXT.task.relight;
      else if (!p.endAt && !(world.climax && world.climax.id === p.id)) {
        diary = TEXT.lee[k];
        if (p.help >= 3) task = TEXT.task[k];
      }
      return {
        t: "st", room: p.room, roomId: room, roomName: NAMES[room], phase: phaseOf(p), task, diary, help: p.help, lit: p.lit,
        colored: p.colored, color: p.color, done: p.done, started: p.started,
        climax: world.climax ? world.climax.phase : "",
      };
    }
    // stuur de toestand naar de gsm, maar alleen als er iets veranderd is
    function sendSt(p, force) {
      const st = stOf(p), key = JSON.stringify(st);
      if (!force && key === p.lastSt) return;
      p.lastSt = key;
      toPhone(p.id, st);
    }

    // speelt er (behalve except) nog iemand in deze kamer die ze zelf moet herstellen?
    function playing(q) { return q.active && q.started && !q.done && !q.endAt; }
    function othersIn(room, except) {
      for (const q of players.values()) if (q !== except && playing(q) && roomOf(q) === room) return true;
      return false;
    }
    // samen in één kamer: de herstelde herinnering blijft maar even juist, dan twijfelt Lee weer,
    // zodat wie nog bezig is de fout terug ziet
    function forgetSoon(room) {
      const R = rooms[room];
      if (R.fixedUntil > now) R.fixedUntil = Math.min(R.fixedUntil, now + cfg.sharedFixMs);
    }

    // nieuwe kamer binnen: wie hier al hersteld had, ziet Lee weer vergeten (zo kan iedereen elke kamer zelf doen)
    function enterRoom(p) {
      const room = roomOf(p), R = rooms[room];
      if (R.fixedUntil > now) R.fixedUntil = Math.min(R.fixedUntil, now + cfg.forgetOnEnterMs);
      p.fix = 0; p.progress = 0; p.roomT = now;
      // staat de poort al open (iemand anders opende ze), dan sla je de badge over: het lokaal is meteen de fout
      if (room === "poort" && !p.poortOpen && world.poort.openUntil > now && !world.poort.klasGone) p.poortOpen = true;
    }

    // de fout is gevonden: de herinnering klopt, en het voorwerp gaat aan in de echte zaal
    function fixRoom(p) {
      const room = roomOf(p), R = rooms[room];
      R.fixedAt = now; R.fixedUntil = now + cfg.fixedShowMs; R.doubt = 0;
      if (othersIn(room, p)) forgetSoon(room);
      world.memory[room] = 1;
      p.fix = 0; p.progress = 0;
      emit({ kind: "fixed", id: p.id, room, fx: FX_OF[room] });
      fx(FX_OF[room], true);
      if (room === "gang") world.gang.candles.forEach((c) => { c.litUntil = now + cfg.candleBurnMs; });
      if (room === "toren") world.toren.ringT = now;
      if (room === "kapel") {
        world.kapel.altar.forEach((c) => { c.litUntil = now + cfg.candleBurnMs; });
        givePane(p); p.colored = true;
      }
      sound("fix"); sound("uit-" + room);
      toPhone(p.id, { t: "fixed", room });
      lee(p, TEXT.fixed[room]);
      p.room++;
      emit({ kind: "complete", id: p.id, room });
      enterRoom(p);
      sendSt(p);
    }

    function givePane(p) {
      if (p.pane >= 0) return;
      if (world.panes.length < cfg.panes) {
        world.panes.push(p.color);
        p.pane = world.panes.length - 1;
      } else {
        // raam vol: het oudste stukje krijgt de nieuwe kleur (het raam blijft "leven")
        p.pane = (world.panesWrap = ((world.panesWrap || 0) % cfg.panes));
        world.panes[p.pane] = p.color; world.panesWrap++;
      }
      emit({ kind: "pane", index: p.pane, color: p.color });
    }

    // poort, stap 1: de badgelezer piept groen en de poort zwaait open; erachter een klaslokaal van vandaag
    function openPoort(p) {
      p.poortOpen = true; p.fix = 0; p.progress = 0;
      world.poort.openUntil = now + cfg.fixedShowMs; world.poort.klasGone = false;
      rooms.poort.doubt = 0;
      emit({ kind: "poortOpen", id: p.id });
      // de poort is open voor iedereen die er staat: wie nog aan de badge zat, ziet nu ook het lokaal
      for (const q of players.values()) if (q !== p && playing(q) && roomOf(q) === "poort" && !q.poortOpen) {
        q.poortOpen = true; q.fix = 0; q.progress = 0; sendSt(q);
      }
      toPhone(p.id, { t: "fixed", room: "poort" });
      sound("badge"); sound("poort");
      lee(p, TEXT.fixed.poortBadge);
      sendSt(p);
    }

    // poort, stap 2: het hele lokaal vliegt eruit, de grote lamp gaat aan → climax
    function startClimax(p) {
      world.poort.klasGone = true; world.poort.openUntil = now + cfg.fixedShowMs;
      rooms.poort.fixedAt = now; rooms.poort.fixedUntil = now + cfg.fixedShowMs; rooms.poort.doubt = 0;
      world.memory.poort = 1;
      p.fix = 0; p.progress = 0;
      emit({ kind: "fixed", id: p.id, room: "poort", fx: "lamp" });
      fx("lamp", true); sound("fix");
      toPhone(p.id, { t: "fixed", room: "klas" });
      // alles van vandaag staat nu aan, ook wat een vorige bezoeker al uit de herinnering haalde
      for (const n of FX_NAMES) if (n !== "bel") fx(n, true);
      world.climax = { id: p.id, phase: "vol", t0: now };
      p.endAt = 1; // in de eindsequentie
      emit({ kind: "climax", phase: "vol", id: p.id });
      for (const q of players.values()) if (q.active && q.started) sendSt(q, true);
    }

    function stepClimax() {
      const C = world.climax; if (!C) return;
      if (now - C.t0 < cfg.climaxMs[C.phase]) return;
      const i = CLIMAX.indexOf(C.phase);
      const p = players.get(C.id);
      if (i === CLIMAX.length - 1) {
        // klaar: de herinneringen zijn beter, maar niet heel
        world.climax = null;
        emit({ kind: "climax", phase: "klaar", id: C.id });
        if (p) finish(p);
        // wie nog speelt, ziet zijn eigen kamer weer twijfelen (de anderen genoten even mee van het herstel)
        for (const k of ORDER) if (othersIn(k, p)) forgetSoon(k);
        // wie al aan het lokaal zat: de poort gaat weer open op het klaslokaal
        if ([...players.values()].some((q) => q !== p && playing(q) && roomOf(q) === "poort" && q.poortOpen)) {
          world.poort.klasGone = false; world.poort.openUntil = now + cfg.fixedShowMs;
        }
        for (const q of players.values()) if (q.active && q.started) sendSt(q, true);
        return;
      }
      C.phase = CLIMAX[i + 1]; C.t0 = now;
      emit({ kind: "climax", phase: C.phase, id: C.id });
      if (C.phase === "overbelast") { sound("overbelast"); if (p) lee(p, TEXT.climax.overbelast); fx("bel", true); }
      if (C.phase === "zwart") {
        // kortsluiting: alles van vandaag valt tegelijk uit
        for (const n of FX_NAMES) if (n !== "bel") fx(n, false);
        emit({ kind: "blackout" });
        sound("klik");
        world.poort.openUntil = 0;
        for (const k of ORDER) { rooms[k].fixedUntil = 0; rooms[k].doubt = 0; world.memory[k] = 0; }
      }
      if (C.phase === "terug") {
        world.restored++;
        emit({ kind: "restored", n: world.restored });
        sound("knetter");
        // de herinneringen keren terug in kaarslicht, juist (maar niet heel)
        for (const k of ORDER) { rooms[k].fixedAt = now; rooms[k].fixedUntil = now + cfg.fixedShowMs; world.memory[k] = 0.6; }
        world.gang.candles.forEach((c) => { c.litUntil = now + cfg.candleBurnMs; });
        world.kapel.altar.forEach((c) => { c.litUntil = now + cfg.candleBurnMs; });
        if (p) { lee(p, TEXT.climax.terug1); p.terug2At = now + cfg.climaxMs.terug * 0.5; }
      }
      for (const q of players.values()) if (q.active && q.started) sendSt(q, true);
    }

    function finish(p) {
      p.done = true; p.endAt = 0;
      toPhone(p.id, { t: "end", color: p.color, pane: p.pane, total: world.panes.length, restored: world.restored, lines: TEXT.end.slice() });
      sendSt(p);
    }

    // is er een brandende vlam of kaars in de buurt om je kaars weer aan te steken?
    function canRelight(p) {
      const hit = p.input && p.input.hit;
      if (on(hit, "gang", ROOMS.gang.godslamp)) return true;
      const gi = nearestIndex(hit, "gang", ROOMS.gang.candles);
      if (gi >= 0 && world.gang.candles[gi].litUntil > now) return true;
      const ai = nearestIndex(hit, "kapel", ROOMS.kapel.altar);
      if (ai >= 0 && world.kapel.altar[ai].litUntil > now) return true;
      if (!p.input || p.input.x == null) return false;
      for (const q of players.values()) {
        if (q === p || !q.active || !q.lit || !q.started || !q.input || q.input.x == null) continue;
        if (Math.hypot(q.input.x - p.input.x, (q.input.y - p.input.y) * (opts.screenAspect || 9 / 16)) <= cfg.relightDist) return true;
      }
      return false;
    }

    // je vlam voelt het koude licht: hoe dichter bij de fout, hoe sterker (gsm: koude gloed, trillen).
    // p = hoe ver Lee's twijfel is (0..1): de gsm toont een ring rond de kaars die volloopt.
    function sendHint(p, h) {
      p.hint = h;
      const pr = p.progress || 0;
      if ((Math.abs(h - p.hintSent) > 0.05 || Math.abs(pr - p.progSent) > 0.04 || (pr === 0 && p.progSent > 0)) && now - p.hintSentT >= cfg.hintEveryMs) {
        p.hintSent = h; p.progSent = pr; p.hintSentT = now;
        toPhone(p.id, { t: "hint", v: +h.toFixed(2), hold: pr > 0 ? 1 : 0, p: +pr.toFixed(2) });
      }
    }

    function stepPlayer(p, dt) {
      const inp = p.input || { hit: null, hold: false, speed: 0 };
      const hit = inp.hit, tap = p.tapPending;
      p.tapPending = false;
      if (!p.active || !p.started || p.done) return;
      world.lastActive = now;

      // eigen climax: Lee's laatste zin halverwege het terugkeren
      if (world.climax && world.climax.id === p.id) {
        if (p.terug2At && now >= p.terug2At) { p.terug2At = 0; lee(p, TEXT.climax.terug2); }
        return;
      }
      // iemand anders zit in de climax: tijdens de overbelasting en de black-out staat alles stil
      if (world.climax && world.climax.phase !== "terug" && world.climax.phase !== "vol") { p.fix = 0; p.progress = 0; sendHint(p, 0); return; }

      // te snel bewegen = kaars dooft (vergevingsgezind: je moet even te snel blijven)
      if (inp.speed > cfg.snuffSpeed) p.fast += dt; else p.fast = Math.max(0, p.fast - dt * 2);
      if (p.lit && p.fast > cfg.snuffTime) {
        p.lit = false; p.fast = 0; p.fix = 0; p.progress = 0;
        sound("snuf"); sendHint(p, 0); sendSt(p); // de gsm toont het zelf (rookpluim + één regel uitleg)
        return;
      }
      if (!p.lit) {
        if (tap && canRelight(p)) { p.lit = true; sound("aansteken"); sayKey(p, "relit"); sendSt(p); }
        return;
      }

      const room = roomOf(p), target = targetOf(p);
      if (hit && hit.shard === room) world.memory[room] = Math.min(1, world.memory[room] + dt * 0.1);

      // hoe dicht ben je bij de fout?
      let h = 0;
      if (hit && hit.shard === room) h = Math.max(0, 1 - Math.max(0, dist(hit, target) - target.r) / cfg.hintRange);
      sendHint(p, h);

      // een andere bezoeker zit in de climax en de poort is van hem: wachten tot het voorbij is
      const blocked = room === "poort" && p.poortOpen && !!world.climax;
      if (!blocked && inp.hold && on(hit, room, target)) {
        p.fix += dt / cfg.fixS;
        if (p.fix >= 1) {
          if (room !== "poort") fixRoom(p);
          else if (!p.poortOpen) openPoort(p);
          else startClimax(p);
          return;
        }
      } else p.fix = Math.max(0, p.fix - dt * cfg.fixDecay);
      p.progress = Math.min(1, p.fix);
      rooms[room].doubt = Math.max(rooms[room].doubt, p.progress);
    }

    // vastlopen = de fout wordt duidelijker (flikkert en zoemt harder); pas op niveau 3 komt er uitleg
    function memoryHint(p, level) { emit({ kind: "memory", id: p.id, room: roomOf(p), phase: phaseOf(p), level }); }
    function stepHelp(p) {
      if (!p.active || !p.started || p.done || p.endAt || world.climax) return;
      const ph = roomOf(p) + ":" + phaseOf(p);
      if (ph !== p.phase) { p.phase = ph; p.actT = now; p.help = 0; p.helpT = now; memoryHint(p, 0); return; }
      if (!p.lit || p.progress > 0) p.actT = now;
      const steps = roomOf(p) === "gang" ? cfg.helpGangMs : cfg.helpMs, stuck = now - p.actT;
      const level = stuck >= steps[2] ? 3 : stuck >= steps[1] ? 2 : stuck >= steps[0] ? 1 : 0;
      if (level > p.help) { p.help = level; p.helpT = now; memoryHint(p, level); }
      else if (p.help === 3 && level === 3 && now - p.helpT >= cfg.helpRepeatMs) { p.helpT = now; memoryHint(p, 3); }
      else if (level === 0 && p.help > 0 && p.help < 3) p.help = 0; // weer op weg: de hulp zakt (de uitleg blijft staan als je ze al zag)
    }

    function stepWorld(dt) {
      // vangnet: echte voorwerpen niet eindeloos laten branden
      for (const n of FX_NAMES) if (world.fx[n] && now >= world.fx[n]) { world.fx[n] = 0; emit({ kind: "fx", name: n, on: false }); }
      // een ding van vandaag zit ofwel in de herinnering, ofwel in de zaal: vergeet Lee de kamer weer
      // (de fout staat terug op de muur), dan gaat het echte voorwerp uit. Tijdens de climax beslist de climax.
      if (!world.climax) for (const k of ORDER) {
        const n = FX_OF[k];
        if (n !== "bel" && world.fx[n] > now && !isFixed(k)) fx(n, false);
      }
      // herinneringen vervagen langzaam: Lee vergeet
      for (const k of ORDER) world.memory[k] = Math.max(isFixed(k) ? 0.35 : 0, world.memory[k] - dt * 0.02);
      stepClimax();
      // zolang iemand aan het lokaal achter de poort zit, blijft de poort open
      if (!world.climax && world.poort.openUntil > now
          && [...players.values()].some((q) => playing(q) && roomOf(q) === "poort" && q.poortOpen))
        world.poort.openUntil = Math.max(world.poort.openUntil, now + 2000);
      const anyone = [...players.values()].some((p) => p.active && p.started);
      if (anyone) { world.lastActive = now; world.resting = false; }
      else if (!world.resting && now - world.lastActive > cfg.restAfterMs) { world.resting = true; emit({ kind: "rest" }); }
    }

    const api = {
      cfg, players, world, ORDER, WALL, ROOMS, TEXT, NAMES, FX_OF, FX_NAMES, phaseOf, targetOf, isFixed,
      join(id, color) {
        let p = players.get(id);
        if (!p) { p = newPlayer(id, color); players.set(id, p); }
        if (color) p.color = color;
        p.active = true;
        if (p.started) sendSt(p, true);
        return p;
      },
      leave(id) { const p = players.get(id); if (p) { p.active = false; p.input = null; } },
      // kalibreren = beginnen (de eerste keer); later herrichten laat je voortgang staan
      start(id) {
        const p = api.join(id);
        if (p.started) { sendSt(p, true); return p; }
        p.started = true; world.resting = false; world.lastActive = now;
        enterRoom(p);
        sayKey(p, "start");
        sendSt(p, true);
        return p;
      },
      // opnieuw spelen (knop op het eindscherm)
      again(id) {
        const old = players.get(id);
        const p = newPlayer(id, old && old.color);
        players.set(id, p);
        return api.start(id);
      },
      tap(id) { const p = players.get(id); if (p) p.tapPending = true; },
      // voortgang bewaren en terugzetten (bv. als de projectie herlaadt): enkel wat nodig is om verder te spelen
      snapshot() {
        const list = [];
        for (const p of players.values()) if (p.started) list.push({ id: p.id, color: p.color, room: p.room, done: p.done, poortOpen: p.poortOpen, lit: p.lit, pane: p.pane, colored: p.colored });
        return { players: list };
      },
      restore(snap) {
        if (!snap || !Array.isArray(snap.players)) return;
        for (const s of snap.players) {
          if (!s || typeof s.id !== "string") continue;
          const p = newPlayer(s.id, s.color);
          Object.assign(p, { started: true, active: false, room: Math.max(0, Math.min(ORDER.length - 1, s.room | 0)),
            done: !!s.done, poortOpen: false, lit: s.lit !== false, pane: Number.isInteger(s.pane) ? s.pane : -1, colored: !!s.colored });
          players.set(p.id, p);
        }
      },
      // input per speler: { hit:{shard,u,v}|null, hold:bool, speed:number, x, y } (x, y = schermfractie)
      input(id, inp) { const p = players.get(id); if (p) p.input = inp; },
      frame(t, dt) {
        now = t;
        // twijfel = de hoogste voortgang van wie nu op de fout schijnt (de projectie laat het beeld zo flikkeren)
        for (const k of ORDER) rooms[k].doubt = 0;
        for (const p of players.values()) { stepPlayer(p, dt); stepHelp(p); if (p.active && p.started) sendSt(p); }
        stepWorld(dt);
        return out.splice(0);
      },
      now: () => now,
      state: stOf,
      roomOf,
      dist,
    };
    return api;
  }

  CFG.panes = ROOMS.kapel.panes.length; // elk geschilderd stukje glas = één bezoeker
  const LeeGame = { create, CFG, ROOMS, ORDER, WALL, TEXT, NAMES, FX_OF, FX_NAMES, CLIMAX };
  if (typeof module === "object" && module.exports) module.exports = LeeGame;
  else root.LeeGame = LeeGame;
})(typeof window !== "undefined" ? window : globalThis);

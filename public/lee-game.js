// Spellogica van Lee: de verhaallijn, de kamers en de vlam van elke speler.
// Puur JavaScript zonder tekenen of netwerk, zodat het in de browser (window.LeeGame) en in Node
// (require, voor test/game-test.js) hetzelfde werkt.
//
// Verhaal in het kort: vanavond gaat Leeuwstraat dicht. Je steekt een kaars aan voor Lee en redt haar
// herinneringen. Elke kamer maakt de herinnering vollediger en geeft je vlam een nieuwe laag:
//   gang (zicht, je vlam kan branden) → toren (gehoor, je vlam trilt bij geluid)
//   → slaapzaal (tast, je vlam buigt) → kapel (stem, je vlam krijgt jouw kleur) → poort (vandaag, de echte lamp).
//
// Coördinaten: elke scherf heeft eigen coördinaten u (0..1 over de breedte) en v (0..1 over de hoogte).
// Afstanden en stralen (r) rekenen in scherfbreedtes. De projectie zet de lamp om naar { shard, u, v }.
(function (root) {
  "use strict";

  // Volgorde van het verhaal. De volgorde op de muur (links → rechts) staat in WALL.
  const ORDER = ["gang", "toren", "slaapzaal", "kapel", "poort"];
  const WALL = ["gang", "toren", "poort", "slaapzaal", "kapel"];
  const LAYER_OF = { gang: "licht", toren: "tril", slaapzaal: "buig", kapel: "kleur" };
  const NAMES = { gang: "Kloostergang", toren: "Klokkentoren", slaapzaal: "Slaapzaal", kapel: "Kapel", poort: "Poort" };

  // Alle instelbare tijden en afstanden op één plek.
  const CFG = {
    shardAspect: 4 / 3,     // hoogte / breedte van een scherf (de projectie geeft de echte waarde door)
    assist: 0.06,           // aim-assist: zoveel scherfbreedte extra rond elk voorwerp
    snuffSpeed: 2.2,        // lampsnelheid (schermbreedtes per seconde) waarboven je kaars dooft…
    snuffTime: 0.25,        // …als je zo lang (s) te snel blijft bewegen
    relightDist: 0.06,      // afstand (schermbreedte) om je kaars aan een andere vlam aan te steken
    candleBurnMs: 90000,    // zo lang blijft een aangestoken wandkaars branden
    webBurnS: 1.2,          // zo lang (s) houden om het spinnenweb weg te branden
    webRegrowMs: 45000,     // daarna groeit het web terug (Lee vergeet)
    pullDist: 0.18,         // zo ver (scherfhoogte) naar beneden trekken om de klok te luiden
    sweepDist: 0.22,        // zo ver (scherfbreedte) opzij zwaaien om de luiken open te duwen
    shutterOpenMs: 15000,   // zo lang blijven de luiken open (en blaast de waaier)
    grendelMs: 20000,       // zo lang blijft de grendel los
    stillSpeed: 0.35,       // onder deze snelheid hou je je vlam "stil"
    kapelStillS: 4,         // zo lang stil op het glasraam (alleen)
    kapelStillSTogether: 2.5, // …en met een tweede vlam in de kapel
    altarBurnMs: 60000,
    poortHoldS: 2.5,        // zo lang houden om de poort te openen (alleen); elke extra vlam versnelt
    poortOpenMs: 20000,
    lampMs: 7000,           // zo lang brandt de echte lamp na de schakelaar
    endDelayMs: 6000,       // na de schakelaar: zo lang tot je eindscherm
    restAfterMs: 20000,     // geen spelers meer: na zoveel tijd valt Lee in slaap
    hintEveryMs: 120,       // trilsignaal naar de gsm hoogstens zo vaak
    panes: 21,              // aantal stukjes in het glasraam (= ROOMS.kapel.panes.length, wordt onderaan gezet)
  };

  // Plaats van alles in de scherven (u, v) en de straal (r, in scherfbreedte).
  const ROOMS = {
    // Afgestemd op public/shards/gang.jpg: de kaarsen staan op de geschilderde houders.
    // wick = plek van de lont (daar tekent de projectie de vlam), s = grootte van de vlam (diepte: achteraan kleiner).
    gang: {
      godslamp: { u: 0.519, v: 0.431, r: 0.06 },               // de rode lantaarn achteraan: brandt altijd, hier steek je je kaars opnieuw aan
      candles: [
        { u: 0.220, v: 0.440, r: 0.08, wick: { u: 0.220, v: 0.412 }, s: 1 },     // links vooraan, bij het raam
        { u: 0.397, v: 0.490, r: 0.05, wick: { u: 0.397, v: 0.477 }, s: 0.45 },  // links achteraan
        { u: 0.676, v: 0.500, r: 0.05, wick: { u: 0.676, v: 0.488 }, s: 0.45 },  // rechts achteraan
        { u: 0.895, v: 0.455, r: 0.08, wick: { u: 0.895, v: 0.430 }, s: 1 },     // rechts vooraan, naast de deur
      ],
    },
    // Afgestemd op public/shards/toren.jpg: de klok hangt bovenaan in het midden, het touw loopt recht naar beneden.
    toren: {
      bell: { u: 0.568, v: 0.267, r: 0.17 },
      web: { u: 0.574, v: 0.47, r: 0.13 },    // het spel tekent het web rond het touw, net onder de klok
      rope: { u: 0.574, v: 0.64, r: 0.10 },   // hier neem je het touw vast; trekken tot ±v 0,82
    },
    // Afgestemd op public/shards/slaapzaal.jpg (nacht, luiken dicht) en slaapzaal-open.jpg (ochtend, luiken open).
    slaapzaal: {
      window: { u: 0.68, v: 0.36, r: 0.18 },   // raam in de achterwand
      grendel: { u: 0.715, v: 0.425, r: 0.06 }, // klein zwart haakje op de rechterluik
    },
    // Afgestemd op public/shards/kapel.jpg: spitsboograam met kleurloos glas boven een altaar met drie kaarsen.
    kapel: {
      glass: { u: 0.503, v: 0.36, r: 0.17 },   // hier hou je je vlam stil
      altar: [
        { u: 0.392, v: 0.65, r: 0.05, wick: { u: 0.392, v: 0.607 } },
        { u: 0.5, v: 0.65, r: 0.05, wick: { u: 0.5, v: 0.605 } },
        { u: 0.610, v: 0.65, r: 0.05, wick: { u: 0.610, v: 0.607 } },
      ],
      // de stukjes glas die de kleur van een bezoeker krijgen (u,v-hoekpunten), in de volgorde waarin ze vollopen:
      // van onder naar boven, de puntjes van de bogen daarna en de ruit helemaal bovenaan als laatste
      panes: [
        [[0.377, 0.472], [0.434, 0.472], [0.434, 0.531], [0.377, 0.531]],
        [[0.434, 0.472], [0.49, 0.472], [0.49, 0.531], [0.434, 0.531]],
        [[0.514, 0.472], [0.571, 0.472], [0.571, 0.531], [0.514, 0.531]],
        [[0.571, 0.472], [0.627, 0.472], [0.627, 0.531], [0.571, 0.531]],
        [[0.377, 0.414], [0.434, 0.414], [0.434, 0.472], [0.377, 0.472]],
        [[0.434, 0.414], [0.49, 0.414], [0.49, 0.472], [0.434, 0.472]],
        [[0.514, 0.414], [0.571, 0.414], [0.571, 0.472], [0.514, 0.472]],
        [[0.571, 0.414], [0.627, 0.414], [0.627, 0.472], [0.571, 0.472]],
        [[0.377, 0.356], [0.434, 0.356], [0.434, 0.414], [0.377, 0.414]],
        [[0.434, 0.356], [0.49, 0.356], [0.49, 0.414], [0.434, 0.414]],
        [[0.514, 0.356], [0.571, 0.356], [0.571, 0.414], [0.514, 0.414]],
        [[0.571, 0.356], [0.627, 0.356], [0.627, 0.414], [0.571, 0.414]],
        [[0.377, 0.297], [0.434, 0.297], [0.434, 0.356], [0.377, 0.356]],
        [[0.434, 0.297], [0.49, 0.297], [0.49, 0.356], [0.434, 0.356]],
        [[0.514, 0.297], [0.571, 0.297], [0.571, 0.356], [0.514, 0.356]],
        [[0.571, 0.297], [0.627, 0.297], [0.627, 0.356], [0.571, 0.356]],
        [[0.377, 0.297], [0.378, 0.256], [0.392, 0.223], [0.412, 0.202], [0.434, 0.191], [0.434, 0.297]],
        [[0.434, 0.191], [0.457, 0.202], [0.478, 0.223], [0.489, 0.256], [0.49, 0.297], [0.434, 0.297]],
        [[0.514, 0.297], [0.515, 0.256], [0.529, 0.223], [0.549, 0.202], [0.571, 0.191], [0.571, 0.297]],
        [[0.571, 0.191], [0.594, 0.202], [0.615, 0.223], [0.626, 0.256], [0.627, 0.297], [0.571, 0.297]],
        [[0.501, 0.156], [0.548, 0.173], [0.53, 0.206], [0.501, 0.239], [0.472, 0.206], [0.453, 0.173]]
      ],
    },
    // Afgestemd op public/shards/poort.jpg (dicht), poort-open.jpg (klas van vandaag, donker) en poort-licht.jpg (licht aan).
    poort: {
      doors: { u: 0.5, v: 0.53, r: 0.27 },      // de twee deuren onder de spitsboog
      switch: { u: 0.828, v: 0.543, r: 0.06 },  // witte schakelaar rechts naast de poort
    },
  };

  // Alle teksten voor de gsm. "verteller" = vertelstem, "lee" = Lee zelf (pas vanaf de kapel).
  const TEXT = {
    task: {
      gang: (n, total) => {
        const T = total || 3, left = T - n, woord = ["nul", "een", "twee", "drie", "vier", "vijf", "zes"][T] || T;
        return n === 0 ? `Tik op de ${woord} wandkaarsen.` : `Nog ${left} ${left === 1 ? "kaars" : "kaarsen"}.`;
      },
      torenWeb: "Houd je vinger op het scherm en brand het spinnenweb weg.",
      torenRope: "Houd vast en trek je gsm naar beneden om de klok te luiden.",
      slaapGrendel: "Ergens rammelt de grendel. Volg het trillen van je vlam en tik.",
      slaapLuiken: "Houd vast en zwaai opzij om de luiken open te duwen.",
      kapel: "Houd je vlam stil op het glasraam.",
      poortHold: "Houd je vinger op het scherm en je vlam op de poort.",
      poortSwitch: "Tik op de schakelaar.",
      relight: "Je kaars is uit. Tik op een brandende kaars of een andere vlam.",
      goTo: (room) => `Ga naar de ${NAMES[room].toLowerCase()}.`,
      end: "",
    },
    say: {
      gangStart: "Een lange gang, 's nachts. Alleen de godslamp brandt nog.",
      gangDone: "Een zuster draait zich om en loopt naar de trap van de toren. Je vlam kan nu branden.",
      webGone: "Het spinnenweb verschroeit. Het touw hangt vrij.",
      torenDone: "De klok slaat. Eerst als kloosterklok… dan als schoolbel? Je vlam trilt nu als er iets klinkt.",
      slaapStart: "De luiken zitten dicht. Het is benauwd en stoffig.",
      grendel: "De grendel schuift los.",
      slaapDone: "Wind. Ochtendlicht valt op de bedden. Je vlam buigt nu mee.",
      kapelStart: "Een kapel. Het glasraam is grijs en breekbaar.",
      kapelDone: "Wie ben jij? Je draagt geen habijt.",
      poortStart: "Daar, de poort. Help me kijken.",
      poortOpen: "Een donker lokaal. Er hangt een schakelaar aan de muur.",
      lamp: "Zo ziet het er nu uit… Ik kan niet mee. Jij wel.",
      snuffed: "Te snel. Je kaars is uit.",
      relit: "Je kaars brandt weer.",
    },
    end: [
      "Dit was het eerste licht in Leeuwstraat.",
      "Nu is het het laatste.",
      "Neem het mee.",
    ],
  };

  function create(opts) {
    opts = opts || {};
    const cfg = Object.assign({}, CFG, opts.cfg || {});
    const out = [];        // gebeurtenissen voor de projectie: phone / fx / sound / pane
    const players = new Map();
    let now = opts.now || 0;

    const world = {
      gang: { candles: ROOMS.gang.candles.map(() => ({ litUntil: 0 })) },
      toren: { webBurn: 0, webGoneUntil: 0, ringT: -1e9 },
      slaapzaal: { grendelUntil: 0, shutterUntil: 0, windOn: false },
      kapel: { altar: ROOMS.kapel.altar.map(() => ({ litUntil: 0 })) },
      poort: { openUntil: 0, lampUntil: 0, lampOn: false },
      panes: Array.isArray(opts.panes) ? opts.panes.slice(0, cfg.panes) : [],
      memory: { gang: 0, toren: 0, slaapzaal: 0, kapel: 0, poort: 0 }, // 0..1: hoe helder de herinnering is
      lastActive: 0,
      resting: true,
    };

    function emit(e) { out.push(e); }
    function toPhone(id, msg) { emit({ kind: "phone", to: id, msg }); }
    function sound(name) { emit({ kind: "sound", name }); }
    function fx(name, on) { emit({ kind: "fx", name, on }); }
    function say(p, who, key) { toPhone(p.id, { t: "say", who, text: TEXT.say[key] }); }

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

    function newPlayer(id, color) {
      return {
        id, color: color || "#ffb347", active: true, started: false, done: false,
        room: 0, lit: true, layers: [], fast: 0, tapPending: false, hint: 0, hintSentT: -1e9, hintSent: -1,
        input: null, still: 0, poortHold: 0, poortOpen: false, endAt: 0, pane: -1,
        gang: new Set(), grendel: false, grab: null, lastSt: "", progress: 0, roomT: 0, poortSaid: false,
      };
    }

    function stOf(p) {
      const room = roomOf(p);
      let task = "";
      if (p.done) task = TEXT.task.end;
      else if (!p.lit) task = TEXT.task.relight;
      else if (room === "gang") task = TEXT.task.gang(p.gang.size, ROOMS.gang.candles.length);
      else if (room === "toren") task = now < world.toren.webGoneUntil ? TEXT.task.torenRope : TEXT.task.torenWeb;
      else if (room === "slaapzaal") task = p.grendel ? TEXT.task.slaapLuiken : TEXT.task.slaapGrendel;
      else if (room === "kapel") task = TEXT.task.kapel;
      else if (room === "poort") task = p.poortOpen ? TEXT.task.poortSwitch : TEXT.task.poortHold;
      return {
        t: "st", room: p.room, roomId: room, roomName: NAMES[room], task, lit: p.lit,
        layers: p.layers.slice(), color: p.color, done: p.done, started: p.started,
      };
    }
    // stuur de toestand naar de gsm, maar alleen als er iets veranderd is
    function sendSt(p, force) {
      const st = stOf(p), key = JSON.stringify(st);
      if (!force && key === p.lastSt) return;
      p.lastSt = key;
      toPhone(p.id, st);
    }

    function completeRoom(p) {
      const room = roomOf(p);
      if (LAYER_OF[room]) p.layers.push(LAYER_OF[room]);
      if (room === "kapel") p.layers.push("stem");
      world.memory[room] = 1;
      p.room++; p.grab = null; p.still = 0; p.progress = 0; p.roomT = now;
      emit({ kind: "complete", id: p.id, room });
      const next = roomOf(p);
      if (next === "toren") say(p, "verteller", "gangDone");
      if (next === "slaapzaal") { say(p, "verteller", "torenDone"); }
      if (next === "kapel") say(p, "verteller", "slaapDone");
      if (next === "poort") say(p, "lee", "kapelDone");
      sendSt(p);
    }

    function finish(p) {
      p.done = true;
      // jouw stukje van het glasraam kleurt blijvend in jouw kleur
      if (world.panes.length < cfg.panes) {
        world.panes.push(p.color);
        p.pane = world.panes.length - 1;
        emit({ kind: "pane", index: p.pane, color: p.color });
      } else {
        // raam vol: het oudste stukje krijgt de nieuwe kleur (het raam blijft "leven")
        p.pane = (world.panesWrap = ((world.panesWrap || 0) % cfg.panes));
        world.panes[p.pane] = p.color; world.panesWrap++;
        emit({ kind: "pane", index: p.pane, color: p.color });
      }
      toPhone(p.id, { t: "end", color: p.color, pane: p.pane, total: world.panes.length, lines: TEXT.end.slice() });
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

    function lampsOn(shard, el, except) {
      let n = 0;
      for (const q of players.values()) {
        if (q === except || !q.active || !q.started || !q.lit || !q.input) continue;
        if (el ? on(q.input.hit, shard, el, 0.02) : (q.input.hit && q.input.hit.shard === shard)) n++;
      }
      return n;
    }

    function stepPlayer(p, dt) {
      const inp = p.input || { hit: null, hold: false, speed: 0 };
      const hit = inp.hit, tap = p.tapPending;
      p.tapPending = false;
      if (!p.active || !p.started || p.done) return;
      world.lastActive = now;

      // eindsequentie loopt: wachten op het eindscherm
      if (p.endAt) { if (now >= p.endAt) { p.endAt = 0; finish(p); } return; }

      // te snel bewegen = kaars dooft (vergevingsgezind: je moet even te snel blijven)
      if (inp.speed > cfg.snuffSpeed) p.fast += dt; else p.fast = Math.max(0, p.fast - dt * 2);
      if (p.lit && p.fast > cfg.snuffTime) {
        p.lit = false; p.fast = 0; p.grab = null;
        sound("snuf"); say(p, "verteller", "snuffed"); sendSt(p);
        return;
      }
      if (!p.lit) {
        if (tap && canRelight(p)) { p.lit = true; sound("aansteken"); say(p, "verteller", "relit"); sendSt(p); }
        return;
      }

      // altaarkaarsen in de kapel: een bonus die iedereen kan aansteken
      if (tap) {
        const ai = nearestIndex(hit, "kapel", ROOMS.kapel.altar);
        if (ai >= 0 && world.kapel.altar[ai].litUntil <= now) {
          world.kapel.altar[ai].litUntil = now + cfg.altarBurnMs; sound("aansteken"); world.memory.kapel = Math.max(world.memory.kapel, 0.5);
          return;
        }
      }

      const room = roomOf(p);
      if (hit && hit.shard === room) world.memory[room] = Math.min(1, world.memory[room] + dt * 0.15);

      if (room === "gang") {
        if (tap) {
          const i = nearestIndex(hit, "gang", ROOMS.gang.candles);
          if (i >= 0 && !p.gang.has(i)) {
            p.gang.add(i);
            world.gang.candles[i].litUntil = now + cfg.candleBurnMs;
            sound("aansteken");
            if (p.gang.size === ROOMS.gang.candles.length) completeRoom(p); else sendSt(p);
          }
        }
      } else if (room === "toren") {
        const T = world.toren, R = ROOMS.toren;
        if (T.webGoneUntil <= now) {
          if (inp.hold && on(hit, "toren", R.web)) {
            T.webBurn += dt / cfg.webBurnS; p.progress = Math.min(1, T.webBurn);
            if (T.webBurn >= 1) { T.webBurn = 0; T.webGoneUntil = now + cfg.webRegrowMs; sound("vuur"); say(p, "verteller", "webGone"); sendSt(p); }
          }
        } else if (inp.hold && on(hit, "toren", R.rope)) {
          if (!p.grab) p.grab = { v: hit.v };
          const pulled = hit.v - p.grab.v;
          p.progress = Math.max(0, Math.min(1, pulled / cfg.pullDist));
          if (pulled >= cfg.pullDist) { T.ringT = now; sound("klok"); fx("bel", true); completeRoom(p); }
        } else if (inp.hold && p.grab && hit && hit.shard === "toren" && hit.v > p.grab.v) {
          // touw vast en naar beneden aan het trekken: je mag even onder het touw uitkomen
          const pulled = hit.v - p.grab.v;
          p.progress = Math.max(0, Math.min(1, pulled / cfg.pullDist));
          if (pulled >= cfg.pullDist) { T.ringT = now; sound("klok"); fx("bel", true); completeRoom(p); }
        } else { p.grab = null; p.progress = 0; }
      } else if (room === "slaapzaal") {
        const S = world.slaapzaal, R = ROOMS.slaapzaal;
        // trillen: hoe dichter bij de grendel, hoe harder je vlam trilt (laag "tril" uit de toren)
        let h = 0;
        if (!p.grendel && hit && hit.shard === "slaapzaal") h = Math.max(0, 1 - dist(hit, R.grendel) / 0.5);
        p.hint = h;
        if (Math.abs(h - p.hintSent) > 0.05 && now - p.hintSentT >= cfg.hintEveryMs) {
          p.hintSent = h; p.hintSentT = now; toPhone(p.id, { t: "hint", v: +h.toFixed(2) });
        }
        if (!p.grendel) {
          if (tap && on(hit, "slaapzaal", R.grendel)) {
            p.grendel = true; S.grendelUntil = now + cfg.grendelMs; sound("grendel"); say(p, "verteller", "grendel");
            p.hint = 0; p.hintSent = 0; toPhone(p.id, { t: "hint", v: 0 }); sendSt(p);
          }
        } else if (inp.hold && hit && hit.shard === "slaapzaal" && (p.grab || on(hit, "slaapzaal", R.window))) {
          if (!p.grab) p.grab = { u: hit.u };
          const swept = Math.abs(hit.u - p.grab.u);
          p.progress = Math.min(1, swept / cfg.sweepDist);
          if (swept >= cfg.sweepDist) {
            S.shutterUntil = now + cfg.shutterOpenMs;
            if (!S.windOn) { S.windOn = true; fx("wind", true); }
            sound("wind"); completeRoom(p);
          }
        } else { p.grab = null; p.progress = 0; }
      } else if (room === "kapel") {
        if (on(hit, "kapel", ROOMS.kapel.glass, 0)) {
          const together = lampsOn("kapel", null, p) > 0;
          const need = together ? cfg.kapelStillSTogether : cfg.kapelStillS;
          if (inp.speed < cfg.stillSpeed) p.still += dt; else p.still = Math.max(0, p.still - dt * 0.75);
          p.progress = Math.min(1, p.still / need);
          if (p.still >= need) { sound("koor"); completeRoom(p); }
        } else { p.still = Math.max(0, p.still - dt * 0.75); p.progress = 0; }
      } else if (room === "poort") {
        const P = world.poort, R = ROOMS.poort;
        if (!p.poortSaid && now - p.roomT > 5000){ p.poortSaid = true; say(p, "lee", "poortStart"); }
        if (!p.poortOpen) {
          if (inp.hold && on(hit, "poort", R.doors, 0)) {
            const rate = 1 + lampsOn("poort", R.doors, p);
            p.poortHold += dt * rate;
            p.progress = Math.min(1, p.poortHold / cfg.poortHoldS);
            if (p.poortHold >= cfg.poortHoldS) {
              p.poortOpen = true; P.openUntil = now + cfg.poortOpenMs; sound("poort"); say(p, "lee", "poortOpen"); sendSt(p);
            }
          } else { p.poortHold = Math.max(0, p.poortHold - dt * 0.5); p.progress = Math.min(1, p.poortHold / cfg.poortHoldS); }
        } else if (tap && on(hit, "poort", R.switch)) {
          P.openUntil = Math.max(P.openUntil, now + cfg.lampMs);
          P.lampUntil = now + cfg.lampMs;
          if (!P.lampOn) { P.lampOn = true; fx("lamp", true); }
          sound("schakelaar"); say(p, "lee", "lamp");
          world.memory.poort = 1;
          p.endAt = now + cfg.endDelayMs;
        }
      }
    }

    function stepWorld(dt) {
      const S = world.slaapzaal, P = world.poort;
      if (S.windOn && now >= S.shutterUntil) { S.windOn = false; fx("wind", false); }
      if (P.lampOn && now >= P.lampUntil) { P.lampOn = false; fx("lamp", false); }
      // herinneringen vervagen langzaam: Lee vergeet
      for (const k of ORDER) world.memory[k] = Math.max(0, world.memory[k] - dt * 0.02);
      const anyone = [...players.values()].some((p) => p.active && p.started);
      if (anyone) { world.lastActive = now; world.resting = false; }
      else if (!world.resting && now - world.lastActive > cfg.restAfterMs) { world.resting = true; emit({ kind: "rest" }); }
    }

    const api = {
      cfg, players, world, ORDER, WALL, ROOMS, TEXT, NAMES,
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
        say(p, "verteller", "gangStart");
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
        for (const p of players.values()) if (p.started) list.push({ id: p.id, color: p.color, room: p.room, layers: p.layers.slice(), done: p.done, gang: [...p.gang], grendel: p.grendel, lit: p.lit });
        return { players: list };
      },
      restore(snap) {
        if (!snap || !Array.isArray(snap.players)) return;
        for (const s of snap.players) {
          if (typeof s.id !== "string") continue;
          const p = newPlayer(s.id, s.color);
          Object.assign(p, { started: true, active: false, room: Math.max(0, Math.min(ORDER.length - 1, s.room | 0)),
            layers: Array.isArray(s.layers) ? s.layers.slice() : [], done: !!s.done, gang: new Set(s.gang || []), grendel: !!s.grendel, lit: s.lit !== false });
          players.set(p.id, p);
        }
      },
      // input per speler: { hit:{shard,u,v}|null, hold:bool, speed:number, x, y } (x, y = schermfractie)
      input(id, inp) { const p = players.get(id); if (p) p.input = inp; },
      frame(t, dt) {
        now = t;
        for (const p of players.values()) { stepPlayer(p, dt); if (p.active && p.started) sendSt(p); }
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
  const LeeGame = { create, CFG, ROOMS, ORDER, WALL, TEXT, NAMES, LAYER_OF };
  if (typeof module === "object" && module.exports) module.exports = LeeGame;
  else root.LeeGame = LeeGame;
})(typeof window !== "undefined" ? window : globalThis);

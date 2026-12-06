// Gedeelde wiskunde + kamerinstellingen voor de straal-modus.
// Werkt in de browser (window.LeeMath / window.ROOM) en in Node (require) voor de tests.
//
// Wereld (in meter):  x = langs de muur (rechts is +), y = omhoog, z = de kamer in (weg van de muur).
// De projectiemuur ligt op z = 0, bezoekers staan op z > 0.
(function (root) {
  const ROOM = {
    wallWidth: 4.0,      // breedte van het geprojecteerde beeld
    wallHeight: 2.25,    // hoogte van het geprojecteerde beeld
    wallBottom: 0.5,     // onderkant van het beeld boven de vloer
    wallCenterX: 0,      // midden van het beeld langs de muur
    halfWidth: 3.0,      // kamer loopt van -halfWidth tot +halfWidth (voor de minikaart)
    depth: 5.0,          // diepte van de kamer (voor de minikaart)
    phoneHeight: 1.4,    // op welke hoogte mensen hun gsm vasthouden
    defaultPos: { x: 0, z: 2.5 }, // gebruikt zolang er nog geen positie binnen is
    posStaleMs: 1500,    // positie ouder dan dit = "oud" (we blijven ze wel gebruiken)
    // kalibratiekruisjes op de vloer [x, z] voor de YOLO-tracker; houd gelijk met tracker-yolo/room.json
    floorMarks: [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]],
  };

  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  function crossPoint(room) {
    return { x: room.wallCenterX, y: room.wallBottom + room.wallHeight / 2 };
  }

  // Welke hoeken (graden) heb je nodig om vanaf pos naar punt (wx, wy) op de muur te richten?
  // yaw: 0 = recht naar de muur, + = naar rechts.  pitch: 0 = horizontaal, + = omhoog.
  function anglesTo(pos, wx, wy, room) {
    const dx = wx - pos.x, dy = wy - room.phoneHeight;
    return {
      yaw: Math.atan2(dx, pos.z) * R2D,
      pitch: Math.atan2(dy, Math.hypot(dx, pos.z)) * R2D,
    };
  }

  // Kalibratie: de bezoeker richt op het kruis. Het verschil tussen wat de gsm meet en
  // wat het zou moeten zijn vanaf zijn positie, is de offset.
  // target = het punt op de muur (meter: {x, y}) waar de bezoeker op dat moment naar richt (standaard het kruis)
  function calibrate(pos, yaw, pitch, room, target) {
    const c = target || crossPoint(room);
    const want = anglesTo(pos, c.x, c.y, room);
    return { yawOff: want.yaw - yaw, pitchOff: want.pitch - pitch };
  }

  // Straal vanaf pos (op gsm-hoogte) in richting (yaw, pitch) snijden met de muur.
  // Geeft genormaliseerde beeldcoördinaten terug: -1..1, (0,0) = kruis, y + = omhoog.
  function rayHit(pos, yawDeg, pitchDeg, room) {
    const yaw = yawDeg * D2R, pitch = pitchDeg * D2R;
    const dx = Math.sin(yaw) * Math.cos(pitch);
    const dy = Math.sin(pitch);
    const dz = -Math.cos(yaw) * Math.cos(pitch);
    if (dz > -1e-4) return null;            // richt weg van de muur
    const t = -pos.z / dz;
    const hx = pos.x + t * dx, hy = room.phoneHeight + t * dy;
    const c = crossPoint(room);
    return {
      x: (hx - c.x) / (room.wallWidth / 2),
      y: (hy - c.y) / (room.wallHeight / 2),
      wx: hx, wy: hy,
    };
  }

  // Drift opvangen: richt iemand voorbij de rand, schuif dan de offset mee zodat de lamp op de rand blijft.
  // Geeft nieuwe offsets terug (of dezelfde als er niets te doen is).
  function edgeCorrect(pos, yaw, pitch, off, room, margin) {
    margin = margin == null ? 1.0 : margin;
    let { yawOff, pitchOff } = off;
    const hit = rayHit(pos, yaw + yawOff, pitch + pitchOff, room);
    if (!hit) return off;
    const c = crossPoint(room);
    if (Math.abs(hit.x) > margin) {
      const edgeX = c.x + Math.sign(hit.x) * margin * room.wallWidth / 2;
      const need = Math.atan2(edgeX - pos.x, pos.z) * R2D;  // hx = x + z*tan(yaw), los van pitch
      yawOff += need - (yaw + yawOff);
    }
    if (Math.abs(hit.y) > margin) {
      const edgeY = c.y + Math.sign(hit.y) * margin * room.wallHeight / 2;
      const cy = Math.cos((yaw + yawOff) * D2R);
      const need = Math.atan((edgeY - room.phoneHeight) * cy / pos.z) * R2D; // hy = h + z*tan(p)/cos(yaw)
      pitchOff += need - (pitch + pitchOff);
    }
    return { yawOff, pitchOff };
  }

  // ---------- homografie (camerabeeld -> kamer) ----------
  // src: 4 punten [u,v] in het beeld (0..1), dst: 4 punten [x,z] in meter. Geeft 8 coëfficiënten terug.
  function homography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [u, v] = src[i], [X, Y] = dst[i];
      A.push([u, v, 1, 0, 0, 0, -u * X, -v * X]); b.push(X);
      A.push([0, 0, 0, u, v, 1, -u * Y, -v * Y]); b.push(Y);
    }
    return solve(A, b);
  }
  function applyH(h, u, v) {
    const w = h[6] * u + h[7] * v + 1;
    return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
  }
  // Meer dan 4 punten: kleinste kwadraten. Meetfouten middelen uit in plaats van het hele beeld scheef te trekken.
  function homographyLS(src, dst) {
    const n = src.length;
    if (n < 4 || dst.length !== n) return null;
    if (n === 4) return homography(src, dst);
    if (!spread(src)) return null;
    const AtA = Array.from({ length: 8 }, () => new Array(8).fill(0)), Atb = new Array(8).fill(0);
    const add = (r, b) => {
      for (let i = 0; i < 8; i++) { Atb[i] += r[i] * b; for (let j = 0; j < 8; j++) AtA[i][j] += r[i] * r[j]; }
    };
    for (let i = 0; i < n; i++) {
      const [u, v] = src[i], [X, Y] = dst[i];
      add([u, v, 1, 0, 0, 0, -u * X, -v * X], X);
      add([0, 0, 0, u, v, 1, -u * Y, -v * Y], Y);
    }
    return solve(AtA, Atb);
  }
  // minstens 3 punten die niet op één lijn liggen
  function spread(pts) {
    let best = 0;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
      const a = (pts[j][0] - pts[i][0]) * (pts[k][1] - pts[i][1]) - (pts[j][1] - pts[i][1]) * (pts[k][0] - pts[i][0]);
      best = Math.max(best, Math.abs(a) / 2);
    }
    return best > 1e-4;
  }

  // Lensvervorming (tonvorm van een webcam) met één radiale term k1, rond het midden van het beeld.
  // u, v in 0..1, aspect = breedte / hoogte van het camerabeeld.
  function undistort(u, v, k1, aspect) {
    if (!k1) return [u, v];
    const dx = (u - 0.5) * (aspect || 1), dy = v - 0.5;
    const f = 1 + k1 * (dx * dx + dy * dy);
    return [0.5 + (u - 0.5) * f, 0.5 + (v - 0.5) * f];
  }

  // Kalibratie camera -> kamer uit N >= 4 punten {u, v, x, z}.
  // Geeft { H, k1, aspect, res, rms, loo, looRms } terug. Afstanden in meter.
  // loo = "leave-one-out": per punt de fout als dat punt NIET meedoet bij het rekenen.
  // Dat is een eerlijke schatting van hoe ver een gsm ernaast zit (met 4 punten is de gewone fout altijd 0).
  function fitCalibration(pts, opts) {
    opts = opts || {};
    const aspect = opts.aspect || 4 / 3;
    if (!pts || pts.length < 4) return null;
    const all = pts.map((_, i) => i);
    const fitH = (k1, idx) => homographyLS(idx.map(i => undistort(pts[i].u, pts[i].v, k1, aspect)), idx.map(i => [pts[i].x, pts[i].z]));
    const errAt = (H, k1, i) => {
      const [a, b] = undistort(pts[i].u, pts[i].v, k1, aspect), [x, z] = applyH(H, a, b);
      const e = Math.hypot(x - pts[i].x, z - pts[i].z);
      return Number.isFinite(e) ? e : Infinity;
    };
    const rmsOf = (arr) => Math.sqrt(arr.reduce((s, e) => s + e * e, 0) / arr.length);
    const fitRms = (k1) => { const H = fitH(k1, all); return H ? rmsOf(all.map(i => errAt(H, k1, i))) : Infinity; };
    const looErrs = (k1) => pts.length < 5 ? null : all.map(i => {
      const H = fitH(k1, all.filter(j => j !== i));
      return H ? errAt(H, k1, i) : Infinity;
    });

    let k1 = 0;
    if (opts.lens && pts.length >= 6) {
      let bestK = 0, bestE = fitRms(0);
      for (let k = -0.6; k <= 0.6 + 1e-9; k += 0.02) { const e = fitRms(k); if (e < bestE) { bestE = e; bestK = k; } }
      for (let step = 0.01, it = 0; step > 1e-4 && it < 200; it++) {
        let moved = false;
        for (const k of [bestK - step, bestK + step]) { const e = fitRms(k); if (e < bestE) { bestE = e; bestK = k; moved = true; } }
        if (!moved) step /= 2;
      }
      // enkel gebruiken als het de fout op punten die niet meedoen echt kleiner maakt (geen overfitting)
      if (rmsOf(looErrs(bestK)) < rmsOf(looErrs(0)) * 0.95) k1 = bestK;
    }
    const H = fitH(k1, all);
    if (!H) return null;
    const res = all.map(i => errAt(H, k1, i));
    const loo = looErrs(k1);
    // Verdacht punt: laat je het weg, dan kloppen alle andere punten ineens wel.
    // Vanaf 6 punten (anders is er te weinig overschot om te vergelijken).
    let suspect = -1;
    if (pts.length >= 6 && rmsOf(res) > 0.03) {
      const rest = all.map(i => {
        const idx = all.filter(j => j !== i), Hi = fitH(k1, idx);
        return Hi ? rmsOf(idx.map(j => errAt(Hi, k1, j))) : Infinity;
      });
      const best = rest.indexOf(Math.min(...rest));
      const sorted = [...rest].sort((a, b) => a - b);
      if (sorted[0] < rmsOf(res) * 0.35 && sorted[0] < sorted[1] * 0.5) suspect = best;
    }
    return { H, k1, aspect, res, rms: rmsOf(res), loo, looRms: loo ? rmsOf(loo) : null, suspect };
  }
  function imageToRoom(cal, u, v) {
    const [a, b] = undistort(u, v, cal.k1, cal.aspect);
    return applyH(cal.H, a, b);
  }

  // ---------- blobs in het camerabeeld ----------
  // labels: Int8Array (w*h), -1 = niets, 0..k = index van de speler wiens kleur hier zit.
  // Geeft samenhangende vlekken terug (8 buren): { label, n, cx, cy, x0, y0, x1, y1 } in pixels.
  let _seen = null, _stack = null;
  function findBlobs(labels, w, h, minN) {
    const N = w * h;
    if (!_seen || _seen.length !== N) { _seen = new Uint8Array(N); _stack = new Int32Array(N); } else _seen.fill(0);
    const seen = _seen, stack = _stack, out = [];
    for (let i = 0; i < N; i++) {
      const L = labels[i];
      if (L < 0 || seen[i]) continue;
      let sp = 0, n = 0, su = 0, sv = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
      stack[sp++] = i; seen[i] = 1;
      while (sp) {
        const j = stack[--sp], x = j % w, y = (j - x) / w;
        n++; su += x; sv += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= w) continue;
            const k = yy * w + xx;
            if (!seen[k] && labels[k] === L) { seen[k] = 1; stack[sp++] = k; }
          }
        }
      }
      if (n >= (minN || 1)) out.push({ label: L, n, cx: su / n, cy: sv / n, x0, y0, x1, y1 });
    }
    return out;
  }
  // Kies uit de vlekken van één kleur de gsm: groot én dicht bij waar hij vorige keer was.
  // Stukken vlak naast de gekozen vlek (rand onderbroken door een duim) tellen mee.
  function pickBlob(blobs, prev, gate) {
    if (!blobs || !blobs.length) return null;
    let best = null, bs = -1;
    for (const b of blobs) {
      const d = prev ? Math.hypot(b.cx - prev.cx, b.cy - prev.cy) : 0;
      const s = b.n * Math.exp(-((d / gate) ** 2));
      if (s > bs) { bs = s; best = b; }
    }
    const pad = Math.max(2, best.x1 - best.x0 + 1, best.y1 - best.y0 + 1);
    let n = 0, su = 0, sv = 0, parts = 0;
    for (const b of blobs) {
      if (b.x0 > best.x1 + pad || b.x1 < best.x0 - pad || b.y0 > best.y1 + pad || b.y1 < best.y0 - pad) continue;
      n += b.n; su += b.cx * b.n; sv += b.cy * b.n; parts++;
    }
    return { n, cx: su / n, cy: sv / n, parts };
  }

  // ---------- One Euro-filter (stil = stabiel, snel = weinig vertraging) ----------
  // Tijd in ms. Na meer dan 1 s zonder meting begint hij opnieuw (geen glijden vanaf een oude plek).
  function oneEuro() {
    let x = null, dx = 0, t = null;
    const alpha = (cut, dt) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    return {
      filter(v, tMs, minCutoff, beta, dCutoff) {
        if (x == null || t == null || tMs - t > 1000) { x = v; dx = 0; t = tMs; return v; }
        const dt = Math.max((tMs - t) / 1000, 1e-3); t = tMs;
        dx += alpha(dCutoff || 1, dt) * ((v - x) / dt - dx);
        x += alpha(minCutoff + beta * Math.abs(dx), dt) * (v - x);
        return x;
      },
      reset() { x = null; t = null; dx = 0; },
    };
  }

  function solve(A, b) { // Gauss met pivot
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null; // punten op één lijn
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  // hue (0..360) van een rgb-pixel, plus verzadiging en helderheid (0..1)
  function hsv(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, max ? d / max : 0, max / 255];
  }
  function hueDist(a, b) { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

  const api = {
    ROOM, crossPoint, anglesTo, calibrate, rayHit, edgeCorrect,
    homography, homographyLS, applyH, undistort, fitCalibration, imageToRoom,
    findBlobs, pickBlob, oneEuro, hsv, hueDist, D2R, R2D,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LeeMath = api; root.ROOM = ROOM; }
})(typeof window !== "undefined" ? window : globalThis);

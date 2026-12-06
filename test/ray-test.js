// Test van de straal-wiskunde (gsm-hoeken + positie -> plek op de muur): node test/ray-test.js
const assert = require("assert");
const M = require("../public/lee-math.js");
const R = M.ROOM;
const near = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} ≠ ${b}`);

// 1. kalibreren op het kruis vanaf A -> straal raakt het kruis
const A = { x: -1.2, z: 2.0 };
const yawMeasured = 37, pitchMeasured = -4; // willekeurig nulpunt van de gsm
const off = M.calibrate(A, yawMeasured, pitchMeasured, R);
let hit = M.rayHit(A, yawMeasured + off.yawOff, pitchMeasured + off.pitchOff, R);
near(hit.x, 0, "kruis x na kalibratie"); near(hit.y, 0, "kruis y na kalibratie");

// 2. opzij stappen zonder te draaien -> straal schuift evenveel mee (evenwijdig)
const B = { x: A.x + 0.5, z: A.z };
hit = M.rayHit(B, yawMeasured + off.yawOff, pitchMeasured + off.pitchOff, R);
near(hit.wx, 0.5, "evenwijdig verschoven", 1e-9);

// 3. naar B wandelen en opnieuw op het kruis richten -> zonder herkalibreren weer (0,0)
const want = M.anglesTo(B, M.crossPoint(R).x, M.crossPoint(R).y, R);
hit = M.rayHit(B, want.yaw, want.pitch, R);  // ware hoeken = gemeten + offset
near(hit.x, 0, "kruis vanaf B x"); near(hit.y, 0, "kruis vanaf B y");

// 4. een hoek van het beeld raken
const tr = { x: R.wallCenterX + R.wallWidth / 2, y: R.wallBottom + R.wallHeight };
const a = M.anglesTo(B, tr.x, tr.y, R);
hit = M.rayHit(B, a.yaw, a.pitch, R);
near(hit.x, 1, "rechtsboven x"); near(hit.y, 1, "rechtsboven y");

// 5. wegrichten van de muur -> geen treffer
assert.strictEqual(M.rayHit(B, 120, 0, R), null, "achteruit richten");

// 6. rand meeschuiven: voorbij de rand -> offset past aan zodat je op de rand zit
const far = M.anglesTo(B, R.wallCenterX + R.wallWidth, M.crossPoint(R).y, R); // ver rechts
const o2 = M.edgeCorrect(B, far.yaw, far.pitch, { yawOff: 0, pitchOff: 0 }, R, 1.0);
hit = M.rayHit(B, far.yaw + o2.yawOff, far.pitch + o2.pitchOff, R);
near(hit.x, 1, "rand meeschuiven x", 1e-6);
const up = M.anglesTo(B, 0.3, R.wallBottom + R.wallHeight * 1.8, R);   // ver boven
const o3 = M.edgeCorrect(B, up.yaw, up.pitch, { yawOff: 0, pitchOff: 0 }, R, 1.0);
hit = M.rayHit(B, up.yaw + o3.yawOff, up.pitch + o3.pitchOff, R);
near(hit.y, 1, "rand meeschuiven y", 1e-6);

// 7. homografie: 4 beeldpunten -> kamer, en een tussenpunt klopt
const src = [[0.1, 0.8], [0.9, 0.82], [0.75, 0.35], [0.25, 0.33]];
const dst = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]];
const Hm = M.homography(src, dst);
src.forEach((s, i) => { const [x, z] = M.applyH(Hm, s[0], s[1]); near(x, dst[i][0], `H punt ${i} x`, 1e-9); near(z, dst[i][1], `H punt ${i} z`, 1e-9); });
assert.strictEqual(M.homography([[0, 0], [0.5, 0.5], [1, 1], [0.2, 0.2]], dst), null, "punten op één lijn");

// 8. kleurherkenning
const [h1] = M.hsv(255, 0, 0), [h2] = M.hsv(0, 0, 255);
near(h1, 0, "rood"); near(h2, 240, "blauw");
near(M.hueDist(350, 10), 20, "hue rond 0°");

// 9. kalibratie met meer punten: ruis middelt uit, en de leave-one-out-fout meet de nauwkeurigheid
{
  const Hinv = M.homography(dst, src);  // kamer -> beeld (omgekeerde van test 7) = onze "echte" camera
  const toImg = ([x, z]) => M.applyH(Hinv, x, z);
  const roomPts = [];
  for (const x of [-2, 0, 2]) for (const z of [1.2, 2.6, 4.0]) roomPts.push([x, z]);
  // pseudo-willekeurige ruis van ±1,5 promille van de beeldbreedte (zo nauwkeurig vang je een gsm ongeveer)
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.003;
  const pts = roomPts.map(([x, z]) => { const [u, v] = toImg([x, z]); return { u: u + rnd(), v: v + rnd(), x, z }; });
  const cal = M.fitCalibration(pts, { aspect: 4 / 3 });
  assert.ok(cal && cal.H, "kalibratie met 9 punten");
  assert.ok(cal.rms < 0.05, `rms klein: ${cal.rms}`);
  assert.ok(cal.looRms != null && cal.looRms < 0.08, `leave-one-out klein: ${cal.looRms}`);
  const [cu, cv] = toImg([0.7, 3.1]);
  const [rx, rz] = M.imageToRoom(cal, cu, cv);
  assert.ok(Math.hypot(rx - 0.7, rz - 3.1) < 0.05, `tussenpunt ${rx}, ${rz}`);
  // met 4 punten: exact, maar geen leave-one-out mogelijk
  assert.strictEqual(M.fitCalibration(pts.slice(0, 4).map((p, i) => ({ ...p, u: src[i][0], v: src[i][1], x: dst[i][0], z: dst[i][1] })), {}).loo, null, "4 punten: geen loo");
  // een verkeerd opgemeten kruisje springt eruit in de leave-one-out
  const bad = pts.map((p, i) => i === 4 ? { ...p, x: p.x + 0.6 } : p);
  const calBad = M.fitCalibration(bad, {});
  assert.strictEqual(calBad.loo.indexOf(Math.max(...calBad.loo)), 4, "verkeerd opgemeten punt herkend");
  assert.strictEqual(calBad.suspect, 4, "verdacht punt (9 punten)");
  assert.strictEqual(cal.suspect, -1, "geen verdacht punt als alles klopt");
  // ook met maar 6 punten in 2 rijen, waar de leave-one-out het niet aanwijst
  for (let k = 0; k < 6; k++) {
    const six = pts.slice(0, 6).map((p, i) => i === k ? { ...p, x: p.x + 0.4 } : p);
    assert.strictEqual(M.fitCalibration(six, {}).suspect, k, `verdacht punt ${k} van 6`);
  }
  assert.strictEqual(M.homographyLS([[0, 0], [0.2, 0.2], [0.4, 0.4], [0.6, 0.6], [0.8, 0.8]], dst.concat([[0, 2]])), null, "LS op één lijn");
}

// 10. lensvervorming: tonvormig beeld, k1 wordt teruggevonden en de fout zakt
{
  const aspect = 16 / 9, kTrue = 0.25;
  const distort = (u, v) => { // undistort omkeren met vaste-puntiteratie
    let a = u, b = v;
    for (let i = 0; i < 50; i++) { const [uu, vv] = M.undistort(a, b, kTrue, aspect); a += u - uu; b += v - vv; }
    return [a, b];
  };
  // rooster van kruisjes over het hele camerabeeld (de randen vervormen het meest)
  const pts = [];
  for (const u of [0.1, 0.37, 0.63, 0.9]) for (const v of [0.35, 0.6, 0.88]) {
    const [x, z] = M.applyH(Hm, u, v), [du, dv] = distort(u, v);
    assert.ok(du > 0 && du < 1 && dv > 0 && dv < 1, "testpunt in beeld");
    pts.push({ u: du, v: dv, x, z });
  }
  const plain = M.fitCalibration(pts, { aspect, lens: false });
  const lens = M.fitCalibration(pts, { aspect, lens: true });
  assert.ok(Math.abs(lens.k1 - kTrue) < 0.02, `k1 teruggevonden: ${lens.k1}`);
  assert.ok(lens.looRms < plain.looRms / 3, `lens beter: ${lens.looRms} vs ${plain.looRms}`);
  const flat = pts.map(p => { const [u, v] = M.undistort(p.u, p.v, kTrue, aspect); return { ...p, u, v }; });
  assert.strictEqual(M.fitCalibration(flat, { aspect, lens: true }).k1, 0, "geen k1 als het niet helpt");
}

// 11. blobs: speler 0 heeft een grote vlek, een stuk ernaast (duim over de rand) en een los ruispixel
{
  const w = 20, h = 10, L = new Int8Array(w * h).fill(-1);
  const box = (x0, y0, x1, y1, l) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L[y * w + x] = l; };
  box(1, 1, 3, 3, 0); box(5, 1, 5, 3, 0); box(15, 6, 15, 6, 0); box(10, 5, 11, 6, 1);
  const blobs = M.findBlobs(L, w, h, 1);
  assert.strictEqual(blobs.length, 4, "4 vlekken");
  const p0 = blobs.filter(b => b.label === 0);
  const pick = M.pickBlob(p0, null, 5);
  assert.strictEqual(pick.n, 12, "grootste + aanpalend stuk, zonder ruis");
  assert.strictEqual(pick.parts, 2, "2 stukken samengevoegd");
  near(pick.cx, (2 * 9 + 5 * 3) / 12, "zwaartepunt x");
  near(M.pickBlob(p0, { cx: 15, cy: 6 }, 2).cx, 15, "dicht bij vorige plek wint");
  assert.strictEqual(M.findBlobs(L, w, h, 3).length, 3, "minN filtert");
}

// 12. One Euro: stil = ruis weg, beweging = volgt snel
{
  const f = M.oneEuro();
  let t = 0, v = 0, maxDev = 0;
  for (let i = 0; i < 300; i++, t += 33) { v = f.filter(1 + (i % 2 ? 0.03 : -0.03), t, 0.8, 4); if (i > 60) maxDev = Math.max(maxDev, Math.abs(v - 1)); }
  assert.ok(maxDev < 0.01, `ruis gedempt: ${maxDev}`);
  for (let i = 0; i < 30; i++, t += 33) v = f.filter(1 + i * 0.033, t, 0.8, 4); // 1 m/s, 1 s lang
  assert.ok(Math.abs(v - (1 + 29 * 0.033)) < 0.12, `volgt beweging: ${v}`);
  near(f.filter(5, t + 2000, 0.8, 4), 5, "herstart na pauze");
}

// kalibreren op een ander punt dan het kruis (de QR-code links): richt je daarna op dat punt, dan raak je het
{
  const M = require("../public/lee-math.js"), R = M.ROOM, pos = { x: 0.8, z: 2.2 }, target = { x: -1.6, y: R.wallBottom + 0.3 };
  const off = M.calibrate(pos, 12, -20, R, target), want = M.anglesTo(pos, target.x, target.y, R);
  const hit = M.rayHit(pos, 12 + off.yawOff, -20 + off.pitchOff, R);
  near(hit.wx, target.x, "kalibratie op een eigen richtpunt: x"); near(hit.wy, target.y, "kalibratie op een eigen richtpunt: y");
  near(off.yawOff, want.yaw - 12, "yawOff");
}

console.log("✓ alle straal-tests geslaagd");

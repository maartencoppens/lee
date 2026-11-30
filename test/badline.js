// Proxy die een mobiele lijn nabootst: latency + jitter, stall (alles even vast), blackhole (half-open: niks komt
// nog door, maar de gsm merkt niet dat de verbinding dood is).
// Gebruikt door test/bad-line.py.  node test/badline.js <luisterpoort> <serverpoort> <controlpoort>
// control: GET /set?lat=150&jit=100   GET /stall?ms=3000   GET /hole?on=1|0   GET /stats
const net = require("net"), http = require("http");
const [listen, target, ctl] = process.argv.slice(2).map(Number);
const st = { lat: 20, jit: 0, stallUntil: 0, hole: false, conns: 0, open: 0 };
net.createServer((c) => {
  st.conns++; st.open++;
  const s = net.connect(target, "127.0.0.1");
  let upLast = 0, downLast = 0, upGone = false;
  const pipe = (from, to, dir) => from.on("data", (d) => {
    if (st.hole) return; // weg ermee, zonder iets te sluiten
    const now = Date.now();
    let t = Math.max(now, st.stallUntil) + st.lat + Math.random() * st.jit;
    if (dir === "up") { t = Math.max(t, upLast); upLast = t; } else { t = Math.max(t, downLast); downLast = t; }
    setTimeout(() => { if (!to.destroyed) to.write(d); }, t - now);
  });
  pipe(c, s, "up"); pipe(s, c, "down");
  // server sluit (bv. zijn heartbeat ziet de gsm niet meer): in hole-modus hoort de gsm dat NIET (zoals bij 4G/NAT)
  s.on("close", () => { upGone = true; if (!st.hole) c.destroy(); });
  c.on("close", () => { st.open--; s.destroy(); });
  c.on("error", () => {}); s.on("error", () => {});
}).listen(listen);
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"), q = u.searchParams;
  if (u.pathname === "/set") { if (q.has("lat")) st.lat = +q.get("lat"); if (q.has("jit")) st.jit = +q.get("jit"); }
  if (u.pathname === "/stall") st.stallUntil = Date.now() + +q.get("ms");
  if (u.pathname === "/hole") st.hole = q.get("on") === "1";
  res.end(JSON.stringify(st));
}).listen(ctl);

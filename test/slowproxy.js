// TCP-proxy die de richting gsm → server vertraagt (latency) en afknijpt (bytes per seconde). Gebruikt door test/slow-line.py
// node test/slowproxy.js <luisterpoort> <serverpoort> <bytes per seconde> <latency ms>
const net = require("net");
const [listen, target, bps, lat] = process.argv.slice(2).map(Number);
net.createServer((c) => {
  const s = net.connect(target, "127.0.0.1");
  const q = []; let budget = 0;
  c.on("data", (d) => q.push({ d, t: Date.now() + lat }));
  setInterval(() => {
    budget += bps / 100;
    while (q.length && q[0].t <= Date.now() && budget >= q[0].d.length) { const x = q.shift(); budget -= x.d.length; s.write(x.d); }
    if (budget > bps) budget = bps;
  }, 10);
  s.on("data", (d) => setTimeout(() => c.write(d), lat));
  c.on("close", () => s.destroy()); s.on("close", () => c.destroy());
  c.on("error", () => {}); s.on("error", () => {});
}).listen(listen);

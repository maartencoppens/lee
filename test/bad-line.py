"""Slechte-mobiele-lijn-test: blijft de kaars vloeiend bij vertraging, en herstelt de gsm zelf na een dode lijn?

Zet test/badline.js tussen gsm en server (de projectie praat rechtstreeks met de server) en speelt:
1. veel vertraging + jitter (ping ±250-480 ms, zoals een quick tunnel of verre server op 4G):
   de projectie moet nog minstens 20 posities per seconde krijgen (vroeger: ±10, door een vaste limiet van 4).
2. een dode lijn van 8 s (half-open: de browser denkt dat de verbinding nog open is, zoals bij wifi ↔ 4G
   of een iOS-scherm dat even uit ging): de gsm moet dat zelf merken, opnieuw verbinden met dezelfde id,
   en binnen 6 s na het herstel weer posities leveren (vroeger: bleef hij voor altijd "verbonden" en vast).

Gebruik:  python test/bad-line.py      (of CHROME=/pad/naar/chrome python test/bad-line.py)
"""
import json, os, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME") or next((p for p in ["/usr/bin/google-chrome", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] if os.path.exists(p)), None)
SRV, PX, CTL = 3994, 3995, 3998

srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(SRV)}, stdout=subprocess.DEVNULL)
px = subprocess.Popen(["node", str(ROOT / "test" / "badline.js"), str(PX), str(SRV), str(CTL)])
time.sleep(1)
ctl = lambda path: json.loads(urllib.request.urlopen(f"http://127.0.0.1:{CTL}{path}").read())
fails = []


def check(cond, msg):
    print(("  ✓ " if cond else "  ✗ ") + msg)
    if not cond: fails.append(msg)


try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME)
        d = b.new_context(viewport={"width": 1280, "height": 720}).new_page()
        d.goto(f"http://localhost:{SRV}/display"); d.wait_for_function("window.LEE")
        p = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
        p.goto(f"http://localhost:{PX}/")
        p.click("#btnStart"); p.wait_for_selector("#play.on", timeout=20000); time.sleep(2)
        p.evaluate("setInterval(() => { pos.x = Math.sin(performance.now()/500)*0.8 }, 16)")
        pid = p.evaluate("myId")
        hz = lambda: d.evaluate(f"LEE.players.get('{pid}').hz")

        print("1. veel vertraging + jitter")
        ctl("/set?lat=120&jit=120"); time.sleep(4)
        samples = []
        for _ in range(5): time.sleep(1); samples.append(hz())
        avg = sum(samples) / len(samples)
        check(avg >= 20, f"projectie krijgt gemiddeld {avg:.0f} posities/s (≥ 20), ping {p.evaluate('rtt')} ms")

        print("2. dode lijn (half-open) van 8 s")
        ctl("/set?lat=40&jit=20"); time.sleep(2)
        ctl("/hole?on=1"); time.sleep(8)
        check(p.evaluate("reconnects") >= 1, "gsm merkt zelf dat de lijn dood is en verbindt opnieuw")
        ctl("/hole?on=0"); t0 = time.time(); back = None
        while time.time() - t0 < 10:
            if p.evaluate("connected") and hz() >= 20: back = time.time() - t0; break
            time.sleep(0.25)
        check(back is not None and back <= 6, f"na het herstel weer ≥ 20 posities/s na {back and round(back, 1)} s (≤ 6 s)")
        check(p.evaluate("myId") == pid, "zelfde speler-id na opnieuw verbinden (zelfde kleur, voortgang blijft)")
        check(not d.evaluate(f"LEE.players.get('{pid}').gone"), "projectie ziet de speler weer")
        b.close()
finally:
    px.terminate(); srv.terminate()

if fails:
    print(f"✗ {len(fails)} mislukt"); sys.exit(1)
print("✓ slechte-mobiele-lijn-test geslaagd")

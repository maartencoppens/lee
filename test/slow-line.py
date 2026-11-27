"""Slechte-lijn-test: bouwt de gsm een wachtrij op als de verbinding te traag is?

Zet een proxy tussen gsm en server die maar 800 B/s doorlaat met 150 ms vertraging (krapper dan
30 posities per seconde), laat de gsm 30 s bewegen en meet hoe ver de lamp op de projectie achterloopt.
Zonder ontvangstbevestiging (k) liep dat op tot meer dan 6 s; nu moet het onder 1 s blijven.

Gebruik:  python test/slow-line.py
"""
import os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME") or next((p for p in ["/usr/bin/google-chrome", "/usr/bin/chromium"] if os.path.exists(p)), None)
SRV, PX = 3996, 3997

srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(SRV)}, stdout=subprocess.DEVNULL)
px = subprocess.Popen(["node", str(ROOT / "test" / "slowproxy.js"), str(PX), str(SRV), "800", "150"])
time.sleep(1)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME)
        d = b.new_context(viewport={"width": 1280, "height": 720}).new_page()
        d.goto(f"http://localhost:{SRV}/display"); d.wait_for_function("window.LEE")
        p = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
        p.goto(f"http://localhost:{PX}/")
        p.click("#btnStart"); p.wait_for_selector("#play.on", timeout=20000); time.sleep(3)
        pid = p.evaluate("myId")
        t0 = time.time()
        while time.time() - t0 < 30:
            p.evaluate("pos.x = Math.sin(performance.now()/500)*0.8"); time.sleep(0.05)
        p.evaluate("pos.x = 0.95"); t1 = time.time()
        while time.time() - t1 < 60:
            if abs(d.evaluate(f"LEE.players.get('{pid}').tx") - 0.95) < 0.01: break
            time.sleep(0.05)
        lag = time.time() - t1
        b.close()
    print(f"na 30 s bewegen over een slechte lijn: lamp {lag:.1f} s achter")
    if lag > 1.0:
        print("✗ te veel vertraging: er bouwt zich een wachtrij op"); sys.exit(1)
    print("✓ slechte-lijn-test geslaagd")
finally:
    px.terminate(); srv.terminate()

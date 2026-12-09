"""Gebaren-test: houden de browsergebaren (zoomen, dubbeltik, lang drukken, scrollen, herladen) zich koest
op de gsm-pagina, en blijft vasthouden werken met echte aanraking (ook met een tweede vinger)?

Gebruikt echte aanrakingen via het Chrome DevTools Protocol op een gsm-scherm (390×844, touch).
Gebruik:  python test/gestures.py
"""
import os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME") or next((p for p in ["/usr/bin/google-chrome", "/usr/bin/chromium"] if os.path.exists(p)), None)
PORT = 3993
BASE = f"http://localhost:{PORT}"
passed = []


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    passed.append(msg); print("  ✓", msg)


def main():
    srv = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(PORT)}, stdout=subprocess.DEVNULL)
    time.sleep(1)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path=CHROME)
            d = b.new_context(viewport={"width": 1280, "height": 720}).new_page()
            d.goto(BASE + "/display"); d.wait_for_function("window.LEE")
            ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            p = ctx.new_page()
            errors = []
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.goto(BASE + "/?debug")  # ?debug: het debugpaneel (instellingen) is er enkel dan
            ok(p.is_hidden("#inAppWarn"), "gewone browser: geen melding over app-browser")
            p.click("#btnStart"); p.wait_for_selector("#play.on", timeout=5000)
            pid = p.evaluate("myId")
            time.sleep(0.5)
            cdp = ctx.new_cdp_session(p)
            box = p.locator("#flameArea").bounding_box()
            cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

            def touch(kind, pts):
                cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in pts]})

            disp_hold = lambda: d.evaluate(f"(LEE.players.get('{pid}')||{{}}).hold === true")

            # 1. vasthouden met één vinger, en slepen over de vlam
            touch("touchStart", [(1, cx, cy)]); time.sleep(0.3)
            ok(p.evaluate("holding") and p.evaluate("document.getElementById('flameArea').classList.contains('hold')"), "vinger op de vlam = vasthouden")
            for k in range(10):
                touch("touchMove", [(1, cx + k * 8, cy + k * 12)]); time.sleep(0.03)
            time.sleep(0.3)
            ok(p.evaluate("holding"), "slepen over de vlam: blijft vasthouden")
            ok(disp_hold(), "omlaag geschoven: het luikje is open, de projectie ziet het (h:1)")
            ok(p.evaluate("window.scrollY") == 0 and p.evaluate("document.querySelector('#play').scrollTop") == 0, "slepen over de vlam scrolt de pagina niet")

            # 2. tweede vinger erbij en weer weg: blijft vasthouden
            touch("touchStart", [(1, cx + 72, cy + 108), (2, cx - 60, cy)]); time.sleep(0.2)
            touch("touchEnd", [(1, cx + 72, cy + 108)]); time.sleep(0.3)  # vinger 2 los, vinger 1 blijft
            ok(p.evaluate("holding"), "tweede vinger loslaten: je houdt nog vast met de eerste")
            touch("touchEnd", []); time.sleep(0.3)
            ok(not p.evaluate("holding"), "alle vingers los: vasthouden stopt")
            time.sleep(0.3)
            ok(not disp_hold(), "projectie ziet het loslaten (h:0)")

            # 3. lang drukken: geen menu, geen selectie, en het telt als vasthouden
            touch("touchStart", [(1, cx, cy)]); time.sleep(1.2)
            ok(p.evaluate("holding"), "lang drukken = vasthouden")
            ok(p.evaluate("String(getSelection())") == "", "lang drukken selecteert geen tekst")
            touch("touchEnd", []); time.sleep(0.2)
            prevented = p.evaluate("""() => {
                const r = {};
                const fire = (el, ev) => { el.dispatchEvent(ev); return ev.defaultPrevented; };
                r.context = fire(document.getElementById('say'), new MouseEvent('contextmenu', {bubbles:true, cancelable:true}));
                r.select = fire(document.getElementById('task'), new Event('selectstart', {bubbles:true, cancelable:true}));
                r.dbl = fire(document.body, new MouseEvent('dblclick', {bubbles:true, cancelable:true}));
                r.gesture = fire(document, new Event('gesturestart', {bubbles:true, cancelable:true}));
                const t = new Touch({identifier: 9, target: document.getElementById('flameArea'), clientX: 10, clientY: 10});
                r.touchstart = fire(document.getElementById('flameArea'), new TouchEvent('touchstart', {bubbles:true, cancelable:true, touches:[t], changedTouches:[t]}));
                const t1 = new Touch({identifier: 1, target: document.body, clientX: 10, clientY: 10});
                const t2 = new Touch({identifier: 2, target: document.body, clientX: 90, clientY: 90});
                r.pinch = fire(document.body, new TouchEvent('touchmove', {bubbles:true, cancelable:true, touches:[t1, t2], changedTouches:[t2]}));
                return r; }""")
            time.sleep(0.5)  # vorige aanraking moet ver genoeg terug liggen
            dbl = p.evaluate("""() => {
                const el = document.getElementById('recal'), mk = () => { const t = new Touch({identifier: 5, target: el, clientX: 50, clientY: 50});
                  return new TouchEvent('touchend', {bubbles:true, cancelable:true, changedTouches:[t]}); };
                const a = mk(); el.dispatchEvent(a);
                const b = mk(); el.dispatchEvent(b);
                return { first: a.defaultPrevented, second: b.defaultPrevented }; }""")
            ok(not dbl["first"] and dbl["second"], "Safari-dubbeltik: eerste tik normaal, tweede tik kan niet zoomen")
            ok(prevented["context"], "geen menu bij lang drukken (contextmenu geblokkeerd), ook buiten de vlam")
            ok(prevented["select"], "geen tekstselectie")
            ok(prevented["dbl"], "dubbeltikken zoomt niet in")
            ok(prevented["gesture"], "knijpen om te zoomen geblokkeerd (iOS gesturestart)")
            ok(prevented["pinch"], "twee vingers bewegen ergens op de pagina: geen zoom of scroll")
            ok(prevented["touchstart"], "aanraking op de vlam: browser doet niets eigens (vergrootglas, dubbeltik)")
            p.evaluate("releaseAll()")

            # 4. echte knijpbeweging: pagina zoomt niet in
            scale0 = p.evaluate("visualViewport.scale")
            try:
                cdp.send("Input.synthesizePinchGesture", {"x": 195, "y": 420, "scaleFactor": 2.5, "gestureSourceType": "touch"})
            except Exception:
                pass
            time.sleep(0.5)
            ok(p.evaluate("visualViewport.scale") == scale0 == 1, "echte knijpbeweging: pagina blijft op 100 %")

            # 5. pagina staat vast tijdens het spelen (geen trek-om-te-herladen / scroll)
            ok(p.evaluate("getComputedStyle(document.body).position") == "fixed", "tijdens het spelen staat de pagina vast")
            ok(p.evaluate("getComputedStyle(document.getElementById('flameArea')).touchAction") == "none", "vlam: touch-action none")
            ok(p.evaluate("getComputedStyle(document.documentElement).touchAction") == "manipulation", "hele pagina: geen dubbeltik-zoom")
            ok(p.evaluate("getComputedStyle(document.getElementById('task')).touchAction") == "none", "tekst op het speelscherm hoort bij het luikje: touch-action none (omlaag schuiven scrolt niet)")
            ok(p.evaluate("getComputedStyle(document.getElementById('recal')).touchAction") == "manipulation", "knoppen blijven gewone knoppen: touch-action manipulation")
            # het debugpaneel blijft wel bereikbaar door te scrollen
            p.evaluate("document.getElementById('dbgBox').open = true")
            time.sleep(0.2)
            touch("touchStart", [(1, 195, 800)])
            for k in range(10):
                touch("touchMove", [(1, 195, 800 - k * 40)]); time.sleep(0.03)
            touch("touchEnd", []); time.sleep(0.4)
            ok(p.evaluate("document.querySelector('#play').scrollTop") > 0, "debugpaneel: het speelscherm scrolt nog (buiten de vlam)")

            # 6. spel werkt nog met echte aanraking: de vinger op de vlam laten liggen herstelt de fout in de gang
            p.evaluate("document.getElementById('dbgBox').open = false; document.querySelector('#play').scrollTop = 0")
            c = d.evaluate("LeeGame.ROOMS.gang.wrong")
            t = d.evaluate(f"LEE.aim('gang', {c['u']}, {c['v']})")
            p.evaluate(f"pos.x = {t['x']}; pos.y = {t['y']}"); time.sleep(0.6)
            box = p.locator("#flameArea").bounding_box()
            hold_s = d.evaluate("LEE.game().cfg.fixS") + 0.5
            touch("touchStart", [(1, box["x"] + 50, box["y"] + 50)]); time.sleep(0.4)
            ok(not d.evaluate(f"LEE.game().players.get('{pid}').beamOpen"), "enkel aanraken: het luikje blijft dicht")
            for k in range(1, 6):
                touch("touchMove", [(1, box["x"] + 50, box["y"] + 50 + k * 18)]); time.sleep(0.03)
            time.sleep(hold_s); touch("touchEnd", []); time.sleep(0.5)
            ok(d.evaluate(f"LEE.game().roomOf(LEE.game().players.get('{pid}'))") == "toren", "luikje omlaag schuiven en open houden op de fout herstelt de gang")

            # 7. app-browser (Google-app op iPhone): melding op het startscherm
            gctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True,
                                 user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/350.0.0 Mobile/15E148 Safari/604.1")
            g = gctx.new_page(); g.goto(BASE + "/")
            ok(g.is_visible("#inAppWarn"), "Google-app: melding om Safari of Chrome te gebruiken")

            ok(not errors, "geen JavaScript-fouten" + (": " + "; ".join(errors) if errors else ""))
            b.close()
    finally:
        srv.terminate()
    print(f"\n✓ gebaren: {len(passed)} controles geslaagd")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("✗", e); sys.exit(1)

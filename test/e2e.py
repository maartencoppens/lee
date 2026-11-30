"""End-to-end test van Lee in een echte (headless) Chrome.

Start de server, opent de projectie en echte gsm-pagina's (in touchpad-modus, want een desktopbrowser
heeft geen bewegingssensor), en speelt het volledige verhaal: gang → toren → slaapzaal → kapel → poort.
Onderweg worden screenshots bewaard in test/screens/.

Gebruik:  pip install playwright && python -m playwright install chromium
          python test/e2e.py            (of CHROME=/pad/naar/chrome python test/e2e.py)
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "test" / "screens"
SHOTS.mkdir(parents=True, exist_ok=True)
PORT = int(os.environ.get("PORT", "3987"))
# LEE_URL=https://lee.palleys.be python test/e2e.py  → test een server die al draait (bv. op de VPS)
EXTERNAL = os.environ.get("LEE_URL", "").rstrip("/")
BASE = EXTERNAL or f"http://localhost:{PORT}"
WS = BASE.replace("https://", "wss://").replace("http://", "ws://")
CHROME = os.environ.get("CHROME") or next((p for p in ["/usr/bin/google-chrome", "/usr/bin/chromium"] if os.path.exists(p)), None)

passed = []


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    passed.append(msg)
    print("  ✓", msg)


def wait_for(fn, what, timeout=8.0, step=0.1):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = fn()
        if v:
            return v
        time.sleep(step)
    raise AssertionError(f"timeout: {what}")


def main():
    server = None if EXTERNAL else subprocess.Popen(["node", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(PORT), "MAX_PLAYERS": "3"},
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        wait_for(lambda: _health(), "server start")
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=CHROME,
                                         args=["--autoplay-policy=no-user-gesture-required"])
            run(browser)
            browser.close()
    finally:
        if server:
            server.terminate()
            out = server.communicate(timeout=5)[0]
            (SHOTS / "server.log").write_text(out)
    print(f"\n✓ end-to-end: {len(passed)} controles geslaagd, screenshots in test/screens/")


def _health():
    import urllib.request
    try:
        with urllib.request.urlopen(BASE + "/health", timeout=3) as r:
            return json.loads(r.read())
    except Exception:
        return None


def run(browser):
    errors = []

    def watch(page, name):
        page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
        page.on("console", lambda m: errors.append(f"{name}: {m.text}") if m.type == "error" and "404" not in m.text else None)

    # ---------- projectie ----------
    dctx = browser.new_context(viewport={"width": 1600, "height": 900})
    display = dctx.new_page(); watch(display, "projectie")
    display.goto(BASE + "/display")
    display.wait_for_function("window.LEE && LEE.game")
    display.wait_for_timeout(500)
    display.screenshot(path=str(SHOTS / "01-muur-leeg.png"))
    ok(display.evaluate("LEE.game().world.resting") is True, "projectie start: Lee slaapt, geen spelers")

    # fx-brug: verzamelt de fysieke effecten
    # (elke pagina in een eigen context: een pagina op de achtergrond pauzeert haar timers en animaties)
    fxpage = browser.new_context().new_page(); watch(fxpage, "fx")
    fxpage.goto(BASE + "/health")
    fxpage.evaluate(f"""() => {{ window.fx = []; const ws = new WebSocket('{WS}');
        ws.onopen = () => ws.send(JSON.stringify({{t:'hello', role:'fx'}}));
        ws.onmessage = (e) => window.fx.push(JSON.parse(e.data)); }}""")

    # ---------- gsm 1 ----------
    def phone_ctx():
        return browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    phone = phone_ctx().new_page(); watch(phone, "gsm1")
    phone.goto(BASE + "/")
    phone.wait_for_timeout(2600)  # openingstekst verschijnt zin per zin
    phone.screenshot(path=str(SHOTS / "02-gsm-opening.png"))
    ok("Vanavond gaat Leeuwstraat dicht." in phone.inner_text("#start"), "gsm: openingstekst")
    phone.click("#btnStart")
    # geen bewegingssensor in een desktopbrowser → na 1,5 s touchpad, en meteen beginnen
    phone.wait_for_selector("#play.on", timeout=5000)
    pid = wait_for(lambda: phone.evaluate("myId"), "gsm krijgt id")
    wait_for(lambda: display.evaluate(f"(LEE.game().players.get('{pid}')||{{}}).started"), "verhaal gestart op de projectie")
    wait_for(lambda: "wandkaarsen" in phone.inner_text("#task"), "eerste taak op de gsm")
    ok(phone.inner_text("#roomName").strip().lower() == "kloostergang", "gsm toont de kamer: Kloostergang")
    ok("godslamp" in phone.inner_text("#say"), "verteller begint")
    ok(display.evaluate("LEE.game().world.resting") is False, "Lee wordt wakker")
    phone.screenshot(path=str(SHOTS / "03-gsm-gang.png"))

    R = display.evaluate("LeeGame.ROOMS")

    def aim(page, shard, u, v, secs=0.45, steps=10):
        """Beweeg de lamp rustig naar een plek (zoals een bezoeker zou doen)."""
        tgt = display.evaluate(f"LEE.aim('{shard}', {u}, {v})")
        cur = page.evaluate("({x: pos.x, y: pos.y})")
        for i in range(1, steps + 1):
            f = i / steps
            page.evaluate(f"pos.x = {cur['x'] + (tgt['x'] - cur['x']) * f}; pos.y = {cur['y'] + (tgt['y'] - cur['y']) * f};")
            page.wait_for_timeout(int(secs * 1000 / steps))
        page.wait_for_timeout(250)

    def at(page, shard, el, du=0.0, dv=0.0, **kw):
        aim(page, shard, el["u"] + du, el["v"] + dv, **kw)

    def tap(page):
        box = page.locator("#flameArea").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down(); page.wait_for_timeout(80); page.mouse.up(); page.wait_for_timeout(250)

    def hold(page, on):
        box = page.locator("#flameArea").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        (page.mouse.down if on else page.mouse.up)()

    def gp(id_, expr):
        return display.evaluate(f"(() => {{ const p = LEE.game().players.get('{id_}'); return {expr}; }})()")

    # ---------- 1. gang ----------
    at(phone, "gang", R["gang"]["candles"][0]); tap(phone)
    NC = len(R["gang"]["candles"])
    wait_for(lambda: f"Nog {NC - 1}" in phone.inner_text("#task"), "na 1 kaars")
    ok(True, "gang: 1e kaars aangestoken, taak telt af")
    at(phone, "gang", R["gang"]["candles"][1], du=0.05); tap(phone)  # net naast: aim-assist
    ok(gp(pid, "p.gang.size") == 2, "gang: aim-assist vangt een tik net naast de kaars op")
    for c in R["gang"]["candles"][2:]:
        at(phone, "gang", c); tap(phone)
    wait_for(lambda: phone.inner_text("#roomName").strip().lower() == "klokkentoren", "naar de toren")
    ok(gp(pid, "p.layers") == ["licht"], "gang klaar: vlam heeft laag 'licht'")
    ok("zuster" in phone.inner_text("#say"), "gsm: de zuster loopt naar de toren")
    display.wait_for_timeout(600)
    display.screenshot(path=str(SHOTS / "04-muur-gang-klaar.png"))

    # ---------- 2. toren ----------
    at(phone, "toren", R["toren"]["web"])
    hold(phone, True); phone.wait_for_timeout(1700); hold(phone, False)
    wait_for(lambda: display.evaluate("LEE.game().world.toren.webGoneUntil > LEE.game().now()"), "web weg")
    ok("trek je gsm naar beneden" in phone.inner_text("#task"), "toren: web weggebrand, nu trekken")
    rope = R["toren"]["rope"]
    at(phone, "toren", rope)
    hold(phone, True)
    aim(phone, "toren", rope["u"], rope["v"] + 0.26, secs=0.8, steps=16)
    hold(phone, False)
    wait_for(lambda: phone.inner_text("#roomName").strip().lower() == "slaapzaal", "naar de slaapzaal")
    ok(gp(pid, "p.layers") == ["licht", "tril"], "toren klaar: vlam trilt nu")
    wait_for(lambda: any(m["name"] == "bel" and m["on"] for m in fxpage.evaluate("window.fx")), "bel naar fx-brug")
    ok(True, "fx-brug kreeg 'bel aan'")
    display.wait_for_timeout(300)
    display.screenshot(path=str(SHOTS / "05-muur-klok-luidt.png"))

    # ---------- 3. slaapzaal ----------
    gr = R["slaapzaal"]["grendel"]
    aim(phone, "slaapzaal", 0.15, 0.85)
    phone.wait_for_timeout(300)
    far = phone.evaluate("game.hint")
    at(phone, "slaapzaal", gr, du=-0.04)
    phone.wait_for_timeout(300)
    near = phone.evaluate("game.hint")
    ok(near > far + 0.3, f"slaapzaal: vlam op de gsm trilt harder bij de grendel ({far} → {near})")
    phone.screenshot(path=str(SHOTS / "06-gsm-vlam-trilt.png"))
    tap(phone)
    wait_for(lambda: "zwaai opzij" in phone.inner_text("#task"), "grendel los")
    ok(True, "slaapzaal: grendel gevonden en losgetikt")
    win = R["slaapzaal"]["window"]
    at(phone, "slaapzaal", win)
    hold(phone, True)
    aim(phone, "slaapzaal", win["u"] - 0.28, win["v"], secs=0.8, steps=16)
    hold(phone, False)
    wait_for(lambda: phone.inner_text("#roomName").strip().lower() == "kapel", "naar de kapel")
    ok(gp(pid, "p.layers") == ["licht", "tril", "buig"], "slaapzaal klaar: vlam buigt nu")
    wait_for(lambda: any(m["name"] == "wind" and m["on"] for m in fxpage.evaluate("window.fx")), "waaier aan")
    ok(True, "fx-brug kreeg 'wind aan' (waaier)")
    display.wait_for_timeout(2500)  # nacht → ochtend vloeit over
    display.screenshot(path=str(SHOTS / "07-muur-luiken-open.png"))
    ok(display.evaluate("anim.slaapA") > 0.8, "slaapzaal: open beeld is overgevloeid")

    # ---------- tweede gsm: laatkomer + kaars doven ----------
    phone2 = phone_ctx().new_page(); watch(phone2, "gsm2")
    phone2.goto(BASE + "/")
    phone2.click("#btnStart")
    phone2.wait_for_selector("#play.on", timeout=5000)
    pid2 = wait_for(lambda: phone2.evaluate("myId"), "gsm2 id")
    ok(pid2 != pid, "tweede gsm krijgt een eigen id")
    ok(phone2.evaluate("myColor") != phone.evaluate("myColor"), "tweede gsm krijgt een andere kleur")
    wait_for(lambda: gp(pid2, "p && p.started"), "gsm2 gestart")
    ok(phone2.inner_text("#roomName").strip().lower() == "kloostergang", "individueel: gsm2 begint zelf in de gang")
    aim(phone2, "gang", 0.5, 0.6)
    # te snel heen en weer zwaaien
    for i in range(24):
        phone2.evaluate(f"pos.x = {0.9 if i % 2 else -0.9}")
        phone2.wait_for_timeout(40)
    wait_for(lambda: gp(pid2, "p.lit") is False, "kaars dooft")
    wait_for(lambda: "Je kaars is uit" in phone2.inner_text("#task"), "gsm2 ziet dat de kaars uit is")
    ok(True, "te snel bewegen dooft de kaars, gsm toont hoe je ze weer aansteekt")
    phone2.screenshot(path=str(SHOTS / "08-gsm-kaars-uit.png"))
    at(phone2, "gang", R["gang"]["godslamp"]); tap(phone2)
    wait_for(lambda: gp(pid2, "p.lit") is True, "weer aan")
    ok(True, "kaars opnieuw aangestoken aan de godslamp")

    # ---------- gsm in straal-modus (echte hoeken i.p.v. touchpad), als nep-gsm via websocket ----------
    bot = browser.new_context().new_page(); watch(bot, "straal-gsm")
    bot.goto(BASE + "/health")
    cross = display.evaluate("M.anglesTo(ROOM.defaultPos, ROOM.wallCenterX, ROOM.wallBottom + ROOM.wallHeight/2, ROOM)")
    bot.evaluate(f"""() => new Promise((res) => {{ window.inbox = []; window.ws = new WebSocket('{WS}');
        ws.onopen = () => ws.send(JSON.stringify({{t:'hello', role:'phone'}}));
        ws.onmessage = (e) => {{ const m = JSON.parse(e.data); inbox.push(m); if (m.t === 'welcome') {{ window.myId = m.id; res(); }} }};
        window.o = (yaw, pitch, h) => ws.send(JSON.stringify({{t:'o', yaw, pitch, h}}));
        window.iv = setInterval(() => window.cur && ws.readyState === 1 && o(cur.yaw, cur.pitch, cur.h), 33); }})""")
    bid = bot.evaluate("myId")
    bot.evaluate(f"ws.send(JSON.stringify({{t:'cal', yaw:0, pitch:{cross['pitch']}}})); window.cur = {{yaw:0, pitch:{cross['pitch']}, h:0}};")
    wait_for(lambda: gp(bid, "p && p.started"), "straal-gsm gestart")

    def ray_at(shard, el, h=0):
        a = display.evaluate(f"LEE.anglesFor('{shard}', {el['u']}, {el['v']})")
        start = bot.evaluate("({...cur})")
        for i in range(1, 11):
            f = i / 10
            bot.evaluate(f"cur = {{yaw:{start['yaw'] + (a['yaw'] - start['yaw']) * f}, pitch:{start['pitch'] + (a['pitch'] - start['pitch']) * f}, h:{h}}}")
            bot.wait_for_timeout(45)
        bot.wait_for_timeout(300)

    for c in R["gang"]["candles"]:
        ray_at("gang", c); bot.evaluate("ws.send(JSON.stringify({t:'tap'}))"); bot.wait_for_timeout(250)
    wait_for(lambda: gp(bid, "p.layers").count("licht") == 1, "straal-gsm gang klaar")
    ok(True, "straal-modus: gang uitgespeeld met gyroscoophoeken (yaw/pitch)")
    ray_at("toren", R["toren"]["web"], h=1); bot.wait_for_timeout(1500)
    ok(display.evaluate("LEE.game().world.toren.webGoneUntil > LEE.game().now()"), "straal-modus: vasthouden (h:1 in het o-bericht) brandt het web weg")
    ok(any(m.get("t") == "st" for m in bot.evaluate("inbox")), "straal-gsm krijgt zijn toestand terug")
    bot.evaluate("clearInterval(iv); ws.close()"); bot.close()
    wait_for(lambda: gp(bid, "!p.active"), "straal-gsm weg")

    # ---------- 4. kapel ----------
    at(phone, "kapel", R["kapel"]["altar"][1]); tap(phone)
    ok(display.evaluate("LEE.game().world.kapel.altar[1].litUntil > LEE.game().now()"), "kapel: altaarkaars aangestoken (bonus)")
    at(phone, "kapel", R["kapel"]["glass"])
    display.wait_for_timeout(1500)
    display.screenshot(path=str(SHOTS / "09-muur-kapel-stilhouden.png"))
    wait_for(lambda: phone.inner_text("#roomName").strip().lower() == "poort", "naar de poort", timeout=8)
    ok(gp(pid, "p.layers") == ["licht", "tril", "buig", "kleur", "stem"], "kapel klaar: vlam heeft jouw kleur en Lee's stem")
    ok(phone.evaluate("document.getElementById('say').className") == "lee" and "habijt" in phone.inner_text("#say"), "Lee spreekt voor het eerst")
    phone.wait_for_timeout(300)
    phone.screenshot(path=str(SHOTS / "10-gsm-lee-spreekt.png"))

    # ---------- 5. poort ----------
    wait_for(lambda: "de poort" in phone.inner_text("#say"), "Lee wijst de poort aan", timeout=8)
    ok(True, "Lee wijst na enkele seconden de poort aan")
    at(phone, "poort", R["poort"]["doors"])
    hold(phone, True); phone.wait_for_timeout(2900); hold(phone, False)
    wait_for(lambda: "schakelaar" in phone.inner_text("#task"), "poort open")
    ok(True, "poort: vasthouden opent de poort")
    at(phone, "poort", R["poort"]["switch"]); tap(phone)
    wait_for(lambda: any(m["name"] == "lamp" and m["on"] for m in fxpage.evaluate("window.fx")), "lamp aan")
    ok(True, "schakelaar: fx-brug kreeg 'lamp aan' (echte lamp)")
    display.wait_for_timeout(500)
    display.screenshot(path=str(SHOTS / "11-muur-lamp-aan.png"))
    ok("Jij wel" in phone.inner_text("#say"), "Lee: 'Ik kan niet mee. Jij wel.'")
    phone.wait_for_selector("#end.on", timeout=9000)
    phone.wait_for_timeout(4500)
    phone.screenshot(path=str(SHOTS / "12-gsm-einde.png"))
    ok("Neem het mee." in phone.inner_text("#end"), "eindscherm met de slottekst")
    col = phone.evaluate("myColor")
    ok(col in display.evaluate("LEE.game().world.panes"), "jouw kleur zit in het glasraam")
    wait_for(lambda: any(m["name"] == "lamp" and not m["on"] for m in fxpage.evaluate("window.fx")), "lamp weer uit", timeout=5)
    ok(True, "echte lamp gaat weer uit")

    # ---------- herladen van de projectie midden in het spel ----------
    aim(phone2, "gang", R["gang"]["candles"][0]["u"], R["gang"]["candles"][0]["v"])
    tap(phone2)
    wait_for(lambda: gp(pid2, "p.gang.size") == 1, "gsm2 kaars 1")
    display.wait_for_timeout(2300)  # projectie bewaart de voortgang om de 2 s
    display.reload(); display.wait_for_function("window.LEE && LEE.game")
    ok(col in display.evaluate("LEE.game().world.panes"), "glasraam blijft bewaard na herladen van de projectie")
    wait_for(lambda: gp(pid2, "p && p.started && p.active"), "gsm2 weer in het spel na herladen projectie")
    ok(gp(pid2, "p.gang.size") == 1, "projectie herladen: voortgang van gsm2 blijft (1 kaars)")
    ok(gp(pid, "p.done") is True, "projectie herladen: gsm1 blijft klaar")
    at(phone2, "gang", R["gang"]["candles"][1]); tap(phone2)
    wait_for(lambda: gp(pid2, "p.gang.size") == 2, "gsm2 kaars 2 na herladen")
    ok(True, "na herladen van de projectie speelt gsm2 gewoon verder")

    # ---------- gsm herladen: zelfde speler, voortgang blijft ----------
    phone2.reload()
    phone2.click("#btnStart")
    phone2.wait_for_selector("#play.on", timeout=5000)
    ok(phone2.evaluate("myId") == pid2, "na herladen: zelfde id")
    wait_for(lambda: f"Nog {NC - 2}" in phone2.inner_text("#task"), "voortgang terug na herladen")
    ok(True, f"gsm herladen: voortgang blijft (nog {NC - 2} kaarsen)")

    # ---------- nog eens spelen ----------
    phone.click("#btnAgain")
    wait_for(lambda: "wandkaarsen" in phone.inner_text("#task"), "opnieuw in de gang")
    ok(gp(pid, "p.layers") == [], "'Nog eens' begint opnieuw met een gewone vlam")

    # ---------- iedereen weg: Lee valt in slaap ----------
    phone.close(); phone2.close()
    wait_for(lambda: display.evaluate("LEE.game().world.resting"), "Lee slaapt", timeout=25)
    ok(True, "ruimte leeg: Lee valt na ±20 s in slaap")
    display.wait_for_timeout(500)
    display.screenshot(path=str(SHOTS / "13-muur-lee-slaapt.png"))

    # ---------- testscène: alle plekken omcirkeld ----------
    display.keyboard.press("o"); display.keyboard.press("l"); display.wait_for_timeout(300)
    display.screenshot(path=str(SHOTS / "14-muur-plekken.png"))

    ok(not errors, "geen JavaScript-fouten" + ("" if not errors else ": " + " | ".join(errors[:5])))


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("✗", e)
        sys.exit(1)

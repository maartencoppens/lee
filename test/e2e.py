"""End-to-end test van Lee in een echte (headless) Chrome.

Start de server, opent de projectie en echte gsm-pagina's (in touchpad-modus, want een desktopbrowser
heeft geen bewegingssensor), en speelt het volledige verhaal: in elke kamer de fout uit het heden vinden (gang → toren → slaapzaal →
kapel → poort), daarna de climax (alles aan → overbelasting → black-out → terug in kaarslicht).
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


def _test_intro():
    """Zonder ingesproken intro maakt de test een stille intro.wav (en ruimt ze achteraf op)."""
    import wave
    d = ROOT / "public" / "audio"
    d.mkdir(exist_ok=True)
    if any(f.stem == "intro" for f in d.iterdir()):
        return None
    f = d / "intro.wav"
    with wave.open(str(f), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b"\0\0" * 4000)
    return f


def main():
    made = _test_intro()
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
        if made:
            made.unlink()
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
    ok("haalt haar herinneringen door elkaar" in phone.inner_text("#start"), "gsm: openingstekst")
    phone.click("#btnStart")
    # geen bewegingssensor in een desktopbrowser → na 1,5 s touchpad, en meteen beginnen
    phone.wait_for_selector("#play.on", timeout=5000)
    pid = wait_for(lambda: phone.evaluate("myId"), "gsm krijgt id")
    wait_for(lambda: display.evaluate(f"(LEE.game().players.get('{pid}')||{{}}).started"), "verhaal gestart op de projectie")
    wait_for(lambda: "Mijn gang" in phone.evaluate("document.getElementById(\'diary\').textContent"), "Lee twijfelt over de gang")
    ok(not phone.is_visible("#say") and not phone.is_visible("#task") and not phone.is_visible("#roomName"), "tijdens het spelen geen tekst op de gsm")
    ok(phone.is_visible("#thumb .print"), "een duim doet voor hoe je de lantaarn openschuift (zonder tekst)")
    phone.screenshot(path=str(SHOTS / "03b-gsm-lantaarn.png"))
    ok(len(phone.locator("#rooms i").all()) == 5 and phone.locator("#rooms i.now").count() == 1, "vijf vlammetjes bovenaan, de eerste pulseert")
    ok(phone.inner_text("#task").strip() == "", "geen letterlijke uitleg zolang je niet vastzit")
    ok(phone.inner_text("#roomName").strip().lower() == "kloostergang", "gsm toont de kamer: Kloostergang")
    ok(display.evaluate("LEE.game().world.resting") is False, "Lee wordt wakker")
    import urllib.request
    voices = json.loads(urllib.request.urlopen(BASE + "/voices.json", timeout=3).read())
    ok("intro" in voices, "server kent de ingesproken intro (/voices.json)")
    rq = urllib.request.Request(BASE + voices["intro"], headers={"Range": "bytes=0-99"})
    with urllib.request.urlopen(rq, timeout=3) as r:
        ok(r.status == 206 and len(r.read()) == 100, "audio met Range-ondersteuning (iPhone)")
    wait_for(lambda: display.evaluate("!!lastSound['stem:intro']"), "intro speelt")
    ok(True, "de projectie speelt de intro als iemand zijn kaars aansteekt")
    wait_for(lambda: display.evaluate("roomVo.currentTime > 0.2 && !roomVo.paused"), "intro loopt echt", timeout=4)
    ok(True, "de intro loopt echt af (audio-element speelt)")
    ok(display.evaluate(f"(() => {{ const c = window.LEE.captions.get('{pid}'); return !(c && c.cur); }})()"), "zolang de intro klinkt, wacht de ondertitel")
    wait_for(lambda: display.evaluate(f"(() => {{ const c = window.LEE.captions.get('{pid}'); return !!(c && c.cur && c.cur.text); }})()"), "Lee spreekt op de muur (na de intro)", timeout=20)
    ok(True, "na de intro staat Lee's zin klein op de muur, boven de scherf van de speler")
    phone.screenshot(path=str(SHOTS / "03-gsm-gang.png"))

    R = display.evaluate("LeeGame.ROOMS")
    FIX_MS = int(display.evaluate("LEE.game().cfg.fixS") * 1000) + 400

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
        """Luikje van de lantaarn openschuiven (duim omlaag) en open houden; on=False laat los (het veert dicht)."""
        box = page.locator("#flameArea").bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.35
        if on:
            page.mouse.move(x, y); page.mouse.down()
            for k in range(1, 6):
                page.mouse.move(x, y + k * 18); page.wait_for_timeout(15)
        else:
            page.mouse.up()

    def gp(id_, expr):
        return display.evaluate(f"(() => {{ const p = LEE.game().players.get('{id_}'); return {expr}; }})()")

    def fx_on(name):
        return any(m["name"] == name and m["on"] for m in fxpage.evaluate("window.fx"))

    def fix(page, shard, el, shot=None):
        at(page, shard, el)
        hold(page, True)
        if shot:
            page.wait_for_timeout(FIX_MS // 2)
            display.screenshot(path=str(SHOTS / shot))  # Lee twijfelt: het beeld flikkert tussen toen en nu
            page.wait_for_timeout(FIX_MS - FIX_MS // 2)
        else:
            page.wait_for_timeout(FIX_MS)
        hold(page, False)

    def room_is(page, name):
        return page.inner_text("#roomName").strip().lower() == name

    # ---------- 1. gang ----------
    aim(phone, "gang", 0.85, 0.9)
    phone.wait_for_timeout(300)
    far = phone.evaluate("game.hint")
    at(phone, "gang", R["gang"]["wrong"])
    phone.wait_for_timeout(300)
    ok(phone.evaluate("game.hint") == 0, "gang: met het luikje dicht zie je de koude vonk nog niet")
    ok(display.evaluate(f"LEE.game().players.get('{pid}').hint") > 0.9, "gang: de zoem (geluid) is het luidst vlak bij de fout")
    hold(phone, True); phone.wait_for_timeout(400)
    near = phone.evaluate("game.hint")
    display.screenshot(path=str(SHOTS / "04b-muur-gang-bundel.png"))
    hold(phone, False); phone.wait_for_timeout(1500)
    ok(near > far + 0.3, f"gang: luikje open op de fout: je vlam sputtert koud ({far} → {near})")
    display.screenshot(path=str(SHOTS / "04-muur-gang-fout.png"))
    tap(phone)
    phone.wait_for_timeout(500)
    ok(room_is(phone, "kloostergang"), "gang: tikken alleen herstelt niets")
    fix(phone, "gang", R["gang"]["wrong"], shot="05-muur-gang-twijfel.png")
    wait_for(lambda: room_is(phone, "klokkentoren"), "naar de toren")
    display.wait_for_timeout(350)
    display.screenshot(path=str(SHOTS / "06-muur-vonk-naar-tl.png"))
    ok(display.evaluate("LEE.game().isFixed('gang')"), "gang: de herinnering klopt weer")
    ok(display.evaluate("LEE.game().world.gang.candles.every((c) => c.litUntil > LEE.game().now())"), "gang: de wandkaarsen branden")
    wait_for(lambda: fx_on("tl"), "tl naar fx-brug")
    ok(True, "fx-brug kreeg 'tl aan': de echte tl-buis gaat aan")
    ok("Kaarsen" in phone.inner_text("#say"), "Lee: zo was het")
    ok(phone.evaluate("document.getElementById('thumb').classList.contains('gone')"), "uitleg verdwenen na de eerste keer het luikje open")
    ok(phone.locator("#rooms i.done").count() == 1, "gsm: één vlammetje brandt (gang hersteld)")
    wait_for(lambda: "luidde de klok" in phone.inner_text("#say"), "na de reactie komt Lee's twijfel over de toren terug", timeout=7)
    ok(True, "na ±4,5 s vervangt de twijfel over de volgende kamer Lee's reactie")
    display.wait_for_timeout(900)
    display.screenshot(path=str(SHOTS / "07-muur-gang-hersteld.png"))

    # ---------- 2. toren + 3. slaapzaal ----------
    fix(phone, "toren", R["toren"]["wrong"])
    wait_for(lambda: room_is(phone, "slaapzaal"), "naar de slaapzaal")
    wait_for(lambda: fx_on("bel"), "bel naar fx-brug")
    ok(True, "toren: de schoolbel rinkelt in de zaal (fx 'bel')")
    fix(phone, "slaapzaal", R["slaapzaal"]["wrong"])
    wait_for(lambda: room_is(phone, "kapel"), "naar de kapel")
    wait_for(lambda: fx_on("nachtlamp"), "nachtlampje aan")
    ok(True, "slaapzaal: het echte nachtlampje brandt (fx 'nachtlamp')")

    # ---------- tweede gsm: laatkomer, Lee vergeet weer, kaars doven ----------
    phone2 = phone_ctx().new_page(); watch(phone2, "gsm2")
    phone2.goto(BASE + "/")
    phone2.click("#btnStart")
    phone2.wait_for_selector("#play.on", timeout=5000)
    pid2 = wait_for(lambda: phone2.evaluate("myId"), "gsm2 id")
    ok(pid2 != pid, "tweede gsm krijgt een eigen id")
    ok(phone2.evaluate("myColor") != phone.evaluate("myColor"), "tweede gsm krijgt een andere kleur")
    wait_for(lambda: gp(pid2, "p && p.started"), "gsm2 gestart")
    ok(wait_for(lambda: room_is(phone2, "kloostergang"), "gsm2 in de gang", timeout=3), "individueel: gsm2 begint zelf in de gang")
    wait_for(lambda: not display.evaluate("LEE.game().isFixed('gang')"), "de fout glipt terug voor gsm2", timeout=4)
    ok(True, "Lee vergeet weer: wie binnenkomt, vindt de fout opnieuw")
    aim(phone2, "gang", 0.5, 0.6)
    for i in range(24):  # snel heen en weer zwaaien: je kaars dooft nooit
        phone2.evaluate(f"pos.x = {0.9 if i % 2 else -0.9}")
        phone2.wait_for_timeout(40)
    phone2.wait_for_timeout(300)
    ok(gp(pid2, "p.lit") is True, "snel zwaaien: je kaars brandt nog")

    # ---------- gsm in straal-modus (echte hoeken i.p.v. touchpad), als nep-gsm via websocket ----------
    bot = browser.new_context().new_page(); watch(bot, "straal-gsm")
    bot.goto(BASE + "/health")
    cross = display.evaluate("LEE.qrAngles()")  # richt op de QR-code (het richtpunt bij het kalibreren)
    bot.evaluate(f"""() => new Promise((res) => {{ window.inbox = []; window.ws = new WebSocket('{WS}');
        ws.onopen = () => ws.send(JSON.stringify({{t:'hello', role:'phone'}}));
        ws.onmessage = (e) => {{ const m = JSON.parse(e.data); inbox.push(m); if (m.t === 'welcome') {{ window.myId = m.id; res(); }} }};
        window.o = (yaw, pitch, h) => ws.send(JSON.stringify({{t:'o', yaw, pitch, h}}));
        window.iv = setInterval(() => window.cur && ws.readyState === 1 && o(cur.yaw, cur.pitch, cur.h), 33); }})""")
    auto = display.evaluate("(() => { const o = calOffset(ROOM.defaultPos, 0, -35, true), q = LEE.qrAngles(); return [o.pitchOff, Math.abs(o.yawOff - q.yaw)]; })()")
    ok(auto[0] == 0 and auto[1] < 1e-6, "automatische kalibratie (bij het starten): enkel links-rechts, gericht op de QR-code links")
    ok(display.evaluate("document.getElementById('qr').getBoundingClientRect().left < innerWidth * 0.2"), "QR-code staat links op de muur")
    bid = bot.evaluate("myId")
    bot.evaluate(f"ws.send(JSON.stringify({{t:'cal', yaw:{cross['yaw']}, pitch:{cross['pitch']}}})); window.cur = {{yaw:{cross['yaw']}, pitch:{cross['pitch']}, h:0}};")
    wait_for(lambda: gp(bid, "p && p.started"), "straal-gsm gestart")

    def ray_at(shard, el, h=0):
        a = display.evaluate(f"LEE.anglesFor('{shard}', {el['u']}, {el['v']})")
        start = bot.evaluate("({...cur})")
        for i in range(1, 11):
            f = i / 10
            bot.evaluate(f"cur = {{yaw:{start['yaw'] + (a['yaw'] - start['yaw']) * f}, pitch:{start['pitch'] + (a['pitch'] - start['pitch']) * f}, h:0}}")
            bot.wait_for_timeout(45)
        bot.evaluate(f"cur.h = {h}")
        bot.wait_for_timeout(300)

    ray_at("gang", R["gang"]["wrong"], h=1); bot.wait_for_timeout(FIX_MS)
    wait_for(lambda: gp(bid, "LEE.game().roomOf(p)") == "toren", "straal-gsm gang hersteld")
    ok(True, "straal-modus: vasthouden (h:1 in het o-bericht) met gyroscoophoeken herstelt de gang")
    ok(any(m.get("t") == "hint" and m.get("v", 0) > 0.5 for m in bot.evaluate("inbox")), "straal-gsm voelt het koude licht (hint)")
    bot.evaluate("clearInterval(iv); ws.close()"); bot.close()
    wait_for(lambda: gp(bid, "!p.active"), "straal-gsm weg")

    # ---------- 4. kapel ----------
    fix(phone, "kapel", R["kapel"]["wrong"])
    wait_for(lambda: room_is(phone, "poort"), "naar de poort")
    col = phone.evaluate("myColor")
    ok(col in display.evaluate("LEE.game().world.panes"), "kapel: jouw kleur zit in het glasraam")
    ok(phone.evaluate("game.colored") is True, "kapel: je vlam krijgt jouw kleur")
    wait_for(lambda: fx_on("spot"), "spot aan")
    ok(True, "kapel: de spot gaat aan in de zaal (fx 'spot')")
    display.wait_for_timeout(900)
    display.screenshot(path=str(SHOTS / "09-muur-kapel-hersteld.png"))
    phone.screenshot(path=str(SHOTS / "10-gsm-poort.png"))

    # ---------- 5. poort + climax ----------
    ok("op slot" in phone.evaluate("document.getElementById('diary').textContent"), "poort: Lee zoekt de sleutel")
    at(phone, "poort", R["poort"]["slot"])
    hold(phone, True); phone.wait_for_timeout(600); hold(phone, False)
    wait_for(lambda: "hing hier niet" in phone.inner_text("#say"), "slot rammelt")
    ok(gp(pid, "p.poortOpen") is False, "poort: zonder sleutel rammelt het slot, Lee: de sleutel hing hier niet")
    if phone.evaluate("!!voices['op-slot']"):
        wait_for(lambda: phone.evaluate("vo.src.includes('op-slot') && vo.currentTime > 0.1"), "op-slot speelt", timeout=4)
        ok(True, "gsm speelt het ingesproken 'op slot'")
    at(phone, "slaapzaal", R["slaapzaal"]["sleutel"])
    phone.wait_for_timeout(300); tap(phone); phone.wait_for_timeout(300)
    ok(gp(pid, "p.hasKey") is False, "de sleutel is verstopt: met de gloed erop tikken neemt hem niet")
    hold(phone, True); phone.wait_for_timeout(400)
    display.screenshot(path=str(SHOTS / "10b-muur-sleutel-in-de-slaapzaal.png"))
    hold(phone, False); phone.wait_for_timeout(150)
    tap(phone)
    wait_for(lambda: phone.evaluate("document.getElementById('keyIcon').classList.contains('on')"), "sleutel op de gsm")
    ok(gp(pid, "p.hasKey") is True, "terug naar de slaapzaal: tikken op de sleutel neemt hem van het bed, hij zit nu op je gsm")
    phone.wait_for_timeout(900)
    phone.screenshot(path=str(SHOTS / "10c-gsm-sleutel.png"))
    wait_for(lambda: phone.evaluate("document.body.classList.contains('keymode')"), "gsm wordt de sleutel")
    ok(phone.evaluate("document.body.classList.contains('keymode')"), "aan de poort met de sleutel: je gsm wordt de sleutel (omlaag schuiven draait hem)")
    ok(display.evaluate("anim.keySignA") > 0.3, "naast de poort: een teken dat je hier een sleutel gebruikt")
    phone.screenshot(path=str(SHOTS / "10e-gsm-sleutel-gebruiken.png"))
    at(phone, "poort", R["poort"]["slot"])
    hold(phone, True)
    phone.wait_for_timeout(FIX_MS // 2)
    ok(display.evaluate("LEE.game().world.poort.turn") > 0.2, "poort: de sleutel draait om in het slot terwijl je vasthoudt")
    display.screenshot(path=str(SHOTS / "10d-muur-poort-sleutel-draait.png"))
    phone.wait_for_timeout(FIX_MS - FIX_MS // 2)
    hold(phone, False)
    wait_for(lambda: "is van nu" in phone.evaluate("document.getElementById(\'diary\').textContent"), "poort open")
    ok(not phone.evaluate("document.getElementById('keyIcon').classList.contains('on')"), "de sleutel zit in het slot (weg van de gsm)")
    wait_for(lambda: not phone.evaluate("document.body.classList.contains('keymode')"), "gsm weer kaars")
    ok(True, "na het openen is je gsm weer een kaars")
    ok(True, "poort: de sleutel opent de poort, daarachter een lokaal van vandaag")
    display.wait_for_timeout(1500)
    display.screenshot(path=str(SHOTS / "11-muur-poort-klas.png"))
    fix(phone, "poort", R["poort"]["klas"])
    wait_for(lambda: display.evaluate("(LEE.game().world.climax || {}).phase") == "vol", "climax: alles aan", timeout=3)
    wait_for(lambda: fx_on("lamp"), "lamp aan")
    ok(True, "climax: de grote lamp gaat aan, alles van vandaag staat aan")
    display.wait_for_timeout(800)
    display.screenshot(path=str(SHOTS / "12-muur-climax-alles-aan.png"))
    wait_for(lambda: display.evaluate("(LEE.game().world.climax || {}).phase") == "overbelast", "overbelasting", timeout=4)
    display.wait_for_timeout(1500)
    display.screenshot(path=str(SHOTS / "13-muur-overbelasting.png"))
    ok("Te veel" in phone.inner_text("#say"), "Lee: te veel, alles tegelijk")
    wait_for(lambda: display.evaluate("(LEE.game().world.climax || {}).phase") == "zwart", "black-out", timeout=5)
    display.wait_for_timeout(500)
    wait_for(lambda: phone.evaluate("document.body.classList.contains('blackout')"), "gsm zwart")
    ok(True, "black-out: de gsm toont enkel nog de kaars")
    display.screenshot(path=str(SHOTS / "14-muur-black-out.png"))
    phone.screenshot(path=str(SHOTS / "15-gsm-black-out.png"))
    msgs = fxpage.evaluate("window.fx")
    for n in ["tl", "nachtlamp", "spot", "lamp"]:
        last = [m for m in msgs if m["name"] == n][-1]
        ok(last["on"] is False, f"black-out: '{n}' uit")
    wait_for(lambda: display.evaluate("(LEE.game().world.climax || {}).phase") == "terug", "terug in kaarslicht", timeout=6)
    ok(display.evaluate("LEE.game().world.restored") == 1, "de muur is blijvend een beetje meer hersteld")
    if display.evaluate("!!roomVoices.einde"):
        wait_for(lambda: display.evaluate("roomVo.src.includes('einde') && roomVo.currentTime > 0.1 && !roomVo.paused"), "einde speelt", timeout=4)
        ok(display.evaluate("LEE.game().cfg.climaxMs.terug >= roomVo.duration * 1000"), "het ingesproken einde speelt in de zaal, en de terugkeer duurt minstens zo lang")
    display.wait_for_timeout(4500)
    display.screenshot(path=str(SHOTS / "16-muur-terug-in-kaarslicht.png"))
    wait_for(lambda: "Maar beter" in phone.inner_text("#say"), "Lee: beter, nog niet juist", timeout=12)
    ok(True, "Lee: 'Het is beter. Nog niet juist. Maar beter.'")
    phone.wait_for_selector("#end.on", timeout=16000)
    phone.wait_for_timeout(4500)
    phone.screenshot(path=str(SHOTS / "17-gsm-einde.png"))
    ok("Neem het mee." in phone.inner_text("#end"), "eindscherm met de slottekst")
    display.wait_for_timeout(2500)
    if display.evaluate("!!(ac && ac.state === 'running')"):
        ok(display.evaluate("choir.gain.value") < 0.05, f"na het einde zwijgt het koor (geen gezoem meer): {display.evaluate('choir.gain.value'):.3f}")
    ok(not phone.evaluate("document.body.classList.contains('blackout')"), "eindscherm is niet meer zwart")

    # ---------- herladen van de projectie midden in het spel ----------
    fix(phone2, "gang", R["gang"]["wrong"])
    wait_for(lambda: gp(pid2, "LEE.game().roomOf(p)") == "toren", "gsm2 gang hersteld")
    display.wait_for_timeout(2300)  # projectie bewaart de voortgang om de 2 s
    display.reload(); display.wait_for_function("window.LEE && LEE.game")
    ok(col in display.evaluate("LEE.game().world.panes"), "glasraam blijft bewaard na herladen van de projectie")
    ok(display.evaluate("LEE.game().world.restored") == 1, "herstelde muur blijft bewaard na herladen")
    wait_for(lambda: gp(pid2, "p && p.started && p.active"), "gsm2 weer in het spel na herladen projectie")
    ok(gp(pid2, "LEE.game().roomOf(p)") == "toren", "projectie herladen: gsm2 blijft in de toren")
    ok(gp(pid, "p.done") is True, "projectie herladen: gsm1 blijft klaar")

    # ---------- gsm herladen: zelfde speler, voortgang blijft ----------
    phone2.reload()
    phone2.click("#btnStart")
    phone2.wait_for_selector("#play.on", timeout=5000)
    ok(phone2.evaluate("myId") == pid2, "na herladen: zelfde id")
    wait_for(lambda: "luidde de klok" in phone2.evaluate("document.getElementById(\'diary\').textContent"), "voortgang terug na herladen")
    ok(True, "gsm herladen: voortgang blijft (toren)")

    # ---------- nog eens spelen ----------
    phone.click("#btnAgain")
    wait_for(lambda: "Mijn gang" in phone.evaluate("document.getElementById(\'diary\').textContent"), "opnieuw in de gang")
    ok(phone.evaluate("game.colored") is False, "'Nog eens' begint opnieuw met een gewone vlam")

    # ---------- iedereen weg: Lee valt in slaap ----------
    phone.close(); phone2.close()
    wait_for(lambda: display.evaluate("LEE.game().world.resting"), "Lee slaapt", timeout=25)
    ok(True, "ruimte leeg: Lee valt na ±20 s in slaap")
    display.wait_for_timeout(500)
    display.screenshot(path=str(SHOTS / "18-muur-lee-slaapt.png"))

    # ---------- testscène: alle plekken omcirkeld ----------
    display.keyboard.press("o"); display.keyboard.press("l"); display.wait_for_timeout(300)
    display.screenshot(path=str(SHOTS / "19-muur-plekken.png"))

    ok(not errors, "geen JavaScript-fouten" + ("" if not errors else ": " + " | ".join(errors[:5])))


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("✗", e)
        sys.exit(1)

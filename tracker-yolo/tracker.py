"""Lee – YOLO-tracker: waar staan de bezoekers, en welke gsm hoort bij wie?

Draait op de laptop met webcam (hoog achter de bezoekers, over hun schouders naar de muur kijkend).
- YOLO-pose + ByteTrack: personen met een vaste track-id en hun skelet
- voetpunt (enkels of onderkant box) -> homografie -> vloerpositie in meter
- gekleurde gsm-rand bij een pols -> deze persoon hoort bij die gsm (zie linking.py)
- stuurt {t:"pos"} (~30 Hz) per gekoppelde persoon en {t:"people"} (~10 Hz) naar de server

Starten:  python tracker.py --camera 0 --server ws://localhost:3000
Kalibreren (niets op de vloer nodig): de projectie toont even vier markers, de tracker vindt ze en rekent
uit waar de camera hangt en waar de vloer ligt. Automatisch bij het starten met --auto-calib, of met toets S.
Toetsen in het voorbeeldvenster: S kalibreren op het scherm (markers op de projectie)
                                 K kalibreren door de vier hoeken van de projectie aan te klikken (SPATIE nieuw beeld)
                                 C oude kalibratie: op kruisjes op de vloer staan (SPATIE meten)
                                 Backspace vorige wissen  ESC kalibratie stoppen  R koppelingen wissen
                                 G raster  M kleurmasker  Q stoppen
"""
from __future__ import annotations

import argparse
import json
import math
import queue
import sys
import threading
import time
from pathlib import Path

import cv2
import numpy as np

import linking as L

HERE = Path(__file__).resolve().parent

# COCO-skelet (paren van keypoints)
SKELETON = [(5, 7), (7, 9), (6, 8), (8, 10), (5, 6), (5, 11), (6, 12), (11, 12),
            (11, 13), (13, 15), (12, 14), (14, 16), (0, 5), (0, 6)]
GREY = (150, 150, 150)
FONT = cv2.FONT_HERSHEY_SIMPLEX


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="Lee – YOLO-tracker (posities van bezoekers via webcam)")
    ap.add_argument("--camera", default="0", help="camera-index (0, 1, …) of pad/url naar een video")
    ap.add_argument("--server", default="ws://localhost:3000", help="websocket van de Lee-server")
    ap.add_argument("--model", default="yolo11n-pose.pt", help="YOLO-posemodel (wordt de eerste keer gedownload)")
    ap.add_argument("--imgsz", type=int, default=640, help="rekenresolutie van YOLO")
    ap.add_argument("--device", default="auto", help="auto, mps, cuda, cpu of een cuda-index")
    ap.add_argument("--conf", type=float, default=0.35, help="minimale zekerheid voor een persoon")
    ap.add_argument("--tracker", default="bytetrack.yaml", help="tracker-config van Ultralytics")
    ap.add_argument("--width", type=int, default=1280, help="gevraagde camerabreedte")
    ap.add_argument("--height", type=int, default=720, help="gevraagde camerahoogte")
    ap.add_argument("--room", default=str(HERE / "room.json"), help="merktekens en kamermaten")
    ap.add_argument("--calib", default=str(HERE / "calib.json"), help="opgeslagen kalibratie")
    ap.add_argument("--no-window", action="store_true", help="zonder voorbeeldvenster (headless)")
    ap.add_argument("--auto-calib", action="store_true", help="bij het starten kalibreren op het scherm (markers op de projectie)")
    ap.add_argument("--fov", type=float, default=None, help="diagonale kijkhoek van de webcam in graden (staat in de specificaties)")
    ap.add_argument("--cam-height", type=float, default=None, help="hoogte van de camera boven de vloer in meter (nauwkeuriger dan --fov)")
    # koppelen
    ap.add_argument("--switch-frames", type=int, default=8, help="beelden tegenbewijs voor een gsm van persoon wisselt")
    ap.add_argument("--link-frames", type=int, default=2, help="beelden bewijs voor een nieuwe koppeling")
    ap.add_argument("--grace", type=float, default=1.5, help="seconden dat een koppeling blijft na verlies van de track")
    ap.add_argument("--radius", type=float, default=0.35, help="straal rond de pols, als fractie van de boxhoogte")
    ap.add_argument("--no-auto-link", action="store_true", help="niet automatisch koppelen bij 1 gsm + 1 persoon")
    # kleur
    ap.add_argument("--h-margin", type=float, default=16, help="kleurmarge in graden")
    ap.add_argument("--s-min", type=float, default=0.5, help="minimale verzadiging (0..1)")
    ap.add_argument("--v-min", type=float, default=0.6, help="minimale helderheid (0..1)")
    ap.add_argument("--min-px", type=int, default=6, help="minimaal aantal pixels van een vlek (op rekenbeeld)")
    ap.add_argument("--color-width", type=int, default=640, help="breedte van het rekenbeeld voor kleur")
    # filter en verzenden
    ap.add_argument("--min-cutoff", type=float, default=0.8, help="One Euro: lager = stabieler bij stilstaan")
    ap.add_argument("--beta", type=float, default=4.0, help="One Euro: hoger = minder achterstand bij wandelen")
    ap.add_argument("--pos-hz", type=float, default=30, help="hoe vaak pos sturen")
    ap.add_argument("--people-hz", type=float, default=10, help="hoe vaak people sturen")
    return ap.parse_args(argv)


def pick_device(name: str) -> str:
    if name != "auto":
        return name
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda:0"
        if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            return "mps"
    except Exception:
        pass
    return "cpu"


def hex_bgr(hx: str | None, fallback=(71, 179, 255)):
    try:
        n = int(hx.lstrip("#"), 16)
        return (n & 255, (n >> 8) & 255, (n >> 16) & 255)
    except (AttributeError, ValueError):
        return fallback


def hue_bgr(hue: float):
    hsv = np.uint8([[[int(hue / 2) % 180, 255, 255]]])
    return tuple(int(c) for c in cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)[0, 0])


# ---------------------------------------------------------------- camera
class Camera:
    """Leest in een eigen thread altijd het nieuwste beeld (geen achterstand door een volle buffer).
    Een videobestand wordt beeld per beeld gelezen (om te testen)."""

    def __init__(self, src: str, width: int, height: int):
        self.is_file = not src.isdigit()
        self.cap = cv2.VideoCapture(src if self.is_file else int(src))
        if not self.cap.isOpened():
            raise SystemExit(f"Camera {src} kan niet geopend worden. Probeer --camera 1, of geef de terminal cameratoegang "
                             "(Systeeminstellingen > Privacy en beveiliging > Camera).")
        if not self.is_file:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        self.frame, self.n, self.ok = None, 0, True
        self.lock = threading.Lock()
        if not self.is_file:
            threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self):
        while self.ok:
            ok, f = self.cap.read()
            if not ok:
                time.sleep(0.01)
                continue
            with self.lock:
                self.frame, self.n = f, self.n + 1

    def read(self, last_n: int):
        """Nieuw beeld (na last_n) of None. Wacht even als er nog geen nieuw beeld is."""
        if self.is_file:
            ok, f = self.cap.read()
            if not ok:
                self.ok = False
                return None, last_n
            return f, last_n + 1
        t0 = time.time()
        while time.time() - t0 < 0.2:
            with self.lock:
                if self.frame is not None and self.n != last_n:
                    return self.frame, self.n
            time.sleep(0.002)
        return None, last_n

    def close(self):
        self.ok = False
        self.cap.release()


# ---------------------------------------------------------------- server
class Server:
    """Websocket naar de Lee-server als role "tracker", met automatisch herverbinden.
    Binnenkomende berichten (state/join/leave) gaan via een queue naar de hoofdlus."""

    def __init__(self, url: str):
        import websocket  # websocket-client
        self._ws_mod = websocket
        self.url = url
        self.inbox: queue.Queue = queue.Queue()
        self.connected = False
        self.ws = None
        self.running = True
        threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self):
        backoff = 0.3
        while self.running:
            ws = self._ws_mod.WebSocketApp(
                self.url,
                on_open=self._on_open,
                on_message=lambda _w, m: self.inbox.put(m),
                on_close=lambda *_: self._set(False),
                on_error=lambda *_: None,
            )
            self.ws = ws
            ws.run_forever(ping_interval=10, ping_timeout=5)
            self._set(False)
            if not self.running:
                break
            time.sleep(backoff)
            backoff = min(4.0, backoff * 2) if not self.connected else 0.3

    def _on_open(self, ws):
        ws.send(json.dumps({"t": "hello", "role": "tracker"}))
        self._set(True)

    def _set(self, v: bool):
        self.connected = v

    def send(self, msg: dict):
        if not self.connected or self.ws is None:
            return
        try:
            self.ws.send(json.dumps(msg, separators=(",", ":")))
        except Exception:
            self.connected = False

    def close(self):
        self.running = False
        try:
            self.ws and self.ws.close()
        except Exception:
            pass


# ---------------------------------------------------------------- tracker
class Tracker:
    def __init__(self, args):
        self.a = args
        self.room = L.load_room(args.room)
        self.device = pick_device(args.device)
        from ultralytics import YOLO
        print(f"[tracker] model {args.model} op {self.device} (de eerste keer wordt het model gedownload)")
        self.model = YOLO(args.model)
        self.links = L.LinkManager(L.LinkConfig(
            switch_frames=args.switch_frames, link_frames=args.link_frames,
            grace_s=args.grace, auto_link=not args.no_auto_link))
        self.phones: dict[str, dict] = {}   # id -> {color, hue}
        self.filters: dict[int, tuple] = {}  # tid -> (OneEuro x, OneEuro z)
        self.H = None
        self.Hinv = None
        self.calib_info = ""
        self.frame_size = None
        self.walk: L.WalkCalibration | None = None
        self.frozen = None        # stilstaand beeld voor de klikmodus (K)
        self.last_frame = None
        self.mouse = None         # muispositie in beeldpixels (voor kruis en zoomlens)
        self.show_grid, self.show_mask = True, False
        self.fps, self.infer_ms = 0.0, 0.0
        self.t_pos = self.t_people = 0.0
        self.server = Server(args.server)
        self.sc = None            # kalibratie op het scherm die nu loopt
        self.sc_retry_t = None    # automatisch opnieuw proberen (projectie nog niet open)
        self.sc_attempts = 0
        self.msg, self.msg_t = "", 0.0

    # --- kalibratie
    def load_calib(self):
        H, info = L.load_calib(self.a.calib, self.frame_size)
        if H is None:
            self.calib_info = f"niet gekalibreerd ({info}): druk S (of start met --auto-calib)"
            return
        self.set_H(H)
        if isinstance(info, dict) and info.get("method") == "scherm":
            self.calib_info = "kalibratie geladen (scherm)"
            return
        marks = info.get("marks") if isinstance(info, dict) else None
        same = marks == [list(map(float, m)) for m in self.room["marks"]]
        self.calib_info = "kalibratie geladen" + ("" if same else " – LET OP: merktekens in room.json zijn veranderd, kalibreer opnieuw")

    def set_H(self, H):
        self.H = H
        try:
            self.Hinv = np.linalg.inv(H)
        except np.linalg.LinAlgError:
            self.H = self.Hinv = None

    def to_floor(self, pt):
        if self.H is None:
            return None
        x, z = L.apply_h(self.H, pt)
        hw, d = self.room["halfWidth"], self.room["depth"]
        # achter de horizon van de homografie komen absurde waarden: negeren
        if not (math.isfinite(x) and math.isfinite(z)) or abs(x) > hw + 2 or z < -1 or z > d + 3:
            return None
        return float(x), float(z)

    def say(self, s: str):
        self.msg, self.msg_t = s, time.time()
        print(f"[tracker] {s}")

    # --- server-berichten
    def handle_server(self):
        while True:
            try:
                raw = self.server.inbox.get_nowait()
            except queue.Empty:
                return
            try:
                m = json.loads(raw)
            except ValueError:
                continue
            t = m.get("t")
            if t == "state":
                self.phones = {p["id"]: {"color": p.get("color"), "hue": p.get("hue")} for p in m.get("players", [])}
                self.links.set_phones(self.phones.keys())
            elif t == "join":
                self.phones[m["id"]] = {"color": m.get("color"), "hue": m.get("hue")}
                self.links.add_phone(m["id"])
            elif t == "calibmarks" and self.sc is not None:
                self.sc["marks"] = m.get("marks") or []
                self.sc.setdefault("t_marks", time.time())
            elif t == "recalib":
                # het admin panel vraagt opnieuw te kalibreren op de markers van de projectie (zoals toets S)
                if self.sc is None:
                    self.sc_attempts = 0
                    self.start_screen_calib()
            elif t == "leave":
                self.phones.pop(m.get("id"), None)
                self.links.remove_phone(m.get("id"))

    # --- kleurvlekken
    def find_blobs(self, frame):
        a = self.a
        h, w = frame.shape[:2]
        sc = min(1.0, a.color_width / w)
        small = cv2.resize(frame, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA) if sc < 1 else frame
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
        max_side = 0.12 * small.shape[1]  # een gsm is klein in beeld; projectie/kleding zijn groter
        blobs, masks = [], []
        for pid, ph in self.phones.items():
            if ph.get("hue") is None:
                continue
            m = L.hue_mask(hsv, ph["hue"], a.h_margin, a.s_min, a.v_min)
            masks.append((pid, m))
            n, _, stats, cents = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
            for b in L.blobs_from_stats(pid, stats, cents, a.min_px, max_side):
                b.cx, b.cy, b.w, b.h = b.cx / sc, b.cy / sc, int(b.w / sc), int(b.h / sc)
                blobs.append(b)
        return L.merge_nearby(blobs), masks, sc

    # --- één beeld
    def step(self, frame, now):
        a = self.a
        self.frame_size = (frame.shape[1], frame.shape[0])
        t0 = time.time()
        res = self.model.track(frame, persist=True, tracker=a.tracker, imgsz=a.imgsz, conf=a.conf,
                               classes=[0], device=self.device, verbose=False)[0]
        ms = (time.time() - t0) * 1000
        self.infer_ms = 0.9 * self.infer_ms + 0.1 * ms if self.infer_ms else ms

        people: list[L.Person] = []
        boxes = res.boxes
        if boxes is not None and boxes.id is not None and len(boxes):
            xyxy = boxes.xyxy.cpu().numpy()
            ids = boxes.id.cpu().numpy().astype(int)
            kp = res.keypoints.data.cpu().numpy() if res.keypoints is not None else None
            for i, tid in enumerate(ids):
                people.append(L.Person(int(tid), tuple(xyxy[i]), kp[i] if kp is not None else None))

        blobs, masks, sc = self.find_blobs(frame)
        evidence = L.assign_blobs(blobs, people, a.radius)

        feet, floor = {}, {}
        for p in people:
            fx, fy, src = L.feet_point(p.kpts, p.box)
            feet[p.tid] = (fx, fy, p.box[3] - p.box[1], src)
            xz = self.to_floor((fx, fy))
            if xz is not None:
                f = self.filters.setdefault(p.tid, (L.OneEuro(a.min_cutoff, a.beta), L.OneEuro(a.min_cutoff, a.beta)))
                floor[p.tid] = (f[0](xz[0], now), f[1](xz[1], now))
        for tid in list(self.filters):
            if tid not in feet:
                del self.filters[tid]

        self.links.update(people, evidence, now, {t: v[:3] for t, v in feet.items()})

        # loop-kalibratie: de enige (of grootste) persoon meten
        subject = None
        if self.walk and people:
            subject = max(people, key=lambda p: p.box[3] - p.box[1]).tid
            self.walk.add_sample(now, feet[subject][:2])
            if self.walk.done:
                self.finish_walk()

        self.send(people, floor, now)
        return people, blobs, masks, sc, evidence, feet, floor, subject

    # --- kalibreren op het scherm (S, of automatisch bij het starten)
    def start_screen_calib(self):
        if not self.server.connected:
            self.say("Kalibreren op het scherm: wacht op de server…")
            self.sc_retry_t = time.time() + 2
            return
        self.sc = {"t0": time.time(), "marks": None, "dets": []}
        self.sc_retry_t = None
        self.sc_attempts += 1
        self.server.send({"t": "calib", "on": 1})
        self.say("Kalibreren op het scherm: de projectie toont markers…")

    def end_screen_calib(self, ok: bool, text: str):
        self.server.send({"t": "calib", "on": 0})
        self.server.send({"t": "trackerinfo", "text": text})
        self.say(text)
        self.sc = None
        if not ok and self.a.auto_calib and self.sc_attempts < 20:
            self.sc_retry_t = time.time() + 3

    def step_screen_calib(self, frame, now):
        if self.sc is None:
            if self.sc_retry_t and now >= self.sc_retry_t:
                self.start_screen_calib()
            return
        sc = self.sc
        if sc["marks"] is None:
            if now - sc["t0"] > 4:
                self.end_screen_calib(False, "Kalibreren mislukt: geen projectie gevonden (is /display open?).")
            return
        if now - sc["t_marks"] < 0.6:   # de projectie heeft even nodig om de markers te tekenen
            return
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        sc["dets"].append(L.detect_markers(gray))
        if len(sc["dets"]) < 12 and now - sc["t_marks"] < 3.5:
            return
        wall, img, found = L.marker_pairs(sc["dets"], sc["marks"], self.room)
        if len(found) < 2:
            self.end_screen_calib(False, f"Kalibreren mislukt: {len(found)}/4 markers gezien. Ziet de camera de hele projectie? "
                                         "Probeer ook K (hoeken aanklikken).")
            return
        self.finish_wall(wall, img, f"{len(found)}/4 markers")

    def finish_wall(self, wall, img, what: str):
        a = self.a
        r = L.calibrate_from_wall(wall, img, self.frame_size, fov_diag=a.fov, cam_height=a.cam_height)
        if r is None or r["err"] > 8:
            self.end_screen_calib(False, "Kalibreren mislukt: de punten passen niet bij de maten van de projectie "
                                         "(klopt ROOM in room.json?).")
            return
        self.set_H(r["H"])
        L.save_calib(a.calib, r["H"], img, wall, self.frame_size, method="scherm", f=r["f"], cam=r["cam"], err=r["err"], how=r["how"])
        self.calib_info = "gekalibreerd op het scherm"
        x, y, z = r["cam"]
        self.end_screen_calib(True, f"Gekalibreerd ({what}, fout {r['err']:.1f} px, zoom: {r['how']}). Camera op {y:.2f} m hoogte, "
                                    f"{z:.2f} m van de muur, x {x:+.2f} m. Klopt dat ongeveer? Anders: --cam-height of --fov.")

    def finish_walk(self):
        if self.walk.names:   # K: de vier hoeken van de projectie aangeklikt
            wall = [L.screen_to_wall(nx, ny, self.room) for nx, ny in self.walk.marks]
            img = list(self.walk.img_pts)
            self.walk, self.frozen = None, None
            self.finish_wall(wall, img, "4 hoeken aangeklikt")
            return
        H = self.walk.homography()
        if H is None:
            self.say("Kalibratie mislukt: merktekens liggen in beeld op één lijn. Druk C om opnieuw te beginnen.")
        else:
            self.set_H(H)
            L.save_calib(self.a.calib, H, self.walk.img_pts, self.room["marks"], self.frame_size)
            self.calib_info = "gekalibreerd en opgeslagen"
            self.say(f"Kalibratie opgeslagen in {Path(self.a.calib).name}. Kijk of het raster op de vloer klopt.")
        self.walk = None
        self.frozen = None

    def start_click_calibration(self):
        """K: de vier hoeken van de projectie aanklikken op een stilstaand beeld (als de markers niet gevonden worden).
        Niets op de vloer nodig: de maten van de projectie staan in room.json."""
        if self.last_frame is None:
            return
        names = ["de hoek LINKSBOVEN van de projectie", "de hoek RECHTSBOVEN", "de hoek RECHTSONDER", "de hoek LINKSONDER"]
        self.walk = L.WalkCalibration([(-1.0, 1.0), (1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)], clicking=True, names=names)
        self.frozen = self.last_frame.copy()
        print("[tracker] klik-kalibratie: klik in het venster de vier hoeken van het geprojecteerde beeld aan, in volgorde.")
        print("           SPATIE = nieuw beeld nemen · Backspace of rechtsklik = vorige wissen · ESC = stoppen")
        print("[tracker] " + self.walk.message)

    def undo_mark(self):
        if self.walk and self.walk.undo():
            print("[tracker] vorige gewist. " + self.walk.message)

    def send(self, people, floor, now):
        a = self.a
        if now - self.t_pos >= 1 / a.pos_hz - 0.004:
            self.t_pos = now
            for p in people:
                pid = self.links.phone_of(p.tid)
                if pid and p.tid in floor:
                    x, z = floor[p.tid]
                    self.server.send({"t": "pos", "id": pid, "x": round(x, 3), "z": round(z, 3), "src": "camera"})
        if now - self.t_people >= 1 / a.people_hz - 0.004:
            self.t_people = now
            lst = [{"tid": p.tid, "x": round(floor[p.tid][0], 3), "z": round(floor[p.tid][1], 3),
                    "id": self.links.phone_of(p.tid)} for p in people if p.tid in floor]
            self.server.send({"t": "people", "list": lst})

    # --- tekenen
    def draw(self, frame, people, blobs, masks, sc, evidence, feet, floor, subject):
        img = frame
        if self.show_mask and masks:
            dim = (frame * 0.25).astype(np.uint8)
            for pid, m in masks:
                big = cv2.resize(m.astype(np.uint8), (frame.shape[1], frame.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
                dim[big] = hue_bgr(self.phones.get(pid, {}).get("hue") or 0)
            img = dim
        else:
            img = frame.copy()

        if self.Hinv is not None and self.show_grid:
            grid = img.copy()
            for p0, p1 in L.grid_segments(self.Hinv, self.room["halfWidth"], self.room["depth"]):
                cv2.line(grid, tuple(int(v) for v in p0), tuple(int(v) for v in p1), (255, 255, 255), 1, cv2.LINE_AA)
            img = cv2.addWeighted(grid, 0.55, img, 0.45, 0)
            for i, m in enumerate(self.room["marks"]):
                q = L.floor_to_image_w(self.Hinv, [m])[0]
                if q[2] > 0:
                    pt = (int(q[0] / q[2]), int(q[1] / q[2]))
                    cv2.drawMarker(img, pt, (0, 255, 255), cv2.MARKER_CROSS, 26, 2)
                    cv2.putText(img, str(i + 1), (pt[0] + 8, pt[1] - 8), FONT, 0.6, (0, 255, 255), 2)
            # muur (z = 0) dikker
            q = L.floor_to_image_w(self.Hinv, [[-self.room["halfWidth"], 0], [self.room["halfWidth"], 0]])
            if np.all(q[:, 2] > 0):
                a, b = q[0, :2] / q[0, 2], q[1, :2] / q[1, 2]
                cv2.line(img, tuple(a.astype(int)), tuple(b.astype(int)), (60, 160, 230), 3)

        for b in blobs:
            col = hue_bgr(self.phones.get(b.pid, {}).get("hue") or 0)
            r = max(6, int(max(b.w, b.h) * 0.7))
            cv2.circle(img, (int(b.cx), int(b.cy)), r, col, 2)
            cv2.putText(img, b.pid, (int(b.cx) + r + 2, int(b.cy)), FONT, 0.45, col, 1)

        for p in people:
            pid = self.links.phone_of(p.tid)
            col = hex_bgr(self.phones.get(pid, {}).get("color")) if pid else GREY
            x1, y1, x2, y2 = [int(v) for v in p.box]
            cv2.rectangle(img, (x1, y1), (x2, y2), col, 2 if pid else 1)
            if p.kpts is not None:
                k = p.kpts
                for i, j in SKELETON:
                    if k[i, 2] > 0.3 and k[j, 2] > 0.3:
                        cv2.line(img, (int(k[i, 0]), int(k[i, 1])), (int(k[j, 0]), int(k[j, 1])), col, 2, cv2.LINE_AA)
                for i in (L.KP_L_WRIST, L.KP_R_WRIST):
                    if k[i, 2] > 0.3:
                        cv2.circle(img, (int(k[i, 0]), int(k[i, 1])), int(self.a.radius * (y2 - y1)), (80, 80, 80), 1)
            fx, fy, _, src = feet[p.tid]
            cv2.circle(img, (int(fx), int(fy)), 7, (255, 255, 255), -1)
            cv2.circle(img, (int(fx), int(fy)), 7, col, 2)
            label = f"T{p.tid}"
            if pid:
                l = self.links.links.get(pid)
                label += f" -> {pid} ({l.via if l else ''})"
            if p.tid in evidence.values():
                label += " *"
            H_img = img.shape[0]
            cv2.putText(img, label, (x1 + 4, y1 - 8 if y1 > 130 else y1 + 22), FONT, 0.6, col, 2)
            pos = f"x {floor[p.tid][0]:+.2f}  z {floor[p.tid][1]:.2f} m" if p.tid in floor else "geen vloerpositie"
            ty = int(fy) + 24 if fy + 24 < H_img - 6 else int(fy) - 16
            cv2.putText(img, f"{pos}  [{src}]", (max(4, int(fx) - 60), ty), FONT, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
            if subject == p.tid:
                cv2.putText(img, "MEET", (x1, y2 + 20), FONT, 0.7, (0, 255, 255), 2)

        if self.walk:
            for i, pt in enumerate(self.walk.img_pts):
                if pt is not None:
                    cv2.drawMarker(img, (int(pt[0]), int(pt[1])), (0, 255, 0), cv2.MARKER_TILTED_CROSS, 22, 2)
                    cv2.putText(img, str(i + 1), (int(pt[0]) + 8, int(pt[1]) + 18), FONT, 0.6, (0, 255, 0), 2)

        lines = [
            f"gsm's {len(self.phones)}  personen {len(people)}  gekoppeld {sum(1 for l in self.links.links.values() if l.tid is not None)}"
            f"   {self.calib_info}",
        ]
        if self.walk:
            lines.append("KALIBREREN: " + self.walk.message + "   Backspace = vorige wissen  ESC = stoppen")
        elif self.msg and time.time() - self.msg_t < 6:
            lines.append(self.msg)
        lines.append("C kalibreren (staan)  K kalibreren (klikken)  R koppelingen wissen  G raster  M kleurmasker  Q stoppen")
        return self.status_bar(img, lines)

    def status_bar(self, img, lines):
        lines = [f"{self.fps:4.1f} fps  YOLO {self.infer_ms:3.0f} ms ({self.device})   server: "
                 + ("verbonden" if self.server.connected else "NIET verbonden")] + lines
        hh = 22 * len(lines) + 10
        over = img[:hh].copy()
        cv2.rectangle(over, (0, 0), (img.shape[1], hh), (0, 0, 0), -1)
        img[:hh] = cv2.addWeighted(over, 0.6, img[:hh], 0.4, 0)
        for i, s in enumerate(lines):
            col = (0, 255, 255) if s.startswith("KALIBREREN") else (240, 240, 240)
            cv2.putText(img, s, (10, 22 + 22 * i), FONT, 0.55, col, 1, cv2.LINE_AA)
        return img

    def draw_click(self):
        """Klikmodus: stilstaand beeld, gezette merktekens, kruis op de muis en een zoomlens."""
        img = self.frozen.copy()
        H_img, W_img = img.shape[:2]
        for i, pt in enumerate(self.walk.img_pts):
            if pt is not None:
                p = (int(pt[0]), int(pt[1]))
                cv2.drawMarker(img, p, (0, 255, 0), cv2.MARKER_TILTED_CROSS, 22, 2)
                cv2.putText(img, str(i + 1), (p[0] + 10, p[1] + 20), FONT, 0.7, (0, 255, 0), 2)
        if self.mouse is not None:
            mx, my = min(max(self.mouse[0], 0), W_img - 1), min(max(self.mouse[1], 0), H_img - 1)
            cv2.line(img, (mx, 0), (mx, H_img), (0, 255, 255), 1)
            cv2.line(img, (0, my), (W_img, my), (0, 255, 255), 1)
            cv2.putText(img, str(self.walk.idx + 1), (mx + 8, my - 8), FONT, 0.8, (0, 255, 255), 2)
            # zoomlens: 4x vergroot rond de muis, in de hoek weg van de muis
            r, z = 30, 4
            src = self.frozen[max(0, my - r):my + r, max(0, mx - r):mx + r]
            if src.size:
                lens = cv2.resize(src, (src.shape[1] * z, src.shape[0] * z), interpolation=cv2.INTER_NEAREST)
                lh, lw = lens.shape[:2]
                c = (min(mx, r) * z, min(my, r) * z)
                cv2.drawMarker(lens, c, (0, 255, 255), cv2.MARKER_CROSS, 40, 1)
                x0 = 10 if mx > W_img / 2 else W_img - lw - 10
                y0 = H_img - lh - 10 if my < H_img / 2 else 130
                img[y0:y0 + lh, x0:x0 + lw] = lens
                cv2.rectangle(img, (x0, y0), (x0 + lw, y0 + lh), (0, 255, 255), 2)
        return self.status_bar(img, [
            "KALIBREREN (klikken): " + self.walk.message,
            "SPATIE nieuw beeld  Backspace/rechtsklik vorige wissen  ESC stoppen",
        ])

    # --- hoofdlus
    def run(self):
        a = self.a
        cam = Camera(a.camera, a.width, a.height)
        win = "Lee – YOLO-tracker"
        if not a.no_window:
            cv2.namedWindow(win, cv2.WINDOW_NORMAL)
            cv2.setMouseCallback(win, self.on_mouse)
        last_n, t_status = 0, time.time()
        t_fps, n_fps = time.time(), 0
        first = True
        try:
            while True:
                frame, last_n = cam.read(last_n)
                if frame is None:
                    if not cam.ok:
                        break
                    self.handle_server()
                    if not a.no_window and (cv2.waitKey(1) & 0xFF) in (ord("q"), 27):
                        break
                    continue
                if first:
                    self.frame_size = (frame.shape[1], frame.shape[0])
                    self.load_calib()
                    print(f"[tracker] camera {self.frame_size[0]}x{self.frame_size[1]} · {self.calib_info}")
                    # opwarmen (eerste beeld op mps/cuda duurt ~1-5 s), zonder de tracker te vullen
                    self.model.predict(np.zeros_like(frame), imgsz=a.imgsz, device=self.device, verbose=False)
                    first = False
                    t_fps, n_fps = time.time(), 0
                    if a.auto_calib:
                        self.start_screen_calib()
                now = time.time()
                n_fps += 1
                if now - t_fps >= 1.0:
                    self.fps, t_fps, n_fps = n_fps / (now - t_fps), now, 0
                self.handle_server()
                self.last_frame = frame
                self.step_screen_calib(frame, now)
                out = self.step(frame, now)
                if a.no_window:
                    if now - t_status > 2:
                        t_status = now
                        print(f"[tracker] {self.fps:4.1f} fps · YOLO {self.infer_ms:.0f} ms · personen {len(out[0])} · "
                              f"gsm's {len(self.phones)} · server {'ok' if self.server.connected else 'NIET verbonden'}")
                    continue
                clicking = self.walk is not None and self.walk.clicking and self.frozen is not None
                cv2.imshow(win, self.draw_click() if clicking else self.draw(frame, *out))
                if not self.on_key(cv2.waitKey(1) & 0xFF, now):
                    break
        except KeyboardInterrupt:
            pass
        finally:
            cam.close()
            self.server.close()
            cv2.destroyAllWindows()

    def on_key(self, k, now) -> bool:
        if k == ord("q"):
            return False
        if k == ord("s"):
            self.start_screen_calib()
        elif k == ord("c"):
            self.walk, self.frozen = L.WalkCalibration(self.room["marks"]), None
            print("[tracker] kalibreren: " + self.walk.message)
        elif k == ord("k"):
            self.start_click_calibration()
        elif k == 27 and self.walk:
            self.walk, self.frozen = None, None
            self.say("Kalibratie gestopt, vorige kalibratie blijft.")
        elif k in (8, 127) and self.walk:
            self.undo_mark()
        elif k == ord(" ") and self.walk and self.walk.clicking:
            self.frozen = self.last_frame.copy()   # iemand stond in de weg: nieuw beeld
        elif k == ord(" ") and self.walk:
            self.walk.start_capture(now)
        elif k == ord("r"):
            self.links.reset()
            self.say("Koppelingen gewist.")
        elif k == ord("g"):
            self.show_grid = not self.show_grid
        elif k == ord("m"):
            self.show_mask = not self.show_mask
        return True

    def on_mouse(self, event, x, y, flags, param):
        self.mouse = (int(x), int(y))
        if not self.walk:
            return
        if event == cv2.EVENT_RBUTTONDOWN:
            self.undo_mark()
        elif event == cv2.EVENT_LBUTTONDOWN:
            i = self.walk.idx
            self.walk.click((float(x), float(y)))
            print(f"[tracker] merkteken {i + 1} gezet op pixel ({x}, {y})")
            if self.walk.done:
                self.finish_walk()
            else:
                print("[tracker] " + self.walk.message)


def main(argv=None):
    args = parse_args(argv)
    Tracker(args).run()


if __name__ == "__main__":
    sys.exit(main())

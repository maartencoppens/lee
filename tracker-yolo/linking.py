"""Testbare kern van de YOLO-tracker: geen camera, geen model, enkel numpy.

- homografie beeld (pixels) -> vloer (meter) en terug
- voetpunt kiezen uit pose-keypoints
- gekleurde gsm-randen (blobs) vinden in een HSV-beeld
- blobs toewijzen aan de dichtste pols van een persoon
- LinkManager: welke gsm hoort bij welke track-id (plakkerig, met auto-link en overerving)
- One Euro-filter en de loop-kalibratie (4 merktekens op de vloer)

Wereld (meter), zelfde als public/lee-math.js: x langs de muur (rechts +), z de kamer in, muur op z = 0.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

# COCO-keypoints van YOLO-pose
KP_L_WRIST, KP_R_WRIST = 9, 10
KP_L_ANKLE, KP_R_ANKLE = 15, 16


# ---------------------------------------------------------------- kamer
DEFAULT_ROOM = {
    "marks": [[-1.0, 1.5], [1.0, 1.5], [1.0, 3.5], [-1.0, 3.5]],
    "halfWidth": 3.0,
    "depth": 5.0,
    # het geprojecteerde beeld op de muur (meter), gelijk aan ROOM in public/lee-math.js
    "wallWidth": 4.0,
    "wallHeight": 2.25,
    "wallBottom": 0.5,
    "wallCenterX": 0.0,
}


def load_room(path: str | Path) -> dict:
    """room.json lezen; ontbrekende velden vallen terug op DEFAULT_ROOM."""
    room = json.loads(json.dumps(DEFAULT_ROOM))
    p = Path(path)
    if p.exists():
        room.update(json.loads(p.read_text()))
    marks = room["marks"]
    if len(marks) < 4 or any(len(m) != 2 for m in marks):
        raise ValueError("room.json: minstens 4 merktekens [x, z] nodig")
    return room


# ---------------------------------------------------------------- homografie
def _normalize(pts: np.ndarray):
    """Hartley-normalisatie: zwaartepunt naar 0, gemiddelde afstand sqrt(2). Maakt DLT numeriek stabiel."""
    c = pts.mean(axis=0)
    d = np.sqrt(((pts - c) ** 2).sum(axis=1)).mean()
    s = math.sqrt(2) / d if d > 1e-12 else 1.0
    T = np.array([[s, 0, -s * c[0]], [0, s, -s * c[1]], [0, 0, 1]])
    return T


def homography(src, dst) -> np.ndarray | None:
    """3x3-homografie die src (N>=4 punten) op dst afbeeldt. Bij N>4: kleinste kwadraten.
    Geeft None als de punten (bijna) op één lijn liggen."""
    src = np.asarray(src, dtype=float)
    dst = np.asarray(dst, dtype=float)
    if src.shape != dst.shape or src.ndim != 2 or src.shape[0] < 4 or src.shape[1] != 2:
        return None
    if not _spread(src) or not _spread(dst):
        return None
    Ts, Td = _normalize(src), _normalize(dst)
    s = (Ts @ np.c_[src, np.ones(len(src))].T).T
    d = (Td @ np.c_[dst, np.ones(len(dst))].T).T
    A = []
    for (u, v, _), (x, y, _) in zip(s, d):
        A.append([-u, -v, -1, 0, 0, 0, u * x, v * x, x])
        A.append([0, 0, 0, -u, -v, -1, u * y, v * y, y])
    _, sv, Vt = np.linalg.svd(np.asarray(A))
    Hn = Vt[-1].reshape(3, 3)
    H = np.linalg.inv(Td) @ Hn @ Ts
    if abs(H[2, 2]) < 1e-12:
        return None
    H = H / H[2, 2]
    if not np.all(np.isfinite(H)):
        return None
    return H


def _spread(pts: np.ndarray) -> bool:
    """Minstens 3 punten die niet op één lijn liggen (relatief t.o.v. de grootte van de puntenwolk)."""
    span = np.ptp(pts, axis=0).max()
    if span < 1e-9:
        return False
    best = 0.0
    n = len(pts)
    for i in range(n):
        for j in range(i + 1, n):
            for k in range(j + 1, n):
                a, b = pts[j] - pts[i], pts[k] - pts[i]
                best = max(best, abs(a[0] * b[1] - a[1] * b[0]) / 2)
    return best > 1e-4 * span * span


def apply_h(H: np.ndarray, pts):
    """Punten (N,2) of één punt (2,) door de homografie. Punten achter de horizon geven nan."""
    p = np.asarray(pts, dtype=float)
    one = p.ndim == 1
    p = np.atleast_2d(p)
    q = (H @ np.c_[p, np.ones(len(p))].T).T
    w = q[:, 2:3]
    with np.errstate(divide="ignore", invalid="ignore"):
        out = np.where(np.abs(w) > 1e-12, q[:, :2] / w, np.nan)
    return out[0] if one else out


def floor_to_image_w(Hinv: np.ndarray, pts) -> np.ndarray:
    """Zoals apply_h met de inverse, maar geeft ook w terug: w <= 0 betekent 'achter de camera'."""
    p = np.atleast_2d(np.asarray(pts, dtype=float))
    q = (Hinv @ np.c_[p, np.ones(len(p))].T).T
    return q


def grid_segments(Hinv: np.ndarray, half_width: float, depth: float, step: float = 1.0, samples: int = 40):
    """Vloerraster (vierkanten van `step` m) als lijnstukken in beeldpixels, voor de preview.
    Lijnen worden gesampled en afgeknipt waar ze achter de camera (w <= 0) zouden vallen."""
    lines = []
    xs = np.arange(-math.floor(half_width / step) * step, half_width + 1e-9, step)
    zs = np.arange(0.0, depth + 1e-9, step)
    for x in xs:
        lines.append(np.c_[np.full(samples, x), np.linspace(0, depth, samples)])
    for z in zs:
        lines.append(np.c_[np.linspace(-half_width, half_width, samples), np.full(samples, z)])
    segs = []
    for ln in lines:
        q = floor_to_image_w(Hinv, ln)
        ok = q[:, 2] > 1e-6
        pts = q[:, :2] / np.where(ok, q[:, 2], 1)[:, None]
        for a in range(len(ln) - 1):
            if ok[a] and ok[a + 1]:
                segs.append((pts[a], pts[a + 1]))
    return segs


# ---------------------------------------------------------------- voetpunt
def feet_point(kpts, box, conf_min: float = 0.3):
    """Voetpunt in pixels uit pose-keypoints (17x3: x, y, conf) en box (x1, y1, x2, y2).
    Beide enkels zeker genoeg -> midden ertussen. Eén enkel -> die enkel (horizontaal: midden van de box
    is minder goed dan de enkel zelf). Geen enkel -> onderkant midden van de box.
    Geeft (x, y, bron) met bron 'enkels', 'enkel' of 'box'."""
    x1, y1, x2, y2 = [float(v) for v in box]
    if kpts is not None:
        k = np.asarray(kpts, dtype=float)
        good = [i for i in (KP_L_ANKLE, KP_R_ANKLE) if k.shape[0] > i and k.shape[1] >= 3 and k[i, 2] > conf_min]
        if len(good) == 2:
            a, b = k[KP_L_ANKLE], k[KP_R_ANKLE]
            return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, "enkels")
        if len(good) == 1:
            a = k[good[0]]
            return (float(a[0]), float(a[1]), "enkel")
    return ((x1 + x2) / 2, y2, "box")


# ---------------------------------------------------------------- kleurvlekken
def hue_mask(hsv: np.ndarray, hue_deg: float, h_margin: float, s_min: float, v_min: float) -> np.ndarray:
    """Masker (bool) van pixels die bij een trackingkleur passen.
    hsv: OpenCV-HSV (H 0..179, S en V 0..255). hue_deg in graden 0..360, marges in graden, s/v in 0..1."""
    h = hsv[..., 0].astype(np.int16) * 2  # OpenCV-hue is gehalveerd
    d = np.abs(h - int(round(hue_deg)) % 360)
    d = np.minimum(d, 360 - d)
    return (d <= h_margin) & (hsv[..., 1] >= s_min * 255) & (hsv[..., 2] >= v_min * 255)


@dataclass
class Blob:
    pid: str          # gsm-id waarvan de kleur matcht
    cx: float
    cy: float
    n: int            # aantal pixels
    w: int
    h: int


def blobs_from_stats(pid: str, stats, centroids, min_px: int, max_side: float) -> list[Blob]:
    """Uitkomst van cv2.connectedComponentsWithStats omzetten naar Blobs.
    Te klein (ruis) of te groot (projectie, verlichte kleding) valt weg. Label 0 is de achtergrond."""
    out = []
    for i in range(1, len(stats)):
        x, y, w, h, n = [int(v) for v in stats[i][:5]]
        if n < min_px or w > max_side or h > max_side:
            continue
        out.append(Blob(pid, float(centroids[i][0]), float(centroids[i][1]), n, w, h))
    return out


def merge_nearby(blobs: list[Blob]) -> list[Blob]:
    """Stukken van één rand (onderbroken door een duim) samenvoegen: zelfde gsm, dichter dan hun eigen grootte."""
    out: list[Blob] = []
    for b in sorted(blobs, key=lambda b: -b.n):
        for m in out:
            if m.pid == b.pid and math.hypot(m.cx - b.cx, m.cy - b.cy) < max(m.w, m.h, b.w, b.h) * 1.5:
                n = m.n + b.n
                m.cx = (m.cx * m.n + b.cx * b.n) / n
                m.cy = (m.cy * m.n + b.cy * b.n) / n
                m.n = n
                m.w, m.h = max(m.w, b.w), max(m.h, b.h)
                break
        else:
            out.append(Blob(b.pid, b.cx, b.cy, b.n, b.w, b.h))
    return out


@dataclass
class Person:
    tid: int
    box: tuple            # (x1, y1, x2, y2) pixels
    kpts: np.ndarray | None = None  # 17x3


def wrists(p: Person, conf_min: float = 0.3):
    if p.kpts is None:
        return []
    k = np.asarray(p.kpts)
    return [(float(k[i, 0]), float(k[i, 1])) for i in (KP_L_WRIST, KP_R_WRIST) if k.shape[0] > i and k[i, 2] > conf_min]


def assign_blobs(blobs: list[Blob], people: list[Person], radius_factor: float = 0.35,
                 wrist_conf: float = 0.3) -> dict[str, int]:
    """Per gsm-id: de track-id van de persoon wiens pols het dichtst bij een vlek van die kleur ligt.
    Straal = radius_factor x hoogte van de box van die persoon (iemand dichtbij is groter in beeld).
    Gretig op afstand: elke gsm en elke persoon wordt maximaal één keer gebruikt."""
    cands = []
    for b in blobs:
        for p in people:
            bh = max(1.0, p.box[3] - p.box[1])
            r = radius_factor * bh
            for wx, wy in wrists(p, wrist_conf):
                d = math.hypot(b.cx - wx, b.cy - wy)
                if d <= r:
                    cands.append((d / bh, b.pid, p.tid))  # relatief, zodat groot en klein eerlijk vergelijken
    cands.sort()
    out: dict[str, int] = {}
    used_t: set[int] = set()
    for _, pid, tid in cands:
        if pid in out or tid in used_t:
            continue
        out[pid] = tid
        used_t.add(tid)
    return out


# ---------------------------------------------------------------- koppelingen
@dataclass
class Link:
    tid: int | None              # None = track kwijt, in de wachttijd
    contrary_tid: int | None = None
    contrary_n: int = 0
    lost_at: float | None = None
    last_img: tuple | None = None   # (voet-x, voet-y, box-hoogte) in pixels, voor overerving
    via: str = ""                   # 'kleur', 'auto', 'erfenis'


@dataclass
class LinkConfig:
    switch_frames: int = 8      # zoveel beelden op rij tegenbewijs voor een gekoppelde gsm wisselt
    link_frames: int = 2        # zoveel beelden op rij bewijs voor een nieuwe koppeling
    grace_s: float = 1.5        # zo lang blijft een koppeling bestaan na het verdwijnen van de track
    inherit_factor: float = 0.6 # nieuwe track binnen deze fractie x boxhoogte van de oude voeten erft de koppeling
    auto_link: bool = True


class LinkManager:
    """Houdt bij welke gsm (id van de server) bij welke persoon (track-id van ByteTrack) hoort.

    Regels:
    - Kleurbewijs (vlek bij de pols) koppelt een vrije gsm na `link_frames` beelden.
    - Een gekoppelde gsm wisselt pas na `switch_frames` beelden op rij tegenbewijs.
      Geen vlek = geen bewijs: de koppeling blijft gewoon staan.
    - Eén vrije gsm en één vrije persoon -> meteen koppelen (testen met één persoon zonder kleur).
    - Track kwijt -> koppeling wacht `grace_s`; verschijnt er een nieuwe track vlak bij, dan erft die.
    """

    def __init__(self, cfg: LinkConfig | None = None):
        self.cfg = cfg or LinkConfig()
        self.links: dict[str, Link] = {}
        self.phones: set[str] = set()
        self._pending: dict[str, tuple[int, int]] = {}  # gsm -> (tid, aantal beelden)
        self._known_tids: set[int] = set()

    # --- gsm's van de server
    def set_phones(self, ids):
        self.phones = set(ids)
        for pid in list(self.links):
            if pid not in self.phones:
                del self.links[pid]
        for pid in list(self._pending):
            if pid not in self.phones:
                del self._pending[pid]

    def add_phone(self, pid: str):
        self.phones.add(pid)

    def remove_phone(self, pid: str):
        self.phones.discard(pid)
        self.links.pop(pid, None)
        self._pending.pop(pid, None)

    def reset(self):
        self.links.clear()
        self._pending.clear()

    # --- opvragen
    def tid_of(self, pid: str) -> int | None:
        l = self.links.get(pid)
        return l.tid if l else None

    def phone_of(self, tid: int) -> str | None:
        for pid, l in self.links.items():
            if l.tid == tid:
                return pid
        return None

    # --- elk beeld
    def update(self, people: list[Person], evidence: dict[str, int], now: float,
               feet: dict[int, tuple] | None = None) -> None:
        """people: personen in dit beeld. evidence: gsm -> track-id uit assign_blobs.
        feet: track-id -> (voet-x, voet-y, boxhoogte) in pixels (voor overerving)."""
        cfg = self.cfg
        feet = feet or {}
        tids = {p.tid for p in people}
        new_tids = tids - self._known_tids
        self._known_tids = tids

        # 1. tracks die verdwenen zijn: wachttijd starten / koppeling laten vallen
        for pid, l in list(self.links.items()):
            if l.tid is not None and l.tid not in tids:
                l.tid, l.lost_at = None, now
                l.contrary_tid, l.contrary_n = None, 0
            if l.tid is None and l.lost_at is not None and now - l.lost_at > cfg.grace_s:
                del self.links[pid]

        # 2. overerving: nieuwe track dicht bij de laatste plek van een verloren koppeling
        for pid, l in sorted(self.links.items(), key=lambda kv: kv[1].lost_at or 0, reverse=True):
            if l.tid is not None or not l.last_img:
                continue
            lx, ly, lh = l.last_img
            best, bd = None, None
            for t in new_tids:
                if t not in feet or self.phone_of(t):
                    continue
                d = math.hypot(feet[t][0] - lx, feet[t][1] - ly)
                if d <= cfg.inherit_factor * max(lh, 1.0) and (bd is None or d < bd):
                    best, bd = t, d
            if best is not None:
                l.tid, l.lost_at, l.via = best, None, "erfenis"

        # 3. kleurbewijs
        for pid in list(self.phones):
            ev = evidence.get(pid)
            l = self.links.get(pid)
            if ev is None or ev not in tids:
                if l is None:
                    self._pending.pop(pid, None)
                continue
            if l is not None and l.tid == ev:
                l.contrary_tid, l.contrary_n = None, 0
                continue
            if l is not None and l.tid is not None:
                # tegenbewijs voor een bestaande koppeling
                if l.contrary_tid == ev:
                    l.contrary_n += 1
                else:
                    l.contrary_tid, l.contrary_n = ev, 1
                if l.contrary_n >= cfg.switch_frames:
                    self._take(pid, ev, "kleur")
                continue
            # vrije gsm (of in de wachttijd): nieuwe koppeling na link_frames
            t, n = self._pending.get(pid, (None, 0))
            n = n + 1 if t == ev else 1
            self._pending[pid] = (ev, n)
            owner = self.phone_of(ev)
            need = cfg.link_frames if owner is None else cfg.switch_frames
            if n >= need:
                self._take(pid, ev, "kleur")
                self._pending.pop(pid, None)

        # 4. auto-link: precies één vrije gsm en één vrije persoon
        if cfg.auto_link:
            free_p = [pid for pid in self.phones if pid not in self.links]
            free_t = [t for t in tids if self.phone_of(t) is None]
            if len(free_p) == 1 and len(free_t) == 1:
                self.links[free_p[0]] = Link(tid=free_t[0], via="auto")
                self._pending.pop(free_p[0], None)

        # 5. laatste plek onthouden (voor overerving)
        for pid, l in self.links.items():
            if l.tid is not None and l.tid in feet:
                l.last_img = tuple(feet[l.tid])

    def _take(self, pid: str, tid: int, via: str):
        """Koppel gsm pid aan tid; een andere gsm die tid had, verliest zijn koppeling."""
        other = self.phone_of(tid)
        if other is not None and other != pid:
            del self.links[other]
        self.links[pid] = Link(tid=tid, via=via)


# ---------------------------------------------------------------- filter
class OneEuro:
    """One Euro-filter (zelfde als in lee-math.js). Tijd in seconden.
    Na meer dan 1 s zonder meting begint hij opnieuw (geen glijden vanaf een oude plek)."""

    def __init__(self, min_cutoff: float = 0.8, beta: float = 4.0, d_cutoff: float = 1.0):
        self.min_cutoff, self.beta, self.d_cutoff = min_cutoff, beta, d_cutoff
        self.x = None
        self.dx = 0.0
        self.t = None

    @staticmethod
    def _alpha(cut: float, dt: float) -> float:
        return 1.0 / (1.0 + 1.0 / (2 * math.pi * cut * dt))

    def __call__(self, v: float, t: float) -> float:
        if self.x is None or self.t is None or t - self.t > 1.0:
            self.x, self.dx, self.t = v, 0.0, t
            return v
        dt = max(t - self.t, 1e-3)
        self.t = t
        self.dx += self._alpha(self.d_cutoff, dt) * ((v - self.x) / dt - self.dx)
        self.x += self._alpha(self.min_cutoff + self.beta * abs(self.dx), dt) * (v - self.x)
        return self.x

    def reset(self):
        self.x, self.t, self.dx = None, None, 0.0


# ---------------------------------------------------------------- loop-kalibratie
@dataclass
class WalkCalibration:
    """Ga op merkteken 1 staan, druk SPATIE: 1 seconde lang de voeten middelen, dan merkteken 2 ...
    Klikken in het beeld zet het actieve merkteken meteen (terugval zonder persoon)."""
    marks: list
    duration: float = 1.0
    min_samples: int = 5
    idx: int = 0
    img_pts: list = field(default_factory=list)
    capturing_until: float | None = None
    samples: list = field(default_factory=list)
    message: str = ""
    order: list = field(default_factory=list)  # volgorde waarin merktekens gezet werden (voor ongedaan maken)
    clicking: bool = False                      # klikmodus: merktekens aanklikken op een stilstaand beeld
    names: list = field(default_factory=list)   # namen van de punten (bv. de hoeken van het scherm) i.p.v. x/z

    def __post_init__(self):
        self.img_pts = [None] * len(self.marks)
        self.message = self.prompt()

    @property
    def done(self) -> bool:
        return all(p is not None for p in self.img_pts)

    def prompt(self) -> str:
        if self.done:
            return "Kalibratie klaar"
        if self.names:
            return f"Klik {self.names[self.idx]} aan ({self.idx + 1}/{len(self.marks)})"
        x, z = self.marks[self.idx]
        if self.clicking:
            return f"Klik merkteken {self.idx + 1} aan (x {x:+.1f} m, z {z:.1f} m)"
        return f"Ga op merkteken {self.idx + 1} staan (x {x:+.1f} m, z {z:.1f} m) en druk SPATIE  (of klik het merkteken)"

    def start_capture(self, now: float):
        if self.done:
            return
        self.capturing_until = now + self.duration
        self.samples = []
        self.message = f"Merkteken {self.idx + 1}: stil blijven staan…"

    def add_sample(self, now: float, pt) -> None:
        if self.capturing_until is None:
            return
        if pt is not None:
            self.samples.append(tuple(pt))
        if now >= self.capturing_until:
            self.capturing_until = None
            if len(self.samples) < self.min_samples:
                self.message = f"Te weinig gezien ({len(self.samples)} beelden). " + self.prompt()
                return
            arr = np.asarray(self.samples)
            self._set(tuple(np.median(arr, axis=0)))

    def click(self, pt) -> None:
        self.capturing_until = None
        self._set(tuple(pt))

    def undo(self) -> bool:
        """Laatst gezette merkteken terug wissen. Geeft False als er niets te wissen viel."""
        self.capturing_until = None
        if not self.order:
            return False
        i = self.order.pop()
        self.img_pts[i] = None
        self.idx = i
        self.message = self.prompt()
        return True

    def _set(self, pt):
        if self.idx in self.order:
            self.order.remove(self.idx)
        self.order.append(self.idx)
        self.img_pts[self.idx] = pt
        nxt = [i for i, p in enumerate(self.img_pts) if p is None]
        self.idx = nxt[0] if nxt else self.idx
        self.message = self.prompt()

    def homography(self) -> np.ndarray | None:
        if not self.done:
            return None
        return homography(self.img_pts, self.marks)


def save_calib(path: str | Path, H: np.ndarray, img_pts, marks, frame_size, **extra) -> None:
    Path(path).write_text(json.dumps({
        "H": np.asarray(H).tolist(),
        "img_pts": [list(map(float, p)) for p in img_pts],
        "marks": [list(map(float, m)) for m in marks],
        "frame_size": list(frame_size),
        **extra,
    }, indent=2))


def load_calib(path: str | Path, frame_size=None):
    """Geeft (H, data) of (None, reden). Een kalibratie bij een andere resolutie wordt geschaald."""
    p = Path(path)
    if not p.exists():
        return None, "geen calib.json"
    try:
        data = json.loads(p.read_text())
        H = np.asarray(data["H"], dtype=float)
        if H.shape != (3, 3) or not np.all(np.isfinite(H)):
            return None, "calib.json ongeldig"
        fs = data.get("frame_size")
        if frame_size and fs and tuple(fs) != tuple(frame_size):
            sx, sy = fs[0] / frame_size[0], fs[1] / frame_size[1]
            H = H @ np.diag([sx, sy, 1.0])  # nieuwe pixels -> oude pixels -> vloer
        return H, data
    except (ValueError, KeyError, TypeError) as e:
        return None, f"calib.json ongeldig ({e})"


# ---------------------------------------------------------------- kalibreren op het scherm
# Niets op de vloer: de camera ziet de projectie op de muur, en daarvan kennen we de maten (room.json).
# Uit vier of meer punten op de muur (de hoeken van het beeld, of de markers die de projectie even toont)
# volgt waar de camera hangt en hoe ze kijkt (solvePnP). Daaruit volgt de vloer (y = 0) als homografie,
# precies zoals bij de kalibratie met kruisjes: beeldpixel -> (x, z) in meter.
# Wereld: x langs de muur (rechts +), y omhoog, z de kamer in; de muur ligt op z = 0.
# Eén onbekende blijft: de brandpuntsafstand (zoom) van de camera. Die komt uit de kijkhoek van de webcam
# (--fov, diagonaal), of uit de hoogte waarop de camera hangt (--cam-height), of wordt geschat uit de punten.

ARUCO_IDS = (0, 1, 2, 3)  # linksboven, rechtsboven, rechtsonder, linksonder (zie display.html)


def screen_to_wall(nx: float, ny: float, room: dict) -> tuple[float, float]:
    """Genormaliseerde projectiecoördinaten (-1..1, y omhoog) -> punt op de muur (x, y) in meter."""
    return (room["wallCenterX"] + nx * room["wallWidth"] / 2,
            room["wallBottom"] + room["wallHeight"] / 2 + ny * room["wallHeight"] / 2)


def f_from_fov(frame_size, fov_diag_deg: float) -> float:
    """Brandpuntsafstand in pixels uit de diagonale kijkhoek (zoals webcams die opgeven)."""
    return math.hypot(*frame_size) / 2 / math.tan(math.radians(fov_diag_deg) / 2)


def camera_matrix(frame_size, f: float) -> np.ndarray:
    w, h = frame_size
    return np.array([[f, 0, w / 2], [0, f, h / 2], [0, 0, 1]], float)


def pose_from_wall(wall_pts, img_pts, K):
    """Camerapose uit punten op de muur (x, y) en hun beeldpixels. Geeft (R, t, fout in px) of None."""
    import cv2
    obj = np.array([[x, y, 0.0] for x, y in wall_pts], np.float64)
    img = np.asarray(img_pts, np.float64).reshape(-1, 1, 2)
    if len(obj) < 4:
        return None
    ok, rvec, tvec = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_IPPE)
    if not ok:
        return None
    ok, rvec, tvec = cv2.solvePnP(obj, img, K, None, rvec, tvec, useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
    proj, _ = cv2.projectPoints(obj, rvec, tvec, K, None)
    err = float(np.sqrt(np.mean(np.sum((proj.reshape(-1, 2) - img.reshape(-1, 2)) ** 2, axis=1))))
    R, _ = cv2.Rodrigues(rvec)
    return R, tvec.reshape(3), err


def camera_position(R, t) -> np.ndarray:
    """Waar de camera hangt, in meter (x, y = hoogte, z = afstand tot de muur)."""
    return -R.T @ np.asarray(t, float)


def floor_from_pose(K, R, t) -> np.ndarray:
    """Homografie beeldpixel -> vloer (x, z) uit de camerapose."""
    G = K @ np.c_[R[:, 0], R[:, 2], np.asarray(t, float)]
    H = np.linalg.inv(G)
    return H / H[2, 2]


def _solve(wall_pts, img_pts, frame_size, f):
    K = camera_matrix(frame_size, f)
    r = pose_from_wall(wall_pts, img_pts, K)
    if r is None:
        return None
    R, t, err = r
    return {"K": K, "R": R, "t": t, "err": err, "f": f, "cam": camera_position(R, t)}


def calibrate_from_wall(wall_pts, img_pts, frame_size, fov_diag: float | None = None, cam_height: float | None = None):
    """Kalibreren op punten op de muur. Brandpuntsafstand: uit cam_height (als gegeven), anders uit fov_diag
    (als gegeven), anders de waarde die de punten het best verklaart (terugval: 78°, een gewone webcam).
    In simulaties met 0,5–1,5 px ruis ligt de vloer dan op 2–16 cm juist; met --cam-height nog beter.
    Geeft een dict met H (beeld -> vloer), f, fout (px), camera (x, y, z) en hoe f gekozen werd; of None."""
    fs = [f_from_fov(frame_size, d) for d in np.linspace(40, 130, 181)]
    how = ""
    if cam_height is not None:
        sols = [s for s in (_solve(wall_pts, img_pts, frame_size, f) for f in fs) if s and s["cam"][2] > 0]
        if not sols:
            return None
        best = min(sols, key=lambda s: abs(s["cam"][1] - cam_height))
        # verfijnen rond de beste
        lo, hi = best["f"] * 0.97, best["f"] * 1.03
        for _ in range(30):
            m1, m2 = lo + (hi - lo) / 3, hi - (hi - lo) / 3
            s1, s2 = _solve(wall_pts, img_pts, frame_size, m1), _solve(wall_pts, img_pts, frame_size, m2)
            if s1 is None or s2 is None:
                break
            if abs(s1["cam"][1] - cam_height) < abs(s2["cam"][1] - cam_height):
                hi = m2
            else:
                lo = m1
        best = _solve(wall_pts, img_pts, frame_size, (lo + hi) / 2) or best
        how = f"camerahoogte {cam_height:.2f} m"
    elif fov_diag is not None:
        best = _solve(wall_pts, img_pts, frame_size, f_from_fov(frame_size, fov_diag))
        how = f"kijkhoek {fov_diag:.0f}°"
    else:
        sols = [s for s in (_solve(wall_pts, img_pts, frame_size, f) for f in fs) if s and s["cam"][2] > 0]
        default = _solve(wall_pts, img_pts, frame_size, f_from_fov(frame_size, 78))
        best, how = default, "kijkhoek 78° (standaard)"
        if sols and default:
            cand = min(sols, key=lambda s: s["err"])
            i = [s["f"] for s in sols].index(cand["f"])
            # de zoom die de punten het best verklaart (de camera kijkt schuin naar de muur, dus het perspectief
            # verraadt de zoom). Enkel als dat minimum niet op de rand van het zoekbereik ligt.
            if 0 < i < len(sols) - 1:
                best, how = cand, "geschat uit de punten"
    if best is None or best["cam"][2] <= 0 or best["cam"][1] <= 0:
        return None
    return {"H": floor_from_pose(best["K"], best["R"], best["t"]), "f": float(best["f"]), "err": float(best["err"]),
            "cam": [float(v) for v in best["cam"]], "how": how}


def detect_markers(gray) -> dict[int, np.ndarray]:
    """ArUco-markers (DICT_4X4_50) in een grijsbeeld: {id: 4 hoeken (linksboven, rechtsboven, rechtsonder, linksonder)}."""
    import cv2
    d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    det = cv2.aruco.ArucoDetector(d, cv2.aruco.DetectorParameters())
    corners, ids, _ = det.detectMarkers(gray)
    out = {}
    if ids is not None:
        for c, i in zip(corners, ids.flatten()):
            if int(i) in ARUCO_IDS:
                out[int(i)] = np.asarray(c, float).reshape(4, 2)
    return out


def marker_pairs(detections: list[dict], marks: list[dict], room: dict):
    """Detecties over meerdere beelden (mediaan per hoek) koppelen aan de markers die de projectie toonde.
    marks = [{id, c: [[nx, ny] x4]}] (genormaliseerd, hoeken in dezelfde volgorde als ArUco).
    Geeft (muurpunten, beeldpunten, gevonden ids)."""
    wall, img, found = [], [], []
    for m in marks:
        i = int(m["id"])
        seen = [d[i] for d in detections if i in d]
        if len(seen) < max(1, len(detections) // 3):
            continue
        med = np.median(np.stack(seen), axis=0)
        for (nx, ny), px in zip(m["c"], med):
            wall.append(screen_to_wall(nx, ny, room))
            img.append(tuple(px))
        found.append(i)
    return wall, img, found

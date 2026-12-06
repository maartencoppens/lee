"""Tests voor linking.py: geen camera of model nodig.  Starten:  cd tracker-yolo && .venv/bin/pytest"""
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import linking as L  # noqa: E402


# ---------------------------------------------------------------- homografie
def make_H(pitch=35, C=(0.3, 3.0, 6.5), f=900, cx=640, cy=360):
    """Homografie beeld -> vloer van een echte pinhole-camera: hoog (3 m) achter de bezoekers (z = 6,5 m),
    35° naar beneden kijkend richting muur. Beeld 1280x720."""
    s, c = np.sin(np.radians(pitch)), np.cos(np.radians(pitch))
    R = np.array([[1, 0, 0], [0, -c, s], [0, -s, -c]], float)  # rijen: rechts, omlaag, vooruit (camera)
    K = np.array([[f, 0, cx], [0, f, cy], [0, 0, 1]], float)
    G = K @ np.c_[R[:, 0], R[:, 2], -R @ np.asarray(C, float)]  # vloer (x, z, 1) -> beeld
    return np.linalg.inv(G / G[2, 2])


def test_homography_vier_punten_exact():
    H = make_H()
    img = np.array([[420, 300], [760, 290], [800, 520], [350, 530]], float)
    floor = L.apply_h(H, img)
    H2 = L.homography(img, floor)
    assert H2 is not None
    np.testing.assert_allclose(L.apply_h(H2, img), floor, atol=1e-9)
    # ook een punt dat niet in de kalibratie zat
    np.testing.assert_allclose(L.apply_h(H2, [640, 450]), L.apply_h(H, [640, 450]), atol=1e-7)


def test_homography_meer_punten_middelt_ruis_uit():
    H = make_H()
    rng = np.random.default_rng(1)
    img = np.c_[rng.uniform(300, 1000, 12), rng.uniform(250, 700, 12)]
    floor = L.apply_h(H, img) + rng.normal(0, 0.01, (12, 2))
    H2 = L.homography(img, floor)
    err = np.linalg.norm(L.apply_h(H2, img) - L.apply_h(H, img), axis=1)
    assert err.max() < 0.03


def test_homography_op_een_lijn_geeft_none():
    img = [[0, 0], [1, 1], [2, 2], [3, 3]]
    assert L.homography(img, [[0, 0], [1, 0], [1, 1], [0, 1]]) is None
    assert L.homography(img[:3], img[:3]) is None


def test_inverse_en_raster():
    img = [[300, 650], [980, 650], [860, 380], [420, 380]]
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    H = L.homography(img, marks)
    Hinv = np.linalg.inv(H)
    back = L.apply_h(Hinv, marks)
    np.testing.assert_allclose(back, img, atol=1e-6)
    segs = L.grid_segments(Hinv, 3.0, 5.0)
    assert len(segs) > 50
    assert all(np.all(np.isfinite(a)) and np.all(np.isfinite(b)) for a, b in segs)


def test_raster_knipt_achter_de_camera_weg():
    # sterk perspectief: verre vloerpunten liggen achter de horizon
    img = [[300, 700], [980, 700], [700, 420], [580, 420]]
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    Hinv = np.linalg.inv(L.homography(img, marks))
    q = L.floor_to_image_w(Hinv, [[0, 40.0]])
    assert q[0, 2] < 0  # achter de camera
    for a, b in L.grid_segments(Hinv, 3.0, 50.0):
        assert np.all(np.isfinite(a)) and np.all(np.isfinite(b))


# ---------------------------------------------------------------- voetpunt
def kp(**pts):
    k = np.zeros((17, 3))
    for name, (x, y, c) in pts.items():
        k[int(name[1:])] = (x, y, c)
    return k


def test_voetpunt_midden_van_enkels():
    x, y, src = L.feet_point(kp(k15=(100, 400, 0.9), k16=(140, 410, 0.8)), (80, 100, 160, 420))
    assert (x, y, src) == (120, 405, "enkels")


def test_voetpunt_een_enkel():
    x, y, src = L.feet_point(kp(k15=(100, 400, 0.9), k16=(140, 410, 0.1)), (80, 100, 160, 420))
    assert (x, y, src) == (100, 400, "enkel")


def test_voetpunt_terugval_box():
    x, y, src = L.feet_point(kp(k15=(100, 400, 0.2), k16=(140, 410, 0.3)), (80, 100, 160, 420))
    assert (x, y, src) == (120, 420, "box")
    assert L.feet_point(None, (0, 0, 10, 50)) == (5, 50, "box")


# ---------------------------------------------------------------- kleur
def test_hue_mask_rond_rood():
    # OpenCV-hue is gehalveerd: 359° -> 179, 2° -> 1
    hsv = np.array([[[179, 255, 255], [1, 255, 255], [60, 255, 255], [0, 50, 255], [0, 255, 40]]], np.uint8)
    m = L.hue_mask(hsv, 0, 16, 0.45, 0.55)
    assert m.tolist() == [[True, True, False, False, False]]


def test_blobs_te_klein_of_te_groot_vallen_weg():
    stats = np.array([[0, 0, 640, 480, 290000], [10, 10, 12, 20, 80], [100, 100, 2, 2, 3], [0, 0, 300, 200, 50000]])
    cents = np.array([[320, 240], [16, 20], [101, 101], [150, 100]], float)
    b = L.blobs_from_stats("p1", stats, cents, min_px=6, max_side=80)
    assert [(x.cx, x.cy) for x in b] == [(16, 20)]


def test_onderbroken_rand_wordt_samengevoegd():
    a = L.Blob("p1", 100, 100, 40, 10, 20)
    b = L.Blob("p1", 112, 100, 20, 8, 20)
    c = L.Blob("p2", 110, 100, 30, 10, 20)
    m = L.merge_nearby([a, b, c])
    assert len(m) == 2
    p1 = next(x for x in m if x.pid == "p1")
    assert p1.n == 60 and p1.cx == pytest.approx(104)


# ---------------------------------------------------------------- blob -> pols
def person(tid, box, lw=None, rw=None, conf=0.9):
    k = np.zeros((17, 3))
    if lw:
        k[L.KP_L_WRIST] = (*lw, conf)
    if rw:
        k[L.KP_R_WRIST] = (*rw, conf)
    return L.Person(tid, box, k)


def test_blob_naar_dichtste_pols():
    a = person(1, (100, 100, 200, 500), lw=(120, 300), rw=(190, 280))
    b = person(2, (300, 100, 400, 500), lw=(310, 290), rw=(390, 300))
    blobs = [L.Blob("pA", 195, 270, 30, 8, 10), L.Blob("pB", 305, 285, 30, 8, 10)]
    assert L.assign_blobs(blobs, [a, b]) == {"pA": 1, "pB": 2}


def test_straal_schaalt_met_boxhoogte():
    klein = person(1, (100, 300, 140, 400), rw=(130, 350))   # 100 px hoog -> straal 35
    groot = person(2, (300, 0, 500, 600), rw=(400, 300))     # 600 px hoog -> straal 210
    blobs = [L.Blob("pA", 130 + 50, 350, 30, 8, 10), L.Blob("pB", 400 + 150, 300, 30, 8, 10)]
    assert L.assign_blobs(blobs, [klein, groot]) == {"pB": 2}


def test_onzekere_pols_telt_niet():
    a = person(1, (100, 100, 200, 500), rw=(190, 280), conf=0.1)
    assert L.assign_blobs([L.Blob("pA", 190, 280, 30, 8, 10)], [a]) == {}


def test_een_persoon_een_gsm():
    # twee vlekken van verschillende gsm's bij dezelfde persoon: enkel de dichtste wint
    a = person(1, (100, 100, 200, 500), lw=(120, 300), rw=(190, 280))
    blobs = [L.Blob("pA", 191, 281, 30, 8, 10), L.Blob("pB", 130, 300, 30, 8, 10)]
    assert L.assign_blobs(blobs, [a]) == {"pA": 1}


# ---------------------------------------------------------------- koppelingen
def P(tid, x=0):
    return L.Person(tid, (x, 0, x + 100, 400))


def feet(*tids_x):
    return {t: (x + 50, 400, 400) for t, x in tids_x}


def test_auto_link_een_persoon_een_gsm():
    lm = L.LinkManager()
    lm.set_phones(["p1"])
    lm.update([P(7)], {}, 0.0, feet((7, 0)))
    assert lm.tid_of("p1") == 7 and lm.links["p1"].via == "auto"


def test_geen_auto_link_bij_twee_personen():
    lm = L.LinkManager()
    lm.set_phones(["p1"])
    lm.update([P(1), P(2, 300)], {}, 0.0)
    assert lm.tid_of("p1") is None


def test_kleur_koppelt_na_link_frames():
    lm = L.LinkManager(L.LinkConfig(link_frames=2, auto_link=False))
    lm.set_phones(["p1", "p2"])
    people = [P(1), P(2, 300)]
    lm.update(people, {"p1": 2}, 0.0)
    assert lm.tid_of("p1") is None
    lm.update(people, {"p1": 2}, 0.03)
    assert lm.tid_of("p1") == 2


def test_koppeling_is_plakkerig_zonder_kleur():
    lm = L.LinkManager(L.LinkConfig(link_frames=1, auto_link=False))
    lm.set_phones(["p1"])
    people = [P(1), P(2, 300)]
    lm.update(people, {"p1": 1}, 0.0)
    for i in range(100):  # gsm 3 s lang weggestoken
        lm.update(people, {}, 0.03 * (i + 1))
    assert lm.tid_of("p1") == 1


def test_wissel_pas_na_n_beelden_tegenbewijs():
    lm = L.LinkManager(L.LinkConfig(link_frames=1, switch_frames=5, auto_link=False))
    lm.set_phones(["p1"])
    people = [P(1), P(2, 300)]
    lm.update(people, {"p1": 1}, 0.0)
    for i in range(4):
        lm.update(people, {"p1": 2}, 0.1 + i)
    assert lm.tid_of("p1") == 1
    lm.update(people, {"p1": 1}, 5)  # bevestiging zet de teller terug
    for i in range(4):
        lm.update(people, {"p1": 2}, 6 + i)
    assert lm.tid_of("p1") == 1
    lm.update(people, {"p1": 2}, 10)
    assert lm.tid_of("p1") == 2 and lm.links["p1"].via == "kleur"


def test_wissel_naar_track_van_andere_gsm_ontkoppelt_die():
    lm = L.LinkManager(L.LinkConfig(link_frames=1, switch_frames=3, auto_link=False))
    lm.set_phones(["p1", "p2"])
    people = [P(1), P(2, 300)]
    lm.update(people, {"p1": 1, "p2": 2}, 0.0)
    # paden gekruist: ByteTrack heeft de id's omgewisseld; kleuren zeggen het omgekeerde
    for i in range(3):
        lm.update(people, {"p1": 2, "p2": 1}, 1 + i)
    assert lm.tid_of("p1") == 2 and lm.tid_of("p2") == 1


def test_track_kwijt_wachttijd_en_erfenis():
    lm = L.LinkManager(L.LinkConfig(grace_s=1.5, auto_link=False, link_frames=1))
    lm.set_phones(["p1"])
    lm.update([P(1)], {"p1": 1}, 0.0, feet((1, 0)))
    lm.update([], {}, 0.5)           # track weg
    assert lm.links["p1"].tid is None
    lm.update([P(9, 20)], {}, 1.0, feet((9, 20)))  # nieuwe track 20 px verder
    assert lm.tid_of("p1") == 9 and lm.links["p1"].via == "erfenis"


def test_te_ver_weg_erft_niet_en_valt_na_wachttijd():
    lm = L.LinkManager(L.LinkConfig(grace_s=1.5, auto_link=False, link_frames=1))
    lm.set_phones(["p1"])
    lm.update([P(1)], {"p1": 1}, 0.0, feet((1, 0)))
    lm.update([], {}, 0.5)
    lm.update([P(9, 900)], {}, 1.0, feet((9, 900)))
    assert lm.tid_of("p1") is None and "p1" in lm.links
    lm.update([P(9, 900)], {}, 2.1, feet((9, 900)))
    assert "p1" not in lm.links


def test_auto_link_na_wachttijd_bij_een_persoon():
    lm = L.LinkManager()
    lm.set_phones(["p1"])
    lm.update([P(1)], {}, 0.0, feet((1, 0)))
    lm.update([], {}, 0.5)
    lm.update([P(9, 900)], {}, 1.0, feet((9, 900)))
    assert lm.tid_of("p1") is None          # nog in de wachttijd: niet meteen naar een ander
    lm.update([P(9, 900)], {}, 2.1, feet((9, 900)))
    assert lm.tid_of("p1") == 9


def test_gsm_weg_laat_koppeling_vallen():
    lm = L.LinkManager()
    lm.set_phones(["p1"])
    lm.update([P(1)], {}, 0.0)
    lm.remove_phone("p1")
    assert lm.phone_of(1) is None
    lm.set_phones(["p2"])
    lm.update([P(1)], {}, 0.1)
    assert lm.phone_of(1) == "p2"


def test_reset():
    lm = L.LinkManager(L.LinkConfig(auto_link=False, link_frames=1))
    lm.set_phones(["p1"])
    lm.update([P(1)], {"p1": 1}, 0.0)
    lm.reset()
    assert lm.links == {}


# ---------------------------------------------------------------- filter
def test_one_euro_stil_is_stabiel_en_volgt():
    f = L.OneEuro(0.8, 4.0)
    rng = np.random.default_rng(0)
    out = [f(1.0 + rng.normal(0, 0.03), i / 30) for i in range(90)]
    assert np.std(out[30:]) < 0.015
    # sprong: binnen een halve seconde grotendeels gevolgd
    for i in range(90, 105):
        v = f(3.0, i / 30)
    assert v > 2.7


def test_one_euro_reset_na_pauze():
    f = L.OneEuro()
    f(0.0, 0.0)
    assert f(5.0, 2.0) == 5.0


# ---------------------------------------------------------------- loop-kalibratie
def test_loop_kalibratie_vier_merktekens():
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    H = make_H()
    truth = L.apply_h(np.linalg.inv(H), marks)  # waar de merktekens in beeld liggen
    wc = L.WalkCalibration(marks, duration=1.0)
    assert "merkteken 1" in wc.message
    t = 0.0
    rng = np.random.default_rng(3)
    for i in range(4):
        wc.start_capture(t)
        for _ in range(35):
            wc.add_sample(t, truth[i] + rng.normal(0, 1.5, 2))
            t += 1 / 30
    assert wc.done
    H2 = wc.homography()
    err = np.linalg.norm(L.apply_h(H2, truth) - np.asarray(marks), axis=1)
    assert err.max() < 0.05


def test_loop_kalibratie_te_weinig_gezien_en_klikken():
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    wc = L.WalkCalibration(marks)
    wc.start_capture(0)
    wc.add_sample(0.5, None)
    wc.add_sample(1.1, None)
    assert wc.idx == 0 and "Te weinig" in wc.message
    for p in [(100, 600), (1100, 600), (900, 300), (300, 300)]:
        wc.click(p)
    assert wc.done and wc.homography() is not None


def test_klikmodus_ongedaan_maken():
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    wc = L.WalkCalibration(marks, clicking=True)
    assert wc.message.startswith("Klik merkteken 1")
    assert wc.undo() is False
    wc.click((100, 600))
    wc.click((1100, 600))
    assert wc.idx == 2 and "merkteken 3" in wc.message
    assert wc.undo() is True                     # 2 terug weg
    assert wc.img_pts[1] is None and wc.idx == 1 and "merkteken 2" in wc.message
    wc.click((1000, 610))
    wc.click((900, 300))
    wc.click((300, 300))
    assert wc.done
    wc.undo()                                    # laatste (4) terug weg
    assert not wc.done and wc.idx == 3
    wc.click((310, 300))
    assert wc.done and wc.img_pts[1] == (1000, 610) and wc.homography() is not None


def test_calib_opslaan_laden_en_schalen(tmp_path):
    img = [[300, 650], [980, 650], [860, 380], [420, 380]]
    marks = [[-1, 1.5], [1, 1.5], [1, 3.5], [-1, 3.5]]
    H = L.homography(img, marks)
    f = tmp_path / "calib.json"
    L.save_calib(f, H, img, marks, (1280, 720))
    H2, _ = L.load_calib(f, (1280, 720))
    np.testing.assert_allclose(H2, H)
    H3, _ = L.load_calib(f, (640, 360))  # halve resolutie
    np.testing.assert_allclose(L.apply_h(H3, [150, 325]), marks[0], atol=1e-9)
    assert L.load_calib(tmp_path / "nee.json")[0] is None


# ---------------------------------------------------------------- kamer
def test_room_json_klopt_met_lee_math():
    """room.json en ROOM in public/lee-math.js moeten dezelfde kamer beschrijven."""
    room = L.load_room(HERE.parent / "room.json")
    js = (HERE.parent.parent / "public" / "lee-math.js").read_text()

    def num(key):
        return float(re.search(rf"\b{key}:\s*(-?[\d.]+)", js).group(1))

    for key in ("halfWidth", "depth", "wallWidth", "wallHeight", "wallBottom", "wallCenterX"):
        assert room[key] == num(key), key
    m = re.search(r"floorMarks:\s*(\[\[.*?\]\])", js)
    assert m, "ROOM.floorMarks ontbreekt in lee-math.js"
    assert json.loads(m.group(1)) == room["marks"]
    for x, z in room["marks"]:
        assert -room["halfWidth"] <= x <= room["halfWidth"] and 0 < z <= room["depth"]


# ---------------------------------------------------------------- kalibreren op het scherm
ROOM_T = {"wallWidth": 4.0, "wallHeight": 2.25, "wallBottom": 0.5, "wallCenterX": 0.0}
FRAME = (1280, 720)


def cam(pitch=22, yaw=4, C=(0.4, 2.7, 6.2), f=820):
    """Echte pinhole-camera hoog achter de bezoekers, iets naar beneden en opzij gedraaid, kijkend naar de muur."""
    p, y = np.radians(pitch), np.radians(yaw)
    fwd = np.array([np.sin(y) * np.cos(p), -np.sin(p), -np.cos(y) * np.cos(p)])
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    down = np.cross(fwd, right)
    R = np.array([right, down, fwd])
    t = -R @ np.asarray(C, float)
    K = L.camera_matrix(FRAME, f)
    return K, R, t


def project(K, R, t, pts3):
    P = (K @ (R @ np.asarray(pts3, float).T + t[:, None])).T
    return P[:, :2] / P[:, 2:3]


def screen_marks():
    """Hoeken van vier markers zoals display.html ze toont (genormaliseerd, linksboven/rechtsboven/rechtsonder/linksonder)."""
    out = []
    for i, (cx, cy) in enumerate([(-0.8, 0.7), (0.8, 0.7), (0.8, -0.7), (-0.8, -0.7)]):
        s = 0.12
        out.append({"id": i, "c": [[cx - s, cy + s * 16 / 9], [cx + s, cy + s * 16 / 9], [cx + s, cy - s * 16 / 9], [cx - s, cy - s * 16 / 9]]})
    return out


def floor_error(H, K, R, t):
    pts = [(x, z) for x in np.linspace(-2.5, 2.5, 6) for z in np.linspace(1.0, 4.5, 6)]
    img = project(K, R, t, [(x, 0, z) for x, z in pts])
    got = L.apply_h(H, img)
    return float(np.max(np.hypot(*(np.asarray(got) - np.asarray(pts)).T)))


def wall_and_img(K, R, t, noise=0.0, seed=1):
    rng = np.random.default_rng(seed)
    wall = [L.screen_to_wall(nx, ny, ROOM_T) for m in screen_marks() for nx, ny in m["c"]]
    img = project(K, R, t, [(x, y, 0) for x, y in wall]) + rng.normal(0, noise, (len(wall), 2))
    return wall, img


def test_scherm_naar_muur():
    assert L.screen_to_wall(0, 0, ROOM_T) == (0.0, 1.625)
    assert L.screen_to_wall(-1, -1, ROOM_T) == (-2.0, 0.5)
    assert L.screen_to_wall(1, 1, ROOM_T) == (2.0, 2.75)


def test_kalibratie_op_scherm_met_kijkhoek_geeft_juiste_vloer():
    K, R, t = cam()
    wall, img = wall_and_img(K, R, t)
    fov = math.degrees(2 * math.atan(math.hypot(*FRAME) / 2 / 820))
    r = L.calibrate_from_wall(wall, img, FRAME, fov_diag=fov)
    assert r["err"] < 0.01
    np.testing.assert_allclose(r["cam"], [0.4, 2.7, 6.2], atol=1e-3)
    assert floor_error(r["H"], K, R, t) < 1e-3


def test_kalibratie_op_scherm_met_camerahoogte_vindt_de_zoom():
    K, R, t = cam(f=1050)
    wall, img = wall_and_img(K, R, t, noise=0.3)
    r = L.calibrate_from_wall(wall, img, FRAME, cam_height=2.7)
    assert abs(r["f"] - 1050) / 1050 < 0.03
    assert floor_error(r["H"], K, R, t) < 0.12, "minder dan 12 cm fout op de vloer"


def test_kalibratie_op_scherm_met_ruis_blijft_bruikbaar():
    K, R, t = cam()
    wall, img = wall_and_img(K, R, t, noise=1.0)
    fov = math.degrees(2 * math.atan(math.hypot(*FRAME) / 2 / 820))
    r = L.calibrate_from_wall(wall, img, FRAME, fov_diag=fov)
    assert floor_error(r["H"], K, R, t) < 0.15


@pytest.mark.parametrize("f_true,pitch", [(650, 10), (820, 20), (1200, 15)])
def test_zonder_hoogte_of_kijkhoek_schat_hij_de_zoom(f_true, pitch):
    """Zonder --cam-height of --fov schat hij de zoom uit het perspectief van de muur."""
    K, R, t = cam(f=f_true, pitch=pitch)
    wall, img = wall_and_img(K, R, t, noise=1.0, seed=pitch)
    r = L.calibrate_from_wall(wall, img, FRAME)
    assert r is not None and r["how"] == "geschat uit de punten"
    assert floor_error(r["H"], K, R, t) < 0.2


def test_camera_achter_de_muur_wordt_geweigerd():
    K, R, t = cam()
    wall, img = wall_and_img(K, R, t)
    img = np.asarray(img)[:, ::-1] * [1, 1]  # onzin
    r = L.calibrate_from_wall(wall, [tuple(p) for p in img], FRAME, fov_diag=80)
    assert r is None or r["err"] > 5


def test_markers_vinden_in_camerabeeld_en_kalibreren():
    """De projectie toont vier ArUco-markers; de camera ziet ze schuin en donker. Detecteren -> kalibreren -> vloer."""
    import cv2
    Wd, Hd = 1600, 900  # projectie in pixels
    canvas = np.full((Hd, Wd), 20, np.uint8)
    d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    marks = screen_marks()
    for m in marks:
        (x0, y0), (x1, _), (_, y2), _ = [((nx + 1) / 2 * Wd, (1 - ny) / 2 * Hd) for nx, ny in m["c"]]
        size = int(round(x1 - x0))
        q = int(size / 6)
        canvas[int(y0) - q:int(y0) + size + q, int(x0) - q:int(x0) + size + q] = 255  # witte rand
        canvas[int(y0):int(y0) + size, int(x0):int(x0) + size] = cv2.aruco.generateImageMarker(d, m["id"], size)
        m["c"] = [[x0 / Wd * 2 - 1, 1 - y0 / Hd * 2], [(x0 + size) / Wd * 2 - 1, 1 - y0 / Hd * 2],
                  [(x0 + size) / Wd * 2 - 1, 1 - (y0 + size) / Hd * 2], [x0 / Wd * 2 - 1, 1 - (y0 + size) / Hd * 2]]
    K, R, t = cam()
    # projectiepixel -> muur -> camerabeeld
    src = np.float32([[0, 0], [Wd, 0], [Wd, Hd], [0, Hd]])
    wall = [L.screen_to_wall(*n, ROOM_T) for n in [(-1, 1), (1, 1), (1, -1), (-1, -1)]]
    dst = np.float32(project(K, R, t, [(x, y, 0) for x, y in wall]))
    M = cv2.getPerspectiveTransform(src, dst)
    frame = cv2.warpPerspective(canvas, M, FRAME, borderValue=5)
    frame = (frame * 0.6).astype(np.uint8)
    det = L.detect_markers(frame)
    assert sorted(det) == [0, 1, 2, 3]
    w, img, found = L.marker_pairs([det, det, det], marks, ROOM_T)
    assert found == [0, 1, 2, 3] and len(w) == 16
    fov = math.degrees(2 * math.atan(math.hypot(*FRAME) / 2 / 820))
    r = L.calibrate_from_wall(w, img, FRAME, fov_diag=fov)
    assert r["err"] < 2
    assert floor_error(r["H"], K, R, t) < 0.05


def test_klikken_op_de_hoeken_van_het_scherm_heeft_namen():
    w = L.WalkCalibration([(-1, 1), (1, 1), (1, -1), (-1, -1)], clicking=True, names=["linksboven", "rechtsboven", "rechtsonder", "linksonder"])
    assert "linksboven" in w.message
    w.click((10, 10))
    assert "rechtsboven" in w.message

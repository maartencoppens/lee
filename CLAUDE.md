# Lee techtest – context for Claude Code

## What this is
A playable prototype for an interactive installation at the expo marking Arteveldehogeschool leaving campus Leeuwstraat (Ghent). The building "Lee" is a character whose memories are fading. Visitors scan a QR code and their **own phone** becomes a candle. On a projection wall with five glass shards they play one storyline (±3 min, individually, in a shared room): "Tonight Leeuwstraat closes. Light a candle for Lee." Each room restores a memory and adds a layer to their flame, which they need in the next room:

| Room (story order) | Sense | Action | Flame layer |
|---|---|---|---|
| gang (corridor, tutorial) | sight | tap the 4 wall candles (on the sconces painted in `gang.jpg`) | `licht` |
| toren (bell tower) | hearing | hold to burn the web, hold + pull phone down on the rope (bell via speaker) | `tril` (trembles near sounds) |
| slaapzaal (dormitory) | touch | find the rattling latch with the trembling flame (tap), hold + sweep to open the shutters (real fan) | `buig` (bends with movement) |
| kapel (chapel) | voice | hold the flame still on the stained glass; Lee speaks for the first time | `kleur` + `stem` |
| poort (gate, finale) | recognition | hold on the gate, tap the light switch in today's classroom → **real lamp** on → end screen | – |

Moving too fast snuffs your candle (relight at the always-burning godslamp, a lit candle or another player's flame). Rooms "forget" again after a while so everyone can play them. Every finisher permanently colours one pane of the chapel window (persisted on the display). Wall order left → right: gang, toren, **poort (centre, calibration cross)**, slaapzaal, kapel.

Using the visitor's own phone, with nothing to install, is a core requirement: the "wow, this works on my phone" moment is part of the point. So: **web app only, no native app, no props**.

Room art: `public/shards/gang.jpg`, `toren.jpg`, `slaapzaal.jpg` + `slaapzaal-open.jpg`, `kapel.jpg` and `poort.jpg` + `poort-open.jpg` + `poort-licht.jpg` are in (AI base images, painterly style, see the Notion style guide); all five rooms have art now; the canvas placeholders are only a fallback. `public/shards/<room>.jpg` replaces a placeholder automatically. With a real image, `ROOMS` in `lee-game.js` is tuned to what is painted (gang: 4 candles on the painted sconces with `wick` + `s` for flame position/size, godslamp = the red lantern; toren: web + rope on the painted rope; slaapzaal: window + the small painted latch on the right shutter; kapel: `panes` = 21 polygons on the painted lead grid, `CFG.panes` is set from their count, altar candles with `wick`; poort: doors under the painted arch, switch = the white switch right of the gate) and the display draws only what must change on top (`hasImage(s)`): flames in the gang, the web + a ring effect (shake, light pulse, dust, doves) in the tower; in the dormitory a crossfade of the whole room from the night image to `slaapzaal-open.jpg` (both images must line up exactly; `anim.slaapA`, slightly during the sweep, fully when open, slowly back when the shutters close) plus a glint on the latch when it comes loose; in the chapel each finished visitor's colour is multiplied onto one painted pane (+ the next pane glows while someone holds still); at the gate the crack glows while pushing, then a crossfade to `poort-open.jpg` (`anim.poortA`) and to `poort-licht.jpg` when the lamp is on (`anim.lichtA`), and the switch pulses until tapped; the painted bell and rope are not redrawn. The old `shard1-3.jpg` (with painted-in modern objects from the previous "find objects" concept) are no longer used. The pre-story version is kept in `_backup-voor-verhaal-2026-11-27/`.

## Language
- UI text, code comments and README are in **Dutch**. Keep new UI strings and comments in Dutch.
- The developer talks to Claude in English or Dutch.

## Stack
- Node ≥ 18, `ws`, `qrcode`. No frontend framework or build step: plain HTML/JS in `public/`.
- `npm install`, `npm start` (port via `PORT`, player cap via `MAX_PLAYERS`, default 6).
- `npm test` runs `test/relay-test.js` (server relay), `test/ray-test.js` (ray maths), `test/game-test.js` (whole story with virtual players) and `test/fx-bridge-test.js`. Network tests (Python Playwright): `test/slow-line.py`, `test/bad-line.py`. Touch/gesture test: `test/gestures.py` (CDP touch events on a phone viewport).
- `npm run e2e` runs `test/e2e.py` (Python Playwright, headless Chrome): display + real phone pages (touchpad mode) + a fake ray-mode phone + an fx bridge play the full story; screenshots go to `test/screens/`. Every page needs its own browser context, otherwise background pages pause their timers.
- Phones need **https** for motion sensors. For testing, use a Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:3000`). See the README.

## Files
| File | Role |
|---|---|
| `server.js` | HTTP + WebSocket relay. Roles: `phone`, `display`, `tracker`. Assigns each phone an id, a lamp `color` and a tracking `hue`. Serves `/`, `/display`, `/tracker`, `/qr.svg`, `/health`. |
| `public/lee-game.js` | **Game logic** (UMD, no drawing/network): `CFG` (all timings/distances), `ROOMS` (element positions in shard coords u/v, radius r in shard widths), `TEXT` (all phone texts), per-player progress + flame layers, shared world state (candles, web, shutters, altar, gate, lamp, chapel panes, memory fade, resting), `snapshot`/`restore`. The display feeds it `{hit:{shard,u,v}, hold, speed, x, y}` per player per frame and forwards the events it returns (`phone`, `fx`, `sound`, `pane`, `complete`, `rest`). |
| `public/index.html` | Phone page: opening text, iOS permission, calibration ("aim at the gate"), quaternion maths from `deviceorientation`, One Euro filter, wake lock, touchpad fallback, debug panel, coloured tracking border (sensor + ray mode only). Play screen = canvas candle flame with its layers; tap/hold anywhere on it (`h` flag in `o`/`p`), story text, task, end screen, "Nog eens". |
| `public/display.html` | Projection: 5 shards (`SHARDS`), placeholder room art (`BG`) + animated room elements, darkness with holes for lamps/candles/bright memories, warm glow, flame glyph (tremble/bend/colour), progress rings, pulsing outline on each player's next room, Web Audio sounds (no files), fx events, progress saved every 2 s and restored on reload, HUD, mini map, QR. `window.LEE` exposes helpers for e2e tests. |
| `tools/fx-bridge.js` | fx client (role `fx`): maps `fx {name,on}` to an HTTP url per effect (`tools/fx-config.example.json`, e.g. Shelly plugs) or just logs. |
| `public/tracker.html` | Runs on a laptop with a webcam mounted **high behind the visitors**. Per hue it finds connected blobs (ignore zones, size cap, nearest-to-previous), maps the chosen blob to room coordinates with a 4–12 point calibration and sends One Euro-filtered positions. Also: averaged 1 s capture per point, leave-one-out error per point, suspect-point detection, camera exposure/white balance/focus lock. You can also drag players on a map to fake positions. |
| `tracker-yolo/` | Python alternative to `tracker.html` (Ultralytics YOLO-pose + ByteTrack, OpenCV preview). Position = feet point (ankles 15/16, else bbox bottom) through a floor homography from a 4-mark walk calibration (`room.json` → `calib.json`). Phones are linked to track ids via hue blobs near wrists (9/10), sticky with switch-after-N-frames, auto-link 1 phone ↔ 1 person, grace + inheritance on track loss. All testable logic lives in `linking.py` (numpy only, `pytest` in `tests/`). Venv in `tracker-yolo/.venv`. |
| `public/lee-math.js` | Shared UMD module (browser + Node): `ROOM` config (incl. `floorMarks`, mirrored in `tracker-yolo/room.json`), `anglesTo`, `calibrate`, `rayHit`, `edgeCorrect`, `homography`, `homographyLS`, `applyH`, `undistort`, `fitCalibration`, `imageToRoom`, `findBlobs`, `pickBlob`, `oneEuro`, `hsv`, `hueDist`. |

## How aiming works
Two modes, chosen on the phone with the "Straal met positie" setting:

1. **Old x/y mode:** the phone turns yaw/pitch into x/y in the range −1..1 and sends `{t:"p", x, y}`. It breaks when the visitor walks sideways after calibrating. The touchpad fallback always uses this mode.
2. **Ray mode (default):** the phone sends filtered angles `{t:"o", yaw, pitch}`. Yaw is relative to the phone's own calibration and pitch is relative to the horizon. The display combines these with the visitor's room position (from the tracker) and intersects the ray with the wall.
   - World coordinates, in metres: `x` runs along the wall (right is +), `y` is up and `z` points into the room. The wall is at `z = 0`.
   - Calibration: the visitor aims at the centre cross and taps. The phone sends `{t:"cal", yaw:0, pitch}`. The display computes `yawOff` and `pitchOff` from where the visitor is standing at that moment (mean of the last 0.5 s of positions). If the tracker hadn't seen the phone yet, the offset is recomputed from the first position that arrives within 2 s. After that, walking around needs no recalibration.
   - Edge correction (key `E`): when the visitor aims past the edge, the offset shifts along with them. This absorbs gyroscope yaw drift.
   - The room's measurements live at the top of `public/lee-math.js` (`ROOM`). Change them there only.

## Message protocol (JSON over one WebSocket)
- Phone → server: `hello{role:"phone", id?}`, `p{x,y,h}`, `o{yaw,pitch,h}`, `cal`, `tap`, `again`, `idle`, `ping`. `h:1` = finger on the screen (hold), `s` = sequence number: the server answers `k{s}` and the phone skips positions while the oldest unacknowledged one has been in flight longer than `MAX_AGE` (500 ms, or the base ping + 150 ms if that is higher; always at least 4, at most 30 in flight), so slow links never build a queue (= growing lag) but plain latency does not throttle. The server also drops positions for a display whose send buffer is over 16 kB. `test/slow-line.py` checks this through a throttling proxy (`test/slowproxy.js`). Watchdog: the phone pings every second; if nothing arrives from the server for 3.5 s (half-open connection after a wifi ↔ 4G switch or iOS screen lock) it drops the socket and reconnects with the same id. `test/bad-line.py` checks latency + dead line through `test/badline.js`. The server only forwards known types (whole object, so extra fields pass).
- Server → phone: `welcome{id,color,hue,max}`, `full`, `pong`, plus anything the display sends with a `to` field: `st` (state, only on change), `say{who:"verteller"|"lee",text}`, `hint{v}`, `end{color,pane,lines}`.
- Display → server: `fx{name,on}` (lamp/wind/bel) is forwarded (name + on only) to clients with role `fx`.
- `cal` starts the story the first time; later it only recalibrates. A phone that sends `o`/`p` but is unknown to the game (display reloaded) is auto-started.
- Tracker → server: `hello{role:"tracker"}`, `pos{id,x,z,src}` where `src` is `"camera"` or `"manual"`. Positions for unknown ids are dropped.
- YOLO tracker → server: also `people{list:[{tid,x,z,id|null}]}` (~10 Hz, everyone in view). The server drops entries with non-finite numbers, turns unknown phone ids into `null`, caps the list at 32 and forwards it to displays, which draw unlinked people as grey dots on the mini map.
- Server → display/tracker: `state`, `join`, `leave`. The display also receives the forwarded phone and `pos` messages.
- The phone keeps its id in localStorage, so it keeps the same colour after a reload.

## Tracking approach and decisions so far
- Bluetooth beacons were ruled out. Browsers can't scan for them (iOS has no Web Bluetooth) and the signal is too imprecise. UWB would need separate tags.
- The chosen approach is a camera behind and above the visitors that tracks each phone's glowing screen border, combined with the phone's gyroscope. The border has to face the camera, which is why the camera sits behind the visitors and not at the wall.
- Each phone gets a fixed bright hue (`HUES` in `server.js`). Blinking codes per phone are a possible next step if colours turn out not to be enough.
- Known limit of a single camera: the homography assumes every phone is at `ROOM.phoneHeight`. A phone held lower or higher shows up nearer to or further from the camera. Mounting the camera higher shrinks this error; fixing it properly needs depth (stereo or a depth camera).
- When a phone drops out of view, the display keeps using its last position (state `oud`). If a phone was never seen, the display uses `ROOM.defaultPos`.
- YOLO-Pose + ByteTrack is implemented in `tracker-yolo/` as the more robust alternative: people are tracked by body, the colour border only links phone ↔ person. Feet are on the floor, so the `phoneHeight` error doesn't apply there. Open risk: a dark room vs. pose detection (bodies need exposure, colour wants a dark image). An Orbbec Femto Bolt depth camera remains an option.
- Run only one tracker at a time (browser `/tracker` or `tracker-yolo`), otherwise both send `pos`.
- Phone UX: the middle of the screen is the candle flame (tap/hold zone), only the border is used for tracking.
- Browser gestures are suppressed on the phone page: `body.locked` (position fixed) while calibrating/playing, `touch-action:none` on the flame and pad, `manipulation` on html, `gesturestart`/multi-touch `touchmove`/`dblclick`/`contextmenu`/`selectstart` prevented, `touchstart`/`touchend` on the flame prevented. Safari ignores all that for double-tap zoom, so a document `touchend` within 400 ms of the previous one is prevented (taps on the flame still count: they use pointer events). Holding uses a set of fingers (pointer ids; touch ids as fallback without PointerEvent), so a second finger never ends a hold. Android goes fullscreen on start; in-app browsers (Google app, Instagram, …) get a hint to use Safari/Chrome. OS gestures (edge swipe, home bar) can't be blocked by a web page.

## Still to test for real
Colour detection with the projector on, the number of players before colours get confused (around 6), the gyroscope permission flow on iOS, drift over 2 minutes, latency over 4G, and battery drain. The README has the full Dutch test protocol.

## Working conventions
- Keep it dependency-light and buildless. The expo should run offline from a laptop (the QR code is generated server-side, with no CDN).
- Put shared maths in `lee-math.js` and cover it with `test/ray-test.js`.
- Run `npm test` after changes, and `npm run e2e` after changes to the pages or the game. For `tracker-yolo/`, also run `cd tracker-yolo && .venv/bin/pytest`. For UI changes, check the phone page at phone width (the e2e screenshots help).
- Story rules and texts live in `lee-game.js` (`CFG`, `ROOMS`, `TEXT`); cover new behaviour in `test/game-test.js`.
- The display keyboard shortcuts are listed in the README. Keep that list up to date.

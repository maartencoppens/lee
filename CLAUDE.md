# Lee techtest – context for Claude Code

## What this is
A playable prototype for an interactive installation at the expo marking Arteveldehogeschool leaving campus Leeuwstraat (Ghent). Visitors scan a QR code and their **own phone** becomes a candle. On a projection wall with five glass shards they play one storyline (±2 min, individually, in a shared room).

**Story v2 ("foute herinneringen", 6 Dec 2026; full text in the claude.ai project doc `verhaallijn-lee.md`).** Lee, the building, mixes up the times: her convent memories contain things from today's school. Rule: **what is cold, white, electric light in a memory doesn't belong there** (past = warm candlelight, present = electricity). The visitor holds their flame on the wrong thing (`h:1`, `CFG.fixS` = 2 s); Lee doubts (the shard flickers between `-fout` and correct), then chooses: the memory is correct again, a white spark flies toward the real object, and that **real object turns on in the room** (fx). Same single action in every room; the difference is in finding it.

| Room (story = wall order) | Wrong thing (`ROOMS.<room>.wrong`) | Fixed on the wall | Real object (`FX_OF`) |
|---|---|---|---|
| gang | fluorescent tube on the beams | wall candles burn | `tl` |
| toren | red electric school bell next to the bell | bell strikes once | `bel` (momentary) |
| slaapzaal | the bedside candle on the left is an LED candle (subtle) | a real flame | `wind` (real object still to be decided) |
| kapel | a modern spotlight under the beam casts a cold beam on the altar (subtle) | window, one pane in the visitor's colour (permanent) | `scherm` |
| poort | cold white light through the crack between the doors (subtle) → gate opens on a whole classroom of today (`ROOMS.poort.klas`) | convent courtyard | `lamp` |

Difficulty is progressive: gang and toren are big and obvious (teach the rule), the last three are small and subtle. `wrong.glow` (0..1) scales the extra cold glow and darkness hole the display adds. The subtle `-fout.jpg` files for slaapzaal, kapel and poort were made programmatically from the warm images (local recolour to cold light), so they align pixel-for-pixel.

**Climax ("kortsluiting")**, global `world.climax` with phases `vol` (everything of today on) → `overbelast` (all shards flicker, shake) → `zwart` (all fx off, display black, phones black with only a bigger candle) → `terug` (memories return in candlelight, correct but **not whole**) → end screen. Only one climax at a time; during `overbelast`/`zwart` other players are paused. Each finisher increments `world.restored` (persisted on the display, `lee-restored`), which reduces the dark "missing pieces" in the shards (`MISSING` in `display.html`, never below one per shard).

Moving too fast snuffs your candle (relight at the always-burning godslamp, a lit candle or another player's flame). Someone entering a just-fixed room makes it "forget" after `forgetOnEnterMs`, so everyone plays every room. Multiplayer: if someone else is still playing in a room when it is fixed, it only stays correct for `sharedFixMs` (2.5 s) so they see the wrong thing return; the same applies to every room still in use when someone's climax ends. Once the gate is open, everyone at the gate skips the badge step, and it stays open while someone is in the classroom step. During someone else's `overbelast`/`zwart` the other phones show Lee's overload line and a stuttering cold flame (no "wait" text), then black-out. Wall order left → right = story order (`WALL`): gang, toren, slaapzaal, kapel, **poort** (finale, slightly larger). There is no calibration cross any more: the QR code (bottom-left) is the reference point.

Using the visitor's own phone, with nothing to install, is a core requirement: the "wow, this works on my phone" moment is part of the point. So: **web app only, no native app, no props**.

Room art in `public/shards/` (864×1200 since 6 Dec, painterly AI base images, warm candlelight; the old set is in `public/shards/_oud-2026-12-06/`): `<room>.jpg` = correct (past) version; `<room>-fout.jpg` = the same image pixel-for-pixel with the present-day thing and its cold light (all five exist: gang tl and toren bell made by AI inpainting, slaapzaal/kapel/poort recoloured programmatically); `poort-open.jpg` = classroom behind the gate; `poort-toen.jpg` = convent courtyard behind the gate (aligned to `poort-open.jpg`, badge reader removed). The wall candles (gang) and altar candles (kapel) are painted lit, so the display draws no flames on them; the darkness only reveals them after the fix. `drawWrongPlaceholder()` is only a fallback when a `-fout.jpg` is missing. No longer used: `slaapzaal-open.jpg`, `poort-licht.jpg`, `shard1-3.jpg`. The pre-v2 version (diary, ghost nun, flame layers, web/rope/latch/shutters) is kept in `_backup-voor-foute-herinneringen-2026-12-06/`; the pre-story version in `_backup-voor-verhaal-2026-11-27/`.

## Startup and visitor view
- `Start Lee.command` → `start-lee.sh` (macOS): caffeinate, local server if `LEE_URL` is localhost, waits for `/health`, fx bridge, YOLO tracker with `--no-window`, Chrome `--kiosk --autoplay-policy=no-user-gesture-required` with its own profile (`~/.lee-chrome`). Settings in `start-lee.local` (gitignored); logs in `logs/`. Cmd+Q stops everything.
- Visitors never see debug UI: the display HUD/mini map are off unless `?debug` (or key D); runtime errors only appear on the wall in debug (always in the console); the phone's "Test & instellingen" panel is `hidden` unless `?debug`. While nobody plays (`world.resting`) the wall shows "Lee slaapt." (`drawSleeping`). `test/gestures.py` opens the phone with `?debug`.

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
| `public/lee-game.js` | **Game logic** (UMD, no drawing/network): `CFG` (all timings/distances, incl. `fixS`, `climaxMs`, `restoreFull`), `ROOMS` (positions in shard coords u/v, radius r in shard widths; `wrong` per room, `poort.klas`), `TEXT` (`lee`, `fixed`, `task`, `climax`, `end`), `FX_OF`, per-player progress (room, `fix`/`progress`, `poortOpen`, `pane`, `colored`), shared world (`rooms[room].fixedUntil/doubt`, candles, `fx` until-times, `climax`, `panes`, `restored`, resting), `snapshot`/`restore`. The display feeds it `{hit:{shard,u,v}, hold, speed, x, y}` per player per frame and forwards the events it returns (`phone`, `fx`, `sound`, `pane`, `fixed`, `poortOpen`, `climax`, `blackout`, `restored`, `memory`, `rest`). |
| `public/index.html` | Phone page: opening text, iOS permission, calibration ("aim at the cross"), quaternion maths from `deviceorientation`, One Euro filter, wake lock, touchpad fallback, debug panel, coloured tracking border (sensor + ray mode only). Play screen = canvas candle flame (cold glow from `hint`, trembles while holding, own colour after the chapel, `body.blackout` during the black-out); hold/tap anywhere on it (`h` flag in `o`/`p`), Lee's line, task, end screen, "Nog eens". |
| `public/display.html` | Projection: 5 shards (`SHARDS`), room art + `<room>-fout.jpg` crossfade or `drawWrongPlaceholder()`, cold glow/flicker of the wrong things (`drawWrong`, `tlFlicker`, holes in the darkness), the spark to the real object (`CFG.fxSide`, `drawSparks`), missing pieces (`MISSING`), climax rendering (shake, strobe, black, fade back), Web Audio sounds incl. the electric hum (no files), fx events, progress/panes/restored saved in localStorage, HUD, mini map, QR. Keys: 1–5 test fx, B test black-out. `window.LEE` exposes helpers for e2e tests. |
| `tools/fx-bridge.js` | fx client (role `fx`): maps `fx {name,on}` to an HTTP url per effect (`tools/fx-config.example.json`, e.g. Shelly plugs) or just logs. |
| `public/tracker.html` | Runs on a laptop with a webcam mounted **high behind the visitors**. Per hue it finds connected blobs (ignore zones, size cap, nearest-to-previous), maps the chosen blob to room coordinates with a 4–12 point calibration and sends One Euro-filtered positions. Also: averaged 1 s capture per point, leave-one-out error per point, suspect-point detection, camera exposure/white balance/focus lock. You can also drag players on a map to fake positions. |
| `tracker-yolo/` | Python alternative to `tracker.html` (Ultralytics YOLO-pose + ByteTrack, OpenCV preview). Position = feet point (ankles 15/16, else bbox bottom) through a floor homography (`calib.json`). Calibration needs nothing on the floor: key S / `--auto-calib` (used by `start-lee.sh`) asks the display (`{t:"calib"}` via the server) to show four ArUco markers (DICT_4X4_50, ids 0–3, `drawCalib` in `display.html`), the display reports their normalized corners (`calibmarks`), the tracker detects them, maps them to wall metres with the projection size in `room.json` (`wall*`, mirrored in `lee-math.js` ROOM), solves the camera pose (`solvePnP`, `calibrate_from_wall` in `linking.py`), and derives the floor homography. Focal length: `--cam-height` or `--fov`, otherwise estimated from the wall perspective. Fallbacks: K = click the four projection corners; C = the old 4 floor marks. Phones are linked to track ids via hue blobs near wrists (9/10), sticky with switch-after-N-frames, auto-link 1 phone ↔ 1 person, grace + inheritance on track loss. All testable logic lives in `linking.py` (numpy only, `pytest` in `tests/`). Venv in `tracker-yolo/.venv`. |
| `public/lee-math.js` | Shared UMD module (browser + Node): `ROOM` config (incl. `floorMarks`, mirrored in `tracker-yolo/room.json`), `anglesTo`, `calibrate`, `rayHit`, `edgeCorrect`, `homography`, `homographyLS`, `applyH`, `undistort`, `fitCalibration`, `imageToRoom`, `findBlobs`, `pickBlob`, `oneEuro`, `hsv`, `hueDist`. |

## Guidance through the story (no instruction UI)
- Only Lee speaks. The phone shows Lee's doubt for the current step (`TEXT.lee`, sent as `st.diary`, shown in `#diary` labelled "Lee"); reactions after a fix come as `say` (`TEXT.fixed`). The literal instruction (`TEXT.task`, `st.task`) only appears at help level 3 (and for relight).
- `lee-game.js` sends `hint{v, hold}` = how close the flame is to the wrong thing (0..1, `hintRange`). Phone: cold glow inside the flame + Android buzz; display: the electric hum (`updateHum`) gets louder.
- `stepHelp()`: on every new step (`phaseOf(p)`: `fout`, at the gate `badge`/`klas`) it emits `memory{level:0}`; without progress it escalates at `CFG.helpMs` (`helpGangMs` in the gang): levels 1–2 make the wrong thing flicker and hum harder (`glowUntil`/`helpLevel` in `display.html`), level 3 adds the literal task on the phone.

## How aiming works
Two modes, chosen on the phone with the "Straal met positie" setting:

1. **Old x/y mode:** the phone turns yaw/pitch into x/y in the range −1..1 and sends `{t:"p", x, y}`. It breaks when the visitor walks sideways after calibrating. The touchpad fallback always uses this mode.
2. **Ray mode (default):** the phone sends filtered angles `{t:"o", yaw, pitch}`. Yaw is relative to the phone's own calibration and pitch is relative to the horizon. The display combines these with the visitor's room position (from the tracker) and intersects the ray with the wall.
   - World coordinates, in metres: `x` runs along the wall (right is +), `y` is up and `z` points into the room. The wall is at `z = 0`.
   - Calibration (no aiming step): when the visitor taps "Steek een kaars aan" they face the wall where they just scanned the QR code, which sits bottom-left of the projection (under the gang). `autoCalibrate()` on the phone takes that yaw as "the QR code" (if the phone is held flat, |pitch| > 55°, it uses the top edge's yaw instead) and sends `{t:"cal", yaw:0, pitch, auto:1}`. The display (`calOffset`) computes `yawOff` toward `qrPoint()` (the QR element's position mapped to wall metres) from where the visitor stands, and sets `pitchOff = 0` (pitch is absolute w.r.t. the horizon). "Opnieuw richten" shows the calibrate screen ("aim at the QR code and tap"), which calibrates yaw and pitch on the QR. `lee-math.calibrate(pos, yaw, pitch, room, target)` takes an optional target point. If the tracker hadn't seen the phone yet, the offset is recomputed from the first position that arrives within 2 s.
   - Edge correction (key `E`): when the visitor aims past the edge, the offset shifts along with them. This absorbs gyroscope yaw drift.
   - The room's measurements live at the top of `public/lee-math.js` (`ROOM`). Change them there only.

## Message protocol (JSON over one WebSocket)
- Phone → server: `hello{role:"phone", id?}`, `p{x,y,h}`, `o{yaw,pitch,h}`, `cal`, `tap`, `again`, `idle`, `ping`. `h:1` = finger on the screen (hold), `s` = sequence number: the server answers `k{s}` and the phone skips positions while the oldest unacknowledged one has been in flight longer than `MAX_AGE` (500 ms, or the base ping + 150 ms if that is higher; always at least 4, at most 30 in flight), so slow links never build a queue (= growing lag) but plain latency does not throttle. The server also drops positions for a display whose send buffer is over 16 kB. `test/slow-line.py` checks this through a throttling proxy (`test/slowproxy.js`). Watchdog: the phone pings every second; if nothing arrives from the server for 3.5 s (half-open connection after a wifi ↔ 4G switch or iOS screen lock) it drops the socket and reconnects with the same id. `test/bad-line.py` checks latency + dead line through `test/badline.js`. The server only forwards known types (whole object, so extra fields pass).
- Server → phone: `welcome{id,color,hue,max}`, `full`, `pong`, plus anything the display sends with a `to` field: `st` (state, only on change; includes `phase`, `colored`, `climax`), `say{who:"lee",text}`, `hint{v,hold}`, `climax{phase,mine}`, `end{color,pane,restored,lines}`.
- Display → server: `fx{name,on}` (`tl`/`bel`/`wind`/`scherm`/`lamp`; black-out = all `on:false`) is forwarded (name + on only) to clients with role `fx`.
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

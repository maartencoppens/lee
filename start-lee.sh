#!/bin/bash
# Start Lee met één handeling (macOS): dubbelklik op "Start Lee.command", of ./start-lee.sh in de terminal.
#   1. houdt de laptop wakker zolang Lee draait (caffeinate)
#   2. start de server lokaal, als LEE_URL naar deze laptop wijst (bij Render draait die al online)
#   3. wacht tot de server antwoordt (Render kan na een pauze even nodig hebben)
#   4. start de fx-brug (echte voorwerpen) en de camera-tracker met cameravenster; die kalibreert zichzelf
#      op de projectie (die toont daarvoor even vier markers)
#   5. opent de projectie in Chrome in kiosk-modus: volledig scherm, geen balken, geluid meteen aan
# Chrome sluiten (Cmd+Q) stopt alles. Logs staan in logs/.
# Instellingen: pas ze niet hier aan, maar in start-lee.local (staat niet in git), bv.:
#   LEE_URL=https://lee.jouwdomein.be
#   CAMERA=1
cd "$(dirname "$0")"

LEE_URL="${LEE_URL:-http://localhost:3000}"  # waar de server draait (lokaal of bv. https://lee.jouwdomein.be op Render)
LOCAL_SERVER="${LOCAL_SERVER:-auto}"         # auto = enkel als LEE_URL localhost is; 1 = altijd; 0 = nooit
TRACKER="${TRACKER:-1}"                       # 0 = zonder camera-tracker (de projectie gebruikt dan ROOM.defaultPos)
TRACKER_WINDOW="${TRACKER_WINDOW:-1}"         # 1 = met cameravenster (zien wat de camera ziet; toetsen S/K/C werken); 0 = zonder
CAMERA="${CAMERA:-0}"                         # camera-index voor de tracker
AUTO_CALIB="${AUTO_CALIB:-1}"                 # 1 = bij elke start kalibreren op het scherm (markers op de projectie)
CAM_HEIGHT="${CAM_HEIGHT:-}"                  # hoogte van de camera in meter (optioneel, maakt het nauwkeuriger)
FOV="${FOV:-}"                                # diagonale kijkhoek van de webcam in graden (optioneel)
FX="${FX:-1}"                                 # 0 = zonder fx-brug
JOIN_URL="${JOIN_URL:-}"                      # url in de QR-code (leeg = de url van de projectie zelf)
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[ -f start-lee.local ] && source ./start-lee.local

LOGS=logs; mkdir -p "$LOGS"
WS_URL="${LEE_URL/https:/wss:}"; WS_URL="${WS_URL/http:/ws:}"
pids=()
cleanup(){ echo "Lee stopt…"; for p in "${pids[@]}"; do kill "$p" 2>/dev/null; done; }
trap cleanup EXIT INT TERM

caffeinate -dimsu & pids+=($!)

if [ "$LOCAL_SERVER" = 1 ] || { [ "$LOCAL_SERVER" = auto ] && [[ "$LEE_URL" == *localhost* || "$LEE_URL" == *127.0.0.1* ]]; }; then
  PORT="${LEE_URL##*:}"; PORT="${PORT%%/*}"
  echo "Server starten op poort $PORT…"
  PORT="$PORT" node server.js > "$LOGS/server.log" 2>&1 & pids+=($!)
fi

echo "Wachten op $LEE_URL…"
for i in $(seq 1 90); do curl -fs "$LEE_URL/health" > /dev/null && break; sleep 1; done
if curl -fs "$LEE_URL/health" > /dev/null; then echo "Server antwoordt."
else echo "LET OP: $LEE_URL antwoordt niet (zie $LOGS/server.log). De projectie probeert zelf opnieuw te verbinden."; fi

if [ "$FX" = 1 ]; then
  FXCFG=""; [ -f tools/fx-config.json ] && FXCFG="tools/fx-config.json"
  echo "fx-brug starten ${FXCFG:-(enkel loggen, geen tools/fx-config.json)}…"
  LEE_SERVER="$WS_URL" node tools/fx-bridge.js $FXCFG > "$LOGS/fx.log" 2>&1 & pids+=($!)
fi

if [ "$TRACKER" = 1 ]; then
  if [ -x tracker-yolo/.venv/bin/python ]; then
    TARGS=(--camera "$CAMERA" --server "$WS_URL")
    if [ "$TRACKER_WINDOW" = 1 ]; then echo "Camera-tracker starten (camera $CAMERA, met venster)…"
    else echo "Camera-tracker starten (camera $CAMERA, zonder venster)…"; TARGS+=(--no-window); fi
    [ "$AUTO_CALIB" = 1 ] && TARGS+=(--auto-calib)
    [ -n "$CAM_HEIGHT" ] && TARGS+=(--cam-height "$CAM_HEIGHT")
    [ -n "$FOV" ] && TARGS+=(--fov "$FOV")
    (cd tracker-yolo && exec .venv/bin/python tracker.py "${TARGS[@]}") > "$LOGS/tracker.log" 2>&1 & pids+=($!)
  else
    echo "LET OP: tracker-yolo/.venv ontbreekt: zonder camera (zie README, YOLO-tracker installeren)."
  fi
fi

DISPLAY_URL="$LEE_URL/display"; [ -n "$JOIN_URL" ] && DISPLAY_URL="$DISPLAY_URL?join=$JOIN_URL"
echo "Projectie openen: $DISPLAY_URL  (Cmd+Q om alles te stoppen)"
"$CHROME" --kiosk --autoplay-policy=no-user-gesture-required --noerrdialogs --disable-session-crashed-bubble \
  --disable-infobars --no-first-run --no-default-browser-check --user-data-dir="$HOME/.lee-chrome" \
  "$DISPLAY_URL" > "$LOGS/chrome.log" 2>&1

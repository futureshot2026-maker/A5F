#!/usr/bin/env bash
# Runs the REAL stack on your computer: seeded API server + Expo dev server.
# Phone and computer must be on the same Wi-Fi. Needs Node 22+.
# Usage: ./run-local.sh          (real server + app)
#        ./run-local.sh demo     (app only, fake in-app data, no server)
set -euo pipefail
cd "$(dirname "$0")"
MODE="${1:-real}"
if [ "$MODE" = "demo" ]; then
  cd mobile && npm install --legacy-peer-deps && EXPO_PUBLIC_DEMO=1 npx expo start
  exit 0
fi
LAN_IP="$( (hostname -I 2>/dev/null | awk '{print $1}') || true )"
[ -z "$LAN_IP" ] && LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
[ -z "$LAN_IP" ] && { echo "Could not detect your LAN IP; set LAN_IP=... and re-run"; exit 1; }
echo "Using API at http://$LAN_IP:3000"
( cd server && npm install && DB_PATH=./local.sqlite node --disable-warning=ExperimentalWarning src/seed.js && DB_PATH=./local.sqlite PORT=3000 node --disable-warning=ExperimentalWarning src/index.js ) &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT
sleep 3
cd mobile && npm install --legacy-peer-deps
EXPO_PUBLIC_API_URL="http://$LAN_IP:3000" npx expo start

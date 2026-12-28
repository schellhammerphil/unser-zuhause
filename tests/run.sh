#!/bin/bash
set -eu
npm test
npm run build
t=$(mktemp -d)
trap 'kill ${pid:-} 2>/dev/null || true; rm -rf "$t"' EXIT
python3 -m http.server 4182 --bind 127.0.0.1 -d dist >"$t/ui.log" 2>&1 &
pid=$!
sleep 1
URL=http://127.0.0.1:4182 python3 tests/test_ui.py
kill "$pid"
VITE_SUPABASE_URL=https://isolated.supabase.co VITE_SUPABASE_ANON_KEY=localtest npx vite build --outDir "$t/dist"
python3 -m http.server 4184 --bind 127.0.0.1 -d "$t/dist" >"$t/sync.log" 2>&1 &
pid=$!
sleep 1
python3 tests/sync.py

python3 tests/test_recipe_photo.py

python3 tests/test_week_plan.py

python3 tests/test_household_1_3.py

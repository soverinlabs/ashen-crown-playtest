# Aulon and South Docks lighting

Rebuild all three maps after moving buildings, piers or market stalls. Keep the checked-in maps in place while collecting geometry. Start Vite from the repository root with `node_modules/.bin/vite --host 127.0.0.1 --port 5960 --strictPort`. In a second terminal, use Chrome, Playwright, a C++17 compiler and Python with Pillow.

```sh
set -e
tmp=$(mktemp -d)
clang++ -O3 -std=c++17 scripts/graphics/sky.cpp -o "$tmp/bake"
node scripts/graphics/survey.cjs "$tmp/site"
test -s "$tmp/site.bin"
"$tmp/bake" < "$tmp/site.bin" > "$tmp/rays"
python3 scripts/graphics/pack.py "$tmp/rays"
clang++ -O3 -std=c++17 scripts/graphics/camera.cpp -o "$tmp/camera"
"$tmp/camera" < "$tmp/site.bin" | python3 -c 'import sys;from PIL import Image;Image.frombytes("RGB",(2048,2048),sys.stdin.buffer.read()).save("public/graphics-art/maps/district-camera.png")'
rm "$tmp/camera" "$tmp/bake" "$tmp/site.bin" "$tmp/rays"
rmdir "$tmp"
```

The survey collects opaque static geometry. The bake samples 80 sky directions across a 256 m square. The ground uses a 4096 × 4096 map. Buildings sample a packed 512 × 32 × 512 volume. Check the light under overhangs and beside the piers in sun and rain before committing all three PNGs.

Regenerate the five leads’ sprint with `node scripts/graphics/run.mjs > graphics/motion/veyra.json` after changing Veyra’s run clip. Verify each lead from the side at full speed and on release.

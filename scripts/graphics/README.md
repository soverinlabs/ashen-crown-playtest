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

### Street and port regression checks

Use the same camera, weather, clock and seed for each before/after pair. Inspect a full view per road and 2× crops of hands, hems, stock, shoreline and foot contact. Sweep the camera beside walls. Follow a loaded worker through a turn. Walk both gangways in both directions, deliver a fisher's order, buy the sail and check the ship and balance. Measure frame times separately from recording, including a crowded inland view and an open pier.

The district adapts [Babylon's nonblocking GPU query](https://github.com/BabylonJS/Babylon.js/blob/1e37000057650a5ca3b9b58a2f5a0849c947e848/packages/dev/core/src/Engines/Extensions/engine.query.pure.ts#L34-L51) to skip redundant reflection renders. Turn quickly from an enclosed street toward open water to check refresh. [Takram's shadow stabilization](https://github.com/takram-design-engineering/three-geospatial/blob/b012ad06d858fc035d88aacfd73f092f93c994e4/packages/clouds/src/CascadedShadowMaps.ts#L240-L244) informs the per-cascade texel alignment. Check roof and stall shadows during slow lateral movement.

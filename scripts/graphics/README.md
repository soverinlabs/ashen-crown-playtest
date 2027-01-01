# No-Guesswork Framework

The release entry is `index.html`. Both `/graphics` and `/trial` resolve to that entry. Start on foot at South Docks. Keep the live map for exploration. The retired evacuation has no runtime or URL switch. Use `?view=map` for camera tests only.

## What to reuse

1. Follow `graphics/quay.js` from region creation through traveller, camera, lighting, crowd and render. Keep one world position per person. A survey flight in `survey.js` only moves the camera. Verify route and rider state after returning.
2. Place freight in `dockLife.js` relative to the same pier coordinates as `port.js`. Check ropes, cargo, rain and wake against the actual hull from eye level and overhead. Retain the contact mask in `tide.js`. Keep the sound local and unlock audio on player input.
3. Keep the five rigs in `leads.js`, their fitted clothing, action poses and riding constraints. Verify hands, reins, elbows, boots and hems through a complete movement cycle. Inspect crowd pass-by and landing on uneven roads.
4. Bind offers through `visits.js` to the traveller’s `workFor` session in `districtWork.js`. Use the same goods for the counter, physical exchange and satchel. Confirm payment once on handoff. A character change starts a new walk. Leave campaign storage untouched.
5. Use `field.css` for menu finishes and `src/frontier/flow/counter.ts` for item symbols. Preserve names, keyboard access, disabled states and legibility over bright water.

## Release check

Run `npm test -- --testTimeout 90000 --maxWorkers 4` and `npm run build`. Stop competing captures before timing. Run the following on the preview and again on the public root with fresh output directories.

```sh
node scripts/graphics/world.cjs "$URL" "$OUT/world"
node scripts/graphics/ride.cjs "$URL" "$OUT/ride" Elena Darian Cassian Mara Iria
```

Reject any evacuation prompt, failed asset, browser error, frozen step, or movement below 0.5 m across 61 rendered samples. Require walking p95 at most 34 ms and worst gap at most 50 ms. The short sample covers the pier only. Record long routes separately. Inspect at least 15 paired views, including each lead, actions, map, water, mount, gallop, dismount and return. Keep screenshots separate from frame measurements. Verify the public HTML and hashed assets against the candidate. Check both aliases and retain a rollback deployment.

## Aulon and South Docks lighting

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

### Extending the walk

Use metres for the playable district. In `graphics/corridor.js`, `move` translates the original port as one piece. Apply it once to old local coordinates, including props, work stops and gangways. New country plots already use world coordinates. Keep Aulon at (42, −44) and South Docks at (−78 + dx, 84 + dz). The centres are 700 m apart in a straight line. Walking distances vary. The atlas projects them onto the original island at (602, 434) and (544, 496). Other island labels give context only.

1. Lay out roads, shore and rotated plots in `region.js` and `corridor.js`. Leave room for a player beside a worker. Check each rotated corner against land. Sample lane centres every 25 cm after reserving work sites. Keep cross streets clear of building corners.
2. Give each place a local product, destination and task. Put work stops and daily routes in `rounds.js`. Use `districtWork.js` for the sender, cargo, recipient and payment. Check the same trade away from its workplace and a delivery to the wrong person. Keep dialogue tied to the actual job.
3. Use the road and yard clearances in `countryside.js` before scattering vegetation. Match player height, contact shadows and camera clearance to the same terrain function. Inspect both banks from low angles, especially the transition to stone. Move through the scene to catch pop-in.
4. Run `python3 scripts/graphics/atlas.py` after shoreline changes. This needs NumPy and SciPy alongside Pillow. It shades the island elevation samples and projects the current coast, rotated roofs, piers and roads into the same image. Test Tab, Streets, both city buttons, Find me and a Customs route. Check the marker after walking across a boundary.
5. The lighting survey folds the two urban sections back into the original bake and excludes the open valley. Keep their samples disjoint. Outside these sections, use live shadows and terrain contact. Rebuild urban lighting with the commands above whenever solid geometry changes.
6. Run `node_modules/.bin/vitest run tests/graphics*.test.ts`, `npm run build` and `node_modules/.bin/playwright test tests/browser/graphics.spec.ts`. Walk the entire route without a reload. Repeat the street and port checks on the published build. Compare matching camera positions against the local build and original waterfront references. Sample real frame times separately from any fixed-step recording.

## Live zoom checks

Use V or scroll beyond the follow camera. The resident routes and building transforms must stay in the same world. Batch distant roofs and pedestrians from those transforms. Keep the survey camera separate from the traveller and suppress interactions until the camera returns.

Check Region, all three hamlets, both ports and Island. Descend over a roof, pan through the quays and return with Escape. Check that cargo, directions and the traveller stayed put. Compare before and after shots for missing windows or laundry. Inspect both harbours for duplicate shorelines. Check the atlas crop in portrait for stripes from transparent pixels. Regenerate both Tab images with atlas.py if the shore moves. Check cold and repeat flights from Aulon to Island and back to Region. Watch individual frame times during the flight.


### Small settlements

Start with the local trade. Orchard Lane pairs fruit sheds with ventilated lofts. Sawyers’ Green needs space to stack timber around the warehouse. Vineyard Rise pairs low cellars with taller press houses. Each group uses the same building renderer as the towns.

Set the footprint, roof rise, ridge direction and colours once in `cottages` in `graphics/corridor.js`. Use `plot` for a yard or `front` for a bend in the road. Keep the same plot for collision, camera clearance and live zoom. Pick a frontage per household. A garden needs clear space under the window for a barrel. A shade needs room below the eaves or gallery.

Build small details in local coordinates in `graphics/blocks.js`. Anchor objects to their support. For example, pass the glaze to `barrel` so the jug follows the lid when the barrel changes height. Keep ground props inside the wall clearance and off the door side. Reuse the shared materials and geometry batches.

Inspect every frontage at walking height, then compare the rooflines from each Region pin. Check the ground under each corner, the space between props and windows, and the clearance for workers carrying goods. Repeat on the published build and measure zoom frame times with recording off.

## Western survey

Run `python3 scripts/graphics/west.py`, then `python3 scripts/graphics/islandGround.py` before `python3 scripts/graphics/atlas.py` from the project root with Pillow, NumPy and SciPy installed. Only west.py samples the older island art for shore distance and canopy cover. The atlas samples the live island and western height fields, tree cover, route survey and layout. Use the submerged terrain beyond the apron edge. The walkable apron height would fill the strait. Check the coastline against the original after changing the artwork. Blue rooftops can be mistaken for ponds.

Use `surveyPoint` in `graphics/westGeo.js` for map coordinates. 700 metres separate Aulon and South Docks. The survey fixes the coast, woodland distribution and roads. Heights between sites, individual trees, buildings and work routes are reconstructions. The western port approach meets the existing South Docks street grid. Keep real foundations level, reject blocked entrances and reserve space for workers before placing plants.

Run the graphics Vitest suite and the Chrome graphics spec. Compare each market at walking height and from V, West. Return with Escape and check the traveller, route and camera. Sample all eight through roads, check the inlet for water through floors, watch arriving workers and measure moving frames separately from recording. Use `?place=olive`, `grain`, `potters`, `tarentum`, `crossing` or `inlet` on the graphics URL for direct starts.

### Market variety and clearance

Start with what arrives, what gets measured or made and what leaves. Read the local notice, jobs and stock in `graphics/westLife.js`. Give the two sellers a reason to occupy their particular sites. A drying rack needs light. A grain balance and sacks need cover. Keep the local equipment separate from the goods a player can buy.

1. Set each `court` row in metres from the survey pin as [counter X, counter Z, worker X, worker Z]. The west seller faces east. Keep seller order stable to retain identities. Check the full footprint against foundations, paths and road edges. Walk from the pin to both traders and workers.
2. Choose a pair in `graphics/marketRoofs.js` by trade. Vary the skyline and the space between counters. A dye change alone fails review. Use the shared timber and cloth batches for shelters so distant rooflines survive the detail cutoff. Keep the camera clearance in `rounds.js` above the highest roof.
3. Build equipment in `graphics/tradeProps.js` using the existing material batches. The display strip runs along local Z = half counter width + 0.26 m. Keep solid props within 0.26 m of that line. Leave the middle of the bench free for the animated handoff. Check each prop from the side where its support meets the ground.
4. Run the graphics tests. The market test samples real mesh heights across each counter and compares layout and roof pairs without colour. It cannot judge whether two places feel alike. Compare all courts together at street height, both counter fronts at an angle, then the live pins from above. Reject similar silhouettes, blocked traders, floating equipment, roof clipping or lost details on descent. Repeat on the public URL and sample frame pacing without capture.

### Extending a landscape

Start with the surveyed shore, terrain, route junctions and settlement centres. The compressed survey changes distances between places. Keep local metres for actors, doors, trees, waves and camera clearance. Preserve the shape of open water. Check the four corners of every new foundation and keep the turn into each work yard clear.

Use the site's trade to choose its street pattern, yards, crop rows, shelters and work routes. At the outskirts, mix workshops, irregular gardens, individual trees and open meadow before continuous woodland. The open side of each yard should face its access road. Vary the edges of plantations and leave tracks between blocks. Preserve open pasture where the survey shows it.

Keep the market keys in westGeo.js aligned with the sites. Register each key in westLife.js and localStyle.js. Use the latter to choose an existing crown mesh and a local cloth dye. Western trees combine this preference with the canopy field and seeded stands. Coastal plantings follow their own terrain rules. A resident takes the dye when first dressed. Their fitted layers, occupation, face, motion and skin stay intact when the camera moves. Reuse the dressed model for lower detail. Inspect close clothing, moving hems and shadow contact before adding a new cut.

Run the ground and camera bakes after changing buildings. Regenerate the atlas after moving plots, routes or banks. At island scale, draw the overview from the same plots and routes used on the ground. Keep the live scene visible during zoom transitions. Keep ferry legs out of the road texture.

### Repeatable visual checks

Run the following from the repository root with Chrome installed. Supply a fresh output folder outside the repository. Repeat on the deployed URL.

```sh
node_modules/.bin/vitest run tests/graphics*.test.ts
node_modules/.bin/playwright test tests/browser/graphics.spec.ts
node scripts/graphics/views.cjs http://127.0.0.1:5180/graphics/ ../district-review
```

Start the local server separately for the last command. The capture script moves the inspection camera and traveller directly. The browser tests exercise player controls and check that survey travel leaves the traveller in place.

Compare the captures at native resolution. Check the three successive heights over Aulon for collapsing crowns, abrupt forest walls, a second coastline or paint across water. Compare Region and West with Island at the same landmarks. Inspect all four image edges for rectangular cuts. Check that tree shadows and roof ridges agree on sun direction. At the quay, compare dry and wet stone, hull reflections, the sheltered waterline and breaking crests offshore. Reject water through decks or repetitive motion across deep water and the sheltered berth. Keep a separate timing run without screenshots. Report moving and settled frames separately, including the longest stall. Save the first failing frame, fix the source and rerun the affected view.


### From island view to a street

Place a market once in `graphics/islandSites.js`. Use the survey coordinates for roads, labels and the landing point. Define the street pattern and frontage in `islandTowns.js`. Leave the court and delivery approaches clear. Match local work and props in `islandLife.js`. Workers use a nearby pool, so test them while the traveller is in another town.

Bake terrain before baking the atlas. Use the same triangle heights for the camera, walking and tree placement. Keep tree seeds tied to world tiles. Exclude island plots from the original district contact sheet. Rasterize the separate island road mask on the CPU to avoid queuing thousands of blurred shadows on the GPU at startup.

Run `node_modules/.bin/vitest run tests/graphics*.test.ts` and `node_modules/.bin/playwright test tests/browser/graphics.spec.ts`. Run `node scripts/graphics/flight.cjs http://localhost:5180/graphics/ /tmp/ardea-flight` with the correct server port and a fresh output directory. Repeat against production after publishing. Inspect the island, each market and both descents. Compare road bends and roofs across zoom levels. Check moving workers, feet, water and shadows at street height. Reject missing terrain, context loss or a camera flight that moves the traveller before Walk here.

### Closest survey view

Use a single zoom floor for the wheel, pinch, keyboard, buttons and panning during a flight. At the limit the camera sits 19.25 metres above flat terrain, looking about 60 degrees down. Keep streets and moving people readable together. On the default /graphics route, closer zoom over the traveller enters third person. Remote scouting stops at tactical height. Use Return to traveller or Escape to return. Only the legacy ?view=walk test route uses Return, Escape and Walk here to exit the survey or move the traveller.

Survey mode keeps the ground textures, tree crowns, work equipment and animated residents. Hide the town and rural grass groups and skip western and island meadow patch generation. Restore those layers in walking mode. Keep the roof check on transitions below the survey floor.

Verify the limit at South Docks and both ends of the island flight test. Repeat zoom input at the cap. Check a worker crossing a street, the shadow under the worker, the surrounding buildings and the return to third person. Measure frame times separately from screenshot capture. Do not infer an FPS gain from fewer grass instances.

### Ground and cloth in motion

For every new district, trace the spawn street and each shoreline against the indexed island grid. Keep the island surface at least 10 cm below flat paving wherever both render. Aulon uses 12 cm. Apply this to mesh vertices in `islandGround.js` and retain the original walking heights on adjacent roads. Check the full hull footprint against the latest terrain after road grading. The Aulon flight check samples all four corners under the first walking segment and 24 vertices around the anchorage. Extend these checks with each new site.

Build sails with `clothPanel` in `port.js`. Match normals across dye boundaries and keep hard edges on fittings. Sample the shortest fold at least five times per cycle. Keep stitching in the cloth colour when a rope would run through the surface. Filter thin painted edges by pixel width. Fade market wind over 38–55 m and stop writing static vertex buffers beyond that range.

Run `node_modules/.bin/vitest run tests/graphics*.test.ts` and the Chrome walk tests. Record the first walk from a fresh load, including the strip from (42, −37) to (42, −43). Pan across both sail types with the sky centred on the lens. Compare successive frames for alternating materials, flashes, cloth seams and the waterline. Check the unmodified public walk after deployment. Record camera motion separately from frame timing.

### Eastern road and repeatable visual checks

Trace the source roads in `docs/island-routes.json` before laying out a new district. The eastern route follows roads 7–9 and connects to the branches at 49 and 50. Keep the common endpoint of 7 and 8 in `islandSites.js`. Use `surveyPoint` for all towns. Check both directions with real movement obstacles in place. Keep the market entrances clear and put drying lines above 2.35 metres. Regenerate both Tab map images with `scripts/graphics/atlas.py` after changing streets or plots.

Give each settlement its own street plan and frontage in `islandTowns.js`. Reserve equipment space before generating customer paths. Check a restocking trip, two adjacent workers, a delivery and a purchase. Match their occupations and goods to the surrounding land. Use the same field boundaries for terrain tint and nearby planting. Keep the terrain tint visible beyond the grass fade. Test grass and clothing in motion before accepting a still.

Use `node scripts/graphics/flight.cjs <graphics-url> <new-directory>` in Chrome on both the production build and the live domain. Check the East overview, each town pin, the closest overhead view and Walk here. Capture three street angles per town and six approaches at the crossing, church road, hill, farm, dye yards and orchard. Keep the camera height, direction and viewport fixed across comparisons. Inspect the full set and three seeded crops at twice their native size. Compare silhouettes, sun direction, contact shadows and material response with the source renders. Compare pixels at matching coordinates only for equivalent views. Account for moving workers and weather.

Record walks separately from timing. Review consecutive frames for ground swaps, flashing seams, jumps in scale or frozen walkers. Record the slowest frame and 95th percentile alongside average FPS. Repeat the affected views after a fix. Check the campaign root and the standalone graphics assets against the staged package before signing off.

Use the 50 m centre and 80 m outer ring in `graphics-east-towns.test.ts` to watch for thinning streets or sprawl. The two small stops fit inside the outer ring. Epidaurus continues beyond it into the orchard and loading streets. Use the local plan to choose the distances for other regions. Check moving people and goods against the local work at street height.

For the 1280 × 800 Chrome walk, count distinct scene render timestamps. Several passes can draw the same frame. Hold forward on the clear approach and verify movement at every render. The test fails on a missed render, frozen step, 95th percentile over 34 ms or any interval over 50 ms. Run without other GPU tests. For visual review use `canvas.captureStream()` at native cadence and preserve variable frame timestamps. Compare the decoded frame count with scene timestamps before attributing duplicates to the game.

Keep third-person grass at full height through 34 m. Fade it to zero at the shared 48 m cutoff. Extending past 48 m would expose unplanted cells in the current five-by-five tile pool. Check the farm at (892, −544) facing west. Sprint through camera x = 888 and check both sides of the lane for sudden changes. Keep individual tufts hidden in the overhead survey.

## Extending a region from the Sabratha example

Start from the island's existing coast, height, roads and market coordinates in
`islandGround.js` and `islandSites.js`. Capture the old build from fixed camera positions before moving anything.
Trace one local industry from source to buyer. In Sabratha that means the gardens, exchange,
weighing table, freight lane and ship. Walk the whole route in both directions.

Use the same ground masks for vegetation and surface cover. Check the boundary on foot and
from overhead for isolated patches of leaf litter, changes in tree scale and abrupt colour changes.
Use the building ticket in `islandTowns.js` for both the street mesh and the distant silhouette.
Keep roof height and signs consistent when switching distance. Check both sides of hanging fabric.
Test swept routes for carts and people against every new object, including temporary stock.
Use one deck height for collision, cargo, people and planks. Rebuild both Tab map images
with `python3 scripts/graphics/atlas.py` after changing the layout.

### Keeping a place recognizable at every distance

Use the street model as the source of dimensions and colour. In Sabratha, `sabrathaStyle`,
`sabrathaWall` and `terraceStone` supply the flat roofs and parapets for both buildings
and the atlas. Draw warehouse vaults along the plot's own axis. Sample `aridity` and
`irrigated` from `desert.js` in island coordinates. Compare the gardens, pier and city
boundary in the Tab map and the live V survey. Fade fine sand ripples before they form
repeating stripes overhead. Check the same boundary on the return flight.

Fit headwear to the rig before creating its compact mesh. Pass the measured crown
and colour to `aerialCrowd`. A distant carrier has room for eight parts including the load.
Keep a single instanced draw. When a shared visitor changes towns, restore the original
material and compact vertex colours before using another region's dyes. Verify a round
trip with the same rig. Keep staff identity and clothing stable during a change of shift.

In `flight.cjs`, compare Aulon and Sabratha at market, rooftop and district heights.
Check both directions of the transition to the 19.25 metre tactical view. Inspect workers
in motion, terrace edges, canopy supports and ground patterns at native resolution.
A moving bone count alone cannot establish that clothes fit or roofs stay in place.

### Checking the local economy

Open `/graphics?place=sabratha&as=Darian`. Under Harbour accounts pay the guards,
accept Elena’s offer, then settle wages. Also test accepting her offer directly.
Each choice reloads the preview and resets the bag. An active delivery blocks the change.
Compare the same view at each stage. Check shops, warehouse seals, goods, freight shifts,
ship traffic and dialogue. Expect two porters, a lone watch, then one porter and the watch.
Keep the same faces and walking speeds as shifts change. Confirm both market and pier spawns.
In the square, verify that people wait near the pay desk during the strike and shift toward
grain on reopening. Follow the water jug to the stable, the bread to the collector during
the strike and the oats to the stable after reopening. Check refusal at the wrong recipient,
one payment for each completed job and the sender's response when you return.
For a street pickup, measure the player approach relative to the sender in `exchange.js`.
Only fixed counters use a counter offset. Test both pickup and delivery far from the world origin.
Check the actual handoff in Chrome since a mocked transfer skips the approach and arm motion.

Run `npm run build`, `node_modules/.bin/vitest run tests/graphics*.test.ts`,
the Chrome suite in `tests/browser/graphics.spec.ts` and the flight check below.
Use a single active browser for timing.

```sh
node scripts/graphics/flight.cjs http://127.0.0.1:5972/graphics/ /tmp/graphics-flight
node scripts/graphics/harbour.cjs http://127.0.0.1:5972/graphics/ /tmp/graphics-harbour
node scripts/graphics/handoff.cjs http://127.0.0.1:5972/graphics/ /tmp/graphics-handoff
```

Reject frozen steps, 95th percentile frame times above 34 ms or any step above 50 ms.
Capture at least 15 matching views locally and on production, including street corners,
the transition out of town, the shore, the deck and long sightlines. Compare crops at native
resolution against the previous build and inspect material detail against the reference scenes.
Review recorded market and pier walks for footing, fabric clipping, shadow shimmer and
ground or sail flicker. Check the live survey flight and return to walking.
Keep the campaign root byte-identical when packaging a graphics-only preview.

### RTS and foot travel

Run `node scripts/graphics/rts.cjs http://localhost:5994/graphics/ /tmp/ardea-rts` against a preview build. Repeat on the published URL. Compare the market, route and pier views with the walking frames. The traveller must stay in Sabratha while the camera visits Aulon. A pier route must keep the traveller at the market, point toward the pier on foot and show the remaining distance. Scroll in over the traveller to walk, then out to plan. V must leave the mode unchanged. Zooming in over a remote town or inside Harbour accounts must never enter foot travel. Return to traveller leaves the overhead view without moving the player. Check the strike from Harbour accounts after reload. This test stages the camera through the UI and does not complete the hike.

### Water and zoom continuity

Compare South Docks and Aulon at matching camera heights. Keep the pointer over the town name as it appears and scroll again. The view must keep widening. Inspect the strait for a rectangular apron, detached foam, regular clusters of white dots and bright lines crossing deep water. Compare successive frames at the freight pier. Wind should break up crests while sheltered hulls retain their original heave. Check both clear and overcast light. The camera keeps rendering the same terrain, towns and water across the full flight. Check sea motion at full height, the western seam and the return to the same harbour. Only the separate Tab map uses raster artwork.

For changes confined to the South Docks inlet, use `python3 scripts/graphics/islandGround.py --south-inlet` before rebuilding the atlas. A fresh whole-island bake changes the Sabratha pier approach. Check `graphics-sabratha-port.test.ts` and compare the inlet across three overhead distances, including zooming directly through the South Docks label.

### Settlement edges and camera continuity

Use the [York plots](https://archaeologydataservice.ac.uk/archiveDS/archiveDownload?t=arch-1979-1%2Fdissemination%2Fpdf%2FArea_11.pdf#page=6) and [Bryggen quays](https://whc.unesco.org/en/list/59/) as layout references. Fit lanes to the approach road and shore. Give inland plots rear yards and port plots access to the quay. Check the full rotated footprint against slopes, water, neighbouring roofs and walking routes. Keep lines above 2.35 m. Bake the camera and ground again after layout changes.

Use cityEdges.js for the two main cities and islandTowns.js or westTowns.js for regional plots. Assign work stops to occupied streets before adding extra workers to the same lane. Check hands, feet and access at work stops. Confirm that nearby fields follow local roads and that tree placement survives a round trip to island height.

Run scripts/graphics/rts.cjs on the preview URL and pass a capture directory as the second argument. Confirm that wheel zoom follows the traveller into walking mode, a remote location preserves the traveller's position and harbour orders stay overhead. Run scripts/graphics/flight.cjs separately with the same arguments and its own capture directory. It exercises the older walk-first controls. Compare the same coastline and roof positions at several heights. Measure frame intervals with only one test browser running.

### Checking market variety

For each market, inspect the approach and the central aisles separately. Keep the central pedestrian crossing clear. Bend the streets outside that crossing to suit the route, waterfront or slope. Check the footprint of every new display in rounds.js against the geometry in market.js. Put covered stock under a matching local shelter. Use islandLife.js to match goods, customer occupations and the local conversation. Verify four distinct customers, at least three relevant occupations and a clear walk on both sides of the court. The same actor pool also serves outlying roads.

At island height check exposure against a second capture under the same weather. Compare coast, shallows and shadows. Fine wave detail should fade as each pixel covers more water. Keep the broad flow moving. At street height check that exposure returns to 1.22.

Check each market’s paving from overhead. Keep its corner depths inside the street clearance and blend its surface with the incoming roads. Use worn earth for livestock, stone for heavy freight and a clear aisle for customers. Compare the same court before and after an island flight.

### Island review

Run `node scripts/graphics/island-review.cjs https://ashen-crown-playtest.vercel.app/graphics /path/to/new-directory` after the isolated walking test. Use the same command with the local preview before publication when changing the camera. Review all 27 named settlements, the wider views of working land and the recording. Compare matching crops from the previous build. Moving visitors, wind and weather change pixels, so inspect geometry and materials separately. Check the pier and island frame intervals before recording.

Use the town ID for market roofs. Keep the stock template for goods and the seller’s reach. Match roof details to local work in regionalRoofs.js. Keep doors, travel lanes and flat desert roofs clear. Match the two ends of customer trips to working counters and keep the central crossing open. Check the 35 m ground cutoff for fittings and the longer vertical range above them.

When adding farmland, run graphics-holdings.test.ts across the hamlets. Preserve dry land, woodland, cart tracks and road clearance through tile eviction. Check sheltered inlets beside open surf. Wave direction and the up-wave depth sample must agree when a swell changes direction.

Run `node scripts/graphics/ride.cjs http://127.0.0.1:5961/graphics/ ../riding/check Elena Darian` against the built preview. Repeat on the public URL. The check uses regular controls, captures both paces, times frames and verifies that the rider remains seated across survey transitions. Inspect the images for rein contact, fabric separation, camera clearance and crowd overlap. Repeat at `/graphics?place=sabratha` for desert terrain. Test backing out of a narrow lane and trying to call from a ship separately.

On the Vite development server, run `node scripts/graphics/ride-ground.cjs http://127.0.0.1:5960`. This checks deck rejection, mounting, forward and reverse movement, then dismounting at each sampled location. It reports metres travelled in each direction.

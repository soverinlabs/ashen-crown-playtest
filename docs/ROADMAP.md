# Ashen Crown development checklist

## Ardea exploration

- [x] Launch on foot in South Docks with all five travellers, live island zoom, riding and local trade.
- [x] Retire the evacuation from the world and its legacy URLs. Keep dock freight, sound and water shading.
- [x] Show funds, carried goods and active deliveries alongside directions. Use the same trade session for purchases and the map.
- [x] Record the [No-Guesswork Framework](../scripts/graphics/README.md) and root browser check.

## Sabratha graphics preview

- [x] Connect the exchange to the freight pier on the existing island. Keep shoreline and roads aligned at each zoom.
- [x] Give the dry coast its own gardens, rooflines, work clothes, stalls and freight schedules.
- [x] Show how paying guards first, accepting Elena’s grain contract and paying remaining wages affect trade.
- [x] Carry local roofs, date gardens and fitted work clothing through the map and live survey at their visible scales.
- [x] Change market queues, delivery requests and follow-up dialogue with the port's wages and shipping terms.
- [ ] Connect these preview choices to a persistent campaign ledger when campaign work resumes.

## Eastern road graphics preview

- [x] Connect Aulon, Riverside church, Cloth market and Epidaurus in the East survey view and on foot.
- [x] Give the three settlements distinct streets, trades, equipment, customer routes and surrounding fields.
- [x] Test navigation in both directions, grass placement, market clearance and headroom below hanging textiles.
- [ ] Extend this level of street and countryside detail beyond the eastern route.

## Aulon and South Docks graphics preview

- [x] Connect the two settlements, farms and quays in the standalone third-person walk at `/graphics`.
- [x] Include five selectable leads, resident routines, trading, horses, building services and map directions. Keep campaign saves separate.
- [x] Retain the waterfront study at `/graphics?walk=harbour`.
- [x] Extend baked sky lighting, wet stone relief, staffed storefronts and planted side streets across the connected district.

- [x] Use V or scroll past the follow camera to survey the live Aulon–South Docks route. Drag or use movement keys to pan. Escape returns to the traveller. At island scale, choose a label or zoom toward a point to inspect the streets below. Walk here moves the traveller to open ground.

- [x] Extend the live survey and walk west to Tarentum via the olive groves, grain market, pottery district and two coastal crossroads. Use West in the live view or open `/graphics?place=tarentum`.
- [x] Give all six western markets distinct courts, structures and working equipment. Compare generated silhouettes and placements in the graphics tests.
- [x] Connect 19 more markets and roadside housing to the live survey with graded roads, a timber crossing and local workers.
- [x] Stop survey zoom at overhead RTS scale and skip close grass geometry until the player returns to third person.
- [ ] Review each settlement for bespoke architecture, trades and local landmarks.

## Vera and Riverside

- [x] Return campaign movement at the cart after the guard clears the road or the cart wedges, including when all keys are released.
- [x] Let players steer the campaign cart by its handles. Blocking payroll exposes the purse. Blocking only the cage opens an early chance to hear Marcus at either wheel.

- [x] Extend the island scenery across settlements, roads, rivers and the prison grounds. Keep the normal campaign and the separate Street preview save slots.
- [x] Connect the bakery, wagon encounter and Riverside custody routes in Street preview. When Marcus recovers the flour, show him carry it to the cart before the kitchen offers a trade.
- [ ] Keep G0 and whole-map acceptance open pending player feedback and full visual and performance evidence.

## Campaign environment

- [x] Bring the Ardea lighting, terrain and riverbank detail into the regular map. Add deterministic scenery at the shipyards and inland valley. Keep existing routes, story triggers and save formats.
- [ ] Review remaining settlements and wilderness separately before extending the district treatment.

## Frontier startup

- [x] Link the campaign title to the separately saved street preview. Return to the campaign from its title or ending.
- [x] Prepare the default audio output during graphics setup where supported. Share it between the score and movement. Fall back to regular browser audio when output selection fails.
- [ ] Investigate the remaining island startup delay. In one paired virtual Chrome run on an M4 at 1280 × 800, the first local title appeared in 15.39 s versus 20.55 s on the public baseline. Warm loads took about 3.5 s on both builds. The island still had a 6.6 s task on cold load. Verify on target hardware before treating these as typical times.

## Implemented

- [x] Independent local project and package lock; no Skirmish imports or keys.
- [x] Fixed-step simulation, explicit command referee and a full-match replay.
- [x] Headless battle runner and reproducible regression tests.
- [x] Five kingdoms across 21 sites, an interactive political atlas, military conquest and peaceful accession.
- [x] Continuous army movement, selection boxes, attack-move, queued routes, rally points and control groups.
- [x] Stonebinders with siege damage, kiln crews with splash damage, fast-capturing lantern moths and a commander. Original articulated models and rendered portraits.
- [x] Simultaneous combat, wounded formations, keep defence, retreat healing and commander healing.
- [x] Shared economy, recruit queues, army caps, forge production bonus and commander recall.
- [x] Territorial-majority victory, keep destruction, time limit, defeat and restart.
- [x] Mills and quarries supply recruits, markets and foundries. Local diplomacy handles timber shipments and priced territorial transfers.
- [x] Local rival: recruitment counters, split pressure, defence, retreat, healing and visible target markers.
- [x] Editable conversation, finite truces, paid peace, promises, threats, trust and completed-match memory.
- [x] On-device Qwen2.5 7B for correspondence and 1.5B for strategic focus.
- [x] Schema-constrained proposals, stale-plan rejection, periodic strategy and accepted-action replay.
- [x] Five distinct kingdom benefits, capital development and replayable council choices to seek alliances or invest in industry.
- [x] State frames, player observations, tension phases and bounded event director.
- [x] Warned, contestable supply caches; validation, budget, cooldown, rejection logs and outcome windows.
- [x] Timber-framed village architecture, tiled roofs, planted fields, layered woodland, a flowing creek and a closer inspection camera.
- [x] Original procedural 3D battlefield: masonry, woodland, field camps, rocks, roads, ruins, banners, wind towers, smoke, sparks, firepots, instanced troops and bloom.
- [x] Procedural sound cues, ambient audio, mute, reduced motion and performance mode.
- [x] Seven hands-on battlefield lessons with protected practice and an explicit fresh battle start.
- [x] Compact HUD, minimap, tactical pause and keyboard guide.
- [x] Browser checks for desktop, short landscape and portrait controls.
- [x] Agent instructions, architecture map, test commands and continuation notes.

## Next: deepen the playable battle

- [ ] Human playtest: first order, losses understood, useful retreat, win/loss understood.
- [ ] Better squad steering in crowded formations; congestion metrics in the simulator.
- [ ] Hold-ground stance and guard/escort orders, with clear visual feedback.
- [ ] Siege equipment and a real choice between attacking the keep and holding a majority of capitals.
- [ ] Placeable fortifications and rebuildable economy, using the same deterministic commands.
- [ ] More authored terrain and an asymmetrical second map with measured route fairness.
- [ ] Camera framing, composition, effects and sound pass based on actual play.

## Next: richer character and world

- [x] Freeform letters, negotiable multi-clause drafts, signatures, timed obligations and conditional shipments.
- [x] Six named rulers with 3D portraits, private and public letters, local court treasuries, negotiated accession, and signed exchanges of living companies. Rulers assess battlefield strength, capital pressure and past dealings when bargaining.
- [x] Battlefield place inspection and visible company roles.
- [x] Each ruler remembers public orders, private correspondence and treaty outcomes across battles in the same browser. Relevant evidence informs letters, prices, accession and Veyra’s field plans.
- [ ] Explicit rumor verification.
- [ ] A player-visible control to clear royal memories.
- [ ] Neutral raiders and defended supply caravans; all spawns warned and killable.
- [ ] Weather with visible rules affecting both sides.
- [ ] Two or three concise encounters with actual tradeoffs.
- [ ] Champion identity, commander progression and limited active abilities.
- [ ] High-detail character and building assets, animation blending and spatial sound.

## Later, behind evidence gates

- [ ] Multiple credible scripted player personas and mirrored-map evaluations.
- [ ] Post-match fun/fair feedback and richer intervention outcome windows.
- [ ] Calibrated player model and cross-match balancing using human evidence.
- [ ] Profile the optional WebGPU worker on supported devices and compare it with llama.cpp.
- [ ] Learned intervention selection only after it beats the local policy with no fairness regression.
- [ ] Campaign and multiplayer only after authoritative simulation and desync tests are established.

Do not mark a category finished because its first example exists. The first cache does not complete the event catalogue; the local rival does not complete the API or learning work; procedural graphics do not complete the art direction.

## Waterfront graphics preview

The separate `/graphics` entry lets reviewers walk from the quay through the market to the citadel courtyard. Use WASD and drag to look, or use the arrow keys. Hold Shift to run. On touch screens, slide left to move and drag right to look. The preview uses the approved resident rigs and motion set, plus the shared horse and bark assets. It has no campaign state, strategic commands or save writes. The walk covers a bounded waterfront street. The wider island and riding route remain separate work.

The waterfront uses sky visibility baked from street geometry, nearby cobblestone relief, recessed windows, scanned cargo and wind-blown foliage. When buildings or cargo move, regenerate both skyfield.png and pavement.png against the same scene.

## Live RTS and travel preview

- [x] Open `/graphics?place=sabratha&as=Darian&view=rts` above the live market. Keep ordinary graphics links unchanged.
- [x] Separate inspection from movement. Selecting a town moves the camera. Marking a route sets the guide and centres the camera on the traveller. Zooming in there follows the traveller. Zooming out returns to RTS. Remote scouting and open harbour orders stay overhead.
- [x] Expose Sabratha’s existing wage and freight choices overhead. Each trade change reloads the preview and resets the bag.
- [ ] Connect battle orders and persistent operations to the campaign simulation. The preview does not command armies.

## Mounted travel in the island preview

All five travellers can call the campaign mare in third person with H or **Call horse**. Steer with the same movement controls as walking. Hold Shift for a gallop. Pull straight back to reverse in tight lanes. Zoom out to scout or set a route, then zoom back in at the rider. H dismounts on a free side. The mare waits within 18 metres. Farther away, call her again.

The mount shares the campaign gait, hoof placement and animation clips. Keep the rider on the traveller rig so changes to clothing and body proportions carry over. Test both skirts and trousers after any rig change. Check the reins, stirrups, saddle and hooves from either side. Use open ground for mounting. Boat decks and gangways remain pedestrian areas.

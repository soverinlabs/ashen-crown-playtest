# Ashen | P1-R2 · Break the escort’s hold and play the consequence

**Active user authorization · 26 December 2026 · one bounded run.** The user accepted limited overrun risk and requested this specific launch, visual review of every change, preservation of existing play and a personal playtest. P1-R1 remains closed. Retain all prior spend, rejections and evidence. Do not reopen an old job or start Pass 2.

**One-run exception.** This document replaces the P1-R1 dispatch block, Pass 0 prerequisite, hard controller requirements and conflicting budget language in the older briefs and standing rules §6 for P1-R2 only. It does not certify Pass 0. Do not build controls, enable experimental flags or await an external controller. Apply the remaining rules from `docs/ASHEN-ARCHITECTURAL-PRINCIPLES.md` v1.1, SHA-256 `5a79e8d4fe6e437846bbde4fdb6fcbc41bc16e4eecef4880021a9d2a03b09d81`. Record the two directive hashes. No other exception.

**Objective** — Use the cart to split the escort and get Marcus clear to help Helena, or, if he is taken, draw the guard to one side and secure a hold on the wagon from the other, even after reloading.

## Protect the existing implementation

1. Before editing, record the working tree, including untracked assets and existing local edits. Preserve exact pre-edit copies or diffs of only the files you touch. Record candidate and production build IDs. Never reset the tree, clean it, overwrite another contributor’s edits or roll the project back to HEAD. Keep player saves intact. Use isolated copies for testing.
2. Use a matched local baseline for causality. Compare public play separately. Record ordinary inputs from first control through the handoff. Include a no-intervention control, escape with flour recovery, capture, approach without gripping, release, and Continue. Keep the existing camera, art, input bindings, collision rules, pacing and unrelated interactions. Only replace automatic wheel success with earned contact. Limit supporting fixes to the actions below.
3. For every changed behavior, pair the before and after clip, visible improvement, opposite input and nearest unaffected action. Check the same save, view and input after integration. Verify the available next action, saved consequences and controls on both paths. A previously working route, animation, control, save, camera transition or interaction getting worse fails the candidate. Never mask one regression by improving another.
4. If a change regresses play, isolate the smallest failing change. Rework within the allowed attempts or withdraw only your own failing edit if safe. Recheck the affected path. If overlapping edits make that unsafe, preserve the working tree and report the blocker. Do not publish an unverified build.

## Where to start and stop

Start at first control with Helena. Concentrate diagnosis on the failed Continue replay. End after the first changed action on the same street in both outcomes and the player's review handoff. One new capability is in scope. Turn the existing approach to the wagon into a contested, reversible maneuver. Fix replay and contact only where needed to prove the two outcomes. Claim no added campaign length. No warehouse, runner, later rescue, horse work, new quest, map expansion, model integration, cinematics or general art pass. No automatic Pass 2.

- Last recorded local candidate `CJlw9Kvw` showed two outcomes from the same cart position. An interception let Marcus escape and recover the flour. A sidestep let the escort take him and exposed a wagon wheel. The escape replay completed. The captured replay timed out at 24.9 seconds on its recording clock. Grip near 20 seconds and wheel contact near 33 seconds in the full runs still lacked visual confirmation. The rolled-camera attempt was rejected. Keep it out.
- Reuse `~/Library/Caches/Ardea/marcus42/pass02/contact/qa/`. Inspect `d`, `e`, `dr` and `er` before recapturing. Preserve originals. In `er`, the follow and failure saves both show Marcus aboard, stock taken, near side guarded and the same saved player position. This cannot establish whether movement failed or the snapshot was stale.
- Identify the live public bundle, local candidate, save compatibility and furthest proven action. Record hardware, browser, viewport, controls and IST time. Match the baseline on the same device. Never mistake an old recording for current behavior. If replay already works, freeze it and test the new maneuver. If the entire maneuver and its consequence already work, stop at baseline, show the duplication and request a different objective. If a new baseline invalidates the brief, stop and report.
- First disprove a test error. Compare ordinary manual Continue and the recorded inputs. Check focus, input routing, live movement versus persisted position, cart release, collisions, guarded side and contact. If manual play works, keep the existing movement rules and correct only the faulty test or evidence path for replay. If movement works but players cannot read the opening, fix the physical staging. Never widen a trigger, skip opposition or extend a timeout merely to turn the result green.

## Required forward progress

**What must become possible.** In the current street rules, moving into a narrow area beside an unwatched wheel can finish the scene. Passing beside a wagon is not a decision to grab it. Let the player deliberately mislead the guard, change sides while he moves, then hold the fixed side rail above the wheel. The guard must physically give up one lane to cover the other. Approaching, drawing him away and abandoning the attempt must all remain possible. One new maneuver, one consequence, no new location.

**Give the player a reason to try.** Helena pulls a worker through while Marcus takes the weight of the shaft. The player can use his help to turn the cart. A local guard reaches for wages, an officer shuts the chest, and Marcus steps between the soldier and the worker. Now the player can return the favor. Let these acts overlap movement. One line can clarify the wages. No lore dump, hidden agreement or compulsory observation. Leave the family secret, the service number and any later bargain unresolved.

| What the player tries | Response the player can read | What the player can exploit |
|---|---|---|
| Push straight, angle across the escort or turn broadside | The pay wagon stops, a soldier detours or both wagons stall and trap the worker | Keep pushing, brace, release, or reverse to open a path. No automatic success at a target angle. |
| Challenge the soldier from the front, then come around his shoulder | He repels a visible reach. A sustained side grip pulls his arm away. Letting go lets him recover. | Intercept the returning guard or change the cart line. Marcus can still be caught until he reaches cover. |
| Protect Helena after Marcus escapes | Marcus gets to the sack while Veyra occupies the collector. Leaving breaks the exchange. | Reposition to finish recovering the flour. If the stock was already safe, use the available helper to push the last load instead. |
| With Marcus aboard and flour gone, approach the visibly open side directly | The guard holds the side he saw Veyra use. The player can slip past without alerting him if unseen. | Take the side rail deliberately. A pass-by leaves both hands free. |
| Deliberately show a reach on the other side, withdraw and double back | The guard turns and actually crosses to counter the threat. A feint outside his sight cannot draw him. | Slip through the side he abandoned before he recovers. A badly timed attempt meets resistance. Break off and try the remaining gap. |

**Use the result.** Reuse the controls for moving, steering, bracing, gripping and releasing. No separate feint key, menu choice or automatic attack. Grip the fixed rail from a reachable angle, never a rotating spoke. Use the hold to keep alongside the moving cage through the first attempted cutoff. Without contact the guard can get between Veyra and the wagon. Release breaks the hold. If the cart is blocked, keep it blocked and show the player holding position against the guard instead. Marcus remains aboard. End at that first earned position. Preserve the other valid outcomes, including the worker helping with safe stock. No chase or instant rescue.

**Keep the intelligence boundary.** Separate the guard's last observation, his current physical position and the true state of the wagon. A sighting can guide him, but cannot block a lane from a distance. Use deterministic simulation rules and actual sight lines. Restore contact, lane, custody, stock and the helper without granting action by proximity. Persist only missing facts. A prior save without a grip restores free hands. No global alert, invented knowledge or model call.

**Visual target.** Read the worker's exit, the soldier's shoulders, Veyra's hand and the rail in the normal gameplay framing. At matched scale compare the existing benchmark, people, homes and ship references for silhouettes, weight, materials and motion. Spend changes only on what hides play. Inspect the worst angle at normal speed first. Fix the physical cause and recapture that exact input. No cinematic substitute, forced pan, stronger shake, dialogue padding or unrelated asset work.

## Plan before implementation

The master publishes one short integrated plan in the main chat. Each named owner independently responds before editing, including QA. Use this format.

```text
Owner / plan version / baseline clip and timestamp / what I see
Cause to test / cheapest way to disprove it / permitted files / dependencies
Expected visible change / opposite input and expected result / alternate method
Maximum tokens / time remaining / stop condition
```

The master watches each referenced moment, resolves handoffs, then records APPROVED, REVISE or BLOCKED for each plan. QA checks the master's plan independently. Record the actual names, file assignments, plan versions, approvals and one explicit START in the main chat. Missing approval means no edits. Changes require fresh approval inside the same budget. Every owner must return matched visual evidence. The master and QA separately watch it and record their own verdicts.

## Owners, budget and release points

Use the smallest team that keeps independent visual review. The master may cover implementation roles. Name the actual owners and get master sign-off on their plans before edits. The reviewer never writes gameplay. One writer per file. No nested delegation or duplicate captures. Use compact handoffs. Prioritize the failed replay and the playable guard maneuver.

| Role | Work through integration | Verification | Release and handoff | Responsibility |
|---|---:|---:|---:|---|
| Master | 10,000 | 1,500 | 4,000 | Own integration, scope, input and saved handoff in `src/frontier/flow/{kitchenTurn,index,lastday}.ts` and `src/sim/household.ts`. Stop editing once both routes work or the first limit hits. |
| A · simulation | 8,500 | 500 | 0 | Own `src/sim/street-turn.ts` and `tests/street-{turn,impact,aid}.test.ts`. Own perception, guard commitment, grip and save facts. Prove opposite results survive Continue. Release after proof. |
| B · physical contact | 8,500 | 500 | 0 | Own `src/frontier/world/seizure.ts`. Show grip, resistance, clear release and wheel access from the ordinary camera. Stop at readable contact. |
| C · independent reviewer | 3,000 | 2,500 | 1,000 | No implementation edits. Schedule captures one at a time, test the weakest case and try to disprove both results. Stop at a verdict or the limit. |
| Total | 30,000 | 5,000 | 5,000 | Stop working at 40,000. |

**Measured budget with accepted risk.** The intended ceiling is 50,000. Leave 10,000 unused as protection against delayed counts and in-flight calls. Never schedule work against this buffer. No guarantee of hard enforcement. Use the native pass usage delta from the launch message across the master and all contributors. Include planning, tool context, repeated inputs, output, reasoning, retries, checks, visual review and handoff. Record the meter and what it covers. Avoid double counting aggregated usage. Report cached input separately if the meter distinguishes it. Where data lag, use clearly labeled conservative estimates including pending work. Do not report unmetered work as free. Reduce concurrency as limits approach. If no credible estimate is possible, close with the evidence available. Never reset the spend on a retry.

Use the earlier of each token and elapsed-time threshold below. Start the 20-minute clock at receipt of this main-chat launch request. Record actual IST start and cutoff. Do not extend the window for review or deployment.

## What must be visible

Use the same build, ordinary controls, normal camera, matched starting saves and continuous 1× recordings. Preserve original UI. Watch muted with explanatory text covered in playback, then with UI visible. No debug state changes, camera tricks, injected successes or staged outcomes. A diagnostic clip cannot pass a row.

| Check | Pass only when both reviewers see this |
|---|---|
| V1 · Steering | Change only cart angle. Near, escort and broadside placements visibly change traffic, soldier access and the worker's escape. Release and regrip remain possible. |
| V2 · Helena | With support she protects the stock. Without it she visibly prioritizes someone or something else. The saved worker can help her. |
| V3 · Marcus | Marcus bears weight or opens a path the player uses. His absence changes the work. Show the player returning the favor. |
| V4 · Motive | The officer orders seizure, the local guard hesitates over people or unpaid wages, and the army responds. One short line can clarify the dispute. No unexplained faction label carries the scene. |
| V5 · Resistance | A frontal attempt fails. Repositioning and deliberate side contact break the hold. A returning soldier can retake Marcus. A step into his path changes that outcome. No timer or single press determines custody. |
| V6 · Opposite outcomes | From one pre-interception save, block versus step aside. In A, cover Helena and see Marcus recover the sack. In B, Marcus stays aboard, the guarded side rejects Veyra and the open side lets him secure the rail and withstand the cutoff. Show the physical result before the label. No free rescue. |
| V7 · Recovery | Break cover, lose progress and regain it by acting. After a failed approach, change sides without restarting. Repeat the feint seen and screened. Only the seen reach draws the guard. Exploit the lane he leaves. Show a pass-by, a released grip and a held grip giving distinct results. |
| V8 · Continuity | Show hand contact, weight, release, planted feet and wheel contact without clipping, camera shake or hidden reach. Look away and back. Continue each outcome twice from its pre-action save. All four attempts must finish the correct action and deny the incompatible one. Also reload the committed guard turn once and verify he resumes from his actual position. Zero resets, duplicated actors or rewards. |
| V9 · Attention | Test T, the former button area and T held across the cutscene handoff against untouched playback. No scouting, camera takeover, input leak or altered objective. Then perform the real action. Equivalent choices share spacing. |

Feedback should appear within one second, an opening within five, opposition within twenty and a consequence within sixty seconds of control in the reference run. Record actual timings. Never force an outcome to hit a pacing target. Compare frame pacing separately without capture at matched settings. Record input response, worst stall and frame times against the 16.7 ms target. Reject any new stall or input loss that prevents intervention.

## Churn checks and stops

- **Every 30 seconds while active** post in the main chat, including during planning, builds, review and deployment. Give IST time, time remaining, measured or estimated spend and pending work. For each active owner give changed evidence or unchanged, blocker, next action and allowance left. Keep waits bounded. Pause on lost coverage and disclose actual missed intervals. Never backfill.
- **First unchanged check** identifies the blocker. **Second consecutive unchanged check** ends that method. Obtain master approval before a different approach. Two failed methods per check or two integrated candidate comparisons end implementation. Reassignment never resets attempts. Keep rejected methods out.
- **20,000 tokens or ten minutes** require normal-camera proof from Continue that a deliberate reach changes the guard’s lane and the player uses the opening. No credit for replay repair alone. Without proof stop implementation and hand off the blocker.
- **30,000 or fourteen minutes** freeze code. **35,000 or eighteen minutes** finish QA. Proceed to release only with all evidence in hand and enough time for public verification. **40,000 or twenty minutes** stop all work including handoff. Start closing early. Never dispatch past the stop to explain it.
- Stop earlier for success, user pause, broken controls or saves, unsafe changes, scope drift or invented evidence. No additional polish or extension. If the budget runs out, reduce the claim and withhold the candidate. Never reduce acceptance criteria.

## Final verdict and handoff

The master and C separately log each V1–V9 clip, timestamp, player input, response, cost, next usable action and verdict. C describes unlabeled runs first. Disagreement or missing footage stays unverified. Reuse clips. Require one full run from first control, paired interception and steering runs, recovery, Continue and the control comparison. Return the weakest timestamp even on success.

Run focused street tests, the required project tests and build. These protect integrity and provide zero visual credit. Keep comprehension unverified until the user plays. Do not wait for the user during the timed run.

**Passed** requires a demonstrated new maneuver absent from the baseline, all nine visual rows on one candidate, both reviewers, all reloads and engineering checks. **Partial** means some evidence is valid but a gate remains open. **Blocked** names the preventing condition. Report spend per owner, stopped attempts, missed checks, candidate ID, public comparison, controls and exact playtest start. Keep local, public and human verdicts separate. Follow existing release authorization and checks. The master owns release verification and any authorized rollback. Never claim a public result before replaying the deployed build.

**Personal playtest handoff.** After the local visual and engineering gates pass, follow the existing authorized campaign deployment procedure. Verify the actual public bundle and replay the affected paths on production. Send the user the verified playable URL, build ID, exact starting point, controls, how to retry from the same decision, and short normal-speed before/after clips with timestamps. Keep the tactic out of the initial play instructions. Put outcomes and video spoilers separately. Ask what changed and what they would try differently on a second attempt. If any gate fails, send the evidence and blocker only. Never call an older public build the candidate. No automatic follow-up work.

Stop for the user's gameplay verdict. Preserve the actual state of Marcus, Helena, the worker, the cart and the guarded route for the next approved objective.

# Ashen | Architectural principles for every gameplay pass

Version 1.1 · Standing rules for future work · This document authorizes no run.

**A gameplay pass earns approval when the player can do something consequential that was impossible in the baseline, then use the result in a later decision.** Show both actions in ordinary play.

## 1. One set of rules, one assignment

The standing rules govern how every pass runs. The approved pass Markdown names the single objective, owners, boundaries, budget and evidence. Copy the form below into each new pass. Give every participant the same version of both documents before work.

- Record both file hashes at launch. The lead checks each assignment against the approved objective. Every edit, test, capture and delegation must serve a named acceptance check or required regression check. Park everything else.
- A pass may narrow scope or lower a limit. No owner may waive a rule, alter the baseline, raise a cap, grant itself approval or quietly substitute an easier outcome. A conflict, missing required field or changed brief stops the run for review.
- Only an explicit user-approved revision can change these rules for future work. A stopped run stays stopped. A new chat, agent, model or retry inherits the existing accounting.
- Keep all applicable project, safety and release requirements. If they cannot fit, report the conflict before launch. This document neither changes repository instructions nor starts a deployment.

## 2. Bound the objective. Let the player choose the method.

Design for one roughly 30-minute session. Use the map to offer meaningful routes to a goal. Time is a playtest target. Pressure comes from people acting, contested resources and opportunities changing hands.

| Design question | Required proof |
|---|---|
| What does the player want? | Within the opening minute, a newcomer can identify the goal, obstacle and one action. Each later objective grows from a visible result. |
| Can the player improvise? | Demonstrate two approaches using shared actions. Change position, timing, possession, knowledge or an ally. Include a combination the player can discover without choosing a named tactic. |
| Does the world resist? | Someone or something can interrupt the attempt. Show what the opponent perceives, what they protect and what they leave exposed by responding. |
| Can the player change their mind? | Show a cancellation or failed attempt, a real cost and a playable recovery without restarting. Signal irreversible commitments before they happen. |
| Does it matter later? | The same later situation offers a different usable action, cost, opponent or ally. Play through the difference. Different text alone fails. |
| Does progress survive? | Preserve earned success and meaningful loss across locations, camera modes and reload. Never force a rescue of someone already safe. |

Use controls for actions such as moving, gripping, releasing, inspecting and speaking. Let the player choose the target and commit. Approach angle can create an opening. Walking behind someone alone must never trigger an assault. Menus can express a deliberate agreement or command. They cannot complete the physical action on the player's behalf.

Keep control during decisions. No look-around chores, forced loss, idle waits or arbitrary countdowns to simulate depth. A visible route must offer leverage, opposition, information or a useful shortcut. Cut empty travel. In a larger operation, command the same people and supplies from above. Returning on foot must reveal the consequences.

Measure first action, first response, first changed opportunity and total active play in uncoached runs. Set pass-specific pacing targets before launch. Demonstrate a meaningful achievement by minute ten in session tests. Never extrapolate a 30-minute game from a short clip.

## 3. Build the rules that future intelligence can use

1. Resolve inputs in the fixed-step simulation. Check reach, obstructions, timing, possession and competing actions. The view shows what happened. A prompt, animation or camera cut cannot award success.
2. Record a fact once when it happens. Separate the fact from who perceived it, who reported it, who received the report and what each person believes. Nobody learns a private act automatically.
3. Give each actor a duty, relevant knowledge and feasible actions. A reaction consumes real time, position or resources. A guard leaving a door creates an opening. A stolen item cannot also remain in the owner's hand.
4. Derive the next available actions from those facts. Record specific debts, promises and witnesses only where a later rule uses them. Never infer a bargain from proximity or conversation alone.
5. Save active commitments and accepted actions. Verify interruption, reload and replay without duplicate costs, rewards or reports. Older saves cannot invent knowledge.
6. Use authored decisions now. Later, a model may propose one legal action using only that character's knowledge. The simulation validates it and falls back immediately to an authored response. No model may rewrite history, invent evidence or gate progression.

## 4. Advance beyond the opening

Record the furthest **verified playable decision** and the evidence that supports it. Name what the player can already do there. A location visited, cutscene played or line of dialogue unlocked does not establish progress.

Every feature pass must carry an existing consequence into a later playable decision and complete an action there. Reuse the approved opening as a starting save or regression route. Do not spend the pass restaging it. If the proposed result already works, stop at baseline and report the duplication.

A repair pass requires a separately approved, reproducible blocker to play, understanding, performance or save integrity. Name the blocked action and the exact test that closes it. Stop once it passes. Log cosmetic work separately. Repairs never count as campaign expansion.

**Example for a future pass, subject to baseline review.** At the warehouse, get a shipment through the next checkpoint. Keep the original seal intact and present it to pass inspection, or open the crate to secure evidence and lose clean passage. If challenged, physically divert the load to a second route. Show who sees the broken seal, who is still unaware, and what the player can do with the evidence beyond the checkpoint. If both routes already exist, identify the next unproven decision before proposing the pass. This example sets no story canon.

## 5. Mandatory planning, master approval and visual confirmation

**No implementation before all plans are approved.** The master agent is the lead. This applies to the master, every contributor, replacements and independent QA in every pass. The pass must repeat the gate and name the proof. A missing gate blocks launch.

1. **Plan first.** The master publishes a proposed integrated plan, competing methods, baseline comparison, owners, budget and stop conditions. Before approval allow only read-only inspection, planning and authorized capture of the unchanged baseline. Charge them to the pass. No implementation, speculative patches or candidate tests.
2. **Every owner submits a plan.** Include the observed problem, baseline clip and timestamp or frame, proposed cause, smallest test, intended change, allowed files, dependencies, visible before and after, counterexample, fallback, maximum tokens, deadline and stop point. Reviewers plan how to disprove the claim. For invisible logic use the gameplay that would expose a mistake.
3. **Confirm visually before editing.** The master personally inspects the named baseline moment and each plan. Reconcile conflicts and shared state. Record in the main chat each owner, plan version, evidence ID, limits and APPROVED, REVISE or BLOCKED verdict. Silence never counts. An independent reviewer checks the master's own work plan and baseline. The master issues a single explicit start only after all required approvals. Keep the reviewer's expected outcome labels hidden.
4. **Pursue the outcome with any permitted method.** Owners may propose a better cause or cheaper approach. A changed method, dependency, file assignment or owner pauses affected work until the master approves a revised plan against fresh evidence. Never reset attempts, time or spend. Changing the objective, budget or proof requires separate user authorization.
5. **Confirm visually after integration.** Each owner returns matched evidence of the promised action and the counterexample on the same build. The master and reviewer independently watch the full relevant sequences at normal speed, first muted, and record timestamps, visible cause, response, next playable action and verdict before comparing notes. Missing proof or disagreement leaves the row unverified. A still, test log, generated scene or owner assertion cannot replace play.

### Roles and ownership

| Role | Owns | Must stop when |
|---|---|---|
| Lead and integrator | Baseline, approved scope, shared budget, assignments, integration, visible checks and final verdict | Scope conflicts, controls fail, or a global stop is reached |
| Simulation owner | Action rules, opposition, persistence and deterministic tests | The named outcomes and recovery pass their tests |
| Interaction owner | Inputs, visible contact, readable reactions, camera and handoff to the next action | Both approaches and recovery are playable in the candidate |
| Independent reviewer | Attempts to disprove the result from the same save, reviews full clips and records the worst failure | Evidence is complete or the review allowance ends |

Use only necessary roles. The lead may own implementation. The reviewer must not implement the work being judged. Name each participant, their allowed files, inputs, deliverable, token limit and stop point. One writer per file. No nested delegation. No parallel GPU measurements. Reuse a reviewed baseline and one shared set of captures.

## 6. Hard token ceiling

**A Markdown instruction cannot enforce a token ceiling. Require an external controller that can reject work before it spends tokens. If unavailable, label the pass BLOCKED BEFORE START.** Never launch a supposedly capped run using estimates, elapsed time or periodic chat reports.

The pass sets one integer ceiling B in total model tokens. Charge all participants from the first pass-specific request through the final report. Count input including cached and inherited context, tool results read by models, output including reasoning, retries, reviews, summary requests and churn messages. Count each token once. Record the meter's accounting categories and verify coverage before starting.

- Preflight outside the capped model run. Prove an over-limit request is denied before execution, including two simultaneous requests competing for the same remaining tokens. Confirm the controller covers every agent and can stop dispatch on loss of metering.
- Allocate at most 70% to implementation including baseline and coordination, 20% to verification and 10% to handoff. Round the first two allocations down and keep the remainder for handoff. Give each owner a sublimit within each allocation. Count reporting in the active allocation. No borrowing from later allocations.
- Before every request, atomically reserve its maximum charge, including all input and bounded output. Require settled usage + all outstanding reservations + proposed maximum to fit the shared ceiling, phase allocation and owner limit. Deny unbounded requests. Reconcile once from actual usage. Retain reservations for unresolved or cancelled work until confirmed.
- At 50% of B require an observable new playable result or a verified repair of the named blocker or end implementation and report the blocker. At 70% at the latest freeze the candidate. Verification may reject it but may not restart editing. At 90% at the latest allow handoff only. Apply thresholds before a request could cross them. End earlier when complete.
- On stale accounting, an unknown charge, exhausted allowance or missed deadline, block further dispatch in the affected scope. At the global ceiling, issue zero further model requests. The controller must be able to record the stop without calling a model. Never reset by resuming or opening a replacement pass.

## 7. Churn checks and stop conditions

Every 30 seconds of active work, the lead posts one compact update in the main chat, including during builds, capture and review. Use actual IST time. Budget for this cadence. Use bounded waits. If reporting cannot run, pause work. Report any missed interval honestly. Never backfill.

```text
[IST time] [pass / phase] [settled + reserved / cap] [time left]
Lead and each owner — new evidence or unchanged, blocker, next action, remaining allowance.
```

- **First unchanged check** — identify the blocker. A running build may show real progress through a completed stage. A timer, code volume or repeated claim counts as unchanged.
- **Second consecutive unchanged check** — stop that approach. Permit one materially different, affordable attempt against the same failed check. Otherwise park it. Reassignment does not reset the count.
- **Second failed approach** — close that item as failed. If required, end implementation and hand off. Never run more than two attempts per failed check. The pass may set a lower limit.
- **Immediate stop** — scope drift, invented evidence, broken saves, lost controls, unsafe edits or a user pause. Preserve evidence and identify the last known good build. No unapproved rollback of others' work.
- **Successful stop** — once all required evidence exists, stop spending. No bonus polish, new assignment or automatic continuation. User gameplay review controls advancement.

## 8. Copy into each pass Markdown

Fill the fixed fields before launch. Record live IDs and sign-offs in a linked run ledger as they become available. Require all baseline and planning entries before implementation. Never fill future verdicts in advance. An explicit zero or a justified exclusion is valid only for optional work. Missing required evidence prevents acceptance.

```md
# [Pass ID and one player-visible objective]
- Standing rules [version and hash]. Approved pass [immutable version]. Approval [who and when].
- Type [feature or repair]. Start [save, location, player goal]. Stop [last action to demonstrate].
- Baseline [public build, local build, existing behavior, furthest verified decision].
- New result [what the player could not do before]. Later decision [where the result is used].
- Approach A [input, opposition, cost, later action]. Approach B [same fields].
- Interruption [failure, cost, recovery]. Persistence [before and after reload].
- Scope [allowed systems, files and locations]. Exclusions [explicit list].
- Team [each owner, allowed files, deliverable, disproof test, phase sublimits, stop point].
- Plan gate [master plan and independent check, baseline visual IDs, every owner’s plan and counterexample, master verdicts and explicit start before implementation, reapproval rule].
- Visual gate [owner clips and times, master and independent reviewer separate observations, contrary run, disagreement stops acceptance].
- Budget [B integer tokens, implementation, verification, handoff]. Deadline [date and IST time].
- Enforcement [controller, shared meter, request bounds, denial test, concurrent denial test, stop log].
- Churn [30 seconds, reporter, channel, cost allowance, attempt limit, stall response].
- Proof [build and tests, hardware, pacing and performance limits, matched recordings, reviewer, human test].
- Release [authorization, required checks, public replay, rollback owner]. Stop [earliest applicable condition].
```

The launch record stores the approved pass file hash separately to avoid a self-referential hash. If baseline discovery requires model work, fund it inside the same ceiling. Freeze scope before editing. A newly discovered objective requires fresh approval.

## 9. What counts as delivered

Compare the same starting save and build conditions. Show two normal-speed, uncut runs through the changed later action, plus recovery and reload evidence. Review muted for visual clarity. Record the weakest timestamp, input response and worst stall separately from video capture. Run the relevant tests and build. Require an independent reviewer to challenge the strongest claim.

Report what the player can now do, what remains blocked, actual spending against each allocation, and where to verify it. Distinguish local, public and independently playtested results. Verify the deployed build by replay before calling it live. Only an uncoached player can confirm comprehension. Missing proof stays unverified. Stop for the user's decision.

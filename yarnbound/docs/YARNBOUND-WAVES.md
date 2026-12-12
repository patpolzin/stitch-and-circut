# Yarnbound implementation waves

Approved scope: **1–13, 17, 27, 29, 30, 33, 34, 36–40, 42–47, 49**.
Keep Stitch, Circuit, the textile world, and independent scenery and buddy yarn.
Each wave should leave a playable build. Automated checks establish behavior and
regressions; they do not establish fun, phone comfort, or AAA quality.

| Wave | Approved items | Delivery and acceptance | State |
| --- | --- | --- | --- |
| 1 · Control and continuity | 27, 33, 39, 40, 42–45, 47 | Remapping for both players; adjustable touch layout; readable state cues; optional haptics; contrast, audio and effects controls; safe checkpoint resume. Corrupt saves and canceled inputs cannot strand a player. | Implemented in 2.3; device QA pending |
| 2 · World foundations | 6, 8, 17, 34, 36–38, 49 | Moving platforms and momentum, readable environmental cycles, equipment badges, authored camera zones, measured forgiveness, slopes, collision audit, and authoring validation. Test moving support, high-speed collisions, and AI routes before course expansion. | Implemented in 2.4; device QA pending |
| 3 · Authored adventure | 1–5, 7, 12, 13 | Expand all six courses, safe playground, cooperative puzzles, distinct/rejoining routes, signature moments, vertical journeys, consistent secret clues, hidden rooms and exits. Verify every mandatory route and optional reward with human-equivalent inputs. | Implemented in 2.5; device QA pending |
| 4 · Encounters and life | 9–11, 29, 30 | Role-based enemies, stomp chains, cooperative miniboss, character personality, responsive textile scenery. Telegraph attacks and preserve control during celebrations. | Implemented in 2.7; device QA pending |
| 5 · Device validation | 46; final checks for 38, 40, 42, 47 | Profile real iPhone/Android devices: frame pacing, input latency, loading, thermal/battery behavior, touch comfort, portrait/landscape and bright-light readability. Optimize measured bottlenecks. | Touch repair and local diagnostics implemented in 2.7; physical-device gates remain open |

## Wave 1 contracts

- No change to movement constants, level geometry, or the separate yarn mechanics.
- Touch layouts are saved independently for portrait and landscape, clamped to
  reachable positions, and can be reset without deleting adventure progress.
- Remapping cannot steal an existing action silently. Both players have separate
  bindings; Escape remains a recovery shortcut. All control prompts reflect bindings.
- Resume restores both partners at the latest safe loom, collected treasures,
  closed circuits, elapsed play time and retries. It does not replay downtime.
  Enemies restart; resumed runs cannot replace a clean speed record or ghost.
- Effects and haptics never change simulation state. Important cues remain readable
  with sound, color differentiation, vibration and cosmetic animation disabled.
- This build has synthesized effects and yarn ambience, not an authored soundtrack.
  Separate volume controls operate those actual audio buses.

## Release evidence

Wave 1 (2.3): 20 suites / 683 checks pass, including all 646 pre-wave checks.
Full arcade TypeScript, standalone bundle and JavaScript syntax checks pass.
Source and release are attached to the existing gameplay-polish draft PR.
The same owner-private playable URL is retained.

No supported browser-control skill was available for this milestone, so browser
interaction/visual QA is not claimed. Physical-device verification and human
calibration remain outstanding. In particular, item 47 has an implementation
pass, with portrait/landscape/bright-light validation assigned to Wave 5.
Item 43 separates the audio that actually exists (effects and ambience); adding
an authored music track remains outside this approved wave.

## Wave 2 contracts and evidence

Wave 2 (2.4) implements **6, 8, 17, 34, 36–38 and 49** with small introductions
inside the existing six courses. Larger course expansion remains Wave 3.

- Moving one-way shuttles, lifts and suspended platforms use deterministic,
  eased paths and endpoint dwell. Both bodies ride the same swept support,
  inherit launch momentum, and can drop through. A blocked rider is released
  instead of crushed through a ceiling. Circuit boards, waits, rides and exits
  via copied perception and ordinary inputs; no teleport recovery is added.
- Presses and copper lanes have safe, warning and active phases. The warning
  does not hurt. Shape cues (circle, !, cross), phase bars and full active
  silhouettes remain readable without cosmetic animation. Wind uses arrows
  and shared physics. Active contact retains the existing rescue window.
- Three optional badges modify apex steering, scenery-yarn reach, or coyote /
  buffer windows. All are available in Play options for the next course and
  apply equally to both friends. Buddy range is unchanged. Badges bank course
  and treasure progress, while clean time medals and trails use Original stitch.
- Camera zones blend authored room framing with mandatory player/landing
  visibility guards. Zones are tested down to a 256-world-pixel phone frame.
- Movement evaluation retained a 67 ms fresh-tap wall-jump grace and 3 px slope
  following. Standard apex steering is unchanged; extra steering is opt-in via
  Feather stitch. Ramp geometry uses triangular collision and matching art.
- Authoring CLI measures the real discrete jump arc, gap margin and landing
  width; checks moving-path bounds and headroom, cycle warning/crossing windows,
  checkpoint safety, hazard combinations and phone framing; reports encounter
  density as a review aid. It is not a playability or difficulty oracle.
  `?author=1` shows bodies, hurtboxes, jump arcs, cycle bounds and camera zones.
- Route revision 4 preserves earned progression and medals; stale best-time
  trails and suspended courses are discarded because geometry has changed.
  New checkpoint resumes restore the equipped badge and mechanism tick phases.

Release validation: **21 suites / 724 checks pass**, including all 683 Wave 1
checks and 41 new world checks. Every main and all-spool course route completes
with Circuit without consuming a life across three seeds. Full moving-support
AI input replay is deterministic. All six authored-course audits report no
errors or warnings. Full arcade TypeScript and the standalone build pass.
Browser visual/interaction QA and physical-device validation remain outstanding;
these automated results do not claim measured phone comfort or AAA quality.

## Wave 3 contracts and evidence

Wave 3 (2.5) implements **1–5, 7, 12 and 13** as an authored-adventure pass.
The existing character art, three themes, movement tuning, original courses,
and independent scenery grapple / buddy PULL remain consistent.

| Course | New chapter | Exploration |
| --- | --- | --- |
| Buttonwood Meadow | Rolling Ribbon Garden | Rolling ground, upper friendship weave, Buttonwood Burrow |
| Brassleaf Canopy | The Ring Orchestra | Shared rings, suspended carrier, Brassleaf Nest |
| The Spoolworks | The Bobbin Elevator | Six-tile lift with boarding dwell, belts, Weaver’s Workshop |
| Lantern Threadway | Lanterns to the Sky | Four-stage ascent, streamer breeze, Lantern Attic |
| Two of a Kind | The Friendship Weave | Pads at different heights, spring return, Friendship Nook |
| The Grand Tapestry | The Final Braid | Five-stage ascent, upper archive, shuttle descent |

- Each course adds 64 tiles (384 total). The previous finish becomes a safe
  checkpoint; another loom anchors the final approach. Lower routes rejoin
  upper routes and retain gaps of at most three tiles, with a safe recovery
  shelf below every new gap. Clean-time targets add six seconds for the new
  distance; human calibration remains outstanding.
- Optional matching copper pads weave a permanent one-way bridge. Closed
  pairs no longer distract Circuit, and optional pairs work in courses without
  a mandatory circuit. Two of a Kind puts the pair at different heights.
  Both human players can operate the same pads with the same rules.
- Every course has a curtained pocket and a hidden ribbon exit. The same
  three-loop pink-and-blue loose stitch marks a walk-through entrance; no
  attack, new button or invisible wall is needed. Entering uncovers the room.
  The exit physically rejoins the course; it does not skip a world or unlock
  a separate course. Its stamp requires finding the room first.
- Two discovery stamps per course are banked across completed runs and shown
  on the map and results. They are separate from the existing three medals
  and gold spools. Checkpoint resume restores discoveries and woven bridges.
- The Sewing Circle is a safe, replayable playground available from title and
  map: walking pickups, jump heights, shared rings, independent PULL, a soft
  dip, duet pads, lift and springs. It has no enemies or damage hazards, always
  permits retries, does not submit scores, and preserves the adventure resume.
- Circuit answers elevated pads via the platform graph, prefers stairs to an
  optimistic swing when answering a switch, waits for a real landing, and
  replans after a missed landing. Rope routes cannot promise a shelf far above
  their anchor. All actions still pass through InputState; no agent state
  writes or teleport recovery were introduced.
- Authoring checks now cover bridge pairs/clearance, secret bounds and footing,
  room/exit dependencies, and hazard-free practice. Route revision 5 keeps
  earned course rewards but discards outdated trails and suspended layouts.

Release validation: **22 suites / 807 checks pass**, including the 724 Wave 2
checks. All six main routes and all-spool + weave + room + exit routes finish
with Circuit without a life loss across three seeds. Input-tape replays match;
all six exploration resumes restore their bridges and discoveries. Practice
finishes safely with Circuit across three seeds. All seven area audits, arcade
TypeScript, standalone build, JavaScript syntax and diff whitespace checks pass.

Cloud-browser checks cover title/practice navigation, on-screen movement,
walking pickups, pause, and restoring a saved adventure after visiting practice
(with its four collected buttons intact). No game-script console errors were
observed; the browser extension reported unrelated metadata errors. This is
not physical-device, multi-touch comfort, performance, or human difficulty QA.

## Companion refinement · 2.5.1

Requested after Wave 3: calmer, more intentional everyday behavior while
retaining Circuit's character and partnership mechanics. Wave 4 follows in the combined 2.7 release below.

- Starting or reversing a walk no longer triggers a false obstacle hop.
  Obstruction recovery requires eight consecutive blocked movement ticks.
- An eight-pixel follow spacing band prevents constant start/stop readjustments.
  Ordinary jumps do not redirect Circuit toward a temporary airborne destination.
  Landed shelves, shared rings and explicit switch goals still trigger climbing.
- A dangerous descent prompts earlier braking, held until landing rather than
  alternating directions. Jump planning checks timed-lane landing safety.
- Rescue and manual PULL retain immediate priority. Independent yarns, seeded
  personality, course geometry, movement tuning and route revision 5 are retained.

Validation: **23 suites / 839 checks pass**. New input-driven scenarios cover
walking/stopping, harmless human jumps, a required obstacle hop, turning back,
settling, replay equivalence and immediate help, across three seeds and both
directions. On the original flat-ground probe, unnecessary jumps fall from six
to zero; seven human hops also provoke zero unnecessary companion jumps, down
from seven. The required obstacle still produces one hop. All six main routes
and all-spool/weave/secret routes still complete without losing a life across
three seeds. Full arcade TypeScript and the standalone bundle pass. Automated
evidence does not establish phone comfort or subjective play feel.


## Waves 4 and 5 · 2.7 release

Wave 4's encounter pass and the user-requested mobile touch repair are shipped
together. **9–11, 29, 30** are implemented. The software side of **46** and final
checks for **38, 40, 42, 47** are implemented; physical device results are not claimed.

### Encounters and life

- Patrol scissor bugs keep their existing role. Brass-capped sentries in The
  Spoolworks and Mending Room stand still for a 45-tick warning, commit to a
  bounded charge, then rest for 90 ticks. Symbols and progress bars explain
  intent without sound, flashing or color alone.
- Moths warn for at least 36 ticks before biting exposed scenery yarn. Releasing
  during the warning avoids the bite. The independent buddy line is unchanged.
- Distinct enemies stomped in one airtime build a chain, capped at nine. Landing
  or unraveling clears the live chain. Best chains persist; only the best chain
  gives a bounded casual-score bonus, with no farmable life-thread reward.
- The optional **Mending Room** has a bypass above its enemy approach and an
  original cooperative **Tanglekeeper** encounter. Two distinct bodies occupy
  tension handles; either player holds PULL for 42 ticks to open the shell.
  Jump on its brass cap to loosen a knot. Three knots open the home loom and
  earn the Mender's crest. The warning ribbon and active hurtbox coincide.
- PULL on a handle tensions the shell without hauling the arriving partner away.
  Circuit takes the other handle, waits safely for the sweep and remains braced
  during the attack. Rescue still has priority. Hold mode remains an explicit
  hold command; return to Follow for automatic handle assistance.
- An opening lasts six seconds. Missing it restarts a warned cycle. Retries keep
  loosened knots, and the optional room always allows retries. It neither gates
  the six-course adventure nor overwrites its suspended checkpoint.
- Expressions react to success, strain and danger. Rare safe-idle habits animate
  Circuit's antenna check and Stitch's pack adjustment, with no AI input changes.
  Flowers lean when brushed; textile fringes ripple after nearby impacts.
  Reduced effects disable cosmetic motion; celebrations never lock controls.

### Mobile input repair

The reported stuck/highlighted controls had a concrete cause: direction dragging
used the nearest arrow even outside the pad. The adapter now has an actual neutral
zone. Sliding between arrows still works; moving away stops steering. Action
buttons allow 18 px of thumb drift, then cancel until a new touch begins.

Pointer ownership survives multi-touch, duplicate IDs and failed capture. Window
release, lost capture, cancellation, last-touch fallback, rotation, resize, blur,
backgrounding and disposal all clean up active input and highlights. Canceled
YARN does not become an unwanted release tap. Canceling one finger never releases
another finger or a keyboard owner. Normal taps still survive between physics ticks.

Gameplay buttons and their children suppress native selection, callouts and tap
highlight. Touch focus cannot masquerade as a held control; keyboard navigation
restores visible focus. Menu scrolling and native form controls remain available.

**Pause → Device check** provides a bounded local report: frame intervals, game
JavaScript time, input-event-to-draw time, simulation catch-up and pointer count.
Copying is explicit; no report is uploaded. These observations exclude physical
input/display latency, GPU timing, battery and thermal measurement. No speculative
quality reduction changes the artwork or simulation. Empty-event frames skip
unneeded presentation snapshots.

### Evidence and remaining gates

- **25 suites / 924 checks** pass, including all 839 pre-wave checks.
- Six full Tanglekeeper routes (three seeds × AI / two-human inputs) finish with
  zero deaths. Recorded inputs reproduce identical state; no route uses teleports.
- Tests cover missed openings, simultaneous stomps, knot retention, invalid saves,
  chain reset, sentry warning/rest, moth warnings/release, authoring validation,
  bounded presentation-only reactions, and touch ownership/interruption cases.
- Arcade TypeScript, standalone build, JavaScript syntax and whitespace checks pass.
- Cloud browser checked the optional-room entry, enemy approach, practice controls,
  held-button release, slide-off cleanup, pause and local device-report UI.
  Browser pointer tests are not real multi-touch or physical phone performance data.
- Route revision remains 5; existing exploration rewards and compatible saves stay.

The physical-device matrix and exact acceptance steps are in
`YARNBOUND-DEVICE-QA.md`. Do not mark hardware performance, battery, thermals,
portrait/landscape touch comfort or bright-light readability complete until those
checks are run on actual iPhone and Android devices. PR remains draft for that QA.

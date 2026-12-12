# Stitch & Circuit: Yarnbound

The [mobile release candidate](./YARNBOUND-RELEASE-NOTES.md)
builds as an independent cabinet. See the [port plan](./YARNBOUND-PORT-PLAN.md)
for the build, test commands and integration gates. The standalone build opens Yarnbound directly. See the [Evergreen review](EVERGREEN.md) for Endless Weave and the current tests.

## Design

Six authored courses and a safe Sewing Circle playground introduce hopping, optional high routes, springs,
belts, moths, and paired circuit finales. Every required gap is at most three
tiles. The high routes contain three golden spools per course.

Adventure allows unlimited checkpoint retries. Challenge starts with five
shared life-threads. A course awards three persistent goals: finish together,
collect all three distinct spools across completed runs, and finish within the course par without
re-stitching. Goals can be earned on separate runs. Progress, best times and
preferences are stored on this browser; there is no cloud-save service.

The six courses are Buttonwood Meadow, Brassleaf Canopy, The Spoolworks,
Lantern Threadway, Two of a Kind and The Grand Tapestry. Finishing opens the
next course; the map supports replaying earlier ones.

## Controls

| Action | Touch | Player 1 keyboard | Player 2 keyboard | Gamepad |
| --- | --- | --- | --- | --- |
| Move | Left/right buttons; slide between them | Left/right arrows | J/L | Stick or D-pad |
| Jump | Hold JUMP for height | Space | I | A |
| Yarn | Tap to latch or unlatch. Hold to reel, lift to release | X | P | X |
| Pull partner | Automatic buddy line. Hold Yarn at the two handles | C | U | B |
| Drop through | Swipe down on Jump while standing still on a thin shelf | Down + jump | K + jump | Down + A |
| Pause | Pause button | Escape | Enter (Escape also works) | Start |

These are defaults. **Play options → Keyboard & controller bindings** remaps
every action for either player. Conflicts swap bindings.
Escape remains a recovery shortcut. Prompts follow the current bindings.

Two independent lines keep co-op compatible with platforming. Each player has
an aimed ring grapple; a separate shared buddy line connects the pair within
12 tiles when there is a clear route. Pulling is automatic on touch. The optional keyboard and gamepad Pull binding winches the other body without
releasing or redirecting the ring grapple. Letting go stops manual hauling.
Both players have the same input and physics, including in local co-op.

The buddy line stays slack during ordinary movement. A nearby player with
solid footing or a ring can automatically catch a friend falling below a pit
lip. It lifts around the lip before pulling sideways, uses bounded corrections
swept against solid terrain, and relaxes after the friend is safe. It cannot
pull through a wall or water, drag its rescuer off their footing, or haul a
partner who is holding their own scenery anchor. Separated players reconnect
when they are back within reach. No positions are teleported by the agent.

Sliding from Yarn onto Jump or jumping while suspended from a pin gives an
upward sling and releases only the grapple. If you slide just before the line
reaches a ring, keep the same thumb on Jump. The existing jump buffer carries
the slide through the catch. Lifting before the catch cancels that early sling.
Steering forward preserves momentum. Steering against it brakes.
The buddy line remains available during the sling.
Assisted aiming highlights an unobstructed ring within actual yarn
reach. The touch controls use per-pointer capture and source-aware button
states, preserve taps between physics ticks, and clear on blur/cancel/unmount.
Tap Circuit to wait or follow. Swipe from Circuit to send them to a shelf.
A tap on the off-screen marker recalls the partner. Hold Jump for height or
jump from a waiting partner’s helmet. Play options offer mirrored controls,
tap-to-reel, sound captions, larger text, calmer effects, assist badges,
a hidden clock and a clean-run ghost. Circuit is the default partner. Local
co-op uses a shared keyboard or two gamepads. Private duets use the
[room server](./YARNBOUND-PORT-PLAN.md).

## Endless Weave

The release notes cover [the seeded run, chain scoring and patch gifts](YARNBOUND-RELEASE-NOTES.md#new-in-endless-weave).
The independent game is under `yarnbound/`. Use `npm test` and `npm run build` there.

## Historical notes

The versioned sections below describe prior builds. Follow the controls above
and the current port plan for the release candidate.

## Version 2.7 · Encounters, personality and mobile reliability

Wave 4 and the final software-validation pass ship together. The optional
**Mending Room** on title/map introduces the Tanglekeeper: occupy both handles,
hold PULL to loosen its shell, then jump on top. Circuit takes the opposite handle
in Follow mode. Three knots earn a persistent Mender's crest. The room allows
unlimited retries, retains loosened knots and preserves your adventure resume.

Brass-capped sentries visibly wind up, charge and rest; moths warn before snipping
scenery yarn. Consecutive enemy stomps reward a bounded chain record. Characters
react with expressions and occasional safe-idle habits; nearby cloth and flowers
respond to movement. Cosmetic reactions never alter Circuit's decisions or physics.

Touch controls now enter neutral when a thumb leaves the pad. Sliding away from
an action cancels it without an accidental yarn release. Capture loss, rotation,
backgrounding and mixed input sources cleanly release the right controls. Native
touch highlights, text selection and long-press callouts are suppressed on play
buttons; keyboard focus remains visible. A ready YARN ring and a latched CLIMB
state still have intentional state indicators.

**Pause → Device check** lets a phone playtester copy local frame and input timing
observations. Nothing is uploaded. Physical-device comfort, display latency,
thermal and battery results still need real hardware; see `YARNBOUND-DEVICE-QA.md`.
Existing route revision 5 progress and adventure resumes remain compatible.

## Version 2.5.1 · A more deliberate Circuit

Circuit walks out of a standstill instead of treating it as a blocked path.
He confirms an obstruction over eight physics ticks before using a recovery
hop; planned gap jumps and assistance still respond immediately. A small
start/stop spacing band lets him settle beside Stitch without constant shuffling.
Ordinary airborne jumps no longer become climbing destinations: Circuit follows
horizontally until Stitch lands or grabs a ring. Elevated switches remain explicit
goals. He brakes earlier before a dangerous landing and finishes that decision
instead of alternating between chasing and dodging. Before hopping toward a
timed lane, he checks whether the landing will still be safe.

Shared-ring climbs, obstacle hops, PULL, rescue priority and seeded personality
remain. There are no new character, physics or course changes, and route revision
5 preserves current progress, trails and checkpoint saves. This is companion
polish after Wave 3; the encounter pass follows in 2.7.

## Version 2.5 · Wave 3: authored adventure

Each of the six courses now has a second chapter, adding 384 tiles altogether.
Explore permanent friendship bridges, higher stair routes, hanging carriers,
a taller lift and a final shuttle descent. Lower paths remain forgiving and
rejoin the upper routes. The former finish looms now save checkpoints.

Look for a loose three-loop pink-and-blue thread: it marks a soft curtain you
can walk through. Every course contains a hidden pocket and a ribbon exit that
rejoins the adventure. Two discovery stamps are banked on completed runs,
separately from gold spools and medals. Exits require discovering their room.
Matching copper pads weave paths permanently; Circuit answers optional and
vertically separated pads using the same movement inputs as a human.

**The Sewing Circle** on title/map offers safe practice for jumps, rings,
PULL, a recovery dip, cooperative pads, lift and springs. It preserves your
adventure resume, does not submit scores, and always allows retries.

Route revision 5 retains earned rewards and replaces old trails/resumes whose
geometry is no longer current. New resumes keep secret stamps and woven paths.
See `YARNBOUND-WAVES.md` for the course-by-course changes and acceptance evidence.

## Version 2.4 · Wave 2: world foundations

Moving platforms now carry either partner and preserve momentum on a jump.
Try the hanging stitch in Brassleaf Canopy, the elevator in The Spoolworks,
and the shuttle in The Grand Tapestry. Their paths have endpoint dwell for
boarding together. Circuit can board, ride, step off and wait at cycle hazards
using its normal input contract. PULL and ring yarn remain independent.

Buttonwood Meadow introduces a walkable slope. The Spoolworks adds a press,
Two of a Kind adds a copper current lane, and Lantern Threadway adds a breeze.
Circle means safe, ! is a harmless warning, and a cross marks active danger.
Phase bars show time remaining. Wind has direction arrows. No essential cue
requires sound, color alone, or a cosmetic flashing effect.

Play options → Adventure preferences offers three badges for the next course:
Feather stitch (25% more apex steering), Long spool (two extra scenery-yarn
tiles), and Sure footing (+50 ms coyote time and jump buffer). Each applies to
both friends. Original stitch retains standard movement and clean-time goals;
other badges retain exploration rewards but cannot replace clean times/trails.
The buddy line keeps its existing reach. Badges are available without grinding.

Fresh-tap wall jumps have 67 ms of grace after leaving a wall. Slope following
snaps by at most 3 px at ordinary speed; it never steps up whole tile walls.
Standard apex control stays unchanged. Authored camera zones preview the lift
and shared finales while preserving the primary player's landing room on phones.

For course authors, run from `apps/arcade`:

```sh
node --import tsx scripts/audit-yarnbound.ts
```

This emits measured jump range/apex, gap and landing margins, encounter density,
and findings for unsafe moving paths, timing, checkpoints, hazard combinations
and phone camera coverage. Errors set a nonzero exit code. Open the game with
`?author=1` for collision/hurtbox outlines, an ordinary running-jump arc, and
mechanism/camera bounds. These are diagnostic tools, not a complete level editor.

Route revision 4 retains earned courses, spools and medals while removing old
route ghosts and suspended runs. Current resumes include the badge and restore
moving-platform and hazard phases at the saved simulation tick.

41 new world checks bring the total to 21 suites / 724 checks. All six courses'
main and optional three-spool routes still complete with Circuit across three
seeds without losing a life. Browser visual QA and physical-device validation
are pending. The small introductions here establish mechanics for Wave 3's
larger course expansion; they are not the final campaign redesign.

## Version 2.3 · Wave 1: control and continuity

The approved five-wave scope is tracked in [YARNBOUND-WAVES.md](YARNBOUND-WAVES.md).
This milestone implements items 27, 33, 39, 40, 42–45 and the first readability
pass for 47. It retains the existing movement constants and six course layouts.

- Touch controls can be dragged, sized from 44–96 CSS pixels, spaced, faded, or
  reset. Sliders provide a keyboard alternative to dragging. Portrait and landscape
  layouts are separate; rotate the device to edit each. Safe bounds are reapplied
  after resizing; overlapping targets show a warning. Automatic layout remains available.
- High contrast separates the background, outlines walkable surfaces and buttons,
  and strengthens HUD text. Yarn strain, blocked pulling, rescue windows, bracing
  and brief protection have text and shape cues. Optional captions cover important sounds.
- Audio has independent effects and yarn-ambience buses. There is no authored
  music track in this milestone. Optional, rate-limited vibration uses feature
  detection; unsupported devices retain all visual feedback. Pausing cancels pulses.
- Particles, parallax, glow/flashing emphasis and camera lead have separate settings.
  The calmer preset suppresses particles, parallax and cosmetic animation. Cosmetic
  preferences do not alter the simulation or enemy timing.
- Checkpoint resume saves on pause, page hide, major progress events and every five
  seconds of play. Reopening offers **Resume [course]** on the title screen. Both
  partners return to the last safe loom; collected objects, circuits, elapsed play
  time, mode and retries survive. Enemies restart. Browser storage must be available;
  this is a device-local save, not a cloud save.
- Resumed runs can complete courses and bank spools, but cannot earn clean speed
  goals, replace personal-best times, or record a ghost. Arcade metadata marks the
  result as resumed and remains casual/client-reported.

The 37 new checks exercise binding conflicts and corrupt preferences, narrow-screen
control bounds, checkpoint validation and restoration, safe save copies, resumed
record eligibility, haptic cancellation/throttling, readable state cues, and the
actual remapped gamepad adapter. Existing route and determinism checks still pass.
Browser interactions, real-device readability and vibration have not been measured.

## Version 2.2 gameplay refinement

This pass applies the supplied *Reverse-Engineering Fun in 2D Platformers*
analysis: preserve expressive verbs, teach before demanding execution, offer
recovery lanes, keep failure cheap, and separate exploration from speed.
Stitch and Circuit's character art, textile palette, and two-line partnership
remain unchanged. This is a focused quality pass on the six-course game, not
an assertion that automated tests establish AAA production quality.

- Head-corner correction is limited to three logical pixels while rising;
  centered ceiling hits still block. Belt velocity transfers into jumps,
  stomp rebounds survive releasing JUMP, and down+jump only drops through
  one-way stitches instead of creating a delayed jump on solid ground.
- Early Meadow dips and Canopy's high-route return have safe recovery beds.
  Button arcs describe jumps; short rises add rhythm; upper Spoolworks and
  Two of a Kind transitions have reachable stepping shelves. Checkpoints
  sit after phrases instead of uniformly dividing the course width.
- Circuit reels up shared rings, slings onto reachable upper shelves, descends
  when Stitch takes the lower route, and sees a safe bridge above needles as
  safe footing. It anticipates scissor bugs and brakes descending side
  approaches instead of drifting into their blades. Intentional waiting no
  longer triggers an automatic unstick jump. All actions still use InputState.
- Pause offers **Retry from checkpoint** separately from restarting a course.
  Both friends and ropes reset; collected treasures and elapsed time remain.
  The action counts as one retry and costs one shared thread in Challenge.
  Unravel presentation is 24 ticks rather than 45; the rescue window is intact.
- Gold spool pickup uses the same visible-body interaction convention as
  buttons. Collection persists per spool across completed runs. The results
  screen, map, and HUD distinguish the collection from this run's pickups.
- Optional best clean-run trails use bounded, validated position samples,
  interpolate at presentation time, and never participate in physics. Trails
  are local, solo-only, and capped at three minutes. Old earned goals remain;
  old-layout best times cannot block new-route records.
- The camera has a vertical dead zone for ordinary hops, quicker downward
  tracking, and a wider minimum phone view. Reduced effects also stop backdrop
  parallax. A highlighted ring and faint shot guide share the input/AI
  obstruction checks. The YARN button shows CLIMB while latched.
- Gamepad Start has an independent edge latch, preventing held Start from
  repeatedly toggling pause. Multiple simultaneous Start presses coalesce.
  Pointer cancellation also stops a toggled pull.

Pars are 22 / 24 / 24 / 26 / 30 / 32 seconds. These are deliberately generous
relative to scripted runs, not measured human difficulty targets. The acceptance
controllers finish the main routes in about 12–18 seconds and all-spool routes
in about 13–22 seconds. Human playtests should tune these thresholds and the
next content expansion; adding empty distance would not improve the courses.

## Earlier shell integration

- `client/yarnbound/game.ts`: framework-independent mount/dispose lifecycle,
  fixed-step loop, menus, local progression and casual result callback.
- `client/yarnbound/progress.ts`: save validation, distinct spool collection,
  record migration and bounded best-run trails.
- `client/yarnbound/input.ts`: touch/keyboard/gamepad input, shared action
  interpretation and assisted targeting.
- `sim/yarn/buddy.ts`: independent buddy line, safe catch detection and winching.
- `client/yarnbound/render.ts`: responsive camera, textile terrain, brass
  hardware, particles and parallax backdrop.
- `client/yarnbound/knitbit.ts`: articulated character art and visual yarn sockets,
  based on the owner-provided Stitch and Circuit reference sheets.
- `levels/yarnbound.ts`: course geometry and movement tuning.
- `client/YarnboundCabinet.tsx`: arcade session adapter. Reports one completion
  per session, with `clientReported`, version, course and rules metadata.
- `client/yarnbound/standalone.ts`: phone preview using the same game source.

The deterministic simulation still runs at 60 Hz and owns all physics. Circuit
only emits `InputState`; its WorldView is copied. New spring, spool and sling
mechanics run in the simulation. Yarnbound sweeps rope position corrections
against solid terrain. Agent fixes release a completed rescue, hop to lift a
partner over a lip, close up at the finish, and correctly answer an occupied
terminal even when approaching through the human's position. Circuit now keeps
its chosen jump direction and holds the rising arc even inside follow spacing,
uses platform waypoints to change height, and uses the buddy winch for rescues
without giving up its own ring. In Follow, Lead and Save modes, Circuit releases
its own ring when you hold PULL to haul it. Hold mode keeps its deliberate anchor.
Normal rising jumps do not trigger rescues.

Also fixed: duplicate shared-button collection, normalized landing audio and
dust thresholds, post-rescue grace, and the legacy required-circuit renderer
initialization. New course fields are optional on legacy LevelDef data.

## Earlier build and checks

Use the existing app dependencies and lockfile:

```sh
cd apps/arcade
npm ci
node --import tsx src/arcade/stitch/tests/runAll.ts
npx tsc --noEmit
node scripts/build-yarnbound-preview.mjs
```

The standalone output is `dist/` at the repository root. Serve it as static
files. The normal arcade continues to use its existing Next.js build.

Validation includes the original 484 checks, new behavioral checks for the
mobile input state, spring launch, unique pickup, retries, assisted aiming,
sling release, malformed storage, and main-route completion with Circuit
across three deterministic seeds per course. Recorded new-course inputs replay
to the same state and outcome. These are headless simulation and compilation
checks; physical iPhone/Android gameplay QA remains to be done.
The 2.2 suite adds full optional-route traversal of all 18 spools across three
seeds, zero-death main and optional route assertions, shared ring climb and exit,
bridge following, checkpoint reset/accounting, movement corner cases, gamepad
pause debounce, toggle pull cancellation, save merging and trail validation.
The 25 suites contain 924 checks, including all 484 legacy checks. TypeScript
and standalone bundle syntax are checked separately. Wave 3 adds full secret
route/bridge completion and resume checks, plus safe practice traversal. Cloud
browser navigation, on-screen movement, walking pickups, pause, practice and
adventure resume were checked. Phone hardware and human difficulty calibration
remain outstanding.

Before a broad release, test portrait and landscape on physical iPhone/Android
hardware, frame pacing and thermals on a midrange phone, simultaneous thumb
inputs, tutorial comprehension with newcomers, and replay motivation with
experienced players. These are validation needs, not promised measured results.

The buddy regression suite drives actual input sampling and projectile flight
for both players: simultaneous ring/pull, release independence, both bodies
crossing a pit by sling and haul, full-state replay, automatic catches with
stable rescuer footing, safe release, wall/range limits, natural ground and
helmet pickups, elevated rewards, and ring shots passing the companion.

## Art and performance

The world backdrop in `public/stitch-yarnbound/world.webp` is original artwork
generated for this game on 2026-09-06. The characters, terrain, yarn, hazards and
hardware are procedural Canvas artwork. Character art follows the owner-provided
reference sheets: Stitch has pink knitting, warm ivory explorer armor, a compass
breastplate, yarn tuft, teal spool hubs and a brown strapped backpack. Circuit
has baby-blue knitting, brushed silver panels, a cyan visor and antenna,
a circuit breastplate and a vented battery pack. Circuit is rendered at 80% of
Stitch's height with the same foot anchor. Both retain the shared collision
bodies and input contract; the art has no simulation side effects.

Walking articulates their yarn limbs, gloves and armored boots. Jumping raises
the arms, landing compresses the pose, crouching lowers it, and each active yarn
strand feeds from the waist spool through a hand aimed toward its real endpoint.
The grapple chain blends into that hand without changing physics; the separate
buddy line uses a pink/blue braid between the waist spools. Pink and blue
yarn colors remain consistent from body to spool to strand. The title screen
uses the same models with gentle idle movement; reduced motion freezes cosmetic
cycles. No Nintendo assets, levels,
audio or code are included. Existing procedural WebAudio supplies the effects.
The backdrop is approximately 207 KB; rendering caps device pixel ratio at 2,
culls terrain columns and caps particles at 120, 48 in battery saver or zero with reduced motion. Calmer effects respect
the device preference and can be enabled manually.

## Repository target

The initial recreation was included in 48a00a1. The release branches stack
on 3f4bbc4. Main has separate history and hosts the cabinet over the
bridge. See the [port plan](./YARNBOUND-PORT-PLAN.md).

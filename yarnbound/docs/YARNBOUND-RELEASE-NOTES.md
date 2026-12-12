# Stitch & Circuit · Yarnbound mobile release candidate

**For branch review.** The game, tools and reports are on
`codex/yarnbound-evergreen`. No production catalog entry has changed.
The [port plan](YARNBOUND-PORT-PLAN.md) includes the exact launch commands,
the integration test against main and the owner approval gates.

## Open the review build

Unzip `Yarnbound-Evergreen.zip` and run the following from the folder
containing index.html. Visit `http://127.0.0.1:4317/` on that computer.
Serving the files over HTTP lets the browser load ES modules and install
the service worker on localhost.

```sh
python3 -m http.server 4317 --bind 127.0.0.1
```

For a source checkout use Node 24 and run

```sh
git clone --branch codex/yarnbound-evergreen https://github.com/patpolzin/stitch-and-circut.git
cd stitch-and-circut/yarnbound
npm ci
npm test
npm run dev
```

The room preview opens at http://127.0.0.1:4318/. The [measurement report](EVERGREEN.md)
covers phone emulation, first play, route checks and known limits.

## New in Endless Weave

- Pick a shuffled seed or follow a route link. Six openings and six
  endings give 36 pairings before the deck reshuffles. The middle ring,
  spool arc, timing and hazards shift with the seed. Every fifth stretch
  has an easier opening.
- Land a swing, jump from a helmet, stomp a sentry or find a secret.
  Link moves within six seconds to raise the multiplier up to ×5.
  Circuit can catch a slip. Losing your one thread ends the run.
- At a loom choose a movement goal or a more valuable exploration goal.
  Missing the goal costs only the bonus. One continuation saves between
  stretches. Completing a stretch in another run replaces that slot.
  Your adventure checkpoint stays separate.
- Collect two wardrobe buttons per new pairing. Wild iris yarn unlocks
  at six patches, Bluebird paint at 18 and the All together scarf at 36.
  Each is a cosmetic gift. The five best route scores stay on this device.
  Sharing a link sends the starting seed only.

## Start with Buttonwood Meadow

Steer with your left thumb. Tap Jump for a hop or hold for height. Near a
brass ring, tap Yarn to park the line. Jump to sling from it or tap Yarn
again to detach. Slide from Yarn onto Jump for a quick sling. Hold Yarn to climb and lift to let go. Swipe down on Jump
while standing still to drop through a thin shelf.

Walk into the shallow dip after the first stretch of Meadow. Watch Circuit's
antenna on the catch. Steer through the landing. Tap Circuit to wait, jump
from the helmet, then tap again to follow. Swipe from Circuit to a landing
to send them ahead. The catch depends on reach, clear yarn and a secure
partner. Adventure gives unlimited checkpoint retries.

The Play options menu includes mirrored and adjustable touch layouts,
tap-to-reel, larger text, sound captions, high contrast, calmer effects,
a 30 fps mode and an assist badge that extends jump buffering and ledge
grace by 50 ms. Sound and visual cues work without vibration.

## What waits off the low path

- Carry a spool, a sky thread or a secret through a finish to learn the
  pattern for that course. Read Pip’s letter and visit the village. Nettle
  has lost two letters and Luma wants the night sky back.
- Explore six courses with powered rides, hidden rooms and ribbon exits.
  In the Mending Room stand at opposite handles, hold Yarn and jump onto
  the loosened shell. Three knots reveal the crest. The Grand Tapestry
  brings the friends back to the Circle.
- Race a clean trail or choose a harder remix. The UTC daily rotates
  courses and changes its obstacle weekly. The first start on this device
  counts even if interrupted. Further attempts are practice. Daily and
  remix runs leave the adventure checkpoint intact.
- First course clears pay ten buttons each. Pip’s wardrobe lists costs
  before purchase. Solstice rewards use lifetime earnings, so spending
  preserves progress. Paint, yarn, knit patterns and hats are cosmetic.
  Cash checkout is disabled. There is no payment provider or model service.

## Ways to play

Use the standalone build on localhost or HTTPS. Load once online and allow
the service worker to install before trying offline solo. Backgrounding
pauses play. The adventure resume starts at the saved checkpoint. Saves
stay on the same browser and origin. Two tabs share unlocks and the daily
reservation uses Web Locks where supported.

Local co-op uses two controllers or a shared keyboard. For a two-phone test,
run the room preview bound to the computer's private IPv4 address on a
trusted LAN. Both phones open that address on port 4318. Choose **Pair
phones**, a course and either role. Share the invitation privately. The
server steps both seats. Leaving ends the duet. There is no reconnect or
public matchmaking. The offline ZIP alone has no room server.

## Evidence and release gates

Read the [journey comparison](YARNBOUND-JOURNEY.md), [frame report](YARNBOUND-PERFORMANCE.md)
and [owner checklist](./YARNBOUND-DEVICE-QA.md). A scripted
player cannot report enjoyment. Hold public release for real newcomers,
physical iOS and Android, JS frame spikes, origin and storage checks, and
a decision on the remaining worker, renderer and level migration. Public
rooms also require identity, persistence, reconnect and network testing.

For automation, call `window.render_game_to_text()` to read the JSON state.
`window.advanceTime(ms)` switches solo play to fixed steps and keeps any
fractional tick. Call `window.resumeRealtime()` to restore the live clock.
Rooms always follow server ticks. After a local run ends, use
`await window.verifyYarnboundReplay(matchId)` to replay its IndexedDB
recording in a worker. A matching hash alone cannot authenticate a score.

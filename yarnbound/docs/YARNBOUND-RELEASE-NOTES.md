# Stitch & Circuit · Yarnbound mobile release candidate

**For private review.** The game, tools and reports are on
`codex/yarnbound-release`. No production catalog entry has changed.
The [port plan](YARNBOUND-PORT-PLAN.md) includes the exact launch commands,
the integration test against main and the owner approval gates.

## Open the review build

Unzip `Yarnbound-offline.zip` and run the following from the folder
containing index.html. Visit `http://127.0.0.1:4317/` on that computer.
Serving the files over HTTP lets the browser load ES modules and install
the service worker on localhost.

```sh
python3 -m http.server 4317 --bind 127.0.0.1
```

The Git bundle includes all fourteen local phase branches and their feature
history. The default checkout below selects the completed review branch.
Keep the separate main checkout available for the integration test.

```sh
git clone --branch codex/yarnbound-release Yarnbound-branches.bundle yarnbound
cd yarnbound/apps/arcade
npm ci
npm run build:yarnbound
```

## Start with Buttonwood Meadow

Steer with your left thumb. Tap Jump for a hop or hold for height. Near a
brass ring, tap Yarn to park the line. Jump to sling from it or tap Yarn
again to detach. Hold Yarn to climb and lift to let go. Swipe down on Jump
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

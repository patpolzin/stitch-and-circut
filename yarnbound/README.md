# Stitch & Circuit · Yarnbound

Steer Stitch through six knitted worlds with Circuit. Start in **Buttonwood
Meadow** or pick **Infinite Tapestry** to choose routes and temporary patterns.
Classic **Endless Weave** remains available on the title screen.
This is the home of the TypeScript game. The existing Flutter prototype in
`../game` has separate code and saves.

## Run locally

Use Node 24 and npm. From this directory, run

```sh
npm ci
npm test
npm run dev
```

Open [the local game](http://127.0.0.1:4318/) for adventures and private duets.
For a static, offline-capable solo build, serve `dist` on its own origin
after `npm run build`.

```sh
python3 -m http.server 4317 --bind 127.0.0.1 --directory dist
```

Try [route PEARL](http://127.0.0.1:4317/?weave=PEARL) to race the same course
twice. A jump into the golden spool in the middle of the course can complete
a three-move chain. The bonus counts if you reach the loom. Load the
[plain root](http://127.0.0.1:4317/) online once to install offline support.
Changing the port or browser creates a separate save.

## Play

- Move with the arrows. Tap Jump to hop, hold for height.
- Tap Yarn at a highlighted ring, hold to reel, lift to release. Slide
  directly onto Jump to sling. A short tap leaves the line attached until
  you jump or tap again. On a handle, Yarn becomes Tug.
- Tap Circuit to wait or follow. Swipe from Circuit to a shelf, then jump
  from the helmet. You can steer through a catch.
- With no lit ring, hold Yarn for a beat. Release while running for a
  slingshot, beside a braced friend for a toss or further apart on level
  ground for a bridge. Jump off the bridge for extra height. Hold Yarn
  while descending for a parasol. Practice from Circle → Playground.
- Visit the village for stories and patterns. Try on a piece in Wardrobe
  before spending earned buttons. Map opens the daily run, time trials,
  remixes and Mending Room.

See [controls](docs/YARNBOUND.md), [review evidence](docs/TAPESTRY.md),
[release notes](docs/YARNBOUND-RELEASE-NOTES.md), [device QA](docs/YARNBOUND-DEVICE-QA.md)
and [hall integration](docs/YARNBOUND-PORT-PLAN.md). All player progress
stays local. The room preview is for loopback or trusted private Wi-Fi.

## Source

The starting game came from `cutstone-arcade` at `ccdb05c`. The independent
build uses `src/arcade/stitch` for simulation, levels, client, rooms and
tests. The included cabinet bridge keeps the hall contract testable.
Build from a clean checkout for distribution and keep `NOTICE.txt` with it.

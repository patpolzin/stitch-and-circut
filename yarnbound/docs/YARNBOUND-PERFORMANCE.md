# Phone profile frame audit

Chromium on Linux, Pixel 7 and iPhone 14 emulation. Cold browser context,
service worker blocked, CDP network at 80 ms latency and 4 Mbps down.
From apps/arcade run scripts/yarnbound-perf.cjs with Node, Playwright,
CHROMIUM and BOTH=1 against the standalone server on 4317. Synthetic pointer
presses, 6.5 seconds on Meadow per row. First play includes the Playwright
tap. All figures in ms. p95 uses the in-game rolling frame samples.

| Profile | Tier | First play | Frame median / p95 | JS median / p95 | Input to draw p95 | Frames >34 ms |
|---|---|---:|---|---|---:|---|
| Pixel 7 | before | 1740 | 16.7 / 16.8 | 1.5 / 3.4 | 16.7 (5 samples) | 3 / 373 |
| iPhone 14 | before | 1700 | 16.7 / 33.3 | 1.9 / 4.4 | 18.0 (5 samples) | 8 / 362 |
| Pixel 7 | 60 | 1737 | 16.7 / 16.8 | 1.7 / 3.2 | 17.3 (5 samples) | 3 / 372 |
| iPhone 14 | 60 | 1447 | 16.7 / 33.4 | 1.9 / 6.0 | 22.5 (5 samples) | 9 / 329 |
| Pixel 7 | 30 | 2054 | 33.3 / 33.4 | 1.6 / 4.3 | 32.8 (5 samples) | 3 / 201 |
| iPhone 14 | 30 | 1449 | 33.3 / 33.4 | 1.7 / 3.9 | 33.6 (5 samples) | 1 / 200 |

One run per configuration while other checks ran on this host. Small changes
may be noise. The iPhone profile missed frames at 60 fps even with JS under
budget at p95. This does not certify 60 fps, JS maxima, a physical device,
Safari, input-to-photon latency or thermal behavior. Each input row includes
five samples. Rerun on hardware before choosing the default tier.

Six 4× padded atlas cells use 384 KiB per visited theme. Renderer-only
210-frame medians went from 1.3 to 0.8 and 1.3 to 1.1 ms respectively.
Particle caps are 120, 48 in battery saver and zero with reduced motion.
Battery saver skips WebGL lighting and draws at 30 Hz. Physics stays at 60.

## Release candidate · 19f0e5f

Repeated the same four cold launches after adding peak JS timing. The wall
clock around each play callback includes simulation, DOM work, canvas drawing
and any synchronous browser stalls. It excludes asynchronous rendering work.
Five input samples per row. All four runs recorded zero catch-up cap hits.

| Profile | Tier | First play | Frame p95 | JS p95 / peak | Frames over 10 ms JS | Input p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Pixel 7 | 60 | 1660 | 16.8 | 3.5 / 41.9 | 6 / 373 | 23.1 |
| iPhone 14 | 60 | 1522 | 16.8 | 3.5 / 14.8 | 4 / 378 | 18.0 |
| Pixel 7 | 30 | 1449 | 33.4 | 3.4 / 11.4 | 2 / 201 | 33.8 |
| iPhone 14 | 30 | 1280 | 33.4 | 4.0 / 17.4 | 2 / 199 | 33.1 |

**The strict 10 ms per frame target was missed.** 14 of 1,151 callbacks
exceeded it. Peak frame cost and real phone behavior remain release gates.
The 60 Hz samples transferred about 1.01 MB in resources, the 30 Hz samples
about 515 KB. The smaller tier skips the optional light layer. Intermittent
misses vary between runs on the shared host. Capture a cold-start trace
on midrange hardware, isolating first WebGL draw, tile creation, simulation
and DOM layout before attributing the spikes to a particular cause.

import { COURSES } from "../../levels/yarnbound";
import { BODY_H, BODY_W, TILE, TICK_HZ } from "../../sim/core/constants";
import { parseLevel } from "../../sim/world/level";
import { landscape } from "./patches";
import { ROUTE_REVISION, type Progress, type TracePoint } from "./progress";

export interface Ghost {
  index: number;
  timeMs: number;
  trail: TracePoint[];
  splitsMs?: number[];
}

const STEP = 6; // Same 10 Hz samples as the player's stored clean trail.
const MAX_TICKS = 180 * TICK_HZ;
const MAX_SEGMENTS = 372;
const VERSION = 1;
const PREFIX = "#race=";
const HEADER = 5;
const CHECK = 2;
const MAX_CHARS = 1512;
const ms = (tick: number) => Math.round(tick * 1000 / TICK_HZ);
const seconds = (time: number) => (time / 1000).toFixed(2) + "s";
const margin = (dt: number) => dt === 0 ? "Level" : seconds(Math.abs(dt)) + (dt < 0 ? " ahead" : " back");

// The ghost uses course geometry only. It never supplies input or progress.
const routes = COURSES.map(({ level }) => {
  const layout = parseLevel(level);
  return {
    start: layout.spawns.stitch!,
    finish: layout.looms.find(l => l.finish)!.pos,
    markers: layout.looms.filter(l => !l.finish).map(l => l.pos.x - BODY_W / 2),
    width: layout.map.widthPx, height: level.grid.length * TILE,
  };
});

function valid({index, timeMs, trail}: Ghost): boolean {
  const route = routes[index];
  const ticks = Math.round(timeMs * TICK_HZ / 1000);
  if (!Number.isInteger(index) || !route || !Number.isSafeInteger(timeMs) || timeMs !== ms(ticks) ||
    ticks > MAX_TICKS || ticks < STEP || !Array.isArray(trail) || trail.length !== Math.floor(ticks / STEP) + 1)
    return false;
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    if (!Array.isArray(p) || p.length !== 3 || p[0] !== i * STEP ||
      !Number.isFinite(p[1]) || !Number.isFinite(p[2]) ||
      p[1] < -TILE || p[1] > route.width || p[2] < -256 || p[2] > route.height) return false;
  }
  const [, x, y] = trail[0], [, lastX, lastY] = trail[trail.length - 1];
  return Math.hypot(x - route.start.x + BODY_W / 2, y - route.start.y + BODY_H / 2) < 2 &&
    Math.hypot(lastX - route.finish.x + BODY_W / 2, lastY - route.finish.y + BODY_H / 2) < 7 * TILE;
}

function personal(index: number, progress: Progress): Ghost | undefined {
  const record = progress.courses[COURSES[index].level.id];
  if (!record?.trail || !record.trailTime || record.revision !== ROUTE_REVISION) return;
  const ghost = { index, timeMs: record.trailTime, trail: record.trail };
  return valid(ghost) ? ghost : undefined;
}

// This checksum detects broken links. It makes no claim about who ran the race.
function checksum(bytes: number[]) {
  let n = 0x811c9dc5;
  for (const b of bytes) n = Math.imul(n ^ b, 0x01000193);
  return n & 65535;
}
const encode = (bytes: number[]) => btoa(String.fromCharCode(...bytes))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** Version, route revision, course, exact finish tick, xy pairs and checksum.
 * The exact 10 Hz split markers precede the trajectory so reducing path
 * resolution cannot change a close race.
 * Pack each sampled position into 24 bits. Long runs are thinned uniformly
 * to cap the fragment at about 1.5 KB. The last sample is always preserved. */
export function fragment(ghost: Ghost): string | null {
  if (!valid(ghost)) return null;
  const ticks = Math.round(ghost.timeMs * TICK_HZ / 1000);
  const bytes = [VERSION, ROUTE_REVISION, ghost.index, ticks >> 8, ticks & 255];
  const marks = splits(ghost);
  if (marks.length !== routes[ghost.index].markers.length) return null;
  for (const time of marks) {
    const sample = time / ms(STEP);
    bytes.push(sample >> 8, sample & 255);
  }
  const end = ghost.trail.length - 1, stride = Math.ceil(end / MAX_SEGMENTS);
  for (let i = 0; i <= end; i++) {
    if (i % stride && i !== end) continue;
    const [, x, y] = ghost.trail[i];
    const packed = (Math.round(x + TILE) << 11) | Math.round(2 * (y + 256));
    bytes.push(packed >> 16, (packed >> 8) & 255, packed & 255);
  }
  const check = checksum(bytes);
  bytes.push(check >> 8, check & 255);
  const code = encode(bytes);
  return code.length<=MAX_CHARS ? PREFIX + code : null;
}

/** Decode only this version's canonical, length-bounded, URL-safe payload. */
export function readInvite(hash: string): Ghost | null {
  if (!hash.startsWith(PREFIX) || hash.length > PREFIX.length + MAX_CHARS) return null;
  const code = hash.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  let bytes;
  try {
    bytes = Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length < HEADER + 6 + CHECK || bytes[0] !== VERSION || bytes[1] !== ROUTE_REVISION ||
    bytes[2] >= COURSES.length || encode(bytes) !== code) return null;
  const ticks = bytes[3] * 256 + bytes[4];
  if (ticks < STEP || ticks > MAX_TICKS) return null;
  const end = Math.floor(ticks / STEP), stride = Math.ceil(end / MAX_SEGMENTS);
  const marks = routes[bytes[2]].markers;
  const offset = HEADER + 2 * marks.length;
  const size = offset + (Math.ceil(end / stride) + 1) * 3;
  if (bytes.length !== size + CHECK || checksum(bytes.slice(0, size)) !== bytes[size] * 256 + bytes[size+1])
    return null;
  const splitsMs: number[] = [];
  for (let pos = HEADER; pos < offset; pos += 2) {
    const sample = bytes[pos] * 256 + bytes[pos+1];
    if (!sample || sample > end ||
      (splitsMs.length && ms(sample * STEP) <= splitsMs[splitsMs.length-1])) return null;
    splitsMs.push(ms(sample * STEP));
  }
  const trail: TracePoint[] = [];
  for (let pos = offset, i = 0; pos < size; pos += 3, i += stride) {
    const packed = (bytes[pos] << 16) | (bytes[pos+1] << 8) | bytes[pos+2];
    const x = (packed >> 11) - TILE, y = (packed & 2047) / 2 - 256;
    const last = trail[trail.length - 1], sample = Math.min(i, end);
    if (last) {
      const from = last[0] / STEP;
      for (let j = from + 1; j < sample; j++) {
        const fraction = (j - from) / (sample - from);
        trail.push([j * STEP, last[1] + (x - last[1]) * fraction, last[2] + (y - last[2]) * fraction]);
      }
    }
    trail.push([sample * STEP, x, y]);
  }
  const ghost = {index: bytes[2], timeMs: ms(ticks), trail, splitsMs};
  return valid(ghost) ? ghost : null;
}

function splits(ghost: Ghost): number[] {
  if (ghost.splitsMs) return ghost.splitsMs;
  const marks = routes[ghost.index].markers;
  const times: number[] = [];
  for (const [tick, x] of ghost.trail) {
    while (times.length < marks.length && x >= marks[times.length]) times.push(ms(tick));
  }
  return times;
}

function button(ghost: Ghost, label: string) {
  const code = fragment(ghost);
  return code ? `<button class="yb-secondary race-share" data-ui="race-copy" data-race="${code}">
    ${label}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3"/>
    <rect x="3" y="8" width="13" height="13" rx="3"/></svg></button>` : "";
}

export async function copy(el: HTMLElement) {
  const code = el.dataset.race;
  if (!code || !readInvite(code)) return;
  const destination = new URL(location.pathname, location.origin);
  destination.hash = code;
  try {
    await navigator.clipboard.writeText(destination.href);
    el.textContent = "Race link copied";
    el.setAttribute("aria-live", "polite");
  } catch {
    // Insecure LAN previews and browsers that decline clipboard access.
    const input = document.createElement("input");
    input.value = destination.href;
    input.className = "race-link";
    input.readOnly = true;
    input.setAttribute("aria-label", "Select and copy your race link");
    input.addEventListener("click", () => input.select());
    const note = document.createElement("small");
    note.textContent = "Select the link and choose Copy.";
    el.replaceWith(note, input);
    input.focus();
    input.select();
  }
}

export function library(progress: Progress) {
  const links = COURSES.map(({level}, i) => {
    const best = personal(i, progress);
    return best ? button(best, `<span>${level.name}<small>${seconds(best.timeMs)}</small></span>`) : "";
  }).join("");
  return links ? `<details class="race-library"><summary>Challenge a friend</summary>
    <p>Copy a link to race your best trail. It contains the course, time and ghost path.</p>${links}</details>` :
    `<p class="yb-help">Finish a clean solo run within three minutes to share a ghost.</p>`;
}

// Show the actual run path as a stitched ribbon with buttons at the looms.
function ribbon(ghost: Ghost) {
  const route = routes[ghost.index];
  const x = (px: number) => Math.round(8 + px / route.width * 284);
  const heights = ghost.trail.map(p=>p[2]);
  const top = Math.min(...heights), span = Math.max(1, Math.max(...heights)-top);
  const y = (py: number) => Math.round(10 + (py-top) / span * 40);
  const path = ghost.trail.map(([, a, b]) => x(a)+","+y(b)).join(" ");
  const pins = route.markers.map(px => {
    const p = ghost.trail.find(([, a]) => a >= px);
    return p ? `<circle cx="${x(px)}" cy="${y(p[2])}" r="4.5" fill="#ffc65c" stroke="#624739" stroke-width="1.5"/>` : "";
  }).join("");
  return `<svg class="race-ribbon" viewBox="0 0 300 60" aria-hidden="true">
    <polyline points="${path}" fill="none" stroke="#a3374f" stroke-width="4" stroke-linejoin="round"/>
    <polyline points="${path}" fill="none" stroke="#ffecb7" stroke-width="1.5" stroke-dasharray="2 3"/>
    ${pins}</svg>`;
}

export function invitePage(ghost: Ghost) {
  return `<section class="yb-panel weave-page race-card" role="dialog" aria-label="Ghost challenge">
    <div class="yb-kicker">A FRIEND’S CHALLENGE</div>
    <h2>Catch my ghost</h2>
    <div class="weave-preview">${landscape(ghost.index)}<div><small>Time trial</small><b>${COURSES[ghost.index].level.name}</b></div></div>
    <div class="race-stamp"><b>Beat ${seconds(ghost.timeMs)}</b>${ribbon(ghost)}
      <div class="race-times">${splits(ghost).map((time,i)=>`<span>Loom ${i+1}<strong>${seconds(time)}</strong></span>`).join("")}</div>
    </div>
    <p>Race the ghost or find a shortcut. You and Circuit can pass right through it.</p>
    <button class="yb-primary" data-ui="race-accept">Race this ghost <span>→</span></button>
    <button class="yb-text-button" data-ui="runs">Other time trials</button>
    <button class="yb-text-button" data-ui="title">Title screen</button>
  </section>`;
}

/** One comparison per trial. Personal and invited ghosts are snapshots so
 * awarding a new best at the finish cannot change the time we raced. */
export class Pace {
  readonly friend?: Ghost;
  readonly trail?: TracePoint[];
  private readonly target?: Ghost;
  private readonly best?: Ghost;
  private readonly marks: number[];
  private readonly expected: number[];
  private readonly reached: number[] = [];

  constructor(private index: number, progress: Progress, friend?: Ghost) {
    this.best = personal(index, progress);
    if (friend && friend.index === index && valid(friend)) this.friend = friend;
    this.target = this.friend ?? this.best;
    this.trail = this.target?.trail;
    this.marks = routes[index].markers;
    this.expected = this.target ? splits(this.target) : [];
  }

  step(tick: number, x: number) {
    // Trail samples occur every six ticks. Check the player's split on the
    // same cadence, including on routes that go above an actual checkpoint.
    if (tick % STEP) return;
    while (this.reached.length < this.marks.length && x >= this.marks[this.reached.length])
      this.reached.push(ms(tick));
  }

  label() {
    const i = this.reached.length - 1;
    if (i < 0) return this.target ? (this.friend ? "Friend " : "Best ") + seconds(this.target.timeMs) : "First trial";
    const time = this.reached[i];
    return "L" + (i+1) + " · " + (this.expected[i] !== undefined ? margin(time-this.expected[i]) : seconds(time));
  }

  describe() {
    return {target:this.friend?"friend":this.best?"best":"none", timeMs:this.target?.timeMs,
      personalMs:this.best?.timeMs, splits:this.reached, targetSplits:this.expected, pace:this.label()};
  }

  result(timeMs: number, won: boolean, trail: TracePoint[], deaths = 0) {
    const clean = won && !deaths;
    const share = clean ? button({index:this.index, timeMs, trail},"Copy my ghost link") : "";
    const theirTime = this.target?.timeMs;
    const diff = theirTime !== undefined ? timeMs - theirTime : undefined;
    const heading = !won ? "Time to try another line" : !clean ? "Try a clean run" :
      this.friend && diff !== undefined ? diff < 0 ? "You beat the ghost!" : diff === 0 ? "A perfect tie!" : "So close!" :
      !this.best ? "Your first finish" : timeMs < this.best.timeMs ? "New personal best!" : "Your splits";
    const comparison = won && diff !== undefined && diff !== 0 ? margin(diff) + (this.friend ? " · friend" : " · previous best") : "";
    const pb = this.best?.timeMs;
    const personal = clean && (!pb || timeMs < pb) && share ? timeMs : pb;
    return `<div class="race-stamp">
      <b>${heading}</b>${comparison ? `<span>${comparison}</span>` : ""}
      ${this.reached.length ? `<div class="race-times">${this.reached.map((time,i)=>{
        const delta = time - this.expected[i];
        return `<span>Loom ${i+1}<strong>${seconds(time)}</strong>${Number.isFinite(delta)?
          `<em>${delta>0?"+":delta<0?"−":""}${seconds(Math.abs(delta))}</em>`:""}</span>`;
      }).join("")}</div>` : ""}
      ${personal ? `<small>Personal ghost · ${seconds(personal)}</small>` : ""}
    </div>
    ${share || (won ? '<p class="yb-help">Finish without a re-stitch in three minutes to share a ghost.</p>' : "")}`;
  }
}

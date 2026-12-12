/** Validated, presentation-only preferences. No DOM or simulation dependencies. */
export const ACTIONS = ["left", "right", "down", "jump", "yarn", "tow", "pause"] as const;
// Preserve older key maps and six-button layouts when a player upgrades.
// Only these four physical targets appear on the two-thumb control deck.
export const TOUCH_ACTIONS = ["left", "right", "yarn", "jump"] as const;
export type BindAction = typeof ACTIONS[number];
export type Bindings = { keys: Record<BindAction, string>; pad: Record<BindAction, number> };
export type TouchAction = Exclude<BindAction, "pause">;
export type TouchButton = { x: number; y: number; size: number; opacity: number };
export type TouchLayout = Record<TouchAction, TouchButton>;
export type Comfort = {
  bindings: [Bindings, Bindings];
  touch: { portrait: TouchLayout | null; landscape: TouchLayout | null };
  highContrast: boolean; captions: boolean; haptics: boolean;
  particles: boolean; parallax: boolean; flashes: boolean; cameraLead: boolean;
  effectsVolume: number; ambienceVolume: number;
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const keyLabel = (code: string) => ({ Space: "Space", ArrowLeft: "←", ArrowRight: "→", ArrowDown: "↓", ArrowUp: "↑", Escape: "Esc" }[code] ?? code.replace(/^Key|^Digit/, ""));
export const PAD_NAMES = ["A / Cross", "B / Circle", "X / Square", "Y / Triangle", "LB / L1", "RB / R1", "LT / L2", "RT / R2", "Back / Select", "Start / Options", "Left stick", "Right stick", "D-pad ↑", "D-pad ↓", "D-pad ←", "D-pad →", "Home"];
export const ACTION_NAMES: Record<BindAction, string> = { left:"Left", right:"Right", down:"Crouch / drop", jump:"Jump", yarn:"Yarn / climb", tow:"Pull partner", pause:"Pause" };
export function defaultBindings(): [Bindings, Bindings] {
  const pad = { left:14, right:15, down:13, jump:0, yarn:2, tow:1, pause:9 };
  return [
    { keys:{ left:"ArrowLeft", right:"ArrowRight", down:"ArrowDown", jump:"Space", yarn:"KeyX", tow:"KeyC", pause:"Escape" }, pad:{...pad} },
    { keys:{ left:"KeyJ", right:"KeyL", down:"KeyK", jump:"KeyI", yarn:"KeyP", tow:"KeyU", pause:"Enter" }, pad:{...pad} },
  ];
}
export function defaultComfort(): Comfort {
  return { bindings:defaultBindings(), touch:{portrait:null,landscape:null}, highContrast:false, captions:true, haptics:false,
    particles:true, parallax:true, flashes:true, cameraLead:true, effectsVolume:1, ambienceVolume:.7 };
}
export function validKey(code: unknown): code is string {
  return typeof code === "string" && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Shift(Left|Right)|Control(Left|Right)|Backspace|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Minus|Equal)$/.test(code);
}
/** Swap conflicting bindings; never leave another action silently unbound. */
export function rebind(bindings: [Bindings, Bindings], player: 0 | 1, device: "keys" | "pad", action: BindAction, value: string | number): boolean {
  if (device === "keys" ? !validKey(value) || (value === "Escape" && action !== "pause") : !Number.isInteger(value) || Number(value) < 0 || Number(value) > 16) return false;
  if (device === "keys") {
    const old = bindings[player].keys[action];
    if (old === "Escape" && bindings.some(b=>ACTIONS.some(a=>a!=="pause"&&b.keys[a]===value))) return false;
    for (const p of [0,1] as const) for (const a of ACTIONS)
      if (!(p === player && a === action) && bindings[p].keys[a] === value) bindings[p].keys[a] = old;
    bindings[player].keys[action] = value as string;
  } else {
    const old = bindings[player].pad[action];
    for (const a of ACTIONS) if (a !== action && bindings[player].pad[a] === value) bindings[player].pad[a] = old;
    bindings[player].pad[action] = value as number;
  }
  return true;
}
export function parseComfort(raw: unknown): Comfort {
  const c = defaultComfort();
  if (!raw || typeof raw !== "object") return c;
  const d = raw as Partial<Comfort>;
  for (const k of ["highContrast","captions","haptics","particles","parallax","flashes","cameraLead"] as const)
    if (typeof d[k] === "boolean") c[k] = d[k];
  for (const k of ["effectsVolume","ambienceVolume"] as const)
    if (typeof d[k] === "number" && Number.isFinite(d[k])) c[k] = clamp(d[k],0,1);
  // Accept complete valid maps atomically. Partial/corrupt maps keep safe defaults.
  const { bindings } = d;
  if (Array.isArray(bindings) && bindings.length === 2) {
    const keys = bindings.flatMap(b => ACTIONS.map(a => b?.keys?.[a]));
    if (keys.every(validKey) && new Set(keys).size === 14 && bindings.every(b =>
      ACTIONS.every(a => b.keys[a] !== "Escape" || a === "pause")))
      for (const p of [0,1] as const) for (const a of ACTIONS) c.bindings[p].keys[a] = bindings[p].keys[a];
    for (const p of [0,1] as const) {
      const buttons = ACTIONS.map(a => bindings[p]?.pad?.[a]);
      if (buttons.every(n => Number.isInteger(n) && n >= 0 && n <= 16) && new Set(buttons).size === ACTIONS.length)
        for (const a of ACTIONS) c.bindings[p].pad[a] = bindings[p].pad[a];
    }
  }
  for (const orientation of ["portrait","landscape"] as const) {
    const layout = d.touch?.[orientation];
    if (!layout || !ACTIONS.filter(a=>a!=="pause").every(a => (["x","y","size","opacity"] as const).every(k => Number.isFinite(layout[a]?.[k])))) continue;
    c.touch[orientation] = Object.fromEntries(ACTIONS.filter(a=>a!=="pause").map(a => [a, {
      x:clamp(layout[a].x,0,100), y:clamp(layout[a].y,0,100), size:clamp(layout[a].size,44,96), opacity:clamp(layout[a].opacity,.35,1),
    }])) as TouchLayout;
  }
  return c;
}
export function defaultTouch(leftHanded: boolean): TouchLayout {
  const point=(x:number,y:number,size:number):TouchButton=>({x:leftHanded?100-x:x,y,size,opacity:1});
  return {left:point(9,74,54),right:point(31,74,54),down:point(20,8,44),
    tow:point(55,74,44),yarn:point(73,8,52),jump:point(91,74,60)};
}
/** Pixel bounds stay inside the safe control well after resizing or rotation. */
export function touchRect(button: TouchButton, width: number, height: number) {
  const size=Math.min(button.size, Math.max(44,width-8), Math.max(44,height-8));
  return {size, x:clamp(button.x/100*width,size/2+4,Math.max(size/2+4,width-size/2-4)),
    y:clamp(button.y/100*height,size/2+4,Math.max(size/2+4,height-size/2-4))};
}

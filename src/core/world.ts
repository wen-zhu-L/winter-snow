import { Cfg, Layers, MAX_OCCLUDERS, type Amount } from "./config";
import type { Snapshot, IconInfo } from "../api";

export interface Flake {
  x: number;
  y: number;
  r: number;
  layer: number;
  vy: number;
  alpha: number;
  phase: number;
  swayFreq: number;
  swayAmp: number;
  bokeh: number;
  stretch: number;
  windF: number;
  vx: number;
  vyCur: number;
}

export interface Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface ScreenRect {
  l: number;
  t: number;
  r: number;
  b: number;
  /** corner radius (logical px) of the visible rounded rect; 0 = square */
  rad?: number;
  /** top-level HWND string for real windows (occluders only) */
  id?: string;
}

/** Bottom-right Christmas tree: sits on the taskbar edge, click-drag to move. (x, y) is the trunk base. */
export interface ChristmasTree {
  id: number;
  x: number;
  y: number;
  init: boolean;
  dragging: boolean;
  grabX: number;
  grabY: number;
  /** lean angle (radians) when struck by a snowball / trunk; 0 = standing upright */
  tilt: number;
  tiltV: number;
  /** brief cooldown so one impact doesn't stack impulses every frame */
  hitCd: number;
}

/** One branch growing out of the bare tree supply; it can be plucked off and used as a twig prop. */
export interface BareBranch {
  id: number;
  /** attachment point on the trunk, relative to the tree base (negative y = upward) */
  ox: number;
  sy: number;
  /** unit direction pointing outward from the trunk */
  dx: number;
  dy: number;
  /** branch length in px */
  len: number;
  /** look seed: chooses one of the distinct branch silhouettes and stays with the plucked twig */
  seed: number;
  plucked: boolean;
}

/** Leafless tree standing in the twig supply slot; all branches must be plucked before the trunk can be uprooted. */
export interface BareTree {
  branches: BareBranch[];
  /** wobble timer when someone tries to pull the trunk before all branches are gone */
  shake: number;
}

/** Bottom-edge slingshot: load a snowball onto the pouch, pull back and release to launch it. */
export interface Slingshot {
  id: number;
  /** base centre on the taskbar edge */
  x: number;
  y: number;
  init: boolean;
  /** snowball currently seated in the pouch (null when empty) */
  loadedBallId: number | null;
  pulling: boolean;
  /** current draw offset of the pouch from its rest point */
  pullDX: number;
  pullDY: number;
  /** offset from cursor to ball centre when the pull started */
  grabX: number;
  grabY: number;
  /** true while the wooden frame itself is being dragged around the screen */
  dragging: boolean;
  /** offset from cursor to base point when the frame drag started */
  grabXFrame: number;
  grabYFrame: number;
  /** lean angle (radians) when struck; a knocked-over slingshot can be picked up and stood upright again */
  tilt: number;
  tiltV: number;
  hitCd: number;
}

/** Pouch rest height above the slingshot base, and how far the ball centre sits above the pouch anchor. */
export const SLING_ANCHOR_UP = 62;
export const SLING_BALL_LIFT = 0.55;

export interface Pile {
  id: string;
  isGround: boolean;
  /** snow cap on a desktop icon: thinner, no fairy lights, behind every window */
  isIcon: boolean;
  /** optional per-column capacity multiplier (0..1): lumpy, natural snow-cap silhouette for icons */
  profile: Float32Array | null;
  x0: number;
  topY: number;
  w: number;
  cols: number;
  colW: number;
  h: Float32Array;
  gain: number;
  maxH: number;
  lightsAt: number;
  seed: number;
  missing: number;
  /** radius (logical px) of the window's rounded top corners; 0 = square */
  rad: number;
  /** per-column cover line: pixels with y >= occl[i] are hidden by a window in front (Infinity = visible) */
  occl: Float32Array | null;
  /** ground pile only: per-column max bottom y of front windows/popups; snow above this line is hidden */
  occlBot?: Float32Array | null;
  /** exact rects of every window/dialog/popup in front of this pile (front to back) */
  frontOccluders?: ScreenRect[];
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  roll: number;
  seed: number;
  held: boolean;
  resting: boolean;
  alive: boolean;
  /** ball this one is stuck on top of (sticky snow); null when free or a stack root */
  stuckTo: Ball | null;
  /** balls stuck on top of this one (at most one: stacks are simple chains) */
  children: Ball[];
  /** fixed offset from stuckTo while stuck */
  ox: number;
  oy: number;
  /** highest point (smallest bottom y) reached since last touching a support — measures free-fall drop */
  fallPeak: number;
  /** snowman decoration owned by the root ball of a stack of 3+ */
  snowman: Snowman | null;
}

export interface Snowman {
  balls: Ball[]; // [bottom, middle, top]
  seed: number;
  born: number;
}

/** Decoration items the user picks from the bottom-right piles and sticks onto a snowman. */
export type PropKind = "coal" | "twig" | "carrot" | "scarf";

export interface PlacedProp {
  id: number;
  kind: PropKind;
  /** ball this decoration is stuck on (normalised coords u,v relative to the ball centre / radius) */
  ballId: number;
  u: number;
  v: number;
  /** orientation in radians, set by the user with the mouse wheel while holding the item (0 = default) */
  rot: number;
  /** user scale chosen with the + / - keys while holding the item (1 = native size) */
  scale: number;
  /** fixed look seed carried from hand → placed so the item never changes appearance */
  seed: number;
}

export interface SupplyItem {
  kind: PropKind;
  x: number;
  y: number;
  hitR: number;
}

/** A decoration item dropped off a snowman: falls freely, then lies on the snow (can be picked up again). */
export interface LooseProp {
  id: number;
  kind: PropKind;
  /** reference point: attach point of the item (coal centre / twig & carrot base / scarf band centre) */
  x: number;
  y: number;
  seed: number;
  scale: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  /** true once it has landed and lies on the snow */
  resting: boolean;
  /** pile the item currently rests on (so it can be buried as snow piles up on that same pile) */
  pile?: string | null;
}

/** One physical lump of coal in the bottom-right coal heap (slot-local coordinates, y down). */
export interface CoalLump {
  dx: number;
  dy: number;
  r: number;
  seed: number;
  rot: number;
  vx: number;
  vy: number;
  /** contact-rest timer: once it reaches COAL_SLEEP_AFTER the lump stops simulating until disturbed */
  sleep: number;
}

/** Small right-click panel offering to delete one decoration item (placed on a ball or lying loose). */
export interface PropMenu {
  x: number;
  y: number;
  w: number;
  h: number;
  /** the 「删除」 button rect */
  btn: { x: number; y: number; w: number; h: number };
  targetKind: "placed" | "loose";
  targetId: number;
}

/** One click on the tray menu 「道具」 entry adds the classic batch sizes to each bottom-right supply pile. */
const RESTOCK: Record<PropKind, number> = { coal: 8, twig: 1, carrot: 1, scarf: 1 };
const START_STOCK: Record<PropKind, number> = { coal: 12, twig: 1, carrot: 1, scarf: 1 };
/** Upper bound of physical lumps the coal heap can hold (tray refills add up to 8, ignored beyond this). */
export const COAL_HEAP_MAX = 20;
/** Local y of the coal heap floor (relative to the coal supply slot anchor). */
const COAL_FLOOR_DY = 22;
const COAL_HALF_W = 38;
/** Collision radius factor covering the widest point of the drawn coal polygon (1.15 * r). */
const COAL_VISUAL_R = 1.16;
/** How long a coal lump must stay nearly still before it goes to sleep (stops all motion/rotation). */
const COAL_SLEEP_AFTER = 0.3;

/** Native prop sizes (px) — independent of snowball size; the + / - keys scale them further. */
export const PROP_SIZE = { coal: 6.6, twigLen: 44, carrotLen: 36, scarfR: 17 } as const;

/** The uprooted bare-tree trunk doubles as an oversized twig prop (special look seed + natural length). */
export const TRUNK_TWIG_SEED = 9.37;
export const TRUNK_TWIG_LEN = 108;
/** Baseball-style trunk swing: the root stays at the cursor and the tip sweeps onward from its
 *  current pointing direction through this full arc. */
export const TRUNK_SWING_SWEEP = Math.PI * 0.92;

/** Default orientation (radians) when an item is first picked up from the supply pile. */
export const PROP_DEFAULT_ROT: Record<PropKind, number> = { coal: 0, twig: -0.24, carrot: 0.17, scarf: 0 };
/** Orientation (radians) of a landed loose item lying on the snow. */
export const PROP_REST_ROT: Record<PropKind, number> = { coal: 0, twig: -0.16, carrot: -0.06, scarf: 0 };
/** Rotation step per mouse-wheel notch while carrying / adjusting a prop. */
export const WHEEL_ROT = Math.PI / 14; // ~12.9° per notch

export const PROP_SCALE_MIN = 0.35;
export const PROP_SCALE_MAX = 3.5;
export const PROP_SCALE_STEP = 1.12;

/** Vertical distance from a supply slot anchor y down to the item's bottom, used to seat it on the snow. */
const SUPPLY_BOTTOM: Record<PropKind, number> = { coal: 18, twig: 0, carrot: 0, scarf: 12 };
/** Look seeds given to fresh items taken from the supply piles (kept for life: hand → snowman / snow). */
const SUPPLY_SEED: Record<PropKind, number> = { coal: 4.2, twig: 1.3, carrot: 5.2, scarf: 0.7 };
const PROP_KINDS: PropKind[] = ["coal", "twig", "carrot", "scarf"];

/** Fresh leafless tree: 7 branches of different lengths, angles and silhouettes attached along the trunk. */
function makeBareBranches(): BareBranch[] {
  // [attach y, attach x, dir x, dir y, length, seed (floor(seed) % 4 picks the twig silhouette)]
  const spec: [number, number, number, number, number, number][] = [
    [-28, -4.5, -0.93, -0.36, 44, 0.37],
    [-39, 4.2, 0.95, -0.31, 41, 1.44],
    [-52, -3.6, -0.85, -0.53, 38, 2.63],
    [-63, 3.2, 0.88, -0.47, 35, 3.58],
    [-78, -2.6, -0.72, -0.69, 30, 4.29],
    [-86, 2.2, 0.7, -0.71, 27, 5.51],
    [-104, -0.4, -0.3, -0.95, 25, 6.34],
  ];
  return spec.map(([sy, ox, dx, dy, len, seed], i) => ({
    id: i + 1,
    ox,
    sy,
    dx,
    dy,
    len,
    seed,
    plucked: false,
  }));
}

function makeBareTree(): BareTree {
  return { branches: makeBareBranches(), shake: 0 };
}

/** Fresh heap of 12 irregular coal lumps, pre-settled into a neat little triangular pile (5 + 4 + 3).
 *  Spacing respects the visual collision radius (COAL_VISUAL_R) so no two lumps overlap. */
function makeCoalHeap(): CoalLump[] {
  // [x, y, radius, rotation]; each row rests between the lumps of the row below
  const base: [number, number, number, number][] = [
    // bottom row (5)
    [-30.0, 16.0, 6.0, -0.22],
    [-15.0, 15.9, 6.1, 0.18],
    [0.0, 16.0, 6.0, -0.08],
    [15.0, 15.9, 6.1, 0.24],
    [30.0, 16.0, 6.0, -0.16],
    // middle row (4)
    [-22.5, 3.8, 5.4, 0.14],
    [-7.5, 3.8, 5.7, -0.2],
    [7.5, 3.8, 5.4, 0.2],
    [22.5, 3.8, 5.7, -0.12],
    // top row (3)
    [-15.0, -6.4, 4.5, -0.28],
    [0.0, -6.4, 4.7, 0.1],
    [15.0, -6.4, 4.5, 0.26],
  ];
  return base.map(([dx, dy, r, rot], i) => ({
    dx,
    dy,
    r,
    seed: i * 1.37 + 2.1,
    rot,
    vx: 0,
    vy: 0,
    sleep: COAL_SLEEP_AFTER,
  }));
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const SPREAD = [0.05, 0.1, 0.17, 0.36, 0.17, 0.1, 0.05];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** Snow height (px) at arbitrary x, linearly interpolated between 3px columns. */
export function pileHeightAt(p: Pile, x: number): number {
  const last = p.cols - 1;
  let f = (x - p.x0) / p.colW;
  if (f <= 0) return p.h[0];
  if (f >= last) return p.h[last];
  const i = f | 0;
  const t = f - i;
  return p.h[i] * (1 - t) + p.h[i + 1] * t;
}

/**
 * Rounded-corner geometry of a window top edge at x:
 *  - drop: how far (px) the top edge has curved down at x (0 on the flat part, rad at the very corner tip)
 *  - fade: how much snow can sit there (1 on the flat edge, 0 at the corner tip where the ledge vanishes)
 */
export function pileCorner(p: Pile, x: number): { drop: number; fade: number } {
  const rad = p.rad;
  if (!(rad > 0.5)) return { drop: 0, fade: 1 };
  let t = 0;
  const dl = x - p.x0;
  const dr = p.x0 + p.w - x;
  if (dl < rad) t = 1 - Math.max(0, dl) / rad;
  else if (dr < rad) t = 1 - Math.max(0, dr) / rad;
  if (t <= 0) return { drop: 0, fade: 1 };
  if (t > 1) t = 1;
  const drop = rad * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
  const fade = 1 - t * t * (3 - 2 * t);
  return { drop, fade };
}

/** Surface y (where snow sits) at x on top of this pile, following rounded window corners. */
export function pileSurfaceY(p: Pile, x: number): number {
  const raw = pileHeightAt(p, x);
  const c = pileCorner(p, x);
  return p.topY + c.drop - raw * c.fade;
}

/** Highest y still visible in this pile column; pixels below are covered by a window in front. */
export function pileCoverAt(p: Pile, x: number): number {
  const oc = p.occl;
  if (!oc) return Infinity;
  const last = p.cols - 1;
  const f = (x - p.x0) / p.colW;
  if (f <= 0) return oc[0];
  if (f >= last) return oc[last];
  const i = f | 0;
  const t = f - i;
  return oc[i] * (1 - t) + oc[i + 1] * t;
}

/** Highest snow this column of the pile can hold (desktop icon caps have a lumpy per-column profile). */
function colCap(p: Pile, i: number): number {
  return p.profile ? p.maxH * p.profile[i] : p.maxH;
}

function deposit(p: Pile, x: number, amount: number, blocked?: (i: number) => boolean): void {
  const c = Math.round((x - p.x0) / p.colW);
  for (let k = -3; k <= 3; k++) {
    const i = c + k;
    if (i < 0 || i >= p.cols) continue;
    if (blocked && blocked(i)) continue; // never spill snow into a column shaded by a snowball / window
    p.h[i] = Math.min(colCap(p, i), p.h[i] + amount * SPREAD[k + 3]);
  }
}

/**
 * True when a foreground window/popup covers this pile column right now, so fresh snow must not
 * settle there. State is only paused — snow that already piled up is kept and simply masked while
 * the window is in front, so it reappears as soon as the desktop is uncovered again.
 */
function colShadedByWindow(p: Pile, i: number): boolean {
  if (i < 0 || i >= p.cols) return false;
  if (p.isGround) {
    // Only columns whose snow surface is actually under a window count as covered: a window that
    // floats above the taskbar strip leaves the visible ground snow below it untouched.
    const bot = p.occlBot ? p.occlBot[i] : -Infinity;
    if (!(bot > -Infinity)) return false;
    const x = clamp(p.x0 + i * p.colW, p.x0 + 0.01, p.x0 + p.w - 0.01);
    return bot > pileSurfaceY(p, x) + 0.25;
  }
  return !!p.occl && p.occl[i] <= p.topY + 0.5;
}

export class World {
  W = 0;
  H = 0;
  groundTop = 0;
  isTaskbar = false;

  ground!: Pile;
  piles = new Map<string, Pile>();
  pilesOrder: Pile[] = [];

  flakes: Flake[] = [];
  bursts: Burst[] = [];

  balls: Ball[] = [];
  snowmen: Snowman[] = [];
  /** decorations the user has stuck onto snowmen (coal, twig arms, carrot nose, scarf) */
  props: PlacedProp[] = [];
  /** items taken from the supplies and dropped somewhere on the snow */
  loose: LooseProp[] = [];
  /** decoration currently carried by the cursor (not yet placed) */
  private heldProp: PropKind | null = null;
  /** scale of the carried decoration, changed with the + / - keys */
  private heldScale = 1;
  /** orientation of the carried decoration, changed with the mouse wheel */
  private heldRot = 0;
  /** look seed of the carried decoration: survives pickup → placement unchanged */
  private heldSeed = 1;
  private prevPlus = false;
  private prevMinus = false;
  /** how many items are left in each bottom-right supply pile (picking one consumes it) */
  private stock: Record<PropKind, number> = { ...START_STOCK };
  /** current slot y of each supply pile: follows the snow surface and falls when the snow below is dug out */
  private supplyY: Record<PropKind, number> = { coal: 0, twig: 0, carrot: 0, scarf: 0 };
  private supplyVy: Record<PropKind, number> = { coal: 0, twig: 0, carrot: 0, scarf: 0 };
  private supplyInit = false;
  private nextPropId = 1;
  /** physical coal lumps of the bottom-right coal heap (pick the exact lump you click; others roll down) */
  coalHeap: CoalLump[] = makeCoalHeap();
  /** bottom-right leafless tree: pluck every branch to use as a twig, then uproot the trunk */
  bareTree: BareTree = makeBareTree();
  /** bottom-right holiday trees, freely draggable with the left mouse button */
  christmasTrees: ChristmasTree[] = [];
  private nextTreeId = 1;
  /** slingshots standing along the bottom edge (one is planted on start; tray can generate more) */
  slingshots: Slingshot[] = [];
  private nextSlingId = 1;
  /** right-click delete popup (null when closed) */
  propMenu: PropMenu | null = null;
  /** window rects in front of the desktop: flakes / balls / props are clipped out of them (snow stays on the desktop) */
  occluders: ScreenRect[] = [];
  /** recent cursor samples while a snowball is held: used to measure the flick velocity on release */
  private samples: { t: number; x: number; y: number }[] = [];

  targetFlakes = Cfg.amounts.medium;
  lightsOn = false;
  /** false = snowfall stopped: no flakes in the air (ground piles stay untouched) */
  snowing = true;
  time = 0;
  windX = 0;

  // input (populated from the Rust global mouse hook each frame)
  mx = -1;
  my = -1;
  mdown = false;
  private pmx = -1;
  private pmy = -1;
  private prevDown = false;
  private prevRdown = false;
  /** set when the right button started on a prop (opens the delete panel instead of rolling snow) */
  private suppressRoll = false;
  private mVX = 0;
  private dragVX = 0;
  private dragVY = 0;

  private heldBall: Ball | null = null;
  private rollBall: Ball | null = null;
  /** baseball-style swing timer while the uprooted trunk is in hand (0 = idle) */
  private swingT = 0;
  private swingDur = Cfg.batSwingDur;
  private swingDir = 1;
  /** orientation of the trunk at the instant a swing started (the swing continues from here) */
  private swingStartRot = 0;
  /** ball-centre offset from the cursor at the moment a drag / roll started (keeps the cursor glued to the same spot on the ball) */
  private grabX = 0;
  private grabY = 0;
  private rollOffX = 0;
  private nextId = 1;

  constructor() {
    this.ground = this.makePile("__ground__", true, 0, 0, 0);
    this.pilesOrder = [this.ground];
  }

  get holding(): boolean {
    return this.heldBall !== null || this.heldProp !== null;
  }

  get draggingTree(): boolean {
    return this.christmasTrees.some((t) => t.dragging);
  }

  /** Decoration item currently carried by the cursor (null when none). */
  get holdingProp(): PropKind | null {
    return this.heldProp;
  }

  /** Scale of the carried decoration (1 = native size). */
  get holdingPropScale(): number {
    return this.heldScale;
  }

  /** Orientation of the carried decoration in radians (set with the mouse wheel; animated during a trunk swing). */
  get holdingPropRot(): number {
    if (this.swingT > 0 && this.heldProp === "twig" && Math.abs(this.heldSeed - TRUNK_TWIG_SEED) < 0.01) {
      const t = clamp(1 - this.swingT / this.swingDur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      return this.swingStartRot + this.swingDir * TRUNK_SWING_SWEEP * e;
    }
    return this.heldRot;
  }

  /** Progress of the trunk swing for the swoosh trail (null when idle). */
  get swingArc(): { t: number; dir: number; start: number; sweep: number; len: number } | null {
    if (this.swingT <= 0 || this.heldProp !== "twig" || Math.abs(this.heldSeed - TRUNK_TWIG_SEED) >= 0.01) return null;
    const t = clamp(1 - this.swingT / this.swingDur, 0, 1);
    return {
      t,
      dir: this.swingDir,
      start: this.swingStartRot,
      sweep: TRUNK_SWING_SWEEP,
      len: PROP_SIZE.twigLen * this.heldScale,
    };
  }

  /** Look seed of the carried decoration (keeps the exact same lump/shape from hand to snowman). */
  get holdingPropSeed(): number {
    return this.heldSeed;
  }

  /** How many items of this kind are left in the bottom-right supply piles. */
  stockOf(kind: PropKind): number {
    return this.stock[kind];
  }

  /** Called from the tray menu 「道具」 submenu: generate one fresh item of that kind. */
  restockProp(kind: PropKind | "christmas" | "slingshot"): void {
    if (kind === "christmas") {
      this.spawnChristmasTree();
      return;
    }
    if (kind === "slingshot") {
      this.spawnSlingshot();
      return;
    }
    if (kind === "twig") {
      // the old twig refill now generates a fresh leafless tree instead of loose twigs
      this.regenerateBareTree();
      return;
    }
    this.addStock(kind);
  }

  /** Replace the current bare tree with a fresh full-branched one (or plant it again after uprooting). */
  private regenerateBareTree(): void {
    if (this.stock.twig <= 0) {
      this.supplyY.twig = this.supplyTargetY("twig");
      this.supplyVy.twig = 0;
    }
    this.bareTree = makeBareTree();
    this.stock.twig = 1;
  }

  /** Tray 「生成圣诞树」: plant another tree along the bottom edge, left of the supply row. */
  private spawnChristmasTree(): void {
    if (this.W <= 0) return;
    const base = this.W - 310;
    let x = clamp(base, 58, Math.max(58, this.W - 58));
    for (let k = 0; k < 16; k++) {
      const cand = clamp(base - k * 110, 58, Math.max(58, this.W - 58));
      if (!this.christmasTrees.some((t) => Math.abs(t.x - cand) < 80)) {
        x = cand;
        break;
      }
      x = cand;
    }
    this.christmasTrees.push({
      id: this.nextTreeId++,
      x,
      y: this.treeBottomY(),
      init: true,
      dragging: false,
      grabX: 0,
      grabY: 0,
      tilt: 0,
      tiltV: 0,
      hitCd: 0,
    });
  }

  /** Tray 「生成弹弓」: place another slingshot along the bottom edge, left of existing ones. */
  private spawnSlingshot(): void {
    if (this.W <= 0) return;
    const base = this.W - 470;
    let x = clamp(base, 46, Math.max(46, this.W - 46));
    for (let k = 0; k < 16; k++) {
      const cand = clamp(base - k * 120, 46, Math.max(46, this.W - 46));
      if (!this.slingshots.some((s) => Math.abs(s.x - cand) < 70)) {
        x = cand;
        break;
      }
      x = cand;
    }
    this.slingshots.push(this.makeSlingshot(x, this.treeBottomY()));
  }

  private makeSlingshot(x: number, y: number): Slingshot {
    return {
      id: this.nextSlingId++,
      x,
      y,
      init: true,
      loadedBallId: null,
      pulling: false,
      pullDX: 0,
      pullDY: 0,
      grabX: 0,
      grabY: 0,
      dragging: false,
      grabXFrame: 0,
      grabYFrame: 0,
      tilt: 0,
      tiltV: 0,
      hitCd: 0,
    };
  }

  /** Keep a slingshot base inside the desktop: any position on screen is allowed, top/bottom included. */
  private clampSlingshot(s: Slingshot): void {
    const minX = 34;
    const maxX = Math.max(minX, this.W - 34);
    const minY = 92;
    const maxY = Math.max(minY, this.H - 2);
    s.x = clamp(s.x, minX, maxX);
    s.y = clamp(s.y, minY, maxY);
  }

  private ensureSlingshotsPlaced(): void {
    if (this.W <= 0 || this.groundTop <= 0) return;
    if (!this.slingshots.length) {
      const x = clamp(this.W - 470, 46, Math.max(46, this.W - 46));
      this.slingshots.push(this.makeSlingshot(x, this.treeBottomY()));
    }
    // keep each slingshot wherever the user dragged it; only nudge it back into the screen on resize
    for (const s of this.slingshots) this.clampSlingshot(s);
  }

  /** True while any slingshot band is being drawn back. */
  get slingPulling(): boolean {
    return this.slingshots.some((s) => s.pulling);
  }

  /** True while any slingshot frame is being dragged around the screen. */
  get slingDragging(): boolean {
    return this.slingshots.some((s) => s.dragging);
  }

  private slingBall(s: Slingshot): Ball | null {
    return s.loadedBallId !== null ? this.ballById(s.loadedBallId) : null;
  }

  /** Is this snowball currently seated in a slingshot pouch? */
  private isBallLoaded(b: Ball): boolean {
    for (const s of this.slingshots) if (s.loadedBallId === b.id) return true;
    return false;
  }

  /** Resting centre of a loaded snowball on the pouch. */
  private slingAnchor(s: Slingshot, b: Ball): { x: number; y: number } {
    return { x: s.x, y: s.y - SLING_ANCHOR_UP - b.r * SLING_BALL_LIFT };
  }

  private slingshotFrameHit(s: Slingshot, mx: number, my: number): boolean {
    if (!s.init) return false;
    const lp = this.tiltLocal(s.tilt || 0, mx - s.x, my - s.y);
    const dx = Math.abs(lp.u);
    const up = -lp.v;
    if (up < -8 || up > 102) return false;
    // narrow handle, wider fork arms / pouch area
    const halfW = up < 30 ? 12 : up < 54 ? 24 : 30;
    return dx <= halfW;
  }

  /** Interactive hover on any slingshot frame / loaded ball (keeps input capture active). */
  hoveringSlingshot(mx: number, my: number): boolean {
    if (mx < 0) return false;
    if (this.slingPulling || this.slingDragging) return true;
    if (this.pointCovered(mx, my)) return false;
    for (let i = this.slingshots.length - 1; i >= 0; i--) {
      const s = this.slingshots[i];
      if (this.slingshotFrameHit(s, mx, my)) return true;
      const b = this.slingBall(s);
      if (b) {
        const rr = b.r + Cfg.grabPad + 4;
        const dx = mx - b.x;
        const dy = my - b.y;
        if (dx * dx + dy * dy <= rr * rr) return true;
      }
    }
    return false;
  }

  /** Topmost slingshot whose wooden frame/pouch is under the cursor (for moving it around). */
  private slingshotFrameAt(mx: number, my: number): Slingshot | null {
    if (mx < 0 || this.pointCovered(mx, my)) return null;
    for (let i = this.slingshots.length - 1; i >= 0; i--) {
      const s = this.slingshots[i];
      if (this.slingshotFrameHit(s, mx, my)) return s;
    }
    return null;
  }

  /** Slingshot with a loaded ball under the cursor, for starting a draw (the frame is dragged, not pulled). */
  private slingshotPullTargetAt(mx: number, my: number): Slingshot | null {
    if (mx < 0 || this.pointCovered(mx, my)) return null;
    for (let i = this.slingshots.length - 1; i >= 0; i--) {
      const s = this.slingshots[i];
      const b = this.slingBall(s);
      if (!b) continue;
      const rr = b.r + Cfg.grabPad + 5;
      const dx = mx - b.x;
      const dy = my - b.y;
      if (dx * dx + dy * dy <= rr * rr) return s;
    }
    return null;
  }

  /** Seat a carried snowball on the nearest empty slingshot when released over it. */
  private tryLoadSlingshot(b: Ball, mx: number, my: number): boolean {
    let best: Slingshot | null = null;
    let bestD = Infinity;
    for (const s of this.slingshots) {
      if (!s.init || s.loadedBallId !== null) continue;
      const ay = s.y - SLING_ANCHOR_UP - b.r * SLING_BALL_LIFT;
      const d = Math.hypot(mx - s.x, my - ay);
      const lim = 58 + b.r * 0.45;
      if (d <= lim && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (!best) return false;
    this.loadSlingshot(best, b);
    return true;
  }

  private loadSlingshot(s: Slingshot, b: Ball): void {
    this.detachBall(b);
    s.loadedBallId = b.id;
    s.pulling = false;
    s.pullDX = 0;
    s.pullDY = 0;
    s.tilt = 0;
    s.tiltV = 0;
    const a = this.slingAnchor(s, b);
    b.x = a.x;
    b.y = a.y;
    b.vx = 0;
    b.vy = 0;
    b.resting = false;
    b.held = false;
    b.fallPeak = b.y + b.r;
  }

  /** Move the pouch + ball with the cursor while drawing the slingshot back (clamped to max pull). */
  private aimSlingshot(s: Slingshot, b: Ball, mx: number, my: number): void {
    const a = this.slingAnchor(s, b);
    let dx = mx + s.grabX - a.x;
    let dy = my + s.grabY - a.y;
    const len = Math.hypot(dx, dy);
    const maxPull = Cfg.slingMaxPull;
    if (len > maxPull) {
      dx = (dx / len) * maxPull;
      dy = (dy / len) * maxPull;
    }
    let bx = a.x + dx;
    let by = a.y + dy;
    // keep the loaded ball inside the desktop and above the taskbar while aiming
    bx = clamp(bx, b.r + 2, Math.max(b.r + 2, this.W - b.r - 2));
    const maxY = Math.max(b.r + 2, (this.groundTop > 0 ? this.groundTop : this.H) - b.r - 4);
    by = clamp(by, b.r + 2, Math.min(this.H - b.r - 2, maxY));
    s.pullDX = bx - a.x;
    s.pullDY = by - a.y;
    b.x = bx;
    b.y = by;
    b.vx = 0;
    b.vy = 0;
    b.resting = false;
  }

  /** Release the draw: launch the ball opposite the pull direction with speed scaled by draw distance. */
  private releaseSlingshot(s: Slingshot, b: Ball): void {
    const a = this.slingAnchor(s, b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    s.pulling = false;
    b.held = false;
    b.resting = false;
    if (dist < Cfg.slingMinPull) {
      // tiny pull: cancel and settle the ball back onto the pouch
      s.pullDX = 0;
      s.pullDY = 0;
      b.x = a.x;
      b.y = a.y;
      b.vx = 0;
      b.vy = 0;
      return;
    }
    const power = clamp(dist / Cfg.slingMaxPull, 0, 1);
    const sizeK = clamp(
      Math.pow(Cfg.throwRefR / Math.max(1, b.r), Cfg.throwMass),
      Cfg.throwMinFactor,
      Cfg.throwMaxFactor,
    );
    const speed = (Cfg.slingBaseSpeed + power * Cfg.slingPowerSpeed) * sizeK;
    b.vx = (-dx / dist) * speed;
    b.vy = (-dy / dist) * speed;
    b.fallPeak = b.y + b.r;
    s.loadedBallId = null;
    s.pullDX = 0;
    s.pullDY = 0;
  }

  /** Keep loaded balls seated on their slingshot pouches (or at the drawn-back point while aiming). */
  private stepSlingshots(): void {
    for (const s of this.slingshots) {
      if (s.loadedBallId === null) {
        s.pulling = false;
        continue;
      }
      const b = this.ballById(s.loadedBallId);
      if (!b) {
        s.loadedBallId = null;
        s.pulling = false;
        s.pullDX = 0;
        s.pullDY = 0;
        continue;
      }
      const a = this.slingAnchor(s, b);
      if (!s.pulling) {
        s.pullDX = 0;
        s.pullDY = 0;
        b.x = a.x;
        b.y = a.y;
      } else {
        b.x = a.x + s.pullDX;
        b.y = a.y + s.pullDY;
      }
      b.vx = 0;
      b.vy = 0;
      b.resting = false;
      b.held = false;
    }
  }

  /** Pile a fresh coal lump above the heap; it drops in as a separate body and stacks without overlapping. */
  private coalSpawnSeq = 0;
  private spawnCoalLump(): boolean {
    if (this.coalHeap.length >= COAL_HEAP_MAX) return false;
    const r = 5.2 + Math.random() * 1.1;
    // spawn clear above the current top so simultaneous refills never start overlapped
    let dy = -12;
    if (this.coalHeap.length) {
      let top = Infinity;
      for (const k of this.coalHeap) top = Math.min(top, k.dy - k.r * COAL_VISUAL_R);
      dy = top - (r + 6.6) * COAL_VISUAL_R - 5;
    }
    const lanes = [-16, 6, -4, 18, -22, 12, 0, 22, -10, 4];
    const lane = lanes[this.coalSpawnSeq % lanes.length];
    this.coalSpawnSeq++;
    const lim = Math.max(0, COAL_HALF_W - r * 1.15);
    const dx = clamp(lane + (Math.random() - 0.5) * 4, -lim, lim);
    this.coalHeap.push({
      dx,
      dy,
      r,
      seed: Math.random() * 9 + 0.5,
      rot: (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 14,
      vy: 0,
      sleep: 0,
    });
    return true;
  }

  /** Fixed horizontal slots of the four supply piles (bottom-right corner, above the taskbar). */
  private supplyX(kind: PropKind): number {
    const xr = this.W - 40;
    switch (kind) {
      case "coal":
        return xr - 178;
      case "twig":
        return xr - 130;
      case "carrot":
        return xr - 60;
      default:
        return xr - 6;
    }
  }

  /** Where a supply pile should sit: its bottom resting on the current snow surface at its x. */
  private supplyTargetY(kind: PropKind): number {
    const gy = this.groundTop || this.H;
    let surf = gy;
    const g = this.ground;
    if (g && g.cols > 1 && g.w > 1) {
      const x = clamp(this.supplyX(kind), g.x0 + 0.01, g.x0 + g.w - 0.01);
      surf = pileSurfaceY(g, x);
    }
    return surf - SUPPLY_BOTTOM[kind];
  }

  /**
   * Supply piles fall with gravity when the snow under them is hollowed out, but fresh snow is NEVER
   * allowed to push them up: new snow simply piles over them and buries them in place.
   */
  private stepSupplies(dt: number): void {
    if (this.W <= 0 || this.H <= 0 || !this.ground || this.ground.cols <= 1) return;
    for (const kind of PROP_KINDS) {
      const target = this.supplyTargetY(kind);
      if (!this.supplyInit) {
        this.supplyY[kind] = target;
        this.supplyVy[kind] = 0;
        continue;
      }
      const y = this.supplyY[kind];
      if (y < target - 0.01) {
        // snow below was removed: free-fall down to the new surface
        let vy = this.supplyVy[kind] + Cfg.gravity * dt;
        if (vy > 1400) vy = 1400;
        let ny = y + vy * dt;
        if (ny >= target) {
          ny = target;
          vy = 0;
        }
        this.supplyY[kind] = ny;
        this.supplyVy[kind] = vy;
      } else {
        // snow rose above the pile (or nothing changed): stay where we are and get buried
        this.supplyVy[kind] = 0;
      }
    }
    this.supplyInit = true;
    this.stepCoalHeap(dt);
  }

  /**
   * Tiny rigid-body simulation for the coal heap: gravity, lump-lump collisions, walls, floor friction.
   * Lumps that stop moving go to sleep (zero velocity, no rotation) and act as fixed obstacles until a
   * falling / newly disturbed lump hits them, so a resting pile never creeps or spins on its own.
   */
  private stepCoalHeap(dt: number): void {
    const heap = this.coalHeap;
    if (!heap.length || dt <= 0) return;
    const n = heap.length;
    const g = Cfg.gravity * 0.9;
    const oldX: number[] = new Array(n);
    const oldY: number[] = new Array(n);
    const awake: boolean[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const k = heap[i];
      oldX[i] = k.dx;
      oldY[i] = k.dy;
      if (k.sleep >= COAL_SLEEP_AFTER) {
        k.vx = 0;
        k.vy = 0;
        awake[i] = false;
        continue;
      }
      awake[i] = true;
      k.vy += g * dt;
      if (k.vy > 1200) k.vy = 1200;
      k.dx += k.vx * dt;
      k.dy += k.vy * dt;
      // slot walls (keep the whole drawn lump inside the slot)
      const wall = COAL_HALF_W - k.r * 1.15;
      if (k.dx < -wall) {
        k.dx = -wall;
        k.vx = Math.abs(k.vx) * 0.25;
      } else if (k.dx > wall) {
        k.dx = wall;
        k.vx = -Math.abs(k.vx) * 0.25;
      }
      // floor
      const fy = COAL_FLOOR_DY - k.r;
      if (k.dy > fy) {
        k.dy = fy;
        if (k.vy > 30) k.vy = -k.vy * 0.18;
        else k.vy = 0;
        k.vx *= Math.max(0, 1 - 9 * dt);
        if (Math.abs(k.vx) < 2) k.vx = 0;
      }
    }
    // pairwise collisions: 60 cheap relaxation passes (heap is capped at 20 lumps) fully settle even after refills
    const sep = (a: CoalLump, b: CoalLump): number => (a.r + b.r) * COAL_VISUAL_R + 0.35;
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 0; i < n; i++) {
        const a = heap[i];
        for (let j = i + 1; j < n; j++) {
          const b = heap[j];
          if (!awake[i] && !awake[j]) continue;
          let nx = b.dx - a.dx;
          let ny = b.dy - a.dy;
          let d = Math.hypot(nx, ny);
          const minD = sep(a, b);
          if (d >= minD) continue;
          if (d < 0.001) {
            nx = (i % 2 ? 1 : -1) * 0.5;
            ny = -0.5;
            d = 0.707;
          }
          const ux = nx / d;
          const uy = ny / d;
          const pen = minD - d;
          const vn = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          // a fast moving lump (falling refill / disturbed pile) wakes a sleeping neighbour
          const otherSpeed = awake[i] ? Math.hypot(b.vx, b.vy) : Math.hypot(a.vx, a.vy);
          if ((!awake[i] || !awake[j]) && otherSpeed > 55 && pen > 0.25) {
            if (!awake[i]) {
              a.sleep = 0;
              awake[i] = true;
            }
            if (!awake[j]) {
              b.sleep = 0;
              awake[j] = true;
            }
          }
          if (awake[i] && awake[j]) {
            const push = pen * 0.5;
            a.dx -= ux * push;
            a.dy -= uy * push;
            b.dx += ux * push;
            b.dy += uy * push;
            if (vn < 0) {
              const jimp = -vn * 0.42;
              a.vx -= ux * jimp;
              a.vy -= uy * jimp * 0.5;
              b.vx += ux * jimp;
              b.vy += uy * jimp * 0.5;
            }
          } else if (awake[i]) {
            // b is asleep: fixed obstacle, push only a (as if infinite mass, no bounce)
            a.dx -= ux * pen;
            a.dy -= uy * pen;
            if (vn < 0) {
              const jimp = -vn * 1.05;
              a.vx -= ux * jimp;
              a.vy -= uy * jimp * 0.5;
            }
          } else {
            // a is asleep: push only b
            b.dx += ux * pen;
            b.dy += uy * pen;
            if (vn < 0) {
              const jimp = -vn * 1.05;
              b.vx += ux * jimp;
              b.vy += uy * jimp * 0.5;
            }
          }
        }
      }
      for (let i = 0; i < n; i++) {
        if (!awake[i]) continue;
        const k = heap[i];
        if (k.dy > COAL_FLOOR_DY - k.r) k.dy = COAL_FLOOR_DY - k.r;
        const wall = COAL_HALF_W - k.r * 1.15;
        if (k.dx < -wall) k.dx = -wall;
        else if (k.dx > wall) k.dx = wall;
      }
    }
    // rolling comes from actual horizontal displacement, never from leftover solver velocity;
    // a lump only freezes once it barely moves AND is fully clear of every neighbour
    for (let i = 0; i < n; i++) {
      if (!awake[i]) continue;
      const k = heap[i];
      let overlapping = false;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const o = heap[j];
        if (Math.hypot(k.dx - o.dx, k.dy - o.dy) < sep(k, o) - 0.3) {
          overlapping = true;
          break;
        }
      }
      if (overlapping) {
        k.sleep = 0;
        continue;
      }
      const mx = k.dx - oldX[i];
      const my = k.dy - oldY[i];
      const moved = Math.hypot(mx, my);
      k.rot += mx / Math.max(1, k.r);
      if (moved / dt < 8) {
        k.sleep += dt;
        if (k.sleep >= COAL_SLEEP_AFTER) {
          k.vx = 0;
          k.vy = 0;
        }
      } else {
        k.sleep = 0;
      }
    }
  }

  /** Index of the coal lump under the cursor (top-most lump first), -1 if none. */
  private coalHitIndex(mx: number, my: number): number {
    if (mx < 0 || this.W <= 0 || !this.coalHeap.length) return -1;
    const sx = this.supplyX("coal");
    const sy = this.supplyInit ? this.supplyY.coal : this.supplyTargetY("coal");
    const surf = this.supplySnowSurf("coal");
    for (let i = this.coalHeap.length - 1; i >= 0; i--) {
      const k = this.coalHeap[i];
      // buried lumps are hidden under snow and can't be clicked
      if (sy + k.dy - k.r >= surf - 0.5) continue;
      const dx = mx - (sx + k.dx);
      const dy = my - (sy + k.dy);
      const rr = k.r * 1.15 + 1.5;
      if (dx * dx + dy * dy <= rr * rr) return i;
    }
    return -1;
  }

  /** Current snow surface y at a supply slot (ground pile), Infinity when unavailable. */
  private supplySnowSurf(kind: PropKind): number {
    const g = this.ground;
    if (!g || g.cols <= 1 || g.w <= 1) return Infinity;
    const x = clamp(this.supplyX(kind), g.x0 + 0.01, g.x0 + g.w - 0.01);
    return pileSurfaceY(g, x);
  }

  /** Pile whose snow surface covers point (x, y) from above (the pile the point is buried in), if any. */
  private pileAtSurfaceY(x: number, y: number): number {
    for (const p of this.pilesOrder) {
      if (x < p.x0 || x > p.x0 + p.w) continue;
      const s = pileSurfaceY(p, clamp(x, p.x0 + 0.01, p.x0 + p.w - 0.01));
      if (s <= y) return s;
    }
    return Infinity;
  }

  /** Bottom-right supply piles: kinds with stock left, seated on the snow surface at fixed slots. */
  supplyItems(): SupplyItem[] {
    // coal uses per-lump hit testing (coalHitIndex); its circle only covers the hovering fallback
    const hit: Record<PropKind, number> = { coal: 34, twig: 26, carrot: 30, scarf: 28 };
    return PROP_KINDS.filter((k) => this.stock[k] > 0).map((kind) => {
      const y = this.supplyInit ? this.supplyY[kind] : this.supplyTargetY(kind);
      return { kind, x: this.supplyX(kind), y, hitR: hit[kind] };
    });
  }

  /** Index of the Christmas tree under the pointer (topmost drawn first? no — last added wins), -1 if none. */
  private treeHitIndex(mx: number, my: number): number {
    if (mx < 0 || this.pointCovered(mx, my)) return -1;
    for (let i = this.christmasTrees.length - 1; i >= 0; i--) {
      const t = this.christmasTrees[i];
      if (!t.init) continue;
      const lp = this.tiltLocal(t.tilt || 0, mx - t.x, my - t.y);
      const dx = Math.abs(lp.u);
      const up = -lp.v;
      if (up < -12 || up > 218 || dx > 58) continue;
      // narrow near the star, wider toward the lower boughs
      const halfW = up < 30 ? 17 : up < 72 ? 36 : 58;
      if (dx <= halfW) return i;
    }
    return -1;
  }

  /** Bottom attachment y for the tree: always sits on the taskbar edge, never on top of the snow layer. */
  private treeBottomY(): number {
    return Math.max(34, this.groundTop > 0 ? this.groundTop - 1 : this.H - 1);
  }

  /** Interactive hover for the Christmas tree (keeps the overlay from being click-through). */
  hoveringTree(mx: number, my: number): boolean {
    return this.draggingTree || this.treeHitIndex(mx, my) >= 0;
  }

  private ensureTreesPlaced(): void {
    if (this.W <= 0 || this.groundTop <= 0) return;
    if (!this.christmasTrees.length) {
      this.christmasTrees.push({
        id: this.nextTreeId++,
        x: this.W - 74,
        y: this.groundTop - 1,
        init: true,
        dragging: false,
        grabX: 0,
        grabY: 0,
        tilt: 0,
        tiltV: 0,
        hitCd: 0,
      });
    }
    for (const t of this.christmasTrees) {
      t.x = clamp(t.x, 58, Math.max(58, this.W - 58));
      t.y = clamp(t.y, 34, Math.max(34, this.H - 4));
    }
  }

  /** Current base position of the bare tree in the twig supply slot, or null when it has been uprooted. */
  private bareTreePos(): { x: number; y: number } | null {
    if (this.W <= 0 || this.stock.twig <= 0) return null;
    return {
      x: this.supplyX("twig"),
      y: this.supplyInit ? this.supplyY.twig : this.supplyTargetY("twig"),
    };
  }

  /** Exact hit test on the bare tree: branch index, trunk, or null. */
  private bareTreeHit(mx: number, my: number): { branch: number } | { trunk: true } | null {
    const pos = this.bareTreePos();
    if (!pos || this.pointCovered(mx, my)) return null;
    // buried under fresh snow: hidden and not clickable
    const surf = this.supplySnowSurf("twig");
    if (my > surf + 0.5) return null;
    const lx = mx - pos.x;
    const ly = my - pos.y;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.bareTree.branches.length; i++) {
      const b = this.bareTree.branches[i];
      if (b.plucked) continue;
      const d = World.segDist(lx, ly, b.ox, b.sy, b.ox + b.dx * b.len, b.sy + b.dy * b.len);
      if (d <= 12 && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) return { branch: best };
    const up = -ly;
    if (up >= -4 && up <= 111) {
      const half = (up < 8 ? 16 : 13 - (up - 8) * 0.07) + 2;
      if (Math.abs(lx) <= half) return { trunk: true };
    }
    return null;
  }

  /** Pull one branch off the bare tree straight into the hand, preserving its exact shape / length / angle. */
  private pluckBareBranch(index: number): boolean {
    const pos = this.bareTreePos();
    const b = this.bareTree.branches[index];
    if (!pos || !b || b.plucked) return false;
    b.plucked = true;
    this.rollBall = null;
    this.heldProp = "twig";
    this.heldScale = clamp(b.len / PROP_SIZE.twigLen, PROP_SCALE_MIN, PROP_SCALE_MAX);
    this.heldRot = Math.atan2(b.dy, b.dx);
    this.heldSeed = b.seed;
    this.snowPuff(pos.x + b.ox, pos.y + b.sy, 3, 0.5);
    return true;
  }

  /** Uproot the whole leafless tree once every branch has been plucked: the trunk goes straight into
 *  the hand as an oversized twig prop (can be stuck into a snowball or dropped like any branch). */
  private uprootBareTree(): void {
    const pos = this.bareTreePos();
    if (pos) this.snowPuff(pos.x, pos.y - 2, 10, 1);
    this.rollBall = null;
    this.heldProp = "twig";
    this.heldScale = clamp(TRUNK_TWIG_LEN / PROP_SIZE.twigLen, PROP_SCALE_MIN, PROP_SCALE_MAX);
    this.heldRot = -Math.PI / 2; // held upright like it stood, base at the cursor
    this.heldSeed = TRUNK_TWIG_SEED;
    this.bareTree = makeBareTree();
    this.stock.twig = 0;
  }

  /** Small burst of snow powder for feedback when pulling branches / uprooting the trunk. */
  private snowPuff(x: number, y: number, count: number, power: number): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * (0.15 + Math.random() * 0.7);
      const sp = (40 + Math.random() * 95) * power;
      const life = 0.32 + Math.random() * 0.3;
      this.bursts.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 1.6 + Math.random() * 2.3,
        alpha: 0.85,
        life,
        maxLife: life,
      });
    }
  }

  /** True when a front window / dialog / popup covers this screen point: snow & props there are hidden
   *  and the overlay must stay click-through so the app underneath stays usable. */
  pointCovered(mx: number, my: number): boolean {
    if (mx < 0 || my < 0) return false;
    const occ = this.occluders;
    for (let i = 0; i < occ.length; i++) {
      const r = occ[i];
      if (mx >= r.l && mx <= r.r && my >= r.t && my <= r.b) return true;
    }
    return false;
  }

  /** Is the cursor over something interactive made of props (supply, loose item, worn prop)? */
  hoveringProp(mx: number, my: number): boolean {
    if (mx < 0 || this.W <= 0) return false;
    if (this.propMenu) {
      const m = this.propMenu;
      if (mx >= m.x && mx <= m.x + m.w && my >= m.y && my <= m.y + m.h) return true;
    }
    if (this.pointCovered(mx, my)) return false;
    if (this.bareTreeHit(mx, my) !== null) return true;
    if (this.supplyAt(mx, my) !== null) return true;
    if (this.looseAt(mx, my) >= 0) return true;
    if (this.placedPropAt(mx, my) >= 0) return true;
    return false;
  }

  private supplyAt(mx: number, my: number): PropKind | null {
    if (mx < 0 || this.W <= 0) return null;
    // coal: the exact lump under the cursor
    if (this.stock.coal > 0 && this.coalHitIndex(mx, my) >= 0) return "coal";
    for (const s of this.supplyItems()) {
      if (s.kind === "coal") continue;
      // the leafless tree has per-branch / trunk hit testing (bareTreeHit), not a circle
      if (s.kind === "twig") continue;
      // buried under fresh snow: not clickable until the snow is cleared again
      if (this.supplySnowSurf(s.kind) < s.y - 6) continue;
      const dx = mx - s.x;
      const dy = my - s.y;
      if (dx * dx + dy * dy <= s.hitR * s.hitR) return s.kind;
    }
    return null;
  }

  private looseAt(mx: number, my: number): number {
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const l = this.loose[i];
      const s = l.scale;
      // resting item buried under fresh snow: hidden, can't be clicked
      if (l.resting && l.pile) {
        const p = this.pileById(l.pile);
        if (p && l.x >= p.x0 && l.x <= p.x0 + p.w) {
          const surf = pileSurfaceY(p, clamp(l.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
          if (surf < l.y - 12 * s) continue;
        }
      }
      // airborne items are centred on their reference point; landed ones rest a little above the snow line
      let cx = l.x;
      let cy = l.y;
      let hr = 20 * s + 4;
      if (l.kind === "coal") {
        hr = PROP_SIZE.coal * s + 5;
        if (l.resting) cy = l.y - 6 * s;
      } else if (l.kind === "twig") {
        if (Math.abs(l.seed - TRUNK_TWIG_SEED) < 0.01) {
          // trunk: hit-test along its whole length (its x/y is the geometric centre)
          const sh = this.loosePropShape(l);
          if (World.segDist(mx, my, sh.ax, sh.ay, sh.bx, sh.by) <= sh.rr + 12) return i;
          continue;
        }
        hr = 23 * s + 4;
        if (l.resting) cy = l.y - 3 * s;
        else {
          const L = PROP_SIZE.twigLen * s;
          cx = l.x + Math.cos(l.rot) * L * 0.45;
          cy = l.y + Math.sin(l.rot) * L * 0.45;
        }
      } else if (l.kind === "carrot") {
        hr = PROP_SIZE.carrotLen * 0.5 * s + 6;
        if (l.resting) cy = l.y - 4 * s;
        else {
          const L = PROP_SIZE.carrotLen * s;
          cx = l.x + Math.cos(l.rot) * L * 0.45;
          cy = l.y + Math.sin(l.rot) * L * 0.45;
        }
      } else {
        hr = PROP_SIZE.scarfR * s + 6;
        if (l.resting) cy = l.y - PROP_SIZE.scarfR * s;
      }
      const dx = mx - cx;
      const dy = my - cy;
      if (dx * dx + dy * dy <= hr * hr) return i;
    }
    return -1;
  }

  /** Distance from point (px,py) to the segment a→b. */
  private static segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const vx = bx - ax;
    const vy = by - ay;
    const l2 = vx * vx + vy * vy;
    let t = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  /** Which worn decoration is under the cursor? (index into this.props, -1 if none) */
  private placedPropAt(mx: number, my: number): number {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      const b = this.ballById(p.ballId);
      if (!b) continue;
      const s = p.scale;
      const ax = b.x + p.u * b.r;
      const ay = b.y + p.v * b.r;
      if (p.kind === "coal") {
        const rr = PROP_SIZE.coal * s + 5;
        const dx = mx - ax;
        const dy = my - ay;
        if (dx * dx + dy * dy <= rr * rr) return i;
      } else if (p.kind === "twig" || p.kind === "carrot") {
        const dx = Math.cos(p.rot);
        const dy = Math.sin(p.rot);
        const L = (p.kind === "twig" ? PROP_SIZE.twigLen : PROP_SIZE.carrotLen) * s;
        // widen the hit region to the whole twig including its fork
        const ax0 = ax - (p.kind === "twig" ? dx * L * 0.1 : 0);
        const ay0 = ay - (p.kind === "twig" ? dy * L * 0.1 : 0);
        const bx = ax + dx * L;
        const by = ay + dy * L;
        const rr = (p.kind === "twig" ? 9 : PROP_SIZE.carrotLen * 0.2) * s + 5;
        if (World.segDist(mx, my, ax0, ay0, bx, by) <= rr) return i;
      } else {
        // scarf band centred at the drop point (rotated by p.rot) + hanging tail — native size, never scaled with the ball
        const R = PROP_SIZE.scarfR * s;
        const c = Math.cos(-p.rot);
        const sn = Math.sin(-p.rot);
        const lx = (mx - ax) * c - (my - ay) * sn;
        const ly = (mx - ax) * sn + (my - ay) * c;
        const ex = lx / (R * 1.0);
        const ey = ly / (R * 0.46);
        if (ex * ex + ey * ey <= 1) return i;
        if (lx >= R * 0.3 && lx <= R * 1.05 && ly >= 0 && ly <= R * 1.2) return i;
      }
    }
    return -1;
  }

  /** Where a dropped item would come to rest: the highest snow surface at x that is at/below the drop height. */
  private restSpot(x: number, y: number): { x: number; y: number; pile: string } {
    let best = Infinity;
    let bestPile: Pile | null = null;
    for (const p of this.pilesOrder) {
      if (x < p.x0 || x > p.x0 + p.w) continue;
      const s = pileSurfaceY(p, clamp(x, p.x0 + 0.01, p.x0 + p.w - 0.01));
      if (s >= y - 8 && s < best) {
        best = s;
        bestPile = p;
      }
    }
    if (!(best < Infinity) || !bestPile) {
      const g = this.ground;
      best = pileSurfaceY(g, clamp(x, g.x0 + 1, g.x0 + g.w - 1));
      bestPile = g;
    }
    return { x: clamp(x, 8, this.W - 8), y: best, pile: bestPile.id };
  }

  /**
   * Resting angle for a loose uprooted trunk: follow the local snow slope and account for the
   * trunk's taper (thick root flare rests a little higher than the slim tip), so both ends sit
   * flat on the snow instead of rooting the base in and lifting the tip.
   */
  private trunkRestAngle(pileId: string | null, x: number): number {
    const taperTilt = Math.atan2(12.6, TRUNK_TWIG_LEN); // ~0.116 rad: root flare thicker than tip
    const p = this.pileById(pileId);
    if (!p || p.w < 2) return taperTilt;
    const span = Math.min(26, p.w * 0.2);
    const x1 = clamp(x - span, p.x0 + 0.01, p.x0 + p.w - 0.01);
    const x2 = clamp(x + span, p.x0 + 0.01, p.x0 + p.w - 0.01);
    if (x2 - x1 < 1) return taperTilt;
    const slope = (pileSurfaceY(p, x2) - pileSurfaceY(p, x1)) / (x2 - x1);
    return clamp(Math.atan(slope) + taperTilt, -0.55, 0.8);
  }

  /** Public lookup: the snow pile with this id (ground pile included), or null when the window is gone. */
  pileById(id: string | null | undefined): Pile | null {
    if (!id) return null;
    if (id === "__ground__") return this.ground;
    return this.piles.get(id) ?? null;
  }

  private addStock(kind: PropKind): void {
    if (kind === "coal") {
      // coal is physical: each refill drops real lumps onto the heap (stops when the heap is full)
      for (let i = 0; i < RESTOCK.coal; i++) {
        if (this.stock.coal >= COAL_HEAP_MAX) break;
        if (this.spawnCoalLump()) this.stock.coal++;
      }
      return;
    }
    this.stock[kind] += RESTOCK[kind];
  }

  private ballById(id: number): Ball | null {
    for (const b of this.balls) if (b.id === id && b.alive) return b;
    return null;
  }

  /** Open the tiny right-click panel next to the cursor for a placed or loose decoration item. */
  private openPropMenu(targetKind: "placed" | "loose", targetId: number, mx: number, my: number): void {
    const w = 66;
    const h = 34;
    let x = mx + 10;
    let y = my - h - 12;
    if (x + w > this.W - 4) x = mx - w - 10;
    x = clamp(x, 4, Math.max(4, this.W - w - 4));
    y = clamp(y, 4, Math.max(4, this.H - h - 4));
    this.propMenu = {
      x,
      y,
      w,
      h,
      btn: { x: x + 5, y: y + 5, w: w - 10, h: h - 10 },
      targetKind,
      targetId,
    };
  }

  private deleteProp(targetKind: "placed" | "loose", id: number): void {
    if (targetKind === "placed") this.props = this.props.filter((p) => p.id !== id);
    else this.loose = this.loose.filter((l) => l.id !== id);
  }

  /**
   * Decorations stuck on balls that just vanished (merged away / shattered) are knocked off as
   * free-falling items — same look, size and tilt — instead of silently disappearing.
   */
  /**
   * Where a detached placed decoration starts as a loose item. Normal props keep their anchor point;
   * the long trunk is tracked by its geometric centre so it tumbles around its middle and never
   * teleports sideways when it lands.
   */
  private loosePosFromPlaced(p: PlacedProp, b: Ball): { x: number; y: number } {
    const ax = b.x + p.u * b.r;
    const ay = b.y + p.v * b.r;
    if (p.kind === "twig" && Math.abs(p.seed - TRUNK_TWIG_SEED) < 0.01) {
      const L = PROP_SIZE.twigLen * p.scale;
      return { x: ax + Math.cos(p.rot) * L * 0.5, y: ay + Math.sin(p.rot) * L * 0.5 };
    }
    return { x: ax, y: ay };
  }

  private knockOffProps(balls: Ball[], kickVx: number, kickVy: number): void {
    if (!this.props.length) return;
    let touched = false;
    const kept: PlacedProp[] = [];
    for (const p of this.props) {
      const b = balls.find((x) => x.id === p.ballId);
      if (!b) {
        kept.push(p);
        continue;
      }
      touched = true;
      const pos = this.loosePosFromPlaced(p, b);
      this.loose.push({
        id: this.nextPropId++,
        kind: p.kind,
        x: clamp(pos.x, 8, Math.max(8, this.W - 8)),
        y: clamp(pos.y, 4, Math.max(4, this.H - 2)),
        seed: p.seed,
        scale: p.scale,
        vx: clamp(kickVx + (Math.random() - 0.5) * 140, -600, 600),
        vy: clamp(kickVy - 40 - Math.random() * 90, -700, 0),
        rot: p.rot,
        vrot: (Math.random() - 0.5) * 4,
        resting: false,
        pile: null,
      });
    }
    if (touched) this.props = kept;
  }

  /**
   * Release a decoration item. Over ANY snowball (a lone ball, a two-ball stack, a full snowman)
   * it sticks exactly at the cursor point with the orientation / scale the user set in hand.
   * Anywhere else it is thrown off the hand and falls freely onto the snow below.
   */
  private placeProp(kind: PropKind, mx: number, my: number, scale: number, rot: number, seed: number): void {
    // The uprooted trunk is long and double-ended: whichever end (root at the cursor, or the far
    // tip) is pushed into a snowball sticks there, so both ends can be planted in a snowman.
    if (kind === "twig" && Math.abs(seed - TRUNK_TWIG_SEED) < 0.01) {
      const L = PROP_SIZE.twigLen * scale;
      const dx = Math.cos(rot);
      const dy = Math.sin(rot);
      const tipX = mx + dx * L;
      const tipY = my + dy * L;
      let bestBall: Ball | null = null;
      let bestTip = false;
      let bestD = Infinity;
      for (const b of this.balls) {
        if (!b.alive || b.held || this.isBallLoaded(b)) continue;
        const dr = Math.hypot(mx - b.x, my - b.y);
        const dt = Math.hypot(tipX - b.x, tipY - b.y);
        const rootIn = dr <= b.r + 1;
        const tipIn = dt <= b.r + 1;
        if (!rootIn && !tipIn) continue;
        const useTip = tipIn && (!rootIn || dt < dr);
        const d = useTip ? dt : dr;
        if (d < bestD) {
          bestD = d;
          bestBall = b;
          bestTip = useTip;
        }
      }
      if (bestBall) {
        const ax = bestTip ? tipX : mx;
        const ay = bestTip ? tipY : my;
        const u = clamp((ax - bestBall.x) / bestBall.r, -0.97, 0.97);
        const v = clamp((ay - bestBall.y) / bestBall.r, -0.97, 0.97);
        // mirrored rotation keeps the far end exactly where it was in hand while the chosen end is anchored
        const placeRot = bestTip ? wrapAngle(rot + Math.PI) : rot;
        this.props.push({ id: this.nextPropId++, kind, ballId: bestBall.id, u, v, rot: placeRot, scale, seed });
        return;
      }
    }
    const b = this.ballAt(mx, my);
    if (b) {
      // exact drop point kept (no snapping, no auto-centering); works on any ball
      const u = clamp((mx - b.x) / b.r, -0.97, 0.97);
      const v = clamp((my - b.y) / b.r, -0.97, 0.97);
      this.props.push({ id: this.nextPropId++, kind, ballId: b.id, u, v, rot, scale, seed });
      return;
    }
    // not on a ball: fly off the hand, then gravity takes over (see stepLoose)
    const f = this.cursorFlick();
    // the trunk is tracked at its geometric centre from the moment it leaves the hand: it spins
    // around its middle while falling and lands exactly underneath itself (no sideways jump).
    let x = mx;
    let y = my;
    if (kind === "twig" && Math.abs(seed - TRUNK_TWIG_SEED) < 0.01) {
      const L = PROP_SIZE.twigLen * scale;
      x = mx + Math.cos(rot) * L * 0.5;
      y = my + Math.sin(rot) * L * 0.5;
    }
    x = clamp(x, 8, this.W - 8);
    y = clamp(y, 4, this.H - 2);
    this.loose.push({
      id: this.nextPropId++,
      kind,
      x,
      y,
      seed,
      scale,
      vx: clamp(f.vx * 0.5, -700, 700),
      vy: clamp(f.vy * 0.45, -900, 400),
      rot,
      vrot: (Math.random() - 0.5) * 3.2,
      resting: false,
      pile: null,
    });
  }

  /** Highest snow surface at x that a falling sample point at `bottom` has reached / entered. */
  private snowHitAt(x: number, bottom: number): { y: number; pile: Pile } | null {
    let best: { y: number; pile: Pile } | null = null;
    for (const p of this.pilesOrder) {
      if (x < p.x0 || x > p.x0 + p.w) continue;
      const sy = pileSurfaceY(p, clamp(x, p.x0 + 0.01, p.x0 + p.w - 0.01));
      if (bottom >= sy && (!best || sy < best.y)) best = { y: sy, pile: p };
    }
    if (!best) {
      const g = this.ground;
      if (x >= g.x0 && x <= g.x0 + g.w) {
        const sy = pileSurfaceY(g, clamp(x, g.x0 + 0.01, g.x0 + g.w - 0.01));
        if (bottom >= sy) best = { y: sy, pile: g };
      }
    }
    return best;
  }

  /** Free-fall + landing physics for dropped props. They fall with gravity and settle on the snow. */
  private stepLoose(dt: number): void {
    if (!this.loose.length) return;
    for (const l of this.loose) {
      const isTrunk = l.kind === "twig" && Math.abs(l.seed - TRUNK_TWIG_SEED) < 0.01;
      const L = PROP_SIZE.twigLen * l.scale;
      // for the trunk, l.y is the geometric centre and this is how far the centre sits above the snow
      const lift = isTrunk ? 8.2 * (L / TRUNK_TWIG_LEN) : 0;
      if (l.resting) {
        // the snow under a resting item may be rolled away: then it loses support and falls to the new ground.
        // (snow piling UP over the item never moves it — it just gets buried where it lies)
        let drop = false;
        if (l.pile) {
          const p = this.pileById(l.pile);
          if (!p) drop = true;
          else if (l.x >= p.x0 && l.x <= p.x0 + p.w) {
            const surf = pileSurfaceY(p, clamp(l.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
            if (surf - lift > l.y + 1.5) drop = true;
          } else {
            const spot = this.restSpot(l.x, l.y);
            if (spot.y - lift > l.y + 1.5) drop = true;
          }
        } else {
          const spot = this.restSpot(l.x, l.y);
          if (spot.y - lift > l.y + 1.5) drop = true;
        }
        if (drop) {
          l.resting = false;
          l.pile = null;
          l.vx = 0;
          l.vy = 0;
          l.vrot = 0;
          if (!isTrunk) l.rot = PROP_REST_ROT[l.kind];
        }
        continue;
      }
      l.vy += Cfg.gravity * dt;
      if (l.vy > 1500) l.vy = 1500;
      l.vx *= Math.max(0, 1 - 0.3 * dt);
      l.x += l.vx * dt;
      if (l.x < 6) {
        l.x = 6;
        l.vx = 0;
      } else if (l.x > this.W - 6) {
        l.x = this.W - 6;
        l.vx = 0;
      }
      l.y += l.vy * dt;
      l.rot += l.vrot * dt;

      if (isTrunk) {
        // A tumbling trunk touches the snow with whichever part gets there first (root flare, shaft
        // or slim tip). Once any sampled part reaches the snow it settles flat on that surface at
        // the very same x — it never slides itself sideways just because it stopped tumbling.
        let landed: { y: number; pile: Pile } | null = null;
        if (l.vy >= 0) {
          const sc = L / TRUNK_TWIG_LEN;
          const dx = Math.cos(l.rot);
          const dy = Math.sin(l.rot);
          const thickV = Math.abs(Math.cos(l.rot));
          for (const t of [0, 0.25, 0.5, 0.75, 1]) {
            const along = (t - 0.5) * L;
            const sx = clamp(l.x + dx * along, 4, this.W - 4);
            const sy = l.y + dy * along;
            const thick = (14.5 * (1 - t) + 1.9 * t) * sc;
            const bottom = sy + thick * thickV;
            const h = this.snowHitAt(sx, bottom);
            if (h && (!landed || h.y < landed.y)) landed = h;
          }
        }
        if (landed) {
          const pile = landed.pile;
          const cx = clamp(l.x, 8, Math.max(8, this.W - 8));
          l.x = cx;
          let surf: number;
          let pileId: string;
          if (cx >= pile.x0 && cx <= pile.x0 + pile.w) {
            surf = pileSurfaceY(pile, clamp(cx, pile.x0 + 0.01, pile.x0 + pile.w - 0.01));
            pileId = pile.id;
          } else {
            const spot = this.restSpot(cx, l.y);
            surf = spot.y;
            pileId = spot.pile;
          }
          l.y = surf - lift;
          l.vx = 0;
          l.vy = 0;
          l.vrot = 0;
          l.rot = this.trunkRestAngle(pileId, l.x);
          l.resting = true;
          l.pile = pileId;
        }
        continue;
      }

      const spot = this.restSpot(l.x, l.y);
      if (l.vy >= 0 && l.y >= spot.y) {
        l.x = spot.x;
        l.y = spot.y;
        l.vx = 0;
        l.vy = 0;
        l.vrot = 0;
        l.rot = PROP_REST_ROT[l.kind];
        l.resting = true;
        l.pile = spot.pile;
      }
    }
  }

  /** right-button snow rolling in progress (used to keep mouse capture while rolling) */
  get rolling(): boolean {
    return this.rollBall !== null;
  }

  // ------------------------------------------------------------------ setup

  /**
   * Snow slumping / rounding. Columns currently shaded by a snowball neither gain nor lose snow:
   * flakes can't pile up there, so the ball is never nudged upward by fresh snow.
   */
  private relaxPile(p: Pile, dt: number): void {
    const h = p.h;
    const n = p.cols;
    const blocked: boolean[] = new Array(n);
    let anyBlocked = false;
    for (let i = 0; i < n; i++) {
      const b = this.colCover(p, i) > 0.55 || colShadedByWindow(p, i);
      blocked[i] = b;
      if (b) anyBlocked = true;
    }
    // 1) slump: snow slides off slopes steeper than `slack`
    for (let i = 1; i < n; i++) {
      if (blocked[i] || blocked[i - 1]) continue; // keep snow under snowballs still
      const d = h[i] - h[i - 1];
      if (d > Cfg.slack) {
        const m = (d - Cfg.slack) * 0.35;
        h[i] -= m;
        h[i - 1] += m;
      } else if (d < -Cfg.slack) {
        // h[i-1] is higher than h[i]: slide snow down from i-1 into i
        const m = (-d - Cfg.slack) * 0.35;
        h[i] += m;
        h[i - 1] -= m;
      }
    }
    // 2) gentle smoothing -> rounded mounds
    const k = Math.min(1, dt * 2.2) * 0.5;
    for (let i = 1; i < n - 1; i++) {
      if (anyBlocked && blocked[i]) continue;
      let a = h[i - 1];
      let b = h[i + 1];
      if (anyBlocked) {
        if (blocked[i - 1]) a = h[i];
        if (blocked[i + 1]) b = h[i];
      }
      const avg = (a + b) * 0.5;
      h[i] += (avg - h[i]) * k;
    }
    // 3) clamp to each column's own capacity (lumpy cap profile on desktop icons)
    for (let i = 0; i < n; i++) {
      const cap = colCap(p, i);
      if (h[i] > cap) h[i] = cap;
      else if (h[i] < 0.0005) h[i] = 0;
    }
  }

  /**
   * 0..1: how strongly this pile column is sheltered by a snowball sitting on it.
   * 1 = right under the middle of the ball (no snow settles), fading smoothly to 0 at the rim so the
   * outer edge keeps collecting snow almost normally — a gradual falloff instead of a hard cut.
   */
  private colCover(p: Pile, i: number): number {
    const balls = this.balls;
    if (balls.length === 0) return 0;
    const x = p.x0 + i * p.colW;
    if (x < p.x0 || x > p.x0 + p.w) return 0;
    const surf = pileSurfaceY(p, clamp(x, p.x0 + 0.01, p.x0 + p.w - 0.01));
    let cov = 0;
    for (const b of balls) {
      if (!b.alive) continue;
      const u = Math.abs(x - b.x) / (b.r * 1.02);
      if (u >= 1) continue;
      const bot = b.y + b.r;
      if (!(bot <= surf + 30 && bot >= surf - p.maxH - 12)) continue;
      const c = 1 - u * u; // 1 under the centre → 0 at the rim
      if (c > cov) cov = c;
    }
    return cov;
  }

  private makePile(id: string, isGround: boolean, x0: number, topY: number, w: number): Pile {
    const cols = Math.max(2, Math.round(w / Cfg.colW) + 1);
    return {
      id,
      isGround,
      isIcon: false,
      profile: null,
      x0,
      topY,
      w,
      cols,
      colW: Cfg.colW,
      h: new Float32Array(cols),
      gain: isGround && this.isTaskbar ? 2 : 1,
      maxH: isGround ? Cfg.maxGroundPile : Cfg.maxWindowPile,
      lightsAt: -1,
      seed: hashStr(id),
      missing: 0,
      rad: 0,
      occl: null,
      occlBot: null,
      frontOccluders: [],
    };
  }

  private resizePileWidth(p: Pile, newW: number): void {
    const cols = Math.max(2, Math.round(newW / Cfg.colW) + 1);
    if (cols === p.cols) {
      p.w = newW;
      return;
    }
    const nh = new Float32Array(cols);
    nh.set(p.h.subarray(0, Math.min(cols, p.cols)));
    p.h = nh;
    p.cols = cols;
    p.colW = Cfg.colW;
    p.w = newW;
    p.occl = null;
    p.occlBot = null;
    p.profile = null;
  }

  resize(W: number, H: number): void {
    this.W = W;
    this.H = H;
    if (Math.abs(this.ground.w - W) > 1) {
      this.resizePileWidth(this.ground, W);
      this.ground.x0 = 0;
    }
    this.ground.topY = this.groundTop;
    this.ensureFlakes(true);
    this.ensureTreesPlaced();
    this.ensureSlingshotsPlaced();
  }

  setGround(top: number, taskbar: boolean): void {
    if (top <= 0) return;
    if (Math.abs(top - this.groundTop) > 0.5 || taskbar !== this.isTaskbar) {
      this.groundTop = top;
      this.isTaskbar = taskbar;
      this.ground.topY = top;
      this.ground.gain = taskbar ? 2 : 1;
    }
  }

  /** Apply a fresh window snapshot from the Rust side (logical CSS pixels, front -> back). */
  applySnapshot(s: Snapshot): void {
    this.setGround(s.groundTop, s.taskbar);
    this.ensureTreesPlaced();
    this.ensureSlingshotsPlaced();
    // front windows cover the desktop: snow, balls and props are clipped out of these rects
    const occ = s.occluders ?? [];
    this.occluders = occ
      .slice(0, MAX_OCCLUDERS)
      .map((w) => ({ id: w.id, l: w.l, t: w.t, r: w.r, b: w.b, rad: w.rad ?? 0 }));
    // ground (taskbar) snow is only visible on the desktop: hide it behind every window / popup rect
    const gp = this.ground;
    if (gp && gp.cols > 1 && gp.w > 1) {
      if (!gp.occlBot || gp.occlBot.length !== gp.cols) gp.occlBot = new Float32Array(gp.cols);
      gp.occlBot.fill(-Infinity);
      for (const r of this.occluders) {
        if (r.r <= gp.x0 || r.l >= gp.x0 + gp.w) continue;
        const c0 = Math.max(0, Math.floor((r.l - gp.x0) / gp.colW));
        const c1 = Math.min(gp.cols - 1, Math.ceil((r.r - gp.x0) / gp.colW));
        for (let c = c0; c <= c1; c++) if (r.b > gp.occlBot[c]) gp.occlBot[c] = r.b;
      }
    }
    const dtPoll = Math.max(0.001, Cfg.pollMs / 1000);
    const seen = new Set<string>();

    for (const w of s.windows) {
      const width = w.r - w.l;
      if (width < 30) continue;
      // windows buried behind/below the taskbar never collect snow (their piles would sit under the ground pile)
      if (w.t >= this.groundTop - 10) continue;
      seen.add(w.id);
      let p = this.piles.get(w.id);
      if (!p) {
        p = this.makePile(w.id, false, w.l, w.t, width);
        p.rad = w.rad ?? 0;
        if (this.lightsOn) p.lightsAt = this.time;
        this.piles.set(w.id, p);
        continue;
      }
      p.rad = w.rad ?? 0;
      if (Math.abs(p.w - width) > 2) {
        this.resizePileWidth(p, width);
        p.lightsAt = this.lightsOn ? this.time : -1;
      }
      const dx = w.l - p.x0;
      const dy = w.t - p.topY;
      if (Math.abs(dx) > 0.6 || Math.abs(dy) > 0.6) {
        const vx = dx / dtPoll;
        const vy = dy / dtPoll;
        if (Math.hypot(vx, vy) > 90) this.shakePile(p, vx, vy);
        p.x0 = w.l;
        p.topY = w.t;
      }
      p.missing = 0;
    }

    // windows that vanished (closed / minimized / cloaked)
    for (const [id, p] of Array.from(this.piles.entries())) {
      if (seen.has(id) || p.isIcon) continue;
      p.missing++;
      if (p.missing >= 2) {
        this.shakePile(p, (Math.random() * 2 - 1) * 800, 400);
        this.piles.delete(id);
      }
    }

    const arr: Pile[] = [];
    for (const w of s.windows) {
      const p = this.piles.get(w.id);
      if (p) arr.push(p);
    }
    // desktop icons sit on the desktop: behind every window pile, above the taskbar ground
    for (const ic of this.iconRects) {
      const p = this.piles.get(ic.id);
      if (p && p.isIcon) arr.push(p);
    }
    arr.push(this.ground);
    this.pilesOrder = arr;

    // Front occluders for each pile, in exact front-to-back order. Every visible window/dialog/popup
    // before the pile's own HWND hides it; desktop icons and ground snow sit behind all of them.
    const occRank = new Map<string, number>();
    this.occluders.forEach((o, i) => {
      if (o.id && !occRank.has(o.id)) occRank.set(o.id, i);
    });
    for (const p of arr) {
      if (p.isGround) {
        p.frontOccluders = this.occluders;
      } else {
        const rank = occRank.get(p.id);
        p.frontOccluders = rank === undefined
          ? this.occluders.filter((o) => o.id !== p.id)
          : this.occluders.slice(0, rank);
      }
    }

    // Per-column cover line (kept for snowfall blocking): use the full front occluder list so
    // dialogs/popups count too, not only other app windows.
    for (const p of arr) {
      if (p.isGround) continue;
      if (!p.occl || p.occl.length !== p.cols) p.occl = new Float32Array(p.cols);
      p.occl.fill(Infinity);
      for (const f of p.frontOccluders ?? []) {
        if (f.b <= p.topY - p.maxH - 2) continue; // window sits completely above this pile
        if (f.r <= p.x0 || f.l >= p.x0 + p.w) continue;
        const c0 = Math.max(0, Math.ceil((f.l - p.x0) / p.colW));
        const c1 = Math.min(p.cols - 1, Math.floor((f.r - p.x0) / p.colW));
        for (let c = c0; c <= c1; c++) {
          if (f.t < p.occl[c]) p.occl[c] = f.t;
        }
      }
    }

    // Occlusion is display-only: snow that already piled up on the desktop (ground, window tops,
    // icons) is NOT erased when a window / popup / fullscreen app covers it. The renderer masks the
    // covered part, snowfall simply skips covered columns while they are hidden, and the original
    // snow comes back unchanged once the desktop is uncovered again.
  }

  private iconRects: IconInfo[] = [];

  /** Desktop icon rectangles from the Rust shell probe: each icon gets a little snow cap on top. */
  setDesktopIcons(list: IconInfo[]): void {
    const ok = (r: IconInfo) =>
      r.r - r.l >= 14 && r.b - r.t >= 12 && r.t < this.groundTop - 12 && r.r > 0 && r.l < this.W;
    const keep = new Set<string>();
    const good: IconInfo[] = [];
    for (const r of list) {
      if (!ok(r)) continue;
      good.push(r);
      keep.add(r.id);
      const w = r.r - r.l;
      let p = this.piles.get(r.id);
      if (!p) {
        p = this.makePile(r.id, false, r.l, r.t, w);
        p.isIcon = true;
        p.gain = Cfg.iconGain;
        p.maxH = Cfg.maxIconPile;
        p.lightsAt = -1;
        p.profile = this.makeIconProfile(p);
        this.piles.set(r.id, p);
      } else {
        if (Math.abs(p.w - w) > 2) this.resizePileWidth(p, w);
        p.x0 = r.l;
        p.topY = r.t;
      }
      p.missing = 0;
    }
    for (const [id, p] of Array.from(this.piles.entries())) {
      if (p.isIcon && !keep.has(id)) this.piles.delete(id);
    }
    this.iconRects = good;
  }

  /**
   * Natural snow-cap silhouette for a desktop icon: a rounded dome that tapers to nothing at both
   * ends, with a couple of irregular lumps (seeded per icon) so every icon gets its own shape
   * instead of a flat rectangular bar.
   */
  private makeIconProfile(p: Pile): Float32Array {
    const n = p.cols;
    const out = new Float32Array(n);
    const s1 = p.seed * 37.0;
    const s2 = p.seed * 91.0;
    const skew = (p.seed - 0.5) * 0.34; // a little left/right asymmetry
    for (let i = 0; i < n; i++) {
      const u = (i / Math.max(1, n - 1)) * 2 - 1 + skew;
      const bell = Math.pow(Math.max(0, 1 - u * u), 0.55);
      if (bell <= 0) continue;
      const lumpA = 0.5 + 0.5 * Math.sin(u * 3.4 + s1);
      const lumpB = 0.5 + 0.5 * Math.sin(u * 6.7 + s2);
      out[i] = Math.max(0, Math.min(1, bell * (0.58 + 0.24 * lumpA + 0.18 * lumpB)));
    }
    return out;
  }

  /** Window moved / closed: fling its snow into the air and erode the pile. */
  private shakePile(p: Pile, vx: number, vy: number): void {
    const sp = Math.hypot(vx, vy);
    if (sp < 90) return;
    const count = clamp(Math.round((sp / 34) * Math.min(1.2, p.w / 500 + 0.4)), 2, 36);
    for (let k = 0; k < count; k++) {
      const x = p.x0 + Math.random() * p.w;
      const y = pileSurfaceY(p, clamp(x, p.x0, p.x0 + p.w)) - 1;
      const bb: Burst = {
        x,
        y,
        vx: -vx * (0.22 + Math.random() * 0.45) + (Math.random() - 0.5) * 70,
        vy: -vy * 0.35 - (20 + Math.random() * 95),
        r: 1.5 + Math.random() * 2.6,
        alpha: 0.5 + Math.random() * 0.42,
        life: 0.8 + Math.random() * 1.0,
        maxLife: 0,
      };
      bb.maxLife = bb.life;
      this.bursts.push(bb);
    }
    const erode = clamp(1 - sp * 0.00055, 0.52, 0.96);
    for (let i = 0; i < p.cols; i++) p.h[i] *= erode;
  }

  // ---------------------------------------------------------------- controls

  setLights(on: boolean): void {
    this.lightsOn = on;
    const all: Pile[] = [this.ground, ...this.piles.values()];
    for (const p of all) p.lightsAt = on && !p.isGround && !p.isIcon ? this.time : -1;
  }

  setAmount(a: Amount): void {
    this.targetFlakes = Cfg.amounts[a] ?? Cfg.amounts.medium;
    this.ensureFlakes(false);
  }

  /** Start / stop the snowfall. Stopping only clears the snow in the air — piles, balls, lights stay. */
  setSnowing(on: boolean): void {
    this.snowing = on;
    if (!on) {
      this.flakes.length = 0;
    } else {
      this.ensureFlakes(false);
    }
  }

  clearAll(): void {
    this.balls = [];
    this.snowmen = [];
    this.bursts = [];
    this.props = [];
    this.loose = [];
    this.heldProp = null;
    this.heldScale = 1;
    this.heldRot = 0;
    this.heldSeed = 1;
    this.swingT = 0;
    for (const s of this.slingshots) {
      s.loadedBallId = null;
      s.pulling = false;
      s.pullDX = 0;
      s.pullDY = 0;
      s.dragging = false;
    }
    this.stock = { ...START_STOCK };
    this.coalHeap = makeCoalHeap();
    this.bareTree = makeBareTree();
    this.propMenu = null;
    this.suppressRoll = false;
    this.rollBall = null;
    this.heldBall = null;
    for (const p of [this.ground, ...this.piles.values()]) p.h.fill(0);
  }

  // ------------------------------------------------------------------ flakes

  private assignFlake(f: Flake, randomY: boolean): void {
    // layer distribution: lots of far snow, fewer big near flakes
    const u = Math.random();
    const layer = u < 0.44 ? 0 : u < 0.82 ? 1 : 2;
    const L = Layers[layer];
    f.layer = layer;
    f.r = L.rMin + Math.random() * (L.rMax - L.rMin);
    f.vy = L.spMin + Math.random() * (L.spMax - L.spMin);
    f.alpha = L.aMin + Math.random() * (L.aMax - L.aMin);
    f.phase = Math.random() * Math.PI * 2;
    f.swayFreq = 0.5 + Math.random() * 0.9;
    f.swayAmp = L.sway * (0.55 + Math.random() * 0.75);
    f.bokeh = L.bokeh;
    f.stretch = L.stretch;
    f.windF = L.windF;
    f.x = Math.random() * this.W;
    f.y = randomY ? Math.random() * this.H : -f.r - Math.random() * 70;
    f.vx = 0;
    f.vyCur = f.vy;
  }

  private ensureFlakes(randomY: boolean): void {
    if (this.W <= 0 || !this.snowing) return;
    while (this.flakes.length < this.targetFlakes) {
      const f = {} as Flake;
      this.assignFlake(f, randomY);
      this.flakes.push(f);
    }
    while (this.flakes.length > this.targetFlakes) this.flakes.pop();
  }

  // -------------------------------------------------------------------- balls

  private makeBall(x: number, y: number, r: number): Ball {
    const b: Ball = {
      id: this.nextId++,
      x,
      y,
      vx: 0,
      vy: 0,
      r,
      roll: Math.random() * 6.28,
      seed: Math.random() * 100,
      held: false,
      resting: false,
      alive: true,
      stuckTo: null,
      children: [],
      ox: 0,
      oy: 0,
      fallPeak: y + r,
      snowman: null,
    };
    this.balls.push(b);
    return b;
  }

  private ballAt(mx: number, my: number): Ball | null {
    if (mx < 0) return null;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (!b.alive || b.held || this.isBallLoaded(b)) continue;
      const dx = mx - b.x;
      const dy = my - b.y;
      const rr = b.r + Cfg.grabPad;
      if (dx * dx + dy * dy <= rr * rr) return b;
    }
    return null;
  }

  hoveringBall(mx: number, my: number): boolean {
    if (this.pointCovered(mx, my)) return false;
    return this.ballAt(mx, my) !== null;
  }

  private rootOf(b: Ball): Ball {
    while (b.stuckTo) b = b.stuckTo;
    return b;
  }

  /** All balls of a stack, bottom (root) first. */
  private chainOf(root: Ball): Ball[] {
    const out: Ball[] = [root];
    let c: Ball = root;
    while (c.children.length > 0) {
      c = c.children[0];
      out.push(c);
    }
    return out;
  }

  /**
   * Free `b` and every ball stacked on top of it (recursively): they become loose snowballs that
   * simply fall from where they are. Optional launch velocities are handed to the freed balls.
   */
  private freeSubtree(b: Ball, vx = 0, vy = 0): void {
    b.stuckTo = null;
    b.vx = vx;
    b.vy = vy;
    b.resting = false;
    b.fallPeak = b.y + b.r;
    const kids = b.children.slice();
    b.children.length = 0;
    for (const c of kids) this.freeSubtree(c, vx, vy);
  }

  /**
   * Take `b` out of its stack: it separates from the ball underneath, and anything stacked on
   * top of it comes loose and drops on its own. Used when the user clicks / grabs a ball.
   */
  private detachBall(b: Ball): void {
    const p = b.stuckTo;
    if (p) {
      p.children = p.children.filter((c) => c !== b);
      b.stuckTo = null;
    }
    const kids = b.children.slice();
    b.children.length = 0;
    for (const c of kids) this.freeSubtree(c, 0, 0);
  }

  /** A ball lands softly on another one from above: sticky snow binds it in place. */
  private stick(upper: Ball, lower: Ball): void {
    upper.stuckTo = lower;
    lower.children = [upper];
    // keep the spot where it landed (no auto-centering): two snowballs just stick together.
    // They are pressed slightly INTO each other so the seam overlaps like a real stacked snowman.
    const ox = clamp(upper.x - lower.x, -(lower.r + upper.r) * 0.5, (lower.r + upper.r) * 0.5);
    const overlap = Cfg.stackOverlap * Math.min(lower.r, upper.r);
    const reach = Math.max(1, lower.r + upper.r - overlap); // centre distance when stuck
    const dy = Math.sqrt(Math.max(1, reach * reach - ox * ox));
    upper.ox = ox;
    upper.oy = -dy;
    upper.x = lower.x + ox;
    upper.y = lower.y - dy;
    upper.vx = 0;
    upper.vy = 0;
    upper.resting = false;
    upper.fallPeak = upper.y + upper.r;
  }

  private canStick(upper: Ball, lower: Ball): boolean {
    if (!upper.alive || !lower.alive) return false;
    if (upper.held || lower.held) return false;
    if (upper.stuckTo !== null || upper.children.length > 0) return false; // only a lone free ball sticks
    if (lower.children.length > 0) return false; // stacks stay simple chains
    return lower.stuckTo !== null || lower.resting; // the lower ball must itself be held up
  }

  /** A fast-flying snowball knocks a whole stack apart. */
  private smashStack(member: Ball): void {
    const root = this.rootOf(member);
    if (!root.children.length) return;
    const n = Math.min(14, 4 + root.children.length * 2);
    for (let k = 0; k < n; k++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 110;
      const bb: Burst = {
        x: member.x + (Math.random() - 0.5) * member.r,
        y: member.y + (Math.random() - 0.5) * member.r,
        vx: Math.cos(ang) * sp,
        vy: -Math.abs(Math.sin(ang)) * sp * 0.7 - 10,
        r: 1.2 + Math.random() * 2.2,
        alpha: 0.6 + Math.random() * 0.3,
        life: 0.45 + Math.random() * 0.5,
        maxLife: 0,
      };
      bb.maxLife = bb.life;
      this.bursts.push(bb);
    }
    const members = this.chainOf(root);
    this.knockOffProps(members, root.vx * 0.35, -70);
    this.freeSubtree(root, 0, 0);
  }

  /** Place every stuck ball at its fixed offset from the ball underneath. */
  private syncStacks(): void {
    for (const root of this.balls) {
      if (!root.alive || root.stuckTo || root.children.length === 0) continue;
      let p: Ball = root;
      while (p.children.length > 0) {
        const c = p.children[0];
        c.x = p.x + c.ox;
        c.y = p.y + c.oy;
        c.vx = 0;
        c.vy = 0;
        c.resting = false;
        c.fallPeak = c.y + c.r;
        p = c;
      }
    }
  }

  /** Rebuild the decorated snowmen: any chain of 3 or more stuck balls gets a face & scarf. */
  private refreshSnowmen(): void {
    const out: Snowman[] = [];
    for (const b of this.balls) {
      if (!b.alive || b.stuckTo) continue;
      const chain = this.chainOf(b);
      if (chain.length >= 3) {
        if (!b.snowman) {
          b.snowman = { balls: [chain[0], chain[1], chain[2]], seed: Math.random() * 100, born: this.time };
          const top = chain[2];
          for (let k = 0; k < 16; k++) {
            const bb: Burst = {
              x: top.x + (Math.random() - 0.5) * top.r * 2.4,
              y: top.y - top.r - 2 + Math.random() * 24,
              vx: (Math.random() - 0.5) * 80,
              vy: -35 - Math.random() * 80,
              r: 1.2 + Math.random() * 1.6,
              alpha: 0.85,
              life: 0.55 + Math.random() * 0.6,
              maxLife: 0,
            };
            bb.maxLife = bb.life;
            this.bursts.push(bb);
          }
        } else {
          b.snowman.balls = [chain[0], chain[1], chain[2]];
        }
        out.push(b.snowman);
      } else if (b.snowman) {
        b.snowman = null;
      }
    }
    this.snowmen = out;
  }

  private splatBall(b: Ball, pile: Pile): void {
    // decorations stuck on the shattered ball are knocked off and fall onto the snow below
    this.knockOffProps([b], b.vx * 0.25, Math.min(0, b.vy * 0.2));
    b.alive = false;
    if (b.stuckTo) {
      const p = b.stuckTo;
      p.children = p.children.filter((c) => c !== b);
      b.stuckTo = null;
    }
    b.snowman = null;
    // anything stacked on the shattered ball drops loose
    const kids = b.children.slice();
    b.children.length = 0;
    for (const c of kids) this.freeSubtree(c, b.vx * 0.25, b.vy * 0.15);
    deposit(pile, b.x, b.r * 0.95);
    const n = Math.min(24, Math.round(b.r * 0.9) + 6);
    const surf = pileSurfaceY(pile, clamp(b.x, pile.x0, pile.x0 + pile.w));
    for (let k = 0; k < n; k++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 150;
      const bb: Burst = {
        x: b.x + (Math.random() - 0.5) * b.r,
        y: surf - 1 - Math.random() * 3,
        vx: Math.cos(ang) * sp * 0.75 + b.vx * 0.18,
        vy: -Math.abs(Math.sin(ang)) * sp - Math.random() * 40,
        r: 1.3 + Math.random() * Math.min(3.2, b.r * 0.22 + 0.8),
        alpha: 0.55 + Math.random() * 0.4,
        life: 0.65 + Math.random() * 0.85,
        maxLife: 0,
      };
      bb.maxLife = bb.life;
      this.bursts.push(bb);
    }
  }

  // -------------------------------------------------------------------- input

  /** Physical shape used for collisions of a decoration stuck on a snowball. */
  private placedPropShape(p: PlacedProp, b: Ball): { ax: number; ay: number; bx: number; by: number; rr: number } {
    const s = p.scale;
    const ax = b.x + p.u * b.r;
    const ay = b.y + p.v * b.r;
    if (p.kind === "coal") return { ax, ay, bx: ax, by: ay, rr: PROP_SIZE.coal * s * 1.16 };
    if (p.kind === "scarf") {
      const R = PROP_SIZE.scarfR * s;
      return { ax, ay, bx: ax, by: ay, rr: R * 0.95 };
    }
    const dx = Math.cos(p.rot);
    const dy = Math.sin(p.rot);
    const L = (p.kind === "twig" ? PROP_SIZE.twigLen : PROP_SIZE.carrotLen) * s;
    const isTrunk = p.kind === "twig" && Math.abs(p.seed - TRUNK_TWIG_SEED) < 0.01;
    const rr = p.kind === "twig"
      ? (isTrunk ? 6.5 * (L / TRUNK_TWIG_LEN) + 2 : 4 * s + 2)
      : PROP_SIZE.carrotLen * 0.22 * s + 2;
    return { ax, ay, bx: ax + dx * L, by: ay + dy * L, rr };
  }

  /** Physical shape used for collisions of a loose / falling decoration. */
  private loosePropShape(l: LooseProp): { ax: number; ay: number; bx: number; by: number; rr: number } {
    const s = l.scale;
    if (l.kind === "coal") {
      const cy = l.resting ? l.y - 6 * s : l.y;
      return { ax: l.x, ay: cy, bx: l.x, by: cy, rr: PROP_SIZE.coal * s * 1.16 };
    }
    if (l.kind === "scarf") {
      const R = PROP_SIZE.scarfR * s;
      const cy = l.resting ? l.y - R : l.y;
      return { ax: l.x, ay: cy, bx: l.x, by: cy, rr: R * 0.95 };
    }
    if (l.kind === "twig" && Math.abs(l.seed - TRUNK_TWIG_SEED) < 0.01) {
      // trunk: (x, y) is the geometric centre both in flight and at rest
      const L = PROP_SIZE.twigLen * s;
      const dx = Math.cos(l.rot);
      const dy = Math.sin(l.rot);
      const half = L * 0.5;
      return {
        ax: l.x - dx * half,
        ay: l.y - dy * half,
        bx: l.x + dx * half,
        by: l.y + dy * half,
        rr: 6.5 * (L / TRUNK_TWIG_LEN) + 2,
      };
    }
    const ang = l.resting ? PROP_REST_ROT[l.kind] : l.rot;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const L = (l.kind === "twig" ? PROP_SIZE.twigLen : PROP_SIZE.carrotLen) * s;
    let bx = l.x;
    let by = l.y;
    if (l.resting) {
      bx = l.x - dx * L * 0.5;
      const lift = l.kind === "twig" ? 3 * s : 4 * s;
      by = l.y - lift - dy * L * 0.5;
    }
    const rr = l.kind === "twig" ? 3.5 * s + 2 : PROP_SIZE.carrotLen * 0.22 * s + 2;
    return { ax: bx, ay: by, bx: bx + dx * L, by: by + dy * L, rr };
  }

  /** Local coordinates of a screen point relative to a base point tilted by `ang` (inverse of translate+rotate). */
  private tiltLocal(ang: number, dx: number, dy: number): { u: number; v: number } {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { u: dx * c + dy * s, v: -dx * s + dy * c };
  }

  private treeHitByCircle(t: ChristmasTree, bx: number, by: number, br: number): boolean {
    const lp = this.tiltLocal(t.tilt || 0, bx - t.x, by - t.y);
    const up = -lp.v;
    const ax = Math.abs(lp.u);
    if (up < -14 - br || up > 218 + br) return false;
    const halfW = up < 30 ? 17 : up < 72 ? 36 : 58;
    return ax <= halfW + br * 0.6;
  }

  private slingHitByCircle(s: Slingshot, bx: number, by: number, br: number): boolean {
    const lp = this.tiltLocal(s.tilt || 0, bx - s.x, by - s.y);
    const up = -lp.v;
    const ax = Math.abs(lp.u);
    if (up < -10 - br || up > 104 + br) return false;
    const halfW = up < 30 ? 14 : up < 58 ? 28 : 36;
    return ax <= halfW + br * 0.5;
  }

  private supplyItem(kind: PropKind): SupplyItem | null {
    return this.supplyItems().find((it) => it.kind === kind) ?? null;
  }

  /** Can this supply pile currently be seen/reached (not buried under fresh snow)? */
  private supplyExposed(kind: PropKind, item: SupplyItem): boolean {
    return this.supplySnowSurf(kind) >= item.y - 6;
  }

  /** Knock one coal lump out of the bottom-right heap into a free-flying loose coal. */
  private knockCoalLump(index: number, dirX: number, dirY: number, power: number): void {
    const item = this.supplyItem("coal");
    const lump = this.coalHeap[index];
    if (!item || !lump) return;
    const wx = item.x + lump.dx;
    const wy = item.y + lump.dy;
    this.coalHeap.splice(index, 1);
    for (const k of this.coalHeap) k.sleep = 0;
    this.stock.coal = Math.max(0, this.stock.coal - 1);
    const sp = clamp(power * 0.7, 180, 820);
    this.loose.push({
      id: this.nextPropId++,
      kind: "coal",
      x: clamp(wx, 8, Math.max(8, this.W - 8)),
      y: clamp(wy, 4, Math.max(4, this.H - 2)),
      seed: lump.seed,
      scale: lump.r / PROP_SIZE.coal,
      vx: clamp(dirX * sp + (Math.random() - 0.5) * 90, -850, 850),
      vy: clamp(Math.min(dirY * sp * 0.45, 0) - 140 - Math.random() * 90, -800, 80),
      rot: lump.rot,
      vrot: (Math.random() - 0.5) * 9,
      resting: false,
      pile: null,
    });
  }

  /** Knock the folded scarf pile out of its supply slot as a loose scarf. */
  private knockSupplyScarf(dirX: number, dirY: number, power: number): boolean {
    const item = this.supplyItem("scarf");
    if (!item || !this.supplyExposed("scarf", item)) return false;
    this.stock.scarf = Math.max(0, this.stock.scarf - 1);
    const sp = clamp(power * 0.55, 150, 680);
    this.loose.push({
      id: this.nextPropId++,
      kind: "scarf",
      x: clamp(item.x, 8, Math.max(8, this.W - 8)),
      y: clamp(item.y + 12, 4, Math.max(4, this.H - 2)),
      seed: SUPPLY_SEED.scarf,
      scale: 1,
      vx: clamp(dirX * sp, -720, 720),
      vy: clamp(Math.min(dirY * sp * 0.45, 0) - 180 - Math.random() * 80, -720, 0),
      rot: (Math.random() - 0.5) * 0.7,
      vrot: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3.5),
      resting: false,
      pile: null,
    });
    return true;
  }

  /** Pull the planted carrot out of the ground and send it tumbling as a loose carrot. */
  private knockSupplyCarrot(dirX: number, dirY: number, power: number): boolean {
    const item = this.supplyItem("carrot");
    if (!item || !this.supplyExposed("carrot", item)) return false;
    this.stock.carrot = Math.max(0, this.stock.carrot - 1);
    const sp = clamp(power * 0.65, 180, 740);
    this.loose.push({
      id: this.nextPropId++,
      kind: "carrot",
      x: clamp(item.x, 8, Math.max(8, this.W - 8)),
      y: clamp(item.y - 4, 4, Math.max(4, this.H - 2)),
      seed: SUPPLY_SEED.carrot,
      scale: 1,
      vx: clamp(dirX * sp, -760, 760),
      vy: clamp(Math.min(dirY * sp * 0.45, 0) - 220 - Math.random() * 110, -780, 0),
      rot: PROP_DEFAULT_ROT.carrot + (Math.random() - 0.5) * 0.7,
      vrot: (Math.random() - 0.5) * 9,
      resting: false,
      pile: null,
    });
    return true;
  }

  private hitChristmasTree(t: ChristmasTree, dirX: number, power: number, px: number, py: number, useCd = true): void {
    if (useCd && t.hitCd > 0) return;
    t.hitCd = 0.16;
    const kick = clamp(power / 200, 0.4, 6.2);
    t.tiltV += dirX * kick;
    if (kick > 0.9) this.snowPuff(px, py, 4, 0.55);
  }

  private hitSlingshot(s: Slingshot, dirX: number, power: number, useCd = true): void {
    if (useCd && s.hitCd > 0) return;
    s.hitCd = 0.16;
    const kick = clamp(power / 220, 0.4, 5.8);
    s.tiltV += dirX * kick;
    // a loaded snowball gets knocked out of the pouch
    const lb = this.slingBall(s);
    if (lb) {
      s.loadedBallId = null;
      s.pulling = false;
      s.pullDX = 0;
      s.pullDY = 0;
      const sp = clamp(power * 0.55, 180, 680);
      lb.held = false;
      lb.resting = false;
      lb.vx = dirX * sp;
      lb.vy = -sp * 0.45 - 40;
      lb.fallPeak = lb.y + lb.r;
    }
    this.snowPuff(s.x, s.y - 52, 4, 0.55);
  }

  private hitBareTree(px: number, py: number, power: number): void {
    if (this.bareTree.shake < 0.35) this.snowPuff(px, py, 4, 0.5);
    this.bareTree.shake = 1;
    void power;
  }

  /**
   * Moving snowball vs the initial-state objects: coal heap, folded scarf, planted carrot,
   * Christmas trees, slingshots and the leafless tree. They react physically instead of being ignored.
   */
  private collideBallWithWorld(b: Ball, vx: number, vy: number): void {
    const sp = Math.hypot(vx, vy);
    if (sp < 55) return;
    const ux = vx / sp;
    const uy = vy / sp;

    // coal heap: visible lumps touched by the snowball pop out as loose coals
    const coalItem = this.supplyItem("coal");
    if (coalItem) {
      const surf = this.supplySnowSurf("coal");
      for (let i = this.coalHeap.length - 1; i >= 0; i--) {
        const k = this.coalHeap[i];
        if (coalItem.y + k.dy - k.r >= surf - 0.5) continue;
        const lx = coalItem.x + k.dx;
        const ly = coalItem.y + k.dy;
        const rr = k.r * COAL_VISUAL_R + b.r + 2;
        const dx = b.x - lx;
        const dy = b.y - ly;
        if (dx * dx + dy * dy <= rr * rr) this.knockCoalLump(i, ux, uy, sp);
      }
    }

    // folded scarf lying on the snow
    const scarfItem = this.supplyItem("scarf");
    if (scarfItem && this.supplyExposed("scarf", scarfItem)) {
      const dx = b.x - scarfItem.x;
      const dy = b.y - (scarfItem.y + 12);
      const rr = b.r + PROP_SIZE.scarfR * 0.95 + 2;
      if (dx * dx + dy * dy <= rr * rr) this.knockSupplyScarf(ux, uy, sp);
    }

    // planted carrot: only leaves + crown peek out, a hit uproots it
    const carrotItem = this.supplyItem("carrot");
    if (carrotItem && this.supplyExposed("carrot", carrotItem)) {
      const dx = b.x - carrotItem.x;
      const dy = b.y - (carrotItem.y - 8);
      const rr = b.r + 19;
      if (dx * dx + dy * dy <= rr * rr) this.knockSupplyCarrot(ux, uy, sp);
    }

    // Christmas trees
    for (const t of this.christmasTrees) {
      if (!t.init || t.dragging) continue;
      if (this.treeHitByCircle(t, b.x, b.y, b.r)) {
        this.hitChristmasTree(t, ux >= 0 ? 1 : -1, sp, b.x, b.y);
      }
    }

    // slingshots
    for (const s of this.slingshots) {
      if (!s.init || s.dragging) continue;
      if (this.slingHitByCircle(s, b.x, b.y, b.r)) {
        this.hitSlingshot(s, ux >= 0 ? 1 : -1, sp);
      }
    }

    // leafless tree: shake when struck
    const bp = this.bareTreePos();
    if (bp && Math.abs(b.x - bp.x) <= 26 + b.r && b.y <= bp.y + 8 + b.r && b.y >= bp.y - 122 - b.r) {
      this.hitBareTree(b.x, b.y, sp);
    }
  }

  /** Trunk swing vs the initial-state objects (coal heap, scarf, carrot, trees, slingshots, bare tree). */
  private swingHitWorld(mx: number, my: number, dir: number, reach: number): void {
    const power = 1350;

    const coalItem = this.supplyItem("coal");
    if (coalItem) {
      const surf = this.supplySnowSurf("coal");
      for (let i = this.coalHeap.length - 1; i >= 0; i--) {
        const k = this.coalHeap[i];
        if (coalItem.y + k.dy - k.r >= surf - 0.5) continue;
        const lx = coalItem.x + k.dx;
        const ly = coalItem.y + k.dy;
        if (Math.hypot(lx - mx, ly - my) <= reach + k.r * 1.2) {
          this.knockCoalLump(i, dir, -0.35, power);
        }
      }
    }

    const scarfItem = this.supplyItem("scarf");
    if (scarfItem && this.supplyExposed("scarf", scarfItem)) {
      if (Math.hypot(scarfItem.x - mx, scarfItem.y + 12 - my) <= reach + 18) {
        this.knockSupplyScarf(dir, -0.35, power);
      }
    }

    const carrotItem = this.supplyItem("carrot");
    if (carrotItem && this.supplyExposed("carrot", carrotItem)) {
      if (Math.hypot(carrotItem.x - mx, carrotItem.y - 8 - my) <= reach + 20) {
        this.knockSupplyCarrot(dir, -0.35, power);
      }
    }

    for (const t of this.christmasTrees) {
      if (!t.init || t.dragging) continue;
      if (this.treeHitByCircle(t, mx, my, Math.max(34, reach * 0.26))) {
        this.hitChristmasTree(t, dir, power, t.x, t.y - 90, false);
      }
    }
    for (const s of this.slingshots) {
      if (!s.init || s.dragging) continue;
      if (this.slingHitByCircle(s, mx, my, Math.max(30, reach * 0.24))) {
        this.hitSlingshot(s, dir, power, false);
      }
    }
    const bp = this.bareTreePos();
    if (bp) {
      const pad = Math.max(30, reach * 0.25);
      if (Math.abs(mx - bp.x) <= 26 + pad && my <= bp.y + 8 + pad && my >= bp.y - 122 - pad) {
        this.hitBareTree(bp.x, bp.y - 70, power);
      }
    }
  }

  /** Integrate the rock/fall motion of hit trees & slingshots (calmly springs back if only grazed). */
  private stepHittables(dt: number): void {
    const stepOne = (o: { tilt: number; tiltV: number; hitCd: number }): void => {
      if (o.hitCd > 0) o.hitCd = Math.max(0, o.hitCd - dt);
      if (Math.abs(o.tilt) < 0.0001 && Math.abs(o.tiltV) < 0.0001) return;
      if (Math.abs(o.tilt) > 0.32) {
        // past the tipping point: topple outward and come to rest lying down
        const sgn = o.tilt >= 0 ? 1 : -1;
        o.tiltV += sgn * 11 * dt;
      } else {
        // small wobble: spring back upright
        o.tiltV -= o.tilt * 42 * dt;
        o.tiltV *= Math.max(0, 1 - 2.8 * dt);
      }
      o.tilt += o.tiltV * dt;
      const lim = 1.46;
      if (o.tilt > lim) {
        o.tilt = lim;
        o.tiltV = 0;
      } else if (o.tilt < -lim) {
        o.tilt = -lim;
        o.tiltV = 0;
      }
      if (Math.abs(o.tilt) < 0.003 && Math.abs(o.tiltV) < 0.03) {
        o.tilt = 0;
        o.tiltV = 0;
      }
    };
    for (const t of this.christmasTrees) if (t.init && !t.dragging) stepOne(t);
    for (const s of this.slingshots) if (s.init && !s.dragging) stepOne(s);
  }

  /**
   * A moving snowball (thrown, rolling, sliding or dragged) bumps into decorations:
   * decorations stuck on other snowballs are knocked off, loose ones are sent tumbling.
   * Decorations on the same stack stay put.
   */
  private collideBallWithProps(b: Ball, vx: number, vy: number): void {
    const sp = Math.hypot(vx, vy);
    if (sp < 55) return;
    const ux = vx / sp;
    const uy = vy / sp;
    const bRoot = this.rootOf(b);

    // loose decorations lying on the snow or tumbling through the air
    const looseCount = this.loose.length;
    for (let i = 0; i < looseCount; i++) {
      const l = this.loose[i];
      const sh = this.loosePropShape(l);
      const d = World.segDist(b.x, b.y, sh.ax, sh.ay, sh.bx, sh.by);
      if (d > b.r + sh.rr + 2) continue;
      const cx = (sh.ax + sh.bx) * 0.5;
      const cy = (sh.ay + sh.by) * 0.5;
      let dx = cx - b.x;
      let dy = cy - b.y;
      let len = Math.hypot(dx, dy);
      if (len < 0.001) {
        dx = ux;
        dy = uy;
        len = 1;
      }
      const nx = dx / len;
      const ny = dy / len;
      const kick = clamp(110 + sp * 0.5, 160, 850);
      l.vx = clamp(ux * kick * 0.75 + nx * kick * 0.35, -900, 900);
      l.vy = clamp(Math.min(uy * kick * 0.4, 0) + Math.min(ny, 0) * kick * 0.25 - 130 - Math.random() * 70, -800, 100);
      l.resting = false;
      l.pile = null;
      l.vrot = clamp(l.vrot + (Math.random() - 0.5) * 6 + nx * 2.5, -10, 10);
      const push = Math.min(18, Math.max(0, b.r + sh.rr - d) + 2);
      l.x = clamp(l.x + nx * push, 8, Math.max(8, this.W - 8));
      l.y = clamp(l.y + ny * Math.min(push, 10), 4, Math.max(4, this.H - 2));
      this.snowPuff(sh.ax, sh.ay, 3, 0.45);
    }

    // decorations stuck on other snowballs
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      if (p.ballId === b.id) continue;
      const pb = this.ballById(p.ballId);
      if (!pb) continue;
      if (this.rootOf(pb) === bRoot) continue;
      const sh = this.placedPropShape(p, pb);
      const d = World.segDist(b.x, b.y, sh.ax, sh.ay, sh.bx, sh.by);
      if (d > b.r + sh.rr) continue;
      const cx = (sh.ax + sh.bx) * 0.5;
      const cy = (sh.ay + sh.by) * 0.5;
      let dx = cx - b.x;
      let dy = cy - b.y;
      let len = Math.hypot(dx, dy);
      if (len < 0.001) {
        dx = ux;
        dy = uy;
        len = 1;
      }
      const kick = clamp(140 + sp * 0.55, 180, 900);
      const pos = this.loosePosFromPlaced(p, pb);
      this.props.splice(i, 1);
      this.loose.push({
        id: this.nextPropId++,
        kind: p.kind,
        x: clamp(pos.x, 8, Math.max(8, this.W - 8)),
        y: clamp(pos.y, 4, Math.max(4, this.H - 2)),
        seed: p.seed,
        scale: p.scale,
        vx: clamp(ux * kick + (dx / len) * 90, -800, 800),
        vy: clamp(uy * kick * 0.55 + (dy / len) * 60 - 130 - Math.random() * 80, -750, 200),
        rot: p.rot,
        vrot: (Math.random() - 0.5) * 8,
        resting: false,
        pile: null,
      });
      this.snowPuff(sh.ax, sh.ay, 4, 0.55);
    }

    // initial-state objects (coal heap, scarf, planted carrot, trees, slingshots)
    this.collideBallWithWorld(b, vx, vy);
  }

  /**
   * Right-click while the uprooted trunk is in hand: swing it like a baseball bat.
   * Every snowball (or stack), held decoration and loose prop within the bat's reach is hit and launched.
   */
  private swingTrunk(mx: number, my: number): void {
    if (this.heldProp !== "twig" || Math.abs(this.heldSeed - TRUNK_TWIG_SEED) >= 0.01) return;
    const L = PROP_SIZE.twigLen * this.heldScale;
    const reach = Math.max(L, 96) * 1.05 + 34;

    // balls / stacks in range decide the swing direction if the trunk is held nearly vertical
    const targets: Ball[] = [];
    for (const b of this.balls) {
      if (!b.alive || b.stuckTo || b.held || this.isBallLoaded(b)) continue;
      const chain = this.chainOf(b);
      const near = chain.some((c) => !c.held && Math.hypot(c.x - mx, c.y - my) <= reach + c.r * 0.55);
      if (near) targets.push(b);
    }
    // The root stays put under the cursor; whichever way the treetop currently points decides the
    // swing: tip on the right -> sweep to the right, tip on the left -> sweep to the left.
    const tipX = Math.cos(this.heldRot);
    let dir = tipX >= 0 ? 1 : -1;
    if (Math.abs(tipX) < 0.22) {
      // nearly vertical trunk: only then use the nearest snowball's side as a tie-breaker
      let sideScore = Infinity;
      let sideDx: number | null = null;
      for (const root of targets) {
        for (const c of this.chainOf(root)) {
          if (c.held) continue;
          const d = Math.hypot(c.x - mx, c.y - my);
          if (d > reach + c.r * 0.55) continue;
          const score = d - c.r * 0.55;
          if (score < sideScore) {
            sideScore = score;
            sideDx = c.x - mx;
          }
        }
      }
      if (sideDx !== null && Math.abs(sideDx) > 3) dir = sideDx < 0 ? -1 : 1;
      else dir = Math.sin(this.heldRot) >= 0 ? 1 : -1;
    }
    this.swingDir = dir;
    this.swingStartRot = this.heldRot;
    this.swingT = this.swingDur = Cfg.batSwingDur;

    const launchLoose = (l: LooseProp, px: number, py: number): void => {
      const weightK = clamp(1 / Math.sqrt(Math.max(0.5, l.scale)), 0.6, 1.3);
      const sp = 760 * weightK * (0.9 + Math.random() * 0.2);
      l.vx = dir * sp;
      l.vy = -sp * 0.55 - 60 - Math.random() * 60;
      l.resting = false;
      l.pile = null;
      l.vrot = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 5);
      this.snowPuff(px, py, 5, 0.7);
    };

    // 1) loose props already lying on the snow / flying through the air
    const looseCount = this.loose.length;
    for (let i = 0; i < looseCount; i++) {
      const l = this.loose[i];
      const sh = this.loosePropShape(l);
      if (World.segDist(mx, my, sh.ax, sh.ay, sh.bx, sh.by) <= reach + sh.rr) {
        launchLoose(l, (sh.ax + sh.bx) * 0.5, (sh.ay + sh.by) * 0.5);
      }
    }

    // 2) decorations stuck on snowballs: those on hit stacks or touching the bat come off too
    const targetIds = new Set<number>();
    for (const root of targets) for (const c of this.chainOf(root)) targetIds.add(c.id);
    const kept: PlacedProp[] = [];
    for (const p of this.props) {
      const pb = this.ballById(p.ballId);
      if (!pb) {
        kept.push(p);
        continue;
      }
      const sh = this.placedPropShape(p, pb);
      const hit = targetIds.has(pb.id) || World.segDist(mx, my, sh.ax, sh.ay, sh.bx, sh.by) <= reach + sh.rr;
      if (!hit) {
        kept.push(p);
        continue;
      }
      const pos = this.loosePosFromPlaced(p, pb);
      const nl: LooseProp = {
        id: this.nextPropId++,
        kind: p.kind,
        x: clamp(pos.x, 8, Math.max(8, this.W - 8)),
        y: clamp(pos.y, 4, Math.max(4, this.H - 2)),
        seed: p.seed,
        scale: p.scale,
        vx: 0,
        vy: 0,
        rot: p.rot,
        vrot: 0,
        resting: false,
        pile: null,
      };
      launchLoose(nl, sh.ax, sh.ay);
      this.loose.push(nl);
    }
    this.props = kept;

    // 3) snowballs / whole stacks in reach
    for (const root of targets) {
      const chain = this.chainOf(root);
      this.freeSubtree(root, 0, 0);
      chain.forEach((c, i) => {
        const sizeK = clamp(
          Math.pow(Cfg.throwRefR / Math.max(1, c.r), Cfg.batMass),
          Cfg.batMinFactor,
          Cfg.batMaxFactor,
        );
        const sp = Cfg.batHitPower * sizeK;
        c.vx = dir * sp * (0.94 + Math.random() * 0.1);
        c.vy = -sp * Cfg.batHitLift - 40 - i * 22;
        c.resting = false;
        c.fallPeak = c.y + c.r;
      });
      this.snowPuff(root.x, root.y, 7, 0.9);
    }

    // 4) initial-state objects in reach (coal heap, scarf, carrot, trees, slingshots, bare tree)
    this.swingHitWorld(mx, my, dir, reach);
  }

  private stepDrag(dt: number, mx: number, my: number, down: boolean): void {
    const pressed = down && !this.prevDown;
    const released = !down && this.prevDown;

    // right-click delete popup: a left click on 「删除」 deletes that item; any other left click just closes it
    if (this.propMenu) {
      const m = this.propMenu;
      if (pressed) {
        const hit = mx >= m.btn.x && mx <= m.btn.x + m.btn.w && my >= m.btn.y && my <= m.btn.y + m.btn.h;
        this.propMenu = null;
        if (hit) this.deleteProp(m.targetKind, m.targetId);
      }
      return;
    }

    // carrying a decoration item picked from the bottom-right supply piles
    if (this.heldProp) {
      if (!down) {
        const kind = this.heldProp;
        const sc = this.heldScale;
        const rot = this.heldRot;
        const sd = this.heldSeed;
        this.heldProp = null;
        this.swingT = 0;
        this.placeProp(kind, mx, my, sc, rot, sd);
      }
      return;
    }

    // dragging a slingshot itself anywhere on the screen
    const draggedSling = this.slingshots.find((s) => s.dragging);
    if (draggedSling) {
      if (!down) {
        for (const s of this.slingshots) {
          if (!s.dragging) continue;
          s.dragging = false;
          this.clampSlingshot(s);
        }
      } else {
        draggedSling.x = mx - draggedSling.grabXFrame;
        draggedSling.y = my - draggedSling.grabYFrame;
        this.clampSlingshot(draggedSling);
      }
      return;
    }

    // drawing a slingshot back: the loaded ball follows the cursor until release
    const drawingSling = this.slingshots.find((s) => s.pulling);
    if (drawingSling) {
      const sb = this.slingBall(drawingSling);
      if (!sb) {
        drawingSling.pulling = false;
        drawingSling.loadedBallId = null;
        return;
      }
      if (!down) {
        this.releaseSlingshot(drawingSling, sb);
      } else {
        this.aimSlingshot(drawingSling, sb, mx, my);
      }
      return;
    }

    // dragging a Christmas tree: it follows the cursor freely until the button is released,
// then snaps back down onto the taskbar edge
    const draggedTree = this.christmasTrees.find((t) => t.dragging);
    if (draggedTree) {
      if (!down) {
        for (const t of this.christmasTrees) {
          if (!t.dragging) continue;
          t.dragging = false;
          t.x = clamp(t.x, 58, Math.max(58, this.W - 58));
          t.y = this.treeBottomY();
        }
      } else {
        draggedTree.x = clamp(mx - draggedTree.grabX, 58, Math.max(58, this.W - 58));
        draggedTree.y = clamp(my - draggedTree.grabY, 34, Math.max(34, this.H - 4));
      }
      return;
    }

    if (pressed && !this.heldBall) {
      // 1) an item already stuck on any snowball can be pulled off again (keeps scale, rotation, look)
      const worn = this.placedPropAt(mx, my);
      if (worn >= 0) {
        const pp = this.props.splice(worn, 1)[0];
        this.rollBall = null;
        this.heldProp = pp.kind;
        this.heldScale = pp.scale;
        this.heldRot = pp.rot;
        this.heldSeed = pp.seed;
        return;
      }
      // 1b) a snowball loaded on a slingshot can be grabbed to draw the bands back
      const sling = this.slingshotPullTargetAt(mx, my);
      if (sling) {
        const sb = this.slingBall(sling);
        if (sb) {
          this.rollBall = null;
          sling.pulling = true;
          sling.pullDX = 0;
          sling.pullDY = 0;
          sling.grabX = sb.x - mx;
          sling.grabY = sb.y - my;
          return;
        }
      }
      // 1c) dragging the slingshot frame itself: it can be moved to any spot on the screen
      const slingBody = this.slingshotFrameAt(mx, my);
      if (slingBody) {
        this.rollBall = null;
        slingBody.tilt = 0;
        slingBody.tiltV = 0;
        slingBody.dragging = true;
        slingBody.grabXFrame = mx - slingBody.x;
        slingBody.grabYFrame = my - slingBody.y;
        return;
      }
      // 2) the leafless tree: click a branch to pluck it; the trunk can only be uprooted after every branch is gone
      const treePart = this.bareTreeHit(mx, my);
      if (treePart) {
        this.rollBall = null;
        if ("branch" in treePart) {
          this.pluckBareBranch(treePart.branch);
        } else if (this.bareTree.branches.some((b) => !b.plucked)) {
          // still has branches: trunk refuses to budge, wobble for feedback
          this.bareTree.shake = 1;
        } else {
          this.uprootBareTree();
        }
        return;
      }
      // 3) take a fresh item from the bottom-right supplies (this consumes one from the pile)
      const supply = this.supplyAt(mx, my);
      if (supply) {
        this.rollBall = null;
        if (supply === "coal") {
          // pick the exact lump that was clicked (its look, size and tilt come along unchanged)
          const ci = this.coalHitIndex(mx, my);
          if (ci < 0) return;
          const lump = this.coalHeap.splice(ci, 1)[0];
          // removing a lump leaves the ones above it unsupported: let the pile settle again
          for (const k of this.coalHeap) k.sleep = 0;
          this.stock.coal = Math.max(0, this.stock.coal - 1);
          this.heldProp = "coal";
          this.heldScale = lump.r / PROP_SIZE.coal;
          this.heldRot = lump.rot;
          this.heldSeed = lump.seed;
          return;
        }
        this.stock[supply]--;
        this.heldProp = supply;
        this.heldScale = 1;
        this.heldRot = PROP_DEFAULT_ROT[supply];
        this.heldSeed = SUPPLY_SEED[supply];
        return;
      }
      // 4) pick up a loose item lying somewhere on the snow (or falling through the air)
      const li = this.looseAt(mx, my);
      if (li >= 0) {
        const l = this.loose.splice(li, 1)[0];
        this.rollBall = null;
        this.heldProp = l.kind;
        this.heldScale = l.scale;
        this.heldRot = l.rot;
        this.heldSeed = l.seed;
        return;
      }
      const b = this.ballAt(mx, my);
      if (b) {
        // clicking a stacked ball takes it off the stack (balls above it come loose too)
        if (b.stuckTo || b.children.length) this.detachBall(b);
        if (this.rollBall === b) this.rollBall = null;
        this.heldBall = b;
        this.grabX = b.x - mx; // remember where on the ball the cursor grabbed it
        this.grabY = b.y - my;
        b.held = true;
        b.vx = 0;
        b.vy = 0;
        b.resting = false;
        this.dragVX = 0;
        this.dragVY = 0;
        this.samples = [{ t: this.time, x: mx, y: my }];
        return;
      }
      // 5) a Christmas tree can be grabbed anywhere on its canopy / trunk and moved around
      const treeIdx = this.treeHitIndex(mx, my);
      if (treeIdx >= 0) {
        this.rollBall = null;
        const t = this.christmasTrees[treeIdx];
        t.tilt = 0;
        t.tiltV = 0;
        t.dragging = true;
        t.grabX = mx - t.x;
        t.grabY = my - t.y;
        return;
      }
    }

    const hb = this.heldBall;
    if (!hb) return;
    if (!hb.alive || released || !down) {
      this.heldBall = null;
      this.samples.push({ t: this.time, x: mx, y: my });
      if (hb.alive) {
        hb.held = false;
        // dropped over an empty slingshot: seat it on the pouch instead of throwing it
        if (released && this.tryLoadSlingshot(hb, mx, my)) {
          this.samples = [];
          return;
        }
        // release velocity comes from how fast the CURSOR was flicked over the last ~90 ms
        // (distance / time), scaled down for heavier snowballs — no more wild launches from a
        // tiny twitch, and a big ball no longer flies off while sliding slowly sideways
        const f = this.cursorFlick();
        const sizeK = clamp(Math.pow(Cfg.throwRefR / Math.max(1, hb.r), Cfg.throwMass), Cfg.throwMinFactor, Cfg.throwMaxFactor);
        let tvx = f.vx * Cfg.throwK * sizeK;
        let tvy = f.vy * Cfg.throwK * 0.85 * sizeK;
        const sp = Math.hypot(tvx, tvy);
        const vmax = Cfg.throwMaxSpeed * sizeK;
        if (sp > vmax) {
          tvx *= vmax / sp;
          tvy *= vmax / sp;
        }
        hb.vx = tvx;
        hb.vy = tvy;
        hb.resting = false;
        hb.fallPeak = hb.y + hb.r; // free-fall drop is measured from the moment it leaves the hand
      }
      this.samples = [];
      return;
    }
    // remember recent cursor path for the flick measurement
    this.samples.push({ t: this.time, x: mx, y: my });
    while (this.samples.length > 2 && this.time - this.samples[0].t > 0.16) this.samples.shift();

    const px = hb.x;
    const py = hb.y;
    const tx = mx + this.grabX;
    const ty = my + this.grabY;
    // Is the cursor pressing the ball down onto a snow surface? Then the ball rolls in the snow:
    // it follows the cursor EXACTLY (no lag) so the cursor never slips off the ball, scrapes up
    // snow, consumes it from the pile and grows. Cursor lifted above the surface = carry in air.
    const snowPile = tx > 1 && tx < this.W - 1 ? this.pilePressedAt(tx, ty + hb.r, hb.r) : null;
    if (snowPile) {
      hb.x = tx;
      hb.roll += (hb.x - px) / hb.r;
      const dx = hb.x - px;
      if (Math.abs(dx) > 0.001) this.rollFeed(snowPile, hb, dx);
      // stay right ON the snow: the bottom rests on the surface directly under the ball's centre
      hb.y = pileSurfaceY(snowPile, clamp(hb.x, snowPile.x0 + 0.01, snowPile.x0 + snowPile.w - 0.01)) - hb.r;
    } else {
      const k = Math.min(1, dt * 45);
      hb.x += (tx - hb.x) * k;
      hb.y += (ty - hb.y) * k;
      // a dragged snowball may never sink below the taskbar top edge
      const maxY = this.groundTop - hb.r;
      if (hb.y > maxY) hb.y = maxY;
      hb.roll += (hb.x - px) / hb.r;
    }
    if (dt > 0.0001) {
      const kk = Math.min(1, dt * 18);
      this.dragVX += ((hb.x - px) / dt - this.dragVX) * kk;
      this.dragVY += ((hb.y - py) / dt - this.dragVY) * kk;
    }
    // 雪球合并已关闭：拖着一颗球经过另一颗球时不再吸收合并，松手后按碰撞 / 堆叠规则处理。
  }

  /** Cursor flick velocity (px/s) averaged over the last `throwWindowMs`, in logical pixels. */
  private cursorFlick(): { vx: number; vy: number } {
    const s = this.samples;
    if (s.length < 2) return { vx: 0, vy: 0 };
    const now = s[s.length - 1];
    let idx = s.length - 1;
    for (let i = s.length - 2; i >= 0; i--) {
      if (now.t - s[i].t > Cfg.throwWindowMs / 1000) break;
      idx = i;
    }
    const old = s[idx];
    const dt = now.t - old.t;
    if (dt < 0.012) return { vx: 0, vy: 0 };
    return { vx: (now.x - old.x) / dt, vy: (now.y - old.y) / dt };
  }

  /** Dragging a snowball into another one (its centre enters the other ball) merges them. */
  private tryMerge(hb: Ball): void {
    for (const o of this.balls) {
      if (o === hb || !o.alive || o.held) continue;
      const dx = hb.x - o.x;
      const dy = hb.y - o.y;
      if (dx * dx + dy * dy <= o.r * o.r) {
        this.mergeBalls(hb, o);
        break;
      }
    }
  }

  /** Absorb `other` into the held ball `hb` (volume conserving) with a puff of snow powder. */
  private mergeBalls(hb: Ball, other: Ball): void {
    // decorations on either ball fall off naturally (gravity takes over) instead of vanishing
    this.knockOffProps([hb, other], hb.vx * 0.35, Math.min(0, hb.vy * 0.3));
    // if the absorbed ball is part of a stack, pull it off first (anything on top of it drops loose)
    if (other.stuckTo || other.children.length) this.detachBall(other);
    const newR = Math.cbrt(hb.r ** 3 + other.r ** 3);
    other.alive = false;
    if (this.rollBall === other) this.rollBall = null;
    hb.r = newR;
    hb.resting = false;
    for (let k = 0; k < 16; k++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 130;
      const bb: Burst = {
        x: other.x + Math.cos(ang) * other.r * 0.7,
        y: other.y + Math.sin(ang) * other.r * 0.4,
        vx: Math.cos(ang) * sp * 0.8,
        vy: -Math.abs(Math.sin(ang)) * sp * 0.7 - 20,
        r: 1.3 + Math.random() * 2.4,
        alpha: 0.6 + Math.random() * 0.35,
        life: 0.5 + Math.random() * 0.6,
        maxLife: 0,
      };
      bb.maxLife = bb.life;
      this.bursts.push(bb);
    }
  }

  /** Which pile's snow surface is under the cursor (front-most window first, then ground)? */
  private pileForRoll(mx: number, my: number): Pile | null {
    if (mx < 0) return null;
    for (const p of this.pilesOrder) {
      if (mx < p.x0 || mx > p.x0 + p.w) continue;
      const surf = pileSurfaceY(p, mx);
      const maxSnow = p.maxH;
      if (my <= surf + Cfg.rollBand + 8 && my >= surf - maxSnow - Cfg.rollBand - 8) return p;
      if (my > p.topY + 10 || my < p.topY - maxSnow - 40) continue;
    }
    return null;
  }

  /** Pile whose snow surface is being pressed by a ball bottom at x (at or slightly below the surface). */
  private pilePressedAt(x: number, bottom: number, _r?: number): Pile | null {
    for (const p of this.pilesOrder) {
      if (x < p.x0 + 1 || x > p.x0 + p.w - 1) continue;
      const surf = pileSurfaceY(p, clamp(x, p.x0 + 0.01, p.x0 + p.w - 0.01));
      if (bottom >= surf - 4 && bottom <= surf + p.maxH + Cfg.rollBand + 12) return p;
    }
    return null;
  }

  /** Pile that a resting / rolling ball actually sits on (found via the ball, not via the cursor). */
  private pileUnderBall(b: Ball): Pile | null {
    const bot = b.y + b.r;
    for (const p of this.pilesOrder) {
      if (b.x < p.x0 + 1 || b.x > p.x0 + p.w - 1) continue;
      const surf = pileSurfaceY(p, clamp(b.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
      if (bot >= surf - 8 && bot <= surf + p.maxH + Cfg.rollBand + 16) return p;
    }
    return null;
  }

  /**
   * Pack snow onto a rolling snowball. The snow scraped off the pile is the ONLY source of growth:
   * the ball's 2D cross-section grows by exactly the removed snow area (πr² += removed area), so
   * rolling a bigger ball eats correspondingly more snow from the pile; once the snow under the
   * footprint is exhausted the ball stops growing until it reaches fresh snow.
   */
  private rollFeed(pile: Pile, b: Ball, step: number): void {
    const adx = Math.abs(step);
    if (adx < 0.001) return;
    const span = Math.max(1, Math.round((b.r * 0.75) / pile.colW));
    const cB = Math.round((b.x - pile.x0) / pile.colW);
    // cross-section area the ball would gain if snow were plentiful (same pace as before: dr ≈ 0.052 per px)
    const desired = Math.PI * ((b.r + adx * 0.052) ** 2 - b.r * b.r);
    // semi-elliptic scrape profile across the footprint: deepest right under the ball's centre
    let wsum = 0;
    for (let k = -span; k <= span; k++) {
      const u = k / (span + 1);
      wsum += Math.sqrt(Math.max(0, 1 - u * u));
    }
    const layer = desired / (wsum * pile.colW);
    let removed = 0;
    for (let k = -span; k <= span; k++) {
      const i = clamp(cB + k, 0, pile.cols - 1);
      const u = k / (span + 1);
      const want = layer * Math.sqrt(Math.max(0, 1 - u * u));
      const d = Math.min(pile.h[i], want);
      if (d > 0) {
        pile.h[i] -= d;
        removed += d * pile.colW;
      }
    }
    if (removed > 0) b.r = Math.sqrt(b.r * b.r + removed / Math.PI);
  }

  private releaseRoll(): void {
    const b = this.rollBall;
    if (!b) return;
    this.rollBall = null;
    if (b.alive) {
      b.vx = clamp(this.mVX * 0.2, -260, 260);
      b.resting = false;
      b.fallPeak = b.y + b.r;
    }
  }

  /**
   * Roll a snowball by holding EITHER mouse button (left OR right) and moving along a snowy ledge.
   * While rolling the ball eats the snow it passes over, so the pile visibly shrinks behind it.
   */
  private stepRoll(dt: number, mx: number, my: number, rollHeld: boolean): void {
    if (!rollHeld || this.heldBall || this.heldProp || this.draggingTree || this.slingDragging) {
      if (this.rollBall) this.releaseRoll();
      return;
    }

    let b = this.rollBall;
    if (b && !b.alive) b = this.rollBall = null;

    if (!b) {
      // pressing (right button) on an existing snowball adopts it for rolling — whichever pile it
      // sits on, however big it is; otherwise pressing on snow creates a fresh small ball
      const existing = this.ballAt(mx, my);
      if (existing) {
        const pp = this.pileUnderBall(existing);
        if (pp) {
          if (existing.stuckTo || existing.children.length) this.detachBall(existing);
          existing.vx = 0;
          existing.vy = 0;
          existing.resting = false;
          existing.y = pileSurfaceY(pp, clamp(existing.x, pp.x0 + 0.01, pp.x0 + pp.w - 0.01)) - existing.r;
          this.rollBall = existing;
          this.rollOffX = existing.x - mx; // keep the cursor on the same spot of the ball
          return;
        }
      }
      const pile0 = this.pileForRoll(mx, my);
      if (!pile0) return;
      const surf0 = pileSurfaceY(pile0, clamp(mx, pile0.x0, pile0.x0 + pile0.w));
      if (my < surf0 - Cfg.rollBand - 10 || my > pile0.topY + 12) return;
      const sx = clamp(mx, pile0.x0 + 10, pile0.x0 + pile0.w - 10);
      b = this.makeBall(sx, surf0 - Cfg.ballMinR, Cfg.ballMinR);
      b.x = clamp(b.x, pile0.x0 + b.r + 1, pile0.x0 + pile0.w - b.r - 1);
      b.y = pileSurfaceY(pile0, b.x) - b.r;
      this.rollOffX = 0;
      this.rollBall = b;
      return;
    }

    // an existing ball is being rolled: the pile is the one underneath the ball itself
    const pile = this.pileUnderBall(b);
    if (!pile) {
      this.releaseRoll();
      return;
    }

    // keep the ball on this pile; once it is wider than the pile, keep it centred
    const minX = pile.x0 + b.r + 1;
    const maxX = pile.x0 + pile.w - b.r - 1;
    const targetX = maxX > minX ? clamp(mx + this.rollOffX, minX, maxX) : pile.x0 + pile.w * 0.5;
    const step = targetX - b.x; // follows the cursor immediately — the cursor never slips off the ball
    if (Math.abs(step) > 0.01) {
      b.x += step;
      b.roll += step / b.r;

      // pack on snow: grows only by the snow actually scraped off the pile (area conserved)
      this.rollFeed(pile, b, step);

      // push other loose balls out of the way (stacked snowmen stay put)
      const vx = step / Math.max(dt, 0.001);
      this.collideBallWithProps(b, vx, 0);
      for (const o of this.balls) {
        if (o === b || !o.alive || o.held || o.stuckTo || o.children.length > 0) continue;
        const ddx = o.x - b.x;
        const ddy = o.y - b.y;
        const minD = o.r + b.r;
        const dist = Math.hypot(ddx, ddy);
        if (dist < minD && dist > 0.001) {
          const nx = ddx / dist;
          const ny = ddy / dist;
          const ov = minD - dist;
          o.x += nx * ov;
          o.y += ny * ov;
          o.vx += vx * nx * 0.35 + nx * 18;
          if (o.vy > 0) o.vy = 0;
        }
      }
      const nMin = pile.x0 + b.r + 1;
      const nMax = pile.x0 + pile.w - b.r - 1;
      b.x = nMax > nMin ? clamp(b.x, nMin, nMax) : pile.x0 + pile.w * 0.5;
    }
    b.y = pileSurfaceY(pile, clamp(b.x, pile.x0 + 0.01, pile.x0 + pile.w - 0.01)) - b.r;
    b.vx = 0;
    b.vy = 0;
    b.resting = false;
    b.fallPeak = b.y + b.r;
  }

  // -------------------------------------------------------------- ball physics

  private stepBalls(dt: number): void {
    const G = Cfg.gravity;

    for (const b of this.balls) {
      // stuck balls simply ride on the ball underneath (placed by syncStacks) — only free balls
      // and stack roots (bottom balls) have their own physics
      if (!b.alive || b.held || b.stuckTo) continue;
      if (this.isBallLoaded(b)) {
        b.vx = 0;
        b.vy = 0;
        b.resting = false;
        continue;
      }
      b.resting = false;

      const prevX = b.x;
      const prevY = b.y;
      b.vy += G * dt;
      b.vx *= Math.max(0, 1 - 0.12 * dt);
      if (Math.abs(b.vx) < 0.4) b.vx = 0;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.roll += (b.vx * dt) / b.r;

      if (b.x < b.r) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * 0.35;
      } else if (b.x > this.W - b.r) {
        b.x = this.W - b.r;
        b.vx = -Math.abs(b.vx) * 0.35;
      }

      const prevBottom = prevY + b.r;
      const newBottom = b.y + b.r;
      if (newBottom < b.fallPeak) b.fallPeak = newBottom; // remember the highest point (apex) while airborne
      let hit: { y: number; pile: Pile } | null = null;
      for (const p of this.pilesOrder) {
        if (b.x < p.x0 || b.x > p.x0 + p.w) continue;
        // the ball rests directly on the snow surface under its centre (no gap, no sinking);
        // compare against the surface under the PREVIOUS centre too, so rolling up/down a slope
        // keeps contact instead of tunnelling into rising snow
        const sy = pileSurfaceY(p, clamp(b.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
        const syPrev = pileSurfaceY(p, clamp(prevX, p.x0 + 0.01, p.x0 + p.w - 0.01));
        if (newBottom >= sy && prevBottom <= syPrev + 0.75) {
          if (!hit || sy < hit.y) hit = { y: sy, pile: p };
        }
      }
      if (!hit) {
        // safety net: never let a ball tunnel through the ground, even if it somehow
        // started below the surface (e.g. its window pile vanished under it)
        const g = this.ground;
        const gsy = pileSurfaceY(g, clamp(b.x, g.x0 + 0.01, g.x0 + g.w - 0.01));
        if (newBottom >= gsy) hit = { y: gsy, pile: g };
      }
      if (hit) {
        const impact = b.vy;
        // shatters when it hits the snow hard enough (force threshold) — a gentle toss or a
        // soft drop just bounces and rolls
        if (impact > Cfg.splatSpeed) {
          this.splatBall(b, hit.pile);
          continue;
        }
        b.y = hit.y - b.r;
        b.fallPeak = hit.y; // next drop is measured from this landing
        if (impact > 45) b.vy = -impact * 0.26;
        else b.vy = 0;
        // local downhill slope of the snow surface under the ball: gravity pulls it down the hill
        // (rolling sphere: horizontal part of g·sinθ, softened by the 5/7 moment of inertia factor)
        const span = clamp(b.r * 0.35, 5, 14);
        const xL = clamp(b.x - span, hit.pile.x0 + 0.01, hit.pile.x0 + hit.pile.w - 0.01);
        const xR = clamp(b.x + span, hit.pile.x0 + 0.01, hit.pile.x0 + hit.pile.w - 0.01);
        let slope = xR > xL ? (pileSurfaceY(hit.pile, xR) - pileSurfaceY(hit.pile, xL)) / (xR - xL) : 0;
        slope = clamp(slope, -2.2, 2.2);
        const onSlope = Math.abs(slope) > 0.045;
        if (onSlope) {
          const ax = G * 0.72 * slope / (1 + slope * slope);
          // lighter rolling resistance on a slope so it actually picks up speed going down
          b.vx *= Math.max(0, 1 - 0.95 * dt);
          b.vx += ax * dt;
          if (Math.abs(b.vx) < 0.4) b.vx = 0;
        } else {
          b.vx *= Math.max(0, 1 - 3.2 * dt); // rolling friction on flat snow
          if (Math.abs(b.vx) < 3) b.vx = 0;
        }
        b.resting = b.vy === 0 && !onSlope;
      }
    }

    // ball-ball collisions
    const n = this.balls.length;
    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const c = this.balls[j];
        if (!c.alive) continue;
        if (a.held || c.held) continue;
        if (this.isBallLoaded(a) || this.isBallLoaded(c)) continue;
        this.collideBalls(a, c);
      }
    }

    // moving snowballs bump into every decoration (stuck-on or loose), not just other snowballs
    for (const b of this.balls) {
      if (!b.alive || this.isBallLoaded(b)) continue;
      let vx = b.vx;
      let vy = b.vy;
      if (b.held) {
        vx = this.dragVX;
        vy = this.dragVY;
      } else if (this.rollBall === b) {
        continue; // rolling balls already bumped props while moving in stepRoll
      }
      if (Math.hypot(vx, vy) < 55) continue;
      this.collideBallWithProps(b, vx, vy);
    }

    if (this.balls.some((b) => !b.alive)) this.balls = this.balls.filter((b) => b.alive);
  }

  private collideBalls(a: Ball, c: Ball): void {
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const minD = a.r + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-6) return;
    const dist = Math.sqrt(d2);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minD - dist;

    // a fast snowball smashes a stack apart
    const relSpeed = Math.hypot(c.vx - a.vx, c.vy - a.vy);
    if (relSpeed > Cfg.smashSpeed) {
      const aStack = a.stuckTo !== null || a.children.length > 0;
      const cStack = c.stuckTo !== null || c.children.length > 0;
      if (aStack && !cStack) this.smashStack(a);
      else if (cStack && !aStack) this.smashStack(c);
      else if (aStack && cStack) return; // two stacks leaning on each other: leave them be
    }

    // --- sticky snow: a ball coming down gently from above sticks onto the ball underneath
    const approach = -((c.vx - a.vx) * nx + (c.vy - a.vy) * ny); // > 0 while closing in
    if (approach > 0 && approach < Cfg.stickSpeed && Math.abs(dx) <= (a.r + c.r) * 0.52) {
      if (ny < -0.55 && this.canStick(c, a)) {
        this.stick(c, a);
        return;
      }
      if (ny > 0.55 && this.canStick(a, c)) {
        this.stick(a, c);
        return;
      }
    }

    const aHeld = a.stuckTo !== null || a.children.length > 0;
    const cHeld = c.stuckTo !== null || c.children.length > 0;
    if (aHeld && cHeld) return;

    // a loose ball bumping into a stack: the stack is stiff and just bounces it off
    if (aHeld && !cHeld) {
      c.x += nx * overlap;
      c.y += ny * overlap;
      const vn = c.vx * nx + c.vy * ny;
      if (vn < 0) {
        c.vx -= 1.35 * vn * nx;
        c.vy -= 1.35 * vn * ny;
      }
      c.resting = false;
      return;
    }
    if (cHeld && !aHeld) {
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      const vn = a.vx * nx + a.vy * ny;
      if (vn > 0) {
        a.vx -= 1.35 * vn * nx;
        a.vy -= 1.35 * vn * ny;
      }
      a.resting = false;
      return;
    }

    const ma = a.r * a.r * a.r;
    const mc = c.r * c.r * c.r;
    const invA = 1 / ma;
    const invC = 1 / mc;
    const invSum = invA + invC;

    a.x -= nx * overlap * (invA / invSum);
    a.y -= ny * overlap * (invA / invSum);
    c.x += nx * overlap * (invC / invSum);
    c.y += ny * overlap * (invC / invSum);

    const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
    if (rel < 0) {
      // gentle contacts are perfectly inelastic so balls settle instead of jittering
      const e = -rel < 70 ? 0 : 0.32;
      const j = (-(1 + e) * rel) / invSum;
      a.vx -= nx * j * invA;
      a.vy -= ny * j * invA;
      c.vx += nx * j * invC;
      c.vy += ny * j * invC;
      if (Math.abs(a.vx) > 1 || Math.abs(a.vy) > 1) a.resting = false;
      if (Math.abs(c.vx) > 1 || Math.abs(c.vy) > 1) c.resting = false;
    }
  }

  // ------------------------------------------------------------------- update

  update(
    dt: number,
    mx: number,
    my: number,
    down: boolean,
    rdown = false,
    plus = false,
    minus = false,
    wheel = 0,
  ): void {
    if (this.W <= 0 || this.H <= 0) return;
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    const wasSwinging = this.swingT > 0;
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt);
    if (wasSwinging && this.swingT === 0 && this.heldProp === "twig" && Math.abs(this.heldSeed - TRUNK_TWIG_SEED) < 0.01) {
      // the tip finishes where the swing carried it instead of snapping back to its old angle
      this.heldRot = wrapAngle(this.swingStartRot + this.swingDir * TRUNK_SWING_SWEEP);
    }
    if (this.bareTree.shake > 0) this.bareTree.shake = Math.max(0, this.bareTree.shake - dt * 2.6);
    const t = this.time;

    // Snow lives on the desktop only: when the cursor is over a front window / popup, the overlay is
    // click-through AND the simulation must ignore the mouse there (no grabbing or rolling hidden balls).
    // An active drag / carried item / open popup panel keeps tracking the real cursor.
    const busy =
      this.heldBall !== null ||
      this.heldProp !== null ||
      this.rollBall !== null ||
      this.propMenu !== null ||
      this.draggingTree ||
      this.slingPulling ||
      this.slingDragging;
    const cov = !busy && mx >= 0 && this.pointCovered(mx, my);
    const ix = cov ? -1 : mx;
    const iy = cov ? -1 : my;
    const idown = cov ? false : down;
    const irdown = cov ? false : rdown;

    // carried decoration: the + / - keys resize it freely; the mouse wheel turns it (all kinds)
    if (this.heldProp) {
      if (plus && !this.prevPlus) {
        this.heldScale = clamp(Math.round(this.heldScale * PROP_SCALE_STEP * 100) / 100, PROP_SCALE_MIN, PROP_SCALE_MAX);
      }
      if (minus && !this.prevMinus) {
        this.heldScale = clamp(Math.round((this.heldScale / PROP_SCALE_STEP) * 100) / 100, PROP_SCALE_MIN, PROP_SCALE_MAX);
      }
    }
    this.prevPlus = plus;
    this.prevMinus = minus;
    if (wheel !== 0) {
      const turn = (wheel / 120) * WHEEL_ROT;
      if (this.heldProp) {
        this.heldRot = wrapAngle(this.heldRot + turn);
      } else if (ix >= 0) {
        // nothing in hand: wheel over an item already stuck on a snowball turns it in place
        const wi = this.placedPropAt(ix, iy);
        if (wi >= 0) this.props[wi].rot = wrapAngle(this.props[wi].rot + turn);
      }
    }

    // right button just pressed (on the desktop, not over a window): on a decoration item it opens the
    // tiny 「删除」 panel instead of rolling snow; with the uprooted trunk in hand it swings like a bat
    if (rdown && !this.prevRdown && !cov) {
      if (ix >= 0 && iy >= 0 && this.heldProp === "twig" && Math.abs(this.heldSeed - TRUNK_TWIG_SEED) < 0.01) {
        if (this.swingT <= 0) this.swingTrunk(ix, iy);
        this.suppressRoll = true;
        this.rollBall = null;
      } else if (this.propMenu) {
        this.propMenu = null;
        this.suppressRoll = true;
        this.rollBall = null;
      } else if (!this.heldProp && !this.heldBall && ix >= 0) {
        const pi = this.placedPropAt(ix, iy);
        const li = pi >= 0 ? -1 : this.looseAt(ix, iy);
        if (pi >= 0) {
          this.openPropMenu("placed", this.props[pi].id, ix, iy);
          this.suppressRoll = true;
          this.rollBall = null;
        } else if (li >= 0) {
          this.openPropMenu("loose", this.loose[li].id, ix, iy);
          this.suppressRoll = true;
          this.rollBall = null;
        }
      }
    }
    if (!rdown) this.suppressRoll = false;

    // layered wind: three out-of-phase sines
    this.windX = Cfg.windBase * (Math.sin(t * 0.31) + 0.55 * Math.sin(t * 0.73 + 1.7) + 0.3 * Math.sin(t * 1.57 + 0.4));

    if (ix >= 0 && this.pmx >= 0 && dt > 0.0001) {
      const instV = clamp((ix - this.pmx) / dt, -2400, 2400);
      this.mVX += (instV - this.mVX) * Math.min(1, dt * 14);
    } else {
      this.mVX *= 0.8;
    }
    this.pmx = ix;
    this.pmy = iy;
    this.mx = ix;
    this.my = iy;
    this.mdown = idown;

    // 1) flakes (skipped entirely while the snowfall is stopped — ground piles stay as they are)
    if (this.snowing) {
      for (const f of this.flakes) {
        const sway = Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;
        f.vx = this.windX * f.windF + sway;
        f.vyCur = f.vy * (0.86 + 0.14 * Math.sin(t * 0.7 + f.phase));
        f.x += f.vx * dt;
        f.y += f.vyCur * dt;
        if (f.x < -14) f.x += this.W + 28;
        else if (f.x > this.W + 14) f.x -= this.W + 28;
        if (f.y > this.H + 10) {
          this.assignFlake(f, false);
          continue;
        }
        const probe = f.y + f.r * 0.35;
        for (let pi = 0; pi < this.pilesOrder.length; pi++) {
          const p = this.pilesOrder[pi];
          if (f.x < p.x0 || f.x > p.x0 + p.w) continue;
          const surf = pileSurfaceY(p, f.x);
          if (probe >= surf && probe <= surf + Cfg.rollBand) {
            const col = Math.round((f.x - p.x0) / p.colW);
            // Snow never settles on a pile column hidden behind a foreground window/popup.
            if (colShadedByWindow(p, col)) {
              this.assignFlake(f, false);
              break;
            }
            // flakes landing on a snowball slide off: fully sheltered right under the ball's middle,
            // gradually back to normal toward the rim (graded, not a hard cut)
            const cov = this.colCover(p, col);
            if (cov < 0.98) {
              deposit(p, f.x, Cfg.depositK * f.r * p.gain * (1 - cov), (i) => this.colCover(p, i) > 0.85 || colShadedByWindow(p, i));
            }
            this.assignFlake(f, false);
            break;
          }
        }
        // A foreground window / dialog / popup is a ceiling for its columns: snow may land on its
        // top pile, but must never continue behind or appear again below it (including flakes that
        // drift sideways into a column under the window).
        let roof = Infinity;
        for (const r of this.occluders) {
          if (f.x >= r.l && f.x <= r.r && r.t < roof) roof = r.t;
        }
        if (probe >= roof) this.assignFlake(f, false);
      }
    }

    // 2) snow slumping / rounding
    for (const p of this.pilesOrder) this.relaxPile(p, dt);

    // 3) powder bursts
    if (this.bursts.length) {
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.life -= dt;
        if (b.life <= 0 || b.y > this.H + 12) {
          this.bursts.splice(i, 1);
          continue;
        }
        b.vy += Cfg.gravity * 0.55 * dt;
        b.vx *= Math.max(0, 1 - 0.9 * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
    }

    // 4) interactions & physics
    this.stepDrag(dt, ix, iy, idown);
    this.stepSlingshots();
    // both mouse buttons can roll snowballs: right always rolls, left rolls when not grabbing a ball or an item
    const rollHeld =
      (irdown && !this.suppressRoll && !this.draggingTree && !this.slingDragging) ||
      (idown && !this.heldBall && !this.heldProp && !this.propMenu && !this.draggingTree && !this.slingPulling && !this.slingDragging);
    this.stepRoll(dt, ix, iy, rollHeld);
    this.stepLoose(dt);
    this.stepHittables(dt);
    this.stepBalls(dt);
    this.syncStacks();
    this.refreshSnowmen();
    this.stepSupplies(dt);
    // decorations stuck on balls that broke / merged away disappear with them
    if (this.props.length) this.props = this.props.filter((p) => this.ballById(p.ballId) !== null);

    this.ensureFlakes(false);
    this.prevDown = down;
    this.prevRdown = rdown;
  }
}
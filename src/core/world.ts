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
const RESTOCK: Record<PropKind, number> = { coal: 8, twig: 2, carrot: 1, scarf: 1 };
const START_STOCK: Record<PropKind, number> = { coal: 12, twig: 2, carrot: 1, scarf: 1 };
/** Upper bound of physical lumps the coal heap can hold (tray refills add up to 8, ignored beyond this). */
export const COAL_HEAP_MAX = 40;
/** Local y of the coal heap floor (relative to the coal supply slot anchor). */
const COAL_FLOOR_DY = 22;
const COAL_HALF_W = 38;
/** How long a coal lump must stay nearly still before it goes to sleep (stops all motion/rotation). */
const COAL_SLEEP_AFTER = 0.3;

/** Native prop sizes (px) — independent of snowball size; the + / - keys scale them further. */
export const PROP_SIZE = { coal: 6.6, twigLen: 44, carrotLen: 36, scarfR: 17 } as const;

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
const SUPPLY_BOTTOM: Record<PropKind, number> = { coal: 18, twig: 8, carrot: 8, scarf: 12 };
/** Look seeds given to fresh items taken from the supply piles (kept for life: hand → snowman / snow). */
const SUPPLY_SEED: Record<PropKind, number> = { coal: 4.2, twig: 1.3, carrot: 5.2, scarf: 0.7 };
const PROP_KINDS: PropKind[] = ["coal", "twig", "carrot", "scarf"];

/** Fresh heap of 12 irregular coal lumps. Positions are pre-settled so the pile starts perfectly still. */
function makeCoalHeap(): CoalLump[] {
  const base: [number, number, number, number][] = [
    [-31.8, 15.8, 6.2, -1.258], [-15.48, 15.4, 6.6, -0.528], [-3.87, 15.8, 6.2, -0.624],
    [20.11, 15.4, 6.6, 1.229], [31.8, 15.8, 6.2, 1.258], [-32.4, 4.07, 5.6, -2.75],
    [-9.3, 5.27, 6.2, -0.532], [7.93, 15.8, 6.2, 0.312], [26.88, 5.74, 5.6, 1.765],
    [-22.92, 8.35, 5.4, -2.579], [2.15, 5.97, 5.8, 0.027], [13.15, 6.58, 5.2, 0.414],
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

/**
 * Fraction (0..1) of this pile's top strip (snow crest + light string band) that is covered by a
 * window in front. Used to decide whether a light string is hidden entirely (window went behind
 * another window) or shown in full (avoiding ugly chopped-up strings).
 */
export function pileCoveredFraction(p: Pile): number {
  const oc = p.occl;
  if (!oc || p.cols <= 0) return 0;
  const yLimit = p.topY + 26;
  let covered = 0;
  for (let i = 0; i < p.cols; i++) if (oc[i] <= yLimit) covered++;
  return covered / p.cols;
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
  /** right-click delete popup (null when closed) */
  propMenu: PropMenu | null = null;
  /** window rects in front of the desktop: flakes / balls / props are clipped out of them (snow stays on the desktop) */
  occluders: { l: number; t: number; r: number; b: number }[] = [];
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

  /** Decoration item currently carried by the cursor (null when none). */
  get holdingProp(): PropKind | null {
    return this.heldProp;
  }

  /** Scale of the carried decoration (1 = native size). */
  get holdingPropScale(): number {
    return this.heldScale;
  }

  /** Orientation of the carried decoration in radians (set with the mouse wheel). */
  get holdingPropRot(): number {
    return this.heldRot;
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
  restockProp(kind: PropKind): void {
    this.addStock(kind);
  }

  /** Pile a fresh coal lump on top of the heap (falls onto the rest; ignored when the heap is already full). */
  private spawnCoalLump(): boolean {
    if (this.coalHeap.length >= COAL_HEAP_MAX) return false;
    this.coalHeap.push({
      dx: (Math.random() - 0.5) * 16,
      dy: -8 - Math.random() * 10,
      r: 5.4 + Math.random() * 1.2,
      seed: Math.random() * 9 + 0.5,
      rot: (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 30,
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
        return xr - 108;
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
      // slot walls
      if (k.dx < -COAL_HALF_W + k.r) {
        k.dx = -COAL_HALF_W + k.r;
        k.vx = Math.abs(k.vx) * 0.25;
      } else if (k.dx > COAL_HALF_W - k.r) {
        k.dx = COAL_HALF_W - k.r;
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
    // pairwise collisions (a few relaxation passes -> lumps above slide down naturally)
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        const a = heap[i];
        for (let j = i + 1; j < n; j++) {
          const b = heap[j];
          if (!awake[i] && !awake[j]) continue;
          let nx = b.dx - a.dx;
          let ny = b.dy - a.dy;
          let d = Math.hypot(nx, ny);
          const minD = a.r + b.r - 0.6;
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
        if (k.dx < -COAL_HALF_W + k.r) k.dx = -COAL_HALF_W + k.r;
        else if (k.dx > COAL_HALF_W - k.r) k.dx = COAL_HALF_W - k.r;
      }
    }
    // rolling comes from actual horizontal displacement, never from leftover solver velocity;
    // a lump that barely moves for COAL_SLEEP_AFTER seconds freezes completely
    for (let i = 0; i < n; i++) {
      if (!awake[i]) continue;
      const k = heap[i];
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
      const rr = k.r + 1.5;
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
    const hit: Record<PropKind, number> = { coal: 34, twig: 26, carrot: 24, scarf: 28 };
    return PROP_KINDS.filter((k) => this.stock[k] > 0).map((kind) => {
      const y = this.supplyInit ? this.supplyY[kind] : this.supplyTargetY(kind);
      return { kind, x: this.supplyX(kind), y, hitR: hit[kind] };
    });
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
      const ax = b.x + p.u * b.r;
      const ay = b.y + p.v * b.r;
      this.loose.push({
        id: this.nextPropId++,
        kind: p.kind,
        x: clamp(ax, 8, Math.max(8, this.W - 8)),
        y: clamp(ay, 4, Math.max(4, this.H - 2)),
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
    const x = clamp(mx, 8, this.W - 8);
    const y = clamp(my, 4, this.H - 2);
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

  /** Free-fall + landing physics for dropped props. They fall with gravity and settle on the snow. */
  private stepLoose(dt: number): void {
    if (!this.loose.length) return;
    for (const l of this.loose) {
      if (l.resting) {
        // the snow under a resting item may be rolled away: then it loses support and falls to the new ground.
        // (snow piling UP over the item never moves it — it just gets buried where it lies)
        let drop = false;
        if (l.pile) {
          const p = this.pileById(l.pile);
          if (!p) drop = true;
          else if (l.x >= p.x0 && l.x <= p.x0 + p.w) {
            const surf = pileSurfaceY(p, clamp(l.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
            if (surf > l.y + 1.5) drop = true;
          } else {
            const spot = this.restSpot(l.x, l.y);
            if (spot.y > l.y + 1.5) drop = true;
          }
        } else {
          const spot = this.restSpot(l.x, l.y);
          if (spot.y > l.y + 1.5) drop = true;
        }
        if (drop) {
          l.resting = false;
          l.pile = null;
          l.vx = 0;
          l.vy = 0;
          l.vrot = 0;
          l.rot = PROP_REST_ROT[l.kind];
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
    // front windows cover the desktop: snow, balls and props are clipped out of these rects
    const occ = s.occluders ?? [];
    this.occluders = occ.slice(0, MAX_OCCLUDERS).map((w) => ({ l: w.l, t: w.t, r: w.r, b: w.b }));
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

    // Occlusion: a window in front hides the snow pile and light string of every window behind it.
    // For each pile column keep the top-most cover line (smallest y) of all front-most windows
    // whose rect spans that column. Ground pile stays visible (nothing can cover the taskbar).
    const nWin = arr.length - 1;
    for (let i = 0; i < nWin; i++) {
      const p = arr[i];
      if (!p.occl || p.occl.length !== p.cols) p.occl = new Float32Array(p.cols);
      p.occl.fill(Infinity);
      for (let j = 0; j < i; j++) {
        const f = arr[j];
        const fx0 = f.x0;
        const fx1 = f.x0 + f.w;
        const c0 = Math.max(0, Math.ceil((fx0 - p.x0) / p.colW));
        const c1 = Math.min(p.cols - 1, Math.floor((fx1 - p.x0) / p.colW));
        for (let c = c0; c <= c1; c++) {
          if (f.topY < p.occl[c]) p.occl[c] = f.topY;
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
    this.stock = { ...START_STOCK };
    this.coalHeap = makeCoalHeap();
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
      if (!b.alive || b.held) continue;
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
        this.placeProp(kind, mx, my, sc, rot, sd);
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
      // 2) take a fresh item from the bottom-right supplies (this consumes one from the pile)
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
      // 3) pick up a loose item lying somewhere on the snow (or falling through the air)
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
      }
    }

    const hb = this.heldBall;
    if (!hb) return;
    if (!hb.alive || released || !down) {
      this.heldBall = null;
      this.samples.push({ t: this.time, x: mx, y: my });
      if (hb.alive) {
        hb.held = false;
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
    this.tryMerge(hb);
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
    if (!rollHeld || this.heldBall || this.heldProp) {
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
      b.resting = false;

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
        // the ball rests directly on the snow surface under its centre (no gap, no sinking)
        const sy = pileSurfaceY(p, clamp(b.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
        if (newBottom >= sy && prevBottom <= sy + 0.75) {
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
        b.vx *= Math.max(0, 1 - 3.2 * dt); // rolling friction on snow
        if (Math.abs(b.vx) < 3) b.vx = 0;
        b.resting = b.vy === 0;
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
        this.collideBalls(a, c);
      }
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
    const t = this.time;

    // Snow lives on the desktop only: when the cursor is over a front window / popup, the overlay is
    // click-through AND the simulation must ignore the mouse there (no grabbing or rolling hidden balls).
    // An active drag / carried item / open popup panel keeps tracking the real cursor.
    const busy = this.heldBall !== null || this.heldProp !== null || this.rollBall !== null || this.propMenu !== null;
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
    // tiny 「删除」 panel instead of rolling snow
    if (rdown && !this.prevRdown && !cov) {
      if (this.propMenu) {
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
    // both mouse buttons can roll snowballs: right always rolls, left rolls when not grabbing a ball or an item
    const rollHeld = (irdown && !this.suppressRoll) || (idown && !this.heldBall && !this.heldProp && !this.propMenu);
    this.stepRoll(dt, ix, iy, rollHeld);
    this.stepLoose(dt);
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
import type { Pile } from "./world";

export interface Bulb {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  bright: number;
}

export interface LightString {
  /** visible wire polylines, each a flat [x0, y0, x1, y1, ...] list */
  segs: number[][];
  bulbs: Bulb[];
}

export const LIGHT_PALETTE: [number, number, number][] = [
  [1.0, 0.8, 0.4],
  [1.0, 0.55, 0.4],
  [0.56, 0.92, 0.6],
  [0.48, 0.82, 1.0],
  [1.0, 0.62, 0.86],
  [1.0, 0.92, 0.62],
];

/**
 * One string of fairy lights hangs in front of the flat top edge of every window pile while lights
 * are on. If ANY part of the string (wire or bulb glow) would fall under a window/dialog/popup in
 * front of its own window, the whole string is hidden — never chopped into pieces, and never
 * hidden by its own window.
 */
export function getLightString(p: Pile, time: number): LightString | null {
  if (p.lightsAt < 0 || p.isGround || p.w < 90) return null;
  const dt = time - p.lightsAt;
  if (dt < 0) return null;
  // WebGL and the Canvas2D overlay ask for the exact same string in the same frame; share the work.
  const frontRef = p.frontOccluders;
  const frontN = frontRef ? frontRef.length : 0;
  const memo = lightMemo.get(p);
  if (memo && memo.time === time && memo.at === p.lightsAt && memo.frontRef === frontRef && memo.frontN === frontN) {
    return memo.ls;
  }
  const ls = buildLightString(p, time, dt, frontRef);
  lightMemo.set(p, { time, at: p.lightsAt, frontRef, frontN, ls });
  return ls;
}

const lightMemo = new WeakMap<
  Pile,
  { time: number; at: number; frontRef: Pile["frontOccluders"]; frontN: number; ls: LightString | null }
>();

function buildLightString(
  p: Pile,
  time: number,
  dt: number,
  front: Pile["frontOccluders"],
): LightString | null {
  const seed = p.seed;
  // keep the wire and bulbs clear of the window's rounded top corners
  const rad = Math.max(0, p.rad || 0);
  const ax = p.x0 + rad + 4;
  const bx = p.x0 + p.w - rad - 4;
  if (bx - ax < 20) return null;
  const top = p.topY;
  // If ANY part of the string band (including its bulb glow) would be covered by a window, dialog
  // or popup in front of this window, hide the whole string. The string hangs in front of its own
  // window top, so it must never be chopped or hidden by its own window.
  if (front && front.length) {
    const bl = ax - 24;
    const br = bx + 24;
    const bt = top - 4;
    const bb = top + 48;
    for (const r of front) {
      if (br > r.l && bl < r.r && bb > r.t && bt < r.b) return null;
    }
  }
  const sag = Math.max(7, Math.min(15, p.w * 0.022));
  // damped swinging right after the string is hung, plus a slow ambient sway
  const damp = Math.exp(-dt * 1.5);
  const wobble = (Math.sin(dt * 8.2 + seed * 6.0) * 0.9 + Math.sin(dt * 4.9 + 1.3) * 0.5) * damp * 0.8;
  const amb = Math.sin(time * 1.05 + seed * 9.0) * 0.35;

  const pts: number[] = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const h = Math.sin(Math.PI * f);
    pts.push(ax + (bx - ax) * f, top + 0.5 + (sag + wobble + amb) * h);
  }
  const segs: number[][] = [pts];

  const n = Math.max(0, Math.floor((bx - ax - 16) / 26));
  const bulbs: Bulb[] = [];
  const colorShift = Math.floor(seed * 97);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const h = Math.sin(Math.PI * f);
    const x = ax + (bx - ax) * f;
    const y = top + 0.5 + (sag + wobble + amb) * h + 3.4;
    const col = LIGHT_PALETTE[(((i + colorShift) % LIGHT_PALETTE.length) + LIGHT_PALETTE.length) % LIGHT_PALETTE.length];
    // bulbs light up one after another from left to right
    const tOn = i * 0.05;
    let ramp = 0;
    if (dt > tOn) {
      const u = Math.min(1, (dt - tOn) / 0.2);
      ramp = u * u * (3 - 2 * u);
    }
    const tw = ramp * (0.76 + 0.24 * Math.sin(time * 3.3 + i * 1.37 + seed * 40));
    bulbs.push({ x, y, r: col[0], g: col[1], b: col[2], bright: Math.max(0, tw) });
  }
  return { segs, bulbs };
}
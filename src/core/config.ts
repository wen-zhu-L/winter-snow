export type Amount = "light" | "medium" | "heavy";

/** max number of foreground window / dialog / popup rects clipped out of the snow scene */
export const MAX_OCCLUDERS = 32;

export interface LayerDef {
  rMin: number;
  rMax: number;
  spMin: number;
  spMax: number;
  aMin: number;
  aMax: number;
  sway: number;
  windF: number;
  bokeh: number;
  stretch: number;
}

export const Cfg = {
  colW: 3,
  amounts: { light: 120, medium: 260, heavy: 500 } as Record<Amount, number>,
  gravity: 900,
  windBase: 26,
  maxWindowPile: 26,
  maxGroundPile: 34,
  maxIconPile: 6.5, // desktop icons only hold a thin cap of snow
  iconGain: 0.5, // desktop icons collect snow slower than windows
  /** stacked snowballs sink into each other by this fraction of the smaller radius (sticky snow weld, no gap) */
  stackOverlap: 0.13,
  slack: 1.25, // max height difference between neighbouring 3px columns before snow slumps
  depositK: 1.05, // snow height gained per landing = depositK * flakeRadius * pile.gain
  ballMinR: 3.5,
  rollBand: 16, // how far above the snow surface the cursor may be to roll a ball
  grabPad: 3,
  pollMs: 33,
  /** a ball shatters when it hits the snow at least this fast (px/s) — i.e. the throw / drop force */
  splatSpeed: 900,
  /** throw strength: release velocity = cursor flick velocity (measured over throwWindowMs) * throwK * sizeFactor */
  throwK: 1.1,
  throwWindowMs: 90,
  /** radius at which a snowball is thrown with full strength; heavier balls get speed / (ref/r)^throwMass */
  throwRefR: 18,
  throwMass: 0.55,
  /** light balls may fly at most this fast (px/s) */
  throwMaxSpeed: 1750,
  /** extra size factor limits: tiny balls slightly boosted, huge balls heavy */
  throwMinFactor: 0.3,
  throwMaxFactor: 1.1,
  /** landing on a ball below with at most this closing speed (px/s) makes it stick like sticky snow */
  stickSpeed: 360,
  /** a free ball flying faster than this smashes a stack apart */
  smashSpeed: 420,
  /** slingshot: max draw distance, launch strength at zero / full draw (px/s) */
  slingMaxPull: 108,
  slingMinPull: 12,
  slingBaseSpeed: 260,
  slingPowerSpeed: 1500,
  /** uprooted-trunk baseball swing: duration, launch speed and upward lift of a hit snowball */
  batSwingDur: 0.26,
  batHitPower: 1200,
  batHitLift: 0.36,
  batMass: 0.35,
  batMinFactor: 0.55,
  batMaxFactor: 1.25,
} as const;

export const Layers: LayerDef[] = [
  { rMin: 1.8, rMax: 3.0, spMin: 40, spMax: 64, aMin: 0.34, aMax: 0.52, sway: 13, windF: 0.5, bokeh: 0.2, stretch: 0.0 },
  { rMin: 3.1, rMax: 4.9, spMin: 64, spMax: 96, aMin: 0.58, aMax: 0.78, sway: 22, windF: 1.0, bokeh: 0.55, stretch: 0.0008 },
  { rMin: 5.3, rMax: 7.6, spMin: 96, spMax: 138, aMin: 0.82, aMax: 1.0, sway: 32, windF: 1.45, bokeh: 1.0, stretch: 0.0021 },
];
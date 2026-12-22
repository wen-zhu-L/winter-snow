import type { World, Ball, PlacedProp, PropKind, LooseProp, SupplyItem, PropMenu, Slingshot, BareTree } from "../core/world";
import { PROP_SIZE, pileSurfaceY, SLING_ANCHOR_UP, SLING_BALL_LIFT, TRUNK_TWIG_SEED, TRUNK_TWIG_LEN } from "../core/world";
import { getLightString, type LightString } from "../core/lights";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

interface Sprite {
  canvas: HTMLCanvasElement;
  /** logical-unit bounds of the cached bitmap relative to its anchor origin */
  x0: number;
  y0: number;
  w: number;
  h: number;
}

/** 2D overlay drawn above the WebGL scene: snowman props, loose/falling props, supplies, held item, lights. */
export class FxRenderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private W = 0;
  private H = 0;

  // static artwork is rasterised once per size/dpr; every frame just blits it and paints the animated bits
  private treeBaseSprite: Sprite | null = null;
  private slingBaseSprite: Sprite | null = null;
  private bareSprite: { key: string; sprite: Sprite } | null = null;
  private coalSprites = new Map<string, Sprite>();
  private glowSprites = new Map<string, HTMLCanvasElement>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(W: number, H: number, dpr: number): void {
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(W * dpr));
    this.canvas.height = Math.max(1, Math.round(H * dpr));
    this.treeBaseSprite = null;
    this.slingBaseSprite = null;
    this.bareSprite = null;
    this.coalSprites.clear();
  }

  /** Rasterise static vector art into a transparent offscreen sprite at device resolution. */
  private makeSprite(x0: number, y0: number, w: number, h: number, paint: () => void): Sprite {
    const sc = Math.max(1, this.dpr);
    const pw = Math.max(1, Math.ceil(w * sc));
    const ph = Math.max(1, Math.ceil(h * sc));
    const cvs = document.createElement("canvas");
    cvs.width = pw;
    cvs.height = ph;
    const c = cvs.getContext("2d")!;
    c.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    const prev = this.ctx;
    this.ctx = c;
    try {
      paint();
    } finally {
      this.ctx = prev;
    }
    return { canvas: cvs, x0, y0, w: pw / sc, h: ph / sc };
  }

  /** Draw a sprite whose artwork is authored around local origin (0, 0). */
  private blitSprite(sp: Sprite, x: number, y: number, rot = 0, alpha = 1): void {
    const ctx = this.ctx;
    ctx.save();
    if (x !== 0 || y !== 0) ctx.translate(x, y);
    if (rot !== 0) ctx.rotate(rot);
    if (alpha < 1) ctx.globalAlpha *= alpha;
    ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
    ctx.restore();
  }

  /** Cached radial-gradient sprite used for glowing lights (drawn scaled + alpha-modulated). */
  private glowSprite(key: string, stops: [number, string][]): HTMLCanvasElement {
    let cvs = this.glowSprites.get(key);
    if (cvs) return cvs;
    const size = 128;
    cvs = document.createElement("canvas");
    cvs.width = size;
    cvs.height = size;
    const c = cvs.getContext("2d")!;
    const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, col] of stops) g.addColorStop(at, col);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    this.glowSprites.set(key, cvs);
    return cvs;
  }

  clear(): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(world: World): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // ---- slingshots along the bottom edge (loaded snowballs themselves are drawn by WebGL)
    for (const s of world.slingshots) {
      if (s.init) this.drawSlingshot(world, s);
    }

    // ---- holiday Christmas trees in the bottom-right corner (drawn behind supplies / props)
    for (const t of world.christmasTrees) {
      if (t.init) this.drawChristmasTree(world, t.x, t.y, t.tilt || 0);
    }

    // ---- decorations the user has stuck onto snowmen
    if (world.props.length) {
      const byId = new Map<number, Ball>();
      for (const b of world.balls) if (b.alive) byId.set(b.id, b);
      for (const p of world.props) {
        const b = byId.get(p.ballId);
        if (b) this.drawPlaced(p, b);
      }
    }

    if (world.W > 0 && world.groundTop > 0) {
      // ---- items dropped off a snowman: falling freely or lying on the snow (buried slowly by fresh snow)
      for (const l of world.loose) this.drawLooseClipped(world, l);

      // ---- supply piles in the bottom-right corner (coal, twigs, carrot, scarf): fresh snow buries them
      for (const s of world.supplyItems()) {
        if (s.kind === "coal") continue;
        this.drawSupplyClipped(world, s, world.stockOf(s.kind));
      }
      this.drawCoalHeap(world);
    }

    // ---- item currently carried by the cursor (drawn with its attach point under the cursor,
    //      with the exact rotation / scale the user set — what you see is what gets placed)
    const held = world.holdingProp;
    if (held) this.drawHeld(held, world.mx, world.my, world.holdingPropScale, world.holdingPropRot, world.holdingPropSeed);
    const arc = world.swingArc;
    if (arc) this.drawSwingArc(world, arc);

    // ---- windows / dialogs / popup menus in front: erase props and effects that fall behind them
    this.clearOccluders(world);

    // ---- fairy lights: drawn after clearing so each string stays visible in front of its own
    //      window top; getLightString hides any string covered by a window/dialog/popup in front
    if (world.lightsOn) {
      for (const p of world.pilesOrder) {
        const ls = getLightString(p, world.time);
        if (ls) this.drawLights(ls);
      }
    }

    // ---- right-click delete popup on top of everything
    if (world.propMenu) this.drawMenu(world.propMenu, world.mx, world.my);
  }

  /** Wooden slingshot with leather pouch and rubber bands; bands stretch with the loaded snowball while aiming. */
  private drawSlingshot(world: World, s: Slingshot): void {
    const ctx = this.ctx;
    const tilt = s.tilt || 0;
    const tilted = Math.abs(tilt) > 0.0005;
    let x = s.x;
    let y = s.y;
    const ball = !tilted && s.loadedBallId !== null ? world.balls.find((b) => b.id === s.loadedBallId && b.alive) ?? null : null;
    ctx.save();
    if (tilted) {
      // rotate the whole wooden frame + bands around its base when it has been knocked over
      ctx.translate(x, y);
      ctx.rotate(tilt);
      x = 0;
      y = 0;
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // wooden frame is static artwork: blit its cached sprite, then draw the moving bands/pouch
    const frame = this.slingBase();
    ctx.drawImage(frame.canvas, x + frame.x0, y + frame.y0, frame.w, frame.h);

    const tipL = { x: x - 18.5, y: y - 73.5 };
    const tipR = { x: x + 18.5, y: y - 73.5 };
    const band = (a: { x: number; y: number }, b: { x: number; y: number }, taut: boolean): void => {
      ctx.strokeStyle = "rgba(30,21,15,0.92)";
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = taut ? "rgba(122,76,48,0.95)" : "rgba(88,54,34,0.95)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    if (ball) {
      const r = ball.r;
      const bx = ball.x;
      const by = ball.y;
      const axR = x;
      const ayR = y - SLING_ANCHOR_UP - r * SLING_BALL_LIFT;
      let pvx = bx - axR;
      let pvy = by - ayR;
      const pd = Math.hypot(pvx, pvy);
      // axis points from the fork toward the ball (i.e. the pull direction); at rest use straight down
      let ax = 0;
      let ay = 1;
      if (pd > 2) {
        ax = pvx / pd;
        ay = pvy / pd;
      }
      const perpX = -ay;
      const perpY = ax;
      const side = clamp(r * 0.82, 11, 46);
      const back = clamp(r * 0.45, 7, 26);
      const endL = { x: bx + perpX * side + ax * back, y: by + perpY * side + ay * back };
      const endR = { x: bx - perpX * side + ax * back, y: by - perpY * side + ay * back };
      band(tipL, endL, pd > 2);
      band(tipR, endR, pd > 2);

      // leather pouch cup wrapping the back / lower rim of the ball
      const pouchCx = bx + ax * r * 0.55;
      const pouchCy = by + ay * r * 0.55;
      const pw = clamp(r * 0.9, 14, 50);
      const ph = clamp(r * 0.32, 8, 18);
      ctx.save();
      ctx.translate(pouchCx, pouchCy);
      ctx.rotate(Math.atan2(perpY, perpX));
      const pg = ctx.createLinearGradient(0, -ph / 2, 0, ph / 2);
      pg.addColorStop(0, "#8a5a34");
      pg.addColorStop(0.55, "#5a351c");
      pg.addColorStop(1, "#38200f");
      ctx.fillStyle = pg;
      this.roundRect(ctx, -pw, -ph / 2, pw * 2, ph, ph * 0.55);
      ctx.fill();
      ctx.strokeStyle = "rgba(38,22,11,0.65)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = "rgba(232,198,148,0.62)";
      ctx.lineWidth = 1.05;
      ctx.setLineDash([3, 2.6]);
      this.roundRect(ctx, -pw + 4, -ph / 2 + 2.4, Math.max(2, pw * 2 - 8), Math.max(2, ph - 4.8), ph * 0.35);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else {
      // empty slingshot: relaxed bands hanging down to a small empty leather cup
      const pouchY = y - 64;
      band(tipL, { x: x - 6.5, y: pouchY - 1 }, false);
      band(tipR, { x: x + 6.5, y: pouchY - 1 }, false);
      const pg = ctx.createLinearGradient(0, pouchY - 7, 0, pouchY + 7);
      pg.addColorStop(0, "#855531");
      pg.addColorStop(1, "#3d2413");
      ctx.fillStyle = pg;
      this.roundRect(ctx, x - 8.5, pouchY - 5.5, 17, 11, 4.5);
      ctx.fill();
      ctx.strokeStyle = "rgba(232,198,148,0.6)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2.5, 2.2]);
      ctx.beginPath();
      ctx.moveTo(x - 5, pouchY + 1.5);
      ctx.lineTo(x + 5, pouchY + 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // band ties wrapped around both fork tips (drawn last so they sit on top of the rubber)
    for (const tip of [tipL, tipR]) {
      ctx.fillStyle = "#2f2117";
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(214,176,126,0.8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y - 0.4, 2.8, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }

  private slingBase(): Sprite {
    if (!this.slingBaseSprite) {
      this.slingBaseSprite = this.makeSprite(-34, -84, 68, 92, () => this.paintSlingBase());
    }
    return this.slingBaseSprite;
  }

  private paintSlingBase(): void {
    const ctx = this.ctx;
    const x = 0;
    const y = 0;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // handle with wood grain
    const hg = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    hg.addColorStop(0, "#3b2414");
    hg.addColorStop(0.34, "#7b4c28");
    hg.addColorStop(0.62, "#a46e3d");
    hg.addColorStop(1, "#382112");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(x - 7.4, y + 1.2);
    ctx.quadraticCurveTo(x - 6.6, y - 15, x - 5.4, y - 37);
    ctx.lineTo(x + 5.4, y - 37);
    ctx.quadraticCurveTo(x + 6.6, y - 15, x + 7.4, y + 1.2);
    ctx.quadraticCurveTo(x, y + 3.4, x - 7.4, y + 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(36,20,10,0.42)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 1.8, y - 34);
    ctx.quadraticCurveTo(x - 1.2, y - 16, x - 2.2, y - 1);
    ctx.moveTo(x + 2.4, y - 34);
    ctx.quadraticCurveTo(x + 2.8, y - 18, x + 2.1, y - 0.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(224,182,128,0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 4.4, y - 3);
    ctx.quadraticCurveTo(x - 3.8, y - 20, x - 3.2, y - 34);
    ctx.stroke();

    // fork arms
    const arm = (side: number): void => {
      const sx = x + side * 2.6;
      const sy = y - 35;
      const ex = x + side * 18.5;
      const ey = y - 76;
      ctx.strokeStyle = "#2d1b0e";
      ctx.lineWidth = 10.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(x + side * 15.5, y - 47, ex, ey);
      ctx.stroke();
      const wg = ctx.createLinearGradient(x - 20, y - 76, x + 20, y - 36);
      wg.addColorStop(0, "#9a6538");
      wg.addColorStop(0.5, "#7a4a27");
      wg.addColorStop(1, "#5a361b");
      ctx.strokeStyle = wg;
      ctx.lineWidth = 7.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(x + side * 15.5, y - 47, ex, ey);
      ctx.stroke();
      ctx.strokeStyle = "rgba(232,190,136,0.42)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx + side * 0.6, sy - 1.6);
      ctx.quadraticCurveTo(x + side * 14.6, y - 47.5, ex - 0.4, ey + 2);
      ctx.stroke();
    };
    arm(-1);
    arm(1);

    // rope bindings at the fork junction + grip wraps on the handle
    ctx.strokeStyle = "#c9a676";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const yy = y - 31.5 - i * 3.4;
      ctx.beginPath();
      ctx.moveTo(x - 6.4, yy + 0.8);
      ctx.quadraticCurveTo(x, yy - 1.6, x + 6.4, yy + 0.8);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(210,170,116,0.78)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = y - 8 - i * 4;
      ctx.beginPath();
      ctx.moveTo(x - 6.2, yy + 0.8);
      ctx.lineTo(x + 6.2, yy - 0.8);
      ctx.stroke();
    }
  }

  /** Rich fir tree: layered frosted boughs, glossy baubles, twinkling fairy-light garlands and a radiant star. */
  private drawChristmasTree(world: World, x: number, y: number, tilt = 0): void {
    const ctx = this.ctx;
    ctx.save();
    if (Math.abs(tilt) > 0.0005) {
      // knocked tree leans/falls around its base point
      ctx.translate(x, y);
      ctx.rotate(tilt);
      x = 0;
      y = 0;
    }
    // The detailed tree body (boughs, snow, baubles, wires) never changes: render it once into a
    // cached sprite, then only paint the animated bulbs / sparkles / star on top every frame.
    const sp = this.treeBase();
    ctx.drawImage(sp.canvas, x + sp.x0, y + sp.y0, sp.w, sp.h);
    this.drawChristmasTreeLights(world.time, x, y);
    ctx.restore();
  }

  private treeBase(): Sprite {
    if (!this.treeBaseSprite) {
      this.treeBaseSprite = this.makeSprite(-100, -216, 200, 224, () => this.paintChristmasTreeBase());
    }
    return this.treeBaseSprite;
  }

  private paintChristmasTreeBase(): void {
    const ctx = this.ctx;
    const x = 0;
    const y = 0;

    // soft aura behind the tree
    const halo = ctx.createRadialGradient(x, y - 105, 8, x, y - 105, 96);
    halo.addColorStop(0, "rgba(130,228,178,0.14)");
    halo.addColorStop(0.55, "rgba(110,205,165,0.05)");
    halo.addColorStop(1, "rgba(110,205,165,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y - 105, 96, 0, Math.PI * 2);
    ctx.fill();

    // trunk with bark grain
    const tg = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    tg.addColorStop(0, "#3f2816");
    tg.addColorStop(0.35, "#7a4c2a");
    tg.addColorStop(0.62, "#9a6638");
    tg.addColorStop(1, "#3b2413");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(x - 8.5, y + 1);
    ctx.lineTo(x - 6.2, y - 30);
    ctx.lineTo(x + 6.2, y - 30);
    ctx.lineTo(x + 8.5, y + 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(40,22,10,0.45)";
    ctx.lineWidth = 1;
    for (const dx of [-3.2, 0.4, 3.4]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y - 26);
      ctx.quadraticCurveTo(x + dx * 1.25, y - 12, x + dx * 1.1, y - 1);
      ctx.stroke();
    }

    // helper: full tier outline (apex -> right bough -> scalloped lower edge -> left bough)
    const traceTier = (by: number, ay: number, w: number, steps: number, bulge: number): void => {
      ctx.beginPath();
      ctx.moveTo(x, ay);
      ctx.lineTo(x + w, by);
      for (let i = 0; i < steps; i++) {
        const xm = x + w - (2 * w * (i + 0.5)) / steps;
        const xe = x + w - (2 * w * (i + 1)) / steps;
        ctx.quadraticCurveTo(xm, by + bulge + (i % 2 === 0 ? 1.4 : -0.6), xe, by - 1.5);
      }
      ctx.closePath();
    };
    const traceRim = (by: number, w: number, steps: number, bulge: number): void => {
      ctx.beginPath();
      ctx.moveTo(x + w, by);
      for (let i = 0; i < steps; i++) {
        const xm = x + w - (2 * w * (i + 0.5)) / steps;
        const xe = x + w - (2 * w * (i + 1)) / steps;
        ctx.quadraticCurveTo(xm, by + bulge + (i % 2 === 0 ? 1.4 : -0.6), xe, by - 1.5);
      }
    };

    // tiers: bottom -> top so upper boughs overlap lower ones
    const tiers: [number, number, number][] = [
      [y - 22, y - 88, 54],
      [y - 48, y - 116, 45],
      [y - 76, y - 144, 35],
      [y - 104, y - 170, 25],
      [y - 132, y - 192, 14],
    ];
    for (let k = 0; k < tiers.length; k++) {
      const [by, ay, w] = tiers[k];
      const steps = k === 0 ? 5 : 4;
      const bulge = k === 0 ? 6.5 : 5.2;

      // deep-green shadow copy slightly below gives the boughs thickness
      traceTier(by + 3.2, ay + 2.4, w + 1.6, steps, bulge + 0.8);
      ctx.fillStyle = "rgba(7,34,23,0.55)";
      ctx.fill();

      // main tier fill
      const g = ctx.createLinearGradient(x - w, by, x + w, ay);
      g.addColorStop(0, "#43a06c");
      g.addColorStop(0.32, "#2a8253");
      g.addColorStop(0.68, "#1a613f");
      g.addColorStop(1, "#0f412c");
      ctx.fillStyle = g;
      traceTier(by, ay, w, steps, bulge);
      ctx.fill();

      // inner branch shading clipped to the tier
      ctx.save();
      traceTier(by, ay, w, steps, bulge);
      ctx.clip();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(160,230,180,0.22)";
      ctx.lineWidth = 1.5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * 1.5, ay + 8);
        ctx.quadraticCurveTo(x + s * w * 0.42, ay + (by - ay) * 0.66, x + s * w * 0.78, by - 4);
        ctx.stroke();
        ctx.strokeStyle = "rgba(6,38,24,0.28)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x - s * 1.5, ay + 14);
        ctx.quadraticCurveTo(x - s * w * 0.34, ay + (by - ay) * 0.7, x - s * w * 0.55, by - 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(160,230,180,0.22)";
        ctx.lineWidth = 1.5;
      }
      ctx.restore();

      // shaded underside of the snow line, then the bright snow itself along the scallops
      ctx.save();
      ctx.translate(0, 2.0);
      traceRim(by, w, steps, bulge);
      ctx.strokeStyle = "rgba(74,120,155,0.38)";
      ctx.lineWidth = k < 2 ? 4.6 : 3.8;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();

      const snowG = ctx.createLinearGradient(x - w, 0, x + w, 0);
      snowG.addColorStop(0, "#e9f4ff");
      snowG.addColorStop(0.45, "#ffffff");
      snowG.addColorStop(0.78, "#f4f9ff");
      snowG.addColorStop(1, "#d3e6fc");
      traceRim(by, w, steps, bulge);
      ctx.strokeStyle = snowG;
      ctx.lineWidth = k < 2 ? 4.2 : 3.3;
      ctx.lineCap = "round";
      ctx.stroke();

      // snow clumps resting on the outer branch tips
      ctx.fillStyle = "rgba(250,253,255,0.96)";
      ctx.beginPath();
      ctx.ellipse(x - w * 0.86, by + 0.2, 5.4, 2.5, -0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + w * 0.86, by + 0.4, 4.8, 2.3, 0.28, 0, Math.PI * 2);
      ctx.fill();
      if (k < 3) {
        ctx.beginPath();
        ctx.ellipse(x - w * 0.26, by + 2.4, 4.2, 1.9, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // glossy baubles
    const ornColors: Record<string, [string, string, string]> = {
      red: ["#e8453f", "#ffb0a0", "#7c1717"],
      gold: ["#f4c04a", "#fff1b0", "#9a5e12"],
      blue: ["#3f9be6", "#b2dcff", "#143f80"],
      violet: ["#8d64dc", "#d7c2ff", "#3b1f78"],
      teal: ["#2fc4a2", "#adffe8", "#0c594b"],
      rose: ["#f06aa5", "#ffd0e3", "#7a1b49"],
    };
    const orn: [number, number, string, number][] = [
      [-27, -30, "red", 4.8],
      [25, -34, "gold", 4.3],
      [-33, -52, "blue", 3.9],
      [29, -56, "red", 4.5],
      [-16, -66, "gold", 3.9],
      [19, -71, "violet", 4.2],
      [-20, -83, "red", 4.2],
      [21, -79, "gold", 3.7],
      [-10, -99, "blue", 3.9],
      [11, -103, "teal", 3.5],
      [-12, -117, "gold", 3.5],
      [9, -124, "rose", 3.7],
      [-6, -141, "blue", 3.0],
      [6, -149, "gold", 2.8],
    ];
    for (const [dx, dy, cname, r] of orn) {
      const [mid, hi, dk] = ornColors[cname];
      const ox = x + dx;
      const oy = y + dy;
      // tiny golden cap + thread
      ctx.strokeStyle = "rgba(255,236,180,0.55)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(ox, oy - r - 2.8);
      ctx.lineTo(ox, oy - r - 0.8);
      ctx.stroke();
      ctx.fillStyle = "#e9bf58";
      ctx.fillRect(ox - 1.6, oy - r - 1.6, 3.2, 2.4);
      // glassy sphere
      const og = ctx.createRadialGradient(ox - r * 0.36, oy - r * 0.42, r * 0.08, ox, oy, r * 1.18);
      og.addColorStop(0, "#ffffff");
      og.addColorStop(0.2, hi);
      og.addColorStop(0.6, mid);
      og.addColorStop(1, dk);
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(20,20,35,0.38)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // specular glint
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.ellipse(ox - r * 0.36, oy - r * 0.42, r * 0.25, r * 0.16, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // spiral fairy-light wires (the glowing bulbs themselves are painted every frame on top)
    const swags: { y0: number; w: number; sag: number; n: number }[] = [
      { y0: y - 36, w: 42, sag: 13, n: 7 },
      { y0: y - 70, w: 34, sag: 11, n: 6 },
      { y0: y - 102, w: 26, sag: 9, n: 5 },
      { y0: y - 134, w: 17, sag: 6, n: 4 },
    ];
    ctx.strokeStyle = "rgba(26,52,36,0.6)";
    ctx.lineWidth = 1.1;
    for (const sw of swags) {
      ctx.beginPath();
      ctx.moveTo(x - sw.w, sw.y0);
      ctx.quadraticCurveTo(x, sw.y0 + sw.sag * 2, x + sw.w, sw.y0);
      ctx.stroke();
    }
  }

  /** Animated part of the Christmas tree: twinkling garland bulbs, branch sparkles and the radiant star. */
  private drawChristmasTreeLights(t: number, x: number, y: number): void {
    const ctx = this.ctx;
    const swags: { y0: number; w: number; sag: number; n: number }[] = [
      { y0: y - 36, w: 42, sag: 13, n: 7 },
      { y0: y - 70, w: 34, sag: 11, n: 6 },
      { y0: y - 102, w: 26, sag: 9, n: 5 },
      { y0: y - 134, w: 17, sag: 6, n: 4 },
    ];
    const bulbCols: [number, number, number][] = [
      [255, 214, 120],
      [255, 105, 105],
      [116, 215, 255],
      [160, 255, 150],
      [255, 150, 220],
      [255, 172, 85],
    ];
    let bulbIdx = 0;
    for (const sw of swags) {
      for (let i = 0; i < sw.n; i++) {
        const u = (i + 0.5) / sw.n;
        const mu = 1 - u;
        const bx = x - sw.w + 2 * sw.w * u;
        const byy = sw.y0 + 4 * mu * u * sw.sag;
        const [cr, cg, cb] = bulbCols[bulbIdx % bulbCols.length];
        const phase = bulbIdx * 1.7;
        bulbIdx++;
        const tw = 0.62 + 0.38 * Math.sin(t * 3.1 + phase);
        // warm glow (cached radial sprite instead of building a gradient every frame)
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = tw;
        const R = 12 + 4 * tw;
        ctx.drawImage(this.glowSprite(`t${cr},${cg},${cb}`, [[0, `rgba(${cr},${cg},${cb},0.72)`], [0.42, `rgba(${cr},${cg},${cb},0.26)`], [1, `rgba(${cr},${cg},${cb},0)`]]), bx - R, byy - R, R * 2, R * 2);
        ctx.restore();
        // bulb body
        const lr = Math.min(255, cr + 45);
        const lg = Math.min(255, cg + 45);
        const lb = Math.min(255, cb + 45);
        ctx.fillStyle = `rgba(${lr},${lg},${lb},0.98)`;
        ctx.beginPath();
        ctx.ellipse(bx, byy + 0.6, 2.2, 2.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.beginPath();
        ctx.arc(bx - 0.6, byy - 0.6, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // tiny twinkling sparkles in the branches
    const sparkles: [number, number, number][] = [
      [-39, -67, 0.2],
      [32, -94, 1.4],
      [-22, -119, 2.6],
      [14, -45, 3.3],
      [8, -158, 4.2],
      [-31, -47, 5.1],
      [24, -122, 5.8],
    ];
    for (const [dx, dy, ph] of sparkles) {
      const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * 2.3 + ph));
      if (a < 0.12) continue;
      const sx = x + dx;
      const sy = y + dy;
      ctx.fillStyle = `rgba(255,248,208,${a})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4.2);
      ctx.quadraticCurveTo(sx, sy, sx + 4.2, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + 4.2);
      ctx.quadraticCurveTo(sx, sy, sx - 4.2, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - 4.2);
      ctx.closePath();
      ctx.fill();
    }

    // radiant golden star on top
    const sx = x;
    const sy = y - 201;
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.4);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = pulse;
    ctx.drawImage(
      this.glowSprite("star", [[0, "rgba(255,242,160,0.85)"], [0.4, "rgba(255,220,105,0.34)"], [1, "rgba(255,215,90,0)"]]),
      sx - 30,
      sy - 30,
      60,
      60,
    );
    // rotating light rays
    ctx.globalAlpha = 1;
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(t * 0.6) * 0.1);
    ctx.fillStyle = `rgba(255,246,190,${0.42 * pulse})`;
    for (const ang of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const len = ang === 0 || ang === Math.PI / 2 ? 26 : 15;
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(0, 1.6);
      ctx.lineTo(-len * 0.45, 0);
      ctx.lineTo(0, -1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // five-point star body
    const starG = ctx.createRadialGradient(sx - 3.5, sy - 4.5, 1, sx, sy, 15);
    starG.addColorStop(0, "#fffbe2");
    starG.addColorStop(0.42, "#ffe36b");
    starG.addColorStop(1, "#f0a21b");
    ctx.fillStyle = starG;
    ctx.strokeStyle = "rgba(180,112,16,0.8)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 13.5 : 6.2;
      const px = sx + Math.cos(ang) * r;
      const py = sy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.beginPath();
    ctx.arc(sx - 2.2, sy - 2.8, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Erase FX pixels that fall inside front windows / popups (snow lives on the desktop only). */
  private clearOccluders(world: World): void {
    if (!world.occluders.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    for (const r of world.occluders) {
      const x = r.l * this.dpr;
      const y = r.t * this.dpr;
      const w = (r.r - r.l) * this.dpr;
      const h = (r.b - r.t) * this.dpr;
      if (w <= 0 || h <= 0) continue;
      const rad = Math.min((r.rad ?? 0) * this.dpr, w / 2, h / 2);
      this.roundRect(ctx, x, y, w, h, rad);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Snow surface y at supply slot x (ground pile), Infinity if unavailable. */
  private supplySnowY(world: World, x: number): number {
    const g = world.ground;
    if (!g || g.cols <= 1 || g.w <= 1) return Infinity;
    return pileSurfaceY(g, clamp(x, g.x0 + 0.01, g.x0 + g.w - 0.01));
  }

  private drawSupplyClipped(world: World, s: SupplyItem, count: number): void {
    const surf = this.supplySnowY(world, s.x);
    if (!(surf < Infinity) || surf > s.y + 60) {
      this.drawSupply(world, s, count);
      return;
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.W, Math.max(0, surf + 0.6));
    ctx.clip();
    this.drawSupply(world, s, count);
    ctx.restore();
  }

  /** Physical coal heap: every lump is its own body (drawn in array order, top-most picked first). */
  private drawCoalHeap(world: World): void {
    if (!world.coalHeap.length) return;
    const s = world.supplyItems().find((it) => it.kind === "coal");
    if (!s) return;
    const surf = this.supplySnowY(world, s.x);
    const ctx = this.ctx;
    const clipped = surf < Infinity && surf <= s.y + 60;
    if (clipped) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, this.W, Math.max(0, surf + 0.6));
      ctx.clip();
    }
    for (const k of world.coalHeap) {
      this.coalLump(s.x + k.dx, s.y + k.dy, k.r, k.seed, k.rot);
    }
    if (clipped) ctx.restore();
  }

  private drawLooseClipped(world: World, l: LooseProp): void {
    if (!l.resting) {
      this.drawLoose(l);
      return;
    }
    const p = world.pileById(l.pile);
    if (!p || l.x < p.x0 || l.x > p.x0 + p.w) {
      this.drawLoose(l);
      return;
    }
    const surf = pileSurfaceY(p, clamp(l.x, p.x0 + 0.01, p.x0 + p.w - 0.01));
    if (!(surf < l.y + 60)) {
      this.drawLoose(l);
      return;
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.W, Math.max(0, surf + 0.8));
    ctx.clip();
    this.drawLoose(l);
    ctx.restore();
  }

  /** Tiny right-click panel with one red 「删除」 button. */
  private drawMenu(m: PropMenu, mx: number, my: number): void {
    const ctx = this.ctx;
    const hover = mx >= m.btn.x && mx <= m.btn.x + m.btn.w && my >= m.btn.y && my <= m.btn.y + m.btn.h;
    ctx.save();
    // soft drop shadow
    ctx.shadowColor = "rgba(15,23,42,0.35)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    this.roundRect(ctx, m.x, m.y, m.w, m.h, 9);
    ctx.fillStyle = "rgba(252,253,255,0.97)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "rgba(148,163,184,0.65)";
    ctx.lineWidth = 1;
    this.roundRect(ctx, m.x + 0.5, m.y + 0.5, m.w - 1, m.h - 1, 8.5);
    ctx.stroke();
    // delete button
    const b = m.btn;
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    g.addColorStop(0, hover ? "#f05a5f" : "#e5484d");
    g.addColorStop(1, hover ? "#d93b41" : "#c93a3f");
    this.roundRect(ctx, b.x, b.y, b.w, b.h, 6);
    ctx.fillStyle = g;
    ctx.fill();
    // little trash-can glyph + label
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 13px 'Microsoft YaHei', 'PingFang SC', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("删除", b.x + b.w / 2 + 7, b.y + b.h / 2 + 0.5);
    const ix = b.x + b.w / 2 - 20;
    const iy = b.y + b.h / 2;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ix - 4.5, iy - 3.2);
    ctx.lineTo(ix + 4.5, iy - 3.2);
    ctx.moveTo(ix - 1.7, iy - 3.6);
    ctx.lineTo(ix - 1.2, iy - 5);
    ctx.lineTo(ix + 1.2, iy - 5);
    ctx.lineTo(ix + 1.7, iy - 3.6);
    ctx.moveTo(ix - 3.6, iy - 3.0);
    ctx.lineTo(ix - 3.0, iy + 4.6);
    ctx.lineTo(ix + 3.0, iy + 4.6);
    ctx.lineTo(ix + 3.6, iy - 3.0);
    ctx.moveTo(ix - 1.2, iy - 1.5);
    ctx.lineTo(ix - 1.0, iy + 2.8);
    ctx.moveTo(ix + 1.2, iy - 1.5);
    ctx.lineTo(ix + 1.0, iy + 2.8);
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------ placed props

  private drawPlaced(p: PlacedProp, b: Ball): void {
    const ax = b.x + p.u * b.r;
    const ay = b.y + p.v * b.r;
    const s = p.scale;
    const dx = Math.cos(p.rot);
    const dy = Math.sin(p.rot);
    switch (p.kind) {
      case "coal":
        // same lump with the same look seed as in hand; native size, never shrunk with the ball radius
        this.coalLump(ax, ay, PROP_SIZE.coal * s, p.seed, p.rot);
        break;
      case "twig":
        this.twigAt(ax, ay, dx, dy, PROP_SIZE.twigLen * s, p.seed);
        break;
      case "carrot":
        // inserted into the ball: the leafy green end is hidden inside the snow
        this.carrotAt(ax, ay, dx, dy, PROP_SIZE.carrotLen * s, s, false);
        break;
      case "scarf":
        // native size (same as in hand / on the snow / in the supply pile) — never scaled with the ball
        this.scarfFree(ax, ay, PROP_SIZE.scarfR * s, p.rot);
        break;
    }
  }

  private coalLump(x: number, y: number, s: number, seed: number, rot = 0): void {
    const key = `${seed.toFixed(3)}|${s.toFixed(2)}`;
    let sp = this.coalSprites.get(key);
    if (!sp) {
      if (this.coalSprites.size >= 96) {
        const oldest = this.coalSprites.keys().next().value;
        if (oldest !== undefined) this.coalSprites.delete(oldest);
      }
      const half = s * 1.35;
      sp = this.makeSprite(-half, -half, half * 2, half * 2, () => this.paintCoalLump(s, seed));
      this.coalSprites.set(key, sp);
    }
    this.blitSprite(sp, x, y, Math.sin(seed * 1.7) * 0.55 + rot);
  }

  private paintCoalLump(s: number, seed: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = s * (0.78 + 0.22 * Math.sin(seed * 3.1 + k * 2.3));
      const px = Math.cos(a) * rr * 1.15;
      const py = Math.sin(a) * rr * 0.92;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(-s, -s, s, s);
    g.addColorStop(0, "#41464f");
    g.addColorStop(0.5, "#24272e");
    g.addColorStop(1, "#131519");
    ctx.fillStyle = g;
    ctx.fill();
    // facet glint
    ctx.fillStyle = "rgba(160,175,200,0.35)";
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, -s * 0.3, s * 0.34, s * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Twig with its base at (ax, ay), growing along the unit direction (dx, dy).
   * `seed` selects one of 4 distinct branch silhouettes so twigs pulled from the bare tree never
   * all look alike — and the exact same shape carries from tree → hand → snowball / snow.
   */
  private twigAt(ax: number, ay: number, dx: number, dy: number, len: number, seed: number): void {
    const ctx = this.ctx;
    const k = len / PROP_SIZE.twigLen;
    const variant = Math.floor(Math.abs(seed)) % 4;
    const bend = len * (0.06 + 0.04 * Math.abs(Math.sin(seed * 2.1)));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (Math.abs(seed - TRUNK_TWIG_SEED) < 0.01) {
      // whole uprooted tree trunk used as a giant twig: draw the standing tree's trunk, roots, bark
      // and branch-joint stubs in the same local frame as the tree (up → along the twig direction)
      const sc = len / 108;
      ctx.rotate(Math.PI / 2);
      ctx.scale(sc, sc);
      // flared roots at the base
      const rg = ctx.createLinearGradient(-14, 0, 14, 0);
      rg.addColorStop(0, "#3b2515");
      rg.addColorStop(0.5, "#6d4629");
      rg.addColorStop(1, "#352012");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-14.5, 1.0);
      ctx.quadraticCurveTo(-8.5, -2.2, -5.8, -9);
      ctx.lineTo(5.8, -9);
      ctx.quadraticCurveTo(8.5, -2.2, 14.5, 1.0);
      ctx.quadraticCurveTo(0, 4.0, -14.5, 1.0);
      ctx.closePath();
      ctx.fill();
      // tapering trunk with a slightly crooked crown
      const tg = ctx.createLinearGradient(-7, 0, 7, 0);
      tg.addColorStop(0, "#3e2817");
      tg.addColorStop(0.36, "#744928");
      tg.addColorStop(0.62, "#96623a");
      tg.addColorStop(1, "#3a2414");
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-6.4, -1.5);
      ctx.quadraticCurveTo(-4.6, -44, -3.2, -96);
      ctx.lineTo(-1.7, -108);
      ctx.lineTo(1.9, -107);
      ctx.lineTo(2.8, -92);
      ctx.quadraticCurveTo(4.5, -46, 6.2, -2.5);
      ctx.quadraticCurveTo(0, 1.8, -6.4, -1.5);
      ctx.closePath();
      ctx.fill();
      // bark grain + root grooves
      ctx.strokeStyle = "rgba(38,21,10,0.48)";
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-3.4, -4);
      ctx.quadraticCurveTo(-9.5, -2.4, -13.2, 0.4);
      ctx.moveTo(0, -3);
      ctx.lineTo(0.4, 2.6);
      ctx.moveTo(3.6, -4);
      ctx.quadraticCurveTo(9.5, -2.4, 13.2, 0.4);
      ctx.stroke();
      for (const [dx, top, bot] of [[-2.2, -78, -12], [0.8, -66, -22], [2.8, -52, -7]] as const) {
        ctx.beginPath();
        ctx.moveTo(dx, top);
        ctx.quadraticCurveTo(dx + 1.1, (top + bot) / 2, dx * 0.8, bot);
        ctx.stroke();
      }
      // soft highlight along the lit side
      ctx.strokeStyle = "rgba(198,152,102,0.34)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-3.6, -10);
      ctx.quadraticCurveTo(-2.7, -50, -2.1, -94);
      ctx.stroke();
      // short cut stubs where the seven branches used to grow
      // [attach y, attach x, dir x, dir y] — same order as the standing tree's branch specs
      const stubs: [number, number, number, number][] = [
        [-28, -4.5, -0.93, -0.36],
        [-39, 4.2, 0.95, -0.31],
        [-52, -3.6, -0.85, -0.53],
        [-63, 3.2, 0.88, -0.47],
        [-78, -2.6, -0.72, -0.69],
        [-86, 2.2, 0.7, -0.71],
        [-104, -0.4, -0.3, -0.95],
      ];
      ctx.strokeStyle = "#5a3c26";
      ctx.lineWidth = 4.2;
      for (const [sy, ox, bx, by] of stubs) {
        ctx.beginPath();
        ctx.moveTo(ox, sy);
        ctx.lineTo(ox + bx * 5.5, sy + by * 5.5);
        ctx.stroke();
        ctx.fillStyle = "rgba(214,172,122,0.85)";
        ctx.beginPath();
        ctx.arc(ox + bx * 6.2, sy + by * 6.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    ctx.strokeStyle = "#6b4a2f";

    if (variant === 0) {
      // classic Y-fork with one small lower nub
      ctx.lineWidth = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.08, 0);
      ctx.quadraticCurveTo(len * 0.45, -bend * 0.5, len, -bend * 0.5);
      ctx.stroke();
      ctx.lineWidth = 2.9 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, -bend * 0.25);
      ctx.quadraticCurveTo(len * 0.68, -len * 0.15, len * 0.84, -len * 0.3);
      ctx.stroke();
      ctx.lineWidth = 2.0 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.68, -bend * 0.32);
      ctx.quadraticCurveTo(len * 0.78, len * 0.05, len * 0.88, len * 0.13);
      ctx.stroke();
      ctx.strokeStyle = "rgba(165,120,80,0.5)";
      ctx.lineWidth = 1.1 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.04, -1.1 * k);
      ctx.quadraticCurveTo(len * 0.45, -bend * 0.5 - 1.1 * k, len * 0.92, -bend * 0.5 - 1.1 * k);
      ctx.stroke();
    } else if (variant === 1) {
      // crooked zig-zag branch with an upward fork and a lower side twig
      ctx.lineWidth = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.08, 0);
      ctx.lineTo(len * 0.28, -len * 0.09);
      ctx.quadraticCurveTo(len * 0.48, len * 0.06, len * 0.7, -len * 0.14);
      ctx.lineTo(len, -len * 0.22);
      ctx.stroke();
      ctx.lineWidth = 2.8 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.42, -len * 0.05);
      ctx.quadraticCurveTo(len * 0.52, -len * 0.18, len * 0.58, -len * 0.32);
      ctx.stroke();
      ctx.lineWidth = 2.5 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.6, -len * 0.07);
      ctx.quadraticCurveTo(len * 0.72, len * 0.02, len * 0.84, len * 0.1);
      ctx.stroke();
      ctx.lineWidth = 1.9 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.8, -len * 0.17);
      ctx.lineTo(len * 0.9, -len * 0.27);
      ctx.stroke();
      ctx.strokeStyle = "rgba(165,120,80,0.45)";
      ctx.lineWidth = 1.05 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.03, -1.1 * k);
      ctx.lineTo(len * 0.27, -len * 0.09 - 1.1 * k);
      ctx.quadraticCurveTo(len * 0.48, len * 0.06 - 1.1 * k, len * 0.7, -len * 0.14 - 1.1 * k);
      ctx.lineTo(len * 0.93, -len * 0.22 - 1.1 * k);
      ctx.stroke();
    } else if (variant === 2) {
      // slingshot: main stem splits into two prongs at the tip
      ctx.lineWidth = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.08, 0);
      ctx.quadraticCurveTo(len * 0.4, bend * 0.5, len * 0.78, -bend * 0.2);
      ctx.stroke();
      ctx.lineWidth = 2.9 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.76, -bend * 0.2);
      ctx.quadraticCurveTo(len * 0.88, -len * 0.18, len, -len * 0.25);
      ctx.stroke();
      ctx.lineWidth = 2.7 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.76, -bend * 0.2);
      ctx.quadraticCurveTo(len * 0.9, len * 0.06, len, len * 0.12);
      ctx.stroke();
      ctx.lineWidth = 2.0 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.36, bend * 0.18);
      ctx.quadraticCurveTo(len * 0.43, -len * 0.06, len * 0.47, -len * 0.17);
      ctx.stroke();
      ctx.strokeStyle = "rgba(165,120,80,0.5)";
      ctx.lineWidth = 1.1 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.04, -1.1 * k);
      ctx.quadraticCurveTo(len * 0.4, bend * 0.5 - 1.1 * k, len * 0.74, -bend * 0.2 - 1.1 * k);
      ctx.stroke();
    } else {
      // long sweeping curve with three little side branches
      ctx.lineWidth = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.08, 0);
      ctx.bezierCurveTo(len * 0.28, -len * 0.12, len * 0.62, len * 0.12, len, -len * 0.08);
      ctx.stroke();
      ctx.lineWidth = 2.6 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.32, -len * 0.06);
      ctx.quadraticCurveTo(len * 0.4, -len * 0.18, len * 0.44, -len * 0.28);
      ctx.stroke();
      ctx.lineWidth = 2.4 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.54, len * 0.04);
      ctx.quadraticCurveTo(len * 0.64, -len * 0.05, len * 0.72, -len * 0.16);
      ctx.stroke();
      ctx.lineWidth = 2.1 * k;
      ctx.beginPath();
      ctx.moveTo(len * 0.7, len * 0.02);
      ctx.quadraticCurveTo(len * 0.8, len * 0.1, len * 0.9, len * 0.12);
      ctx.stroke();
      ctx.strokeStyle = "rgba(165,120,80,0.45)";
      ctx.lineWidth = 1.05 * k;
      ctx.beginPath();
      ctx.moveTo(-len * 0.03, -1.1 * k);
      ctx.bezierCurveTo(len * 0.28, -len * 0.12 - 1.1 * k, len * 0.62, len * 0.12 - 1.1 * k, len * 0.93, -len * 0.08 - 1.1 * k);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Realistic carrot: the wide top (with a little tuft of green leaves) sits at the anchor (ax, ay)
   * and the tapered orange root grows along the unit direction (dx, dy), tip at length `len`.
   */
  private carrotAt(ax: number, ay: number, dx: number, dy: number, len: number, scale: number, showLeaves = true): void {
    const ctx = this.ctx;
    const ang = Math.atan2(dy, dx);
    const hw = len * 0.2; // half thickness at the wide end
    const tipX = len;
    const tipY = len * 0.06;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);

    // --- leafy tuft sprouting backwards from the wide end (hidden once stuck into a snowball)
    if (showLeaves) {
      const leafLen = len * 0.36;
      const fans = [-0.62, -0.08, 0.5];
      const cols = ["#4f9a48", "#7cc35a", "#5faa4c"];
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(-len * 0.02, (i - 1) * hw * 0.22);
        ctx.rotate(Math.PI + fans[i]);
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(leafLen * 0.45, -leafLen * 0.19, leafLen, 0);
        ctx.quadraticCurveTo(leafLen * 0.45, leafLen * 0.19, 0, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(32,76,28,0.5)";
        ctx.lineWidth = Math.max(0.7, 1.0 * scale);
        ctx.beginPath();
        ctx.moveTo(leafLen * 0.12, 0);
        ctx.lineTo(leafLen * 0.86, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- root body: rounded shoulder at the wide end, tapering to a blunt tip
    ctx.beginPath();
    ctx.moveTo(0, -hw);
    ctx.bezierCurveTo(len * 0.28, -hw * 1.03, len * 0.68, -hw * 0.44, tipX, tipY - hw * 0.1);
    ctx.quadraticCurveTo(tipX + hw * 0.2, tipY, tipX, tipY + hw * 0.1);
    ctx.bezierCurveTo(len * 0.68, tipY + hw * 0.46, len * 0.28, hw * 1.03, 0, hw);
    ctx.bezierCurveTo(-hw * 0.5, hw * 0.78, -hw * 0.56, -hw * 0.78, 0, -hw);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -hw, len * 0.12, hw);
    g.addColorStop(0, "#ffc66f");
    g.addColorStop(0.42, "#f79b38");
    g.addColorStop(1, "#d76a1b");
    ctx.fillStyle = g;
    ctx.fill();

    // creases + highlight, clipped inside the root
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(150,64,10,0.3)";
    for (const t of [0.2, 0.37, 0.54, 0.71]) {
      const x = len * t;
      const hh = hw * (1 - t * 0.9);
      ctx.lineWidth = Math.max(0.7, 1.0 * scale);
      ctx.beginPath();
      ctx.moveTo(x - 2, -hh);
      ctx.quadraticCurveTo(x + 3.5, 0, x - 1, hh);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,242,210,0.5)";
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, hw * 0.24);
    ctx.beginPath();
    ctx.moveTo(len * 0.1, -hw * 0.52);
    ctx.quadraticCurveTo(len * 0.3, -hw * 0.42, len * 0.5, -hw * 0.16);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  /**
   * Scarf dropped / lying on the snow: a soft folded knit collapsed flat on the surface (no floating
   * hoop), with a short tail end and cream stripes. baseY is the snow surface it rests on.
   */
  private scarfLying(cx: number, baseY: number, R: number): void {
    const ctx = this.ctx;
    const w = R * 0.44; // thickness of one fabric fold
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // back fold, slightly darker and peeking out behind
    ctx.strokeStyle = "#b83333";
    ctx.lineWidth = w * 0.82;
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.72, baseY - w * 0.92);
    ctx.quadraticCurveTo(cx - R * 0.1, baseY - w * 1.5, cx + R * 0.62, baseY - w * 1.0);
    ctx.stroke();
    // front fold lying on the snow (bottom edge kisses the snow surface)
    const g = ctx.createLinearGradient(cx - R, baseY - w * 1.3, cx + R, baseY);
    g.addColorStop(0, "#f06363");
    g.addColorStop(0.55, "#dc4747");
    g.addColorStop(1, "#c53434");
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.92, baseY - w * 0.56);
    ctx.bezierCurveTo(cx - R * 0.45, baseY - w * 1.16, cx + R * 0.1, baseY - w * 0.3, cx + R * 0.78, baseY - w * 0.62);
    ctx.stroke();
    // tail end flopped forward onto the snow
    ctx.strokeStyle = "#cc3c3c";
    ctx.lineWidth = w * 0.86;
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.6, baseY - w * 0.62);
    ctx.quadraticCurveTo(cx + R * 0.86, baseY - w * 0.36, cx + R * 1.02, baseY - w * 0.36);
    ctx.stroke();
    // soft highlight along the top of the front fold
    ctx.strokeStyle = "rgba(255,190,185,0.35)";
    ctx.lineWidth = Math.max(1, w * 0.2);
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.62, baseY - w * 0.96);
    ctx.quadraticCurveTo(cx - R * 0.2, baseY - w * 1.0, cx + R * 0.25, baseY - w * 0.64);
    ctx.stroke();
    // cream stripes near the tail end
    ctx.strokeStyle = "rgba(255,234,228,0.9)";
    ctx.lineWidth = Math.max(1.2, w * 0.16);
    for (let k = 0; k < 2; k++) {
      const tx = cx + R * (0.86 + k * 0.075);
      ctx.beginPath();
      ctx.moveTo(tx - 1, baseY - w * 0.78);
      ctx.lineTo(tx + 1.5, baseY - w * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Scarf (band + hanging tail) — identical look on a snowball, in hand or as a supply. */
  private scarfFree(cx: number, bandY: number, R: number, rot = 0): void {
    const ctx = this.ctx;
    ctx.save();
    if (rot !== 0) {
      ctx.translate(cx, bandY);
      ctx.rotate(rot);
      ctx.translate(-cx, -bandY);
    }
    // hanging tail first so the band covers its root
    ctx.save();
    ctx.translate(cx + R * 0.55, bandY + R * 0.05);
    ctx.rotate(0.28);
    const tw = R * 0.34;
    const th = R * 1.05;
    const tg = ctx.createLinearGradient(0, 0, tw, th);
    tg.addColorStop(0, "#e05050");
    tg.addColorStop(1, "#c33636");
    ctx.fillStyle = tg;
    this.roundRect(ctx, -tw * 0.35, 0, tw, th, tw * 0.3);
    ctx.fill();
    ctx.fillStyle = "rgba(255,232,226,0.85)";
    for (let k = 0; k < 2; k++) {
      ctx.fillRect(-tw * 0.3, th * (0.66 + k * 0.17), tw * 0.9, Math.max(1, tw * 0.13));
    }
    ctx.restore();

    const sg = ctx.createLinearGradient(cx - R, bandY - R * 0.3, cx + R, bandY + R * 0.3);
    sg.addColorStop(0, "#ee5c5c");
    sg.addColorStop(1, "#c83737");
    ctx.strokeStyle = sg;
    ctx.lineWidth = R * 0.36;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(cx, bandY, R * 0.88, R * 0.3, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- loose items

  private drawLoose(l: LooseProp): void {
    const ctx = this.ctx;
    const s = l.scale;
    switch (l.kind) {
      case "coal":
        this.coalLump(l.x, l.resting ? l.y - 6 * s : l.y, PROP_SIZE.coal * s, l.seed, l.resting ? 0 : l.rot);
        break;
      case "twig": {
        const isTrunk = Math.abs(l.seed - TRUNK_TWIG_SEED) < 0.01;
        const L = PROP_SIZE.twigLen * s;
        if (isTrunk) {
          // the trunk is tracked and drawn around its geometric centre, in flight and at rest,
          // so spinning/landing never shifts it sideways.
          const dx = Math.cos(l.rot);
          const dy = Math.sin(l.rot);
          this.twigAt(l.x - dx * L * 0.5, l.y - dy * L * 0.5, dx, dy, L, l.seed);
          break;
        }
        const ang = l.resting ? -0.16 : l.rot;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        // airborne: base stays at the reference point (continuous with the hand); resting: lies centred on the snow.
        const bx = l.resting ? l.x - dx * L * 0.5 : l.x;
        const lift = l.resting ? 3 * s : 0;
        const by = l.resting ? l.y - lift - dy * L * 0.5 : l.y;
        this.twigAt(bx, by, dx, dy, L, l.seed);
        break;
      }
      case "carrot": {
        const ang = l.resting ? -0.06 : l.rot;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const L = PROP_SIZE.carrotLen * s;
        const bx = l.resting ? l.x - dx * L * 0.5 : l.x;
        const by = l.resting ? l.y - 4 * s - dy * L * 0.5 : l.y;
        this.carrotAt(bx, by, dx, dy, L, s);
        break;
      }
      case "scarf":
        if (l.resting) this.scarfLying(l.x, l.y, PROP_SIZE.scarfR * s);
        else this.scarfFree(l.x, l.y, PROP_SIZE.scarfR * s, l.rot);
        break;
    }
    void ctx;
  }

  // ---------------------------------------------------------------- supplies

  private drawSupply(world: World, s: SupplyItem, count: number): void {
    if (count <= 0) return;
    switch (s.kind) {
      case "coal":
        // the coal heap is drawn lump-by-lump from world.coalHeap (see drawCoalHeap)
        break;
      case "twig":
        // twigs are plucked off the leafless tree standing in this slot
        this.drawBareTree(world, s.x, s.y);
        break;
      case "carrot":
        // planted in the ground: only leafy green tops and a tiny orange crown peek out
        this.drawPlantedCarrot(s.x, s.y);
        break;
      case "scarf":
        // supply scarf lies folded flat on the snow surface (same resting look as a dropped scarf)
        this.scarfLying(s.x, s.y + 12, PROP_SIZE.scarfR);
        break;
    }
  }

  /** Leafless tree in the twig supply slot: textured trunk with roots and varied branches (plucked stubs remain). */
  private drawBareTree(world: World, x: number, baseY: number): void {
    const tree = world.bareTree;
    const key = tree.branches.map((b) => (b.plucked ? "1" : "0")).join("");
    if (!this.bareSprite || this.bareSprite.key !== key) {
      const sprite = this.makeSprite(-64, -140, 128, 148, () => this.paintBareTree(tree));
      this.bareSprite = { key, sprite };
    }
    const ctx = this.ctx;
    const sway = tree.shake > 0 ? Math.sin(tree.shake * 46) * tree.shake * 0.085 : 0;
    const sp = this.bareSprite.sprite;
    ctx.save();
    ctx.translate(x, baseY);
    if (sway !== 0) ctx.rotate(sway);
    ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
    ctx.restore();
  }

  private paintBareTree(tree: BareTree): void {
    const ctx = this.ctx;

    // flared roots gripping the ground
    const rg = ctx.createLinearGradient(-14, 0, 14, 0);
    rg.addColorStop(0, "#3b2515");
    rg.addColorStop(0.5, "#6d4629");
    rg.addColorStop(1, "#352012");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-14.5, 1.0);
    ctx.quadraticCurveTo(-8.5, -2.2, -5.8, -9);
    ctx.lineTo(5.8, -9);
    ctx.quadraticCurveTo(8.5, -2.2, 14.5, 1.0);
    ctx.quadraticCurveTo(0, 4.0, -14.5, 1.0);
    ctx.closePath();
    ctx.fill();

    // main trunk, tapering upward with a slightly crooked crown
    const tg = ctx.createLinearGradient(-7, 0, 7, 0);
    tg.addColorStop(0, "#3e2817");
    tg.addColorStop(0.36, "#744928");
    tg.addColorStop(0.62, "#96623a");
    tg.addColorStop(1, "#3a2414");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-6.4, -1.5);
    ctx.quadraticCurveTo(-4.6, -44, -3.2, -96);
    ctx.lineTo(-1.7, -108);
    ctx.lineTo(1.9, -107);
    ctx.lineTo(2.8, -92);
    ctx.quadraticCurveTo(4.5, -46, 6.2, -2.5);
    ctx.quadraticCurveTo(0, 1.8, -6.4, -1.5);
    ctx.closePath();
    ctx.fill();

    // bark grain + root grooves
    ctx.strokeStyle = "rgba(38,21,10,0.48)";
    ctx.lineWidth = 1.05;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3.4, -4);
    ctx.quadraticCurveTo(-9.5, -2.4, -13.2, 0.4);
    ctx.moveTo(0, -3);
    ctx.lineTo(0.4, 2.6);
    ctx.moveTo(3.6, -4);
    ctx.quadraticCurveTo(9.5, -2.4, 13.2, 0.4);
    ctx.stroke();
    for (const [dx, top, bot] of [[-2.2, -78, -12], [0.8, -66, -22], [2.8, -52, -7]] as const) {
      ctx.beginPath();
      ctx.moveTo(dx, top);
      ctx.quadraticCurveTo(dx + 1.1, (top + bot) / 2, dx * 0.8, bot);
      ctx.stroke();
    }
    // soft highlight along the lit side of the trunk
    ctx.strokeStyle = "rgba(198,152,102,0.34)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.6, -10);
    ctx.quadraticCurveTo(-2.7, -50, -2.1, -94);
    ctx.stroke();

    // knot at every branch joint
    ctx.fillStyle = "rgba(42,24,12,0.55)";
    for (const b of tree.branches) {
      ctx.beginPath();
      ctx.ellipse(b.ox, b.sy, 2.1, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // branches (or short cut stubs where a branch has already been pulled off)
    for (const b of tree.branches) {
      if (b.plucked) {
        ctx.strokeStyle = "#5a3c26";
        ctx.lineWidth = 4.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.ox, b.sy);
        ctx.lineTo(b.ox + b.dx * 5.5, b.sy + b.dy * 5.5);
        ctx.stroke();
        ctx.fillStyle = "rgba(214,172,122,0.85)";
        ctx.beginPath();
        ctx.arc(b.ox + b.dx * 6.2, b.sy + b.dy * 6.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        this.twigAt(b.ox, b.sy, b.dx, b.dy, b.len, b.seed);
      }
    }
  }

  /** Carrot still planted in the ground: a fan of green leaves and just a sliver of orange crown. */
  private drawPlantedCarrot(cx: number, groundY: number): void {
    const ctx = this.ctx;
    ctx.save();
    // fan of curved green leaves
    const leaves: [number, number, number][] = [
      [-0.64, 15, 4.2],
      [-0.3, 20, 4.7],
      [0.02, 24, 5.1],
      [0.34, 20, 4.6],
      [0.68, 15, 4.1],
    ];
    for (const [ang, len, w] of leaves) {
      ctx.save();
      ctx.translate(cx, groundY - 3.2);
      ctx.rotate(ang);
      const lg = ctx.createLinearGradient(0, 0, 0, -len);
      lg.addColorStop(0, "#2c7a3f");
      lg.addColorStop(0.55, "#52ab55");
      lg.addColorStop(1, "#8dd06d");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(-w, -len * 0.35, -w * 0.65, -len * 0.8, 0, -len);
      ctx.bezierCurveTo(w * 0.65, -len * 0.8, w, -len * 0.35, 0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(30,84,34,0.42)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -0.5);
      ctx.quadraticCurveTo(w * 0.12, -len * 0.45, 0, -len + 2);
      ctx.stroke();
      ctx.restore();
    }

    // tiny orange carrot crown just breaking the surface
    const oh = 8.2;
    const ow = 5.3;
    const og = ctx.createLinearGradient(cx - ow, groundY - oh, cx + ow, groundY + 1);
    og.addColorStop(0, "#ffc66f");
    og.addColorStop(0.45, "#f59a38");
    og.addColorStop(1, "#d46c1c");
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.moveTo(cx - ow - 1.3, groundY + 1.6);
    ctx.quadraticCurveTo(cx - ow + 0.8, groundY - oh * 0.55, cx - ow * 0.55, groundY - oh + 0.6);
    ctx.quadraticCurveTo(cx, groundY - oh - 1.2, cx + ow * 0.55, groundY - oh + 0.6);
    ctx.quadraticCurveTo(cx + ow - 0.8, groundY - oh * 0.55, cx + ow + 1.3, groundY + 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(150,64,10,0.28)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(cx - 2.1, groundY - oh + 2.2);
    ctx.quadraticCurveTo(cx - 1.5, groundY - 3.2, cx - 2.3, groundY + 0.5);
    ctx.moveTo(cx + 1.8, groundY - oh + 2.2);
    ctx.quadraticCurveTo(cx + 2.4, groundY - 3.2, cx + 2.0, groundY + 0.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,244,218,0.6)";
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 1.7, groundY - oh + 2.4);
    ctx.quadraticCurveTo(cx - 3.1, groundY - oh * 0.55, cx - 2.9, groundY - 2.6);
    ctx.stroke();

    // little snow lip hugging the planted base
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 0.7, 7.4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** White swoosh arc trailing the uprooted trunk while it is swung like a baseball bat. */
  private drawSwingArc(world: World, arc: { t: number; dir: number; start: number; sweep: number; len: number }): void {
    const ctx = this.ctx;
    const ease = (u: number): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
    const angAt = (u: number): number => arc.start + arc.dir * arc.sweep * ease(u);
    const cur = angAt(arc.t);
    const tail = angAt(Math.max(0, arc.t - 0.4));
    const r = Math.max(18, arc.len * 0.78);
    const a0 = Math.min(cur, tail);
    const a1 = Math.max(cur, tail);
    if (a1 - a0 < 0.02) return;
    ctx.save();
    ctx.lineCap = "round";
    const fade = 1 - arc.t;
    ctx.strokeStyle = `rgba(255,255,255,${0.14 + 0.32 * fade})`;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(world.mx, world.my, r, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.22 + 0.5 * fade})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(world.mx, world.my, r, a0, a1);
    ctx.stroke();
    ctx.restore();
  }

  /** Item in hand: attach point at the cursor, orientation / scale / look exactly as chosen. */
  private drawHeld(kind: PropKind, x: number, y: number, scale: number, rot: number, seed: number): void {
    const dx = Math.cos(rot);
    const dy = Math.sin(rot);
    switch (kind) {
      case "coal":
        this.coalLump(x, y, PROP_SIZE.coal * scale, seed, rot);
        break;
      case "twig":
        this.twigAt(x, y, dx, dy, PROP_SIZE.twigLen * scale, seed);
        break;
      case "carrot":
        this.carrotAt(x, y, dx, dy, PROP_SIZE.carrotLen * scale, scale, true);
        break;
      case "scarf":
        this.scarfFree(x, y, PROP_SIZE.scarfR * scale, rot);
        break;
    }
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  // ------------------------------------------------------------------ lights

  private drawLights(ls: LightString): void {
    const ctx = this.ctx;
    // wire
    ctx.save();
    ctx.strokeStyle = "rgba(22,26,36,0.5)";
    ctx.lineWidth = 1.25;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const pts of ls.segs) {
      if (pts.length < 4) continue;
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.stroke();
    ctx.restore();

    // crisp bulb cores on top of the additive glow coming from WebGL
    ctx.save();
    for (const b of ls.bulbs) {
      if (b.bright <= 0.01) continue;
      const k = b.bright;
      const R = 4.4 + 1.2 * k;
      const cr = Math.round(b.r * 255);
      const cg = Math.round(b.g * 255);
      const cb = Math.round(b.b * 255);
      ctx.globalAlpha = k;
      ctx.drawImage(
        this.glowSprite(`l${cr},${cg},${cb}`, [[0, "rgba(255,255,255,0.95)"], [0.35, `rgba(${cr},${cg},${cb},0.92)`], [1, `rgba(${cr},${cg},${cb},0)`]]),
        b.x - R,
        b.y - R,
        R * 2,
        R * 2,
      );
    }
    ctx.restore();
  }
}
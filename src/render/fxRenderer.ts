import type { World, Ball, PlacedProp, PropKind, LooseProp, SupplyItem, PropMenu } from "../core/world";
import { PROP_SIZE, pileSurfaceY } from "../core/world";
import { getLightString, type LightString } from "../core/lights";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 2D overlay drawn above the WebGL scene: snowman props, loose/falling props, supplies, held item, lights. */
export class FxRenderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private W = 0;
  private H = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(W: number, H: number, dpr: number): void {
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(W * dpr));
    this.canvas.height = Math.max(1, Math.round(H * dpr));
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

    // ---- fairy lights
    if (world.lightsOn) {
      for (const p of world.pilesOrder) {
        const ls = getLightString(p, world.time);
        if (ls) this.drawLights(ls);
      }
    }

    // ---- windows / dialogs / popup menus in front: nothing snow-related is drawn over them
    this.clearOccluders(world);

    // ---- right-click delete popup on top of everything
    if (world.propMenu) this.drawMenu(world.propMenu, world.mx, world.my);
  }

  /** Erase FX pixels that fall inside front windows / popups (snow lives on the desktop only). */
  private clearOccluders(world: World): void {
    if (!world.occluders.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const r of world.occluders) {
      const x = Math.round(r.l * this.dpr);
      const y = Math.round(r.t * this.dpr);
      const w = Math.round((r.r - r.l) * this.dpr);
      const h = Math.round((r.b - r.t) * this.dpr);
      if (w > 0 && h > 0) ctx.clearRect(x, y, w, h);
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
      this.drawSupply(s, count);
      return;
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.W, Math.max(0, surf + 0.6));
    ctx.clip();
    this.drawSupply(s, count);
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
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(seed * 1.7) * 0.55 + rot);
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
    ctx.restore();
  }

  /**
   * Twig with its base (insertion point) at (ax, ay), growing along the unit direction (dx, dy).
   * Works for any angle / any side — there is no fixed left/right arm.
   */
  private twigAt(ax: number, ay: number, dx: number, dy: number, len: number, seed: number): void {
    const ctx = this.ctx;
    const k = len / PROP_SIZE.twigLen;
    const bend = len * (0.07 + 0.05 * Math.abs(Math.sin(seed * 2.1)));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // main stem, gently curved
    ctx.strokeStyle = "#6b4a2f";
    ctx.lineWidth = 3.4 * k;
    ctx.beginPath();
    ctx.moveTo(-len * 0.08, 0);
    ctx.quadraticCurveTo(len * 0.45, -bend * 0.2, len, -bend * 0.3);
    ctx.stroke();
    // fork branch
    ctx.lineWidth = 2.8 * k;
    ctx.beginPath();
    ctx.moveTo(len * 0.5, -bend * 0.06);
    ctx.quadraticCurveTo(len * 0.66, -len * 0.16, len * 0.82, -len * 0.3);
    ctx.stroke();
    // small side nub
    ctx.lineWidth = 2.0 * k;
    ctx.beginPath();
    ctx.moveTo(len * 0.68, -len * 0.03);
    ctx.quadraticCurveTo(len * 0.78, len * 0.06, len * 0.85, len * 0.14);
    ctx.stroke();
    // light highlight along the stem
    ctx.strokeStyle = "rgba(165,120,80,0.5)";
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    ctx.moveTo(-len * 0.04, -1.1 * k);
    ctx.quadraticCurveTo(len * 0.45, -bend * 0.2 - 1.1 * k, len * 0.9, -bend * 0.3 - 1.1 * k);
    ctx.stroke();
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
        const ang = l.resting ? -0.16 : l.rot;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const L = PROP_SIZE.twigLen * s;
        // airborne: base stays at the reference point (continuous with the hand); resting: lies centred on the snow
        const bx = l.resting ? l.x - dx * L * 0.5 : l.x;
        const by = l.resting ? l.y - 3 * s - dy * L * 0.5 : l.y;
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

  private drawSupply(s: SupplyItem, count: number): void {
    switch (s.kind) {
      case "coal":
        // the coal heap is drawn lump-by-lump from world.coalHeap (see drawCoalHeap)
        break;
      case "twig": {
        const n = Math.max(1, Math.min(count, 2));
        for (let j = 0; j < n; j++) {
          this.twigAt(s.x - 22 + j * 6, s.y + 8 - j * 8, 0.966, -0.259, 44, 1.3 + j * 2.1);
        }
        break;
      }
      case "carrot":
        this.carrotAt(s.x - 18, s.y + 6, 0.976, -0.219, 34, 0.95);
        break;
      case "scarf":
        // supply scarf lies folded flat on the snow surface (same resting look as a dropped scarf)
        this.scarfLying(s.x, s.y + 12, PROP_SIZE.scarfR);
        break;
    }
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
    for (const b of ls.bulbs) {
      if (b.bright <= 0.01) continue;
      const k = b.bright;
      const R = 4.4 + 1.2 * k;
      const cr = Math.round(b.r * 255);
      const cg = Math.round(b.g * 255);
      const cb = Math.round(b.b * 255);
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, R);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * k})`);
      g.addColorStop(0.35, `rgba(${cr},${cg},${cb},${0.92 * k})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, R, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
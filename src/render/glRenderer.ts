import * as THREE from "three";
import type { World, Pile, ScreenRect, Ball } from "../core/world";
import { pileCorner } from "../core/world";
import { MAX_OCCLUDERS } from "../core/config";
import { getLightString } from "../core/lights";

const MAX_FLAKES_BACK = 320; // far layer (drawn behind snow piles)
const MAX_FLAKES_FRONT = 340; // middle + near layers (in front of piles)
const MAX_BURSTS = 480;
const MAX_BALLS = 96;
const MAX_BULBS = 512;

/** GLSL fragment check: discard pixels inside any visible front window rect (world / screen px). */
const OCC_FRAG = /* glsl */ `
uniform vec4 uOcc[${MAX_OCCLUDERS}];
uniform float uOccR[${MAX_OCCLUDERS}];
uniform int uOccN;
bool occluded(vec2 p) {
  for (int i = 0; i < ${MAX_OCCLUDERS}; i++) {
    if (i >= uOccN) break;
    vec4 r = uOcc[i];
    if (p.x <= r.x || p.x >= r.z || p.y <= r.y || p.y >= r.w) continue;
    float lim = 0.5 * min(r.z - r.x, r.w - r.y);
    float rad = min(uOccR[i], lim);
    if (rad <= 0.5) return true;
    vec2 q = vec2(clamp(p.x, r.x + rad, r.z - rad), clamp(p.y, r.y + rad, r.w - rad));
    vec2 d = p - q;
    if (dot(d, d) <= rad * rad) return true;
  }
  return false;
}
`;

const QUAD = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
const QUAD_INDEX = [0, 1, 2, 0, 2, 3];

function makeInstanced(max: number, attrs: Record<string, number>): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(QUAD.slice(), 3));
  g.setIndex(QUAD_INDEX.slice());
  for (const name of Object.keys(attrs)) {
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(max * attrs[name]), attrs[name]));
  }
  g.instanceCount = 0;
  return g;
}

function instAttr(g: THREE.InstancedBufferGeometry, name: string): THREE.InstancedBufferAttribute {
  return g.getAttribute(name) as THREE.InstancedBufferAttribute;
}

/** premultiplied-alpha "over" blending on a transparent canvas */
const premulBlend = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  premultipliedAlpha: true,
} as const;

/** additive blending for glows (accumulates both color and alpha) */
const additiveBlend = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
  premultipliedAlpha: true,
} as const;

// ---------------------------------------------------------------- shaders

const FLAKE_VERT = /* glsl */ `
attribute vec2 iPos;
attribute float iSize;
attribute float iAlpha;
attribute vec2 iVel;
attribute vec2 iParam;
varying vec2 vUv;
varying float vAlpha;
varying float vBokeh;
varying vec2 vWp;
void main() {
  float speed = length(iVel);
  vec2 dir = speed > 1.0 ? iVel / speed : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float stretch = 1.0 + min(speed * iParam.y, 0.85);
  vec2 local = dir * (position.y * 2.0 * iSize * stretch) + nrm * (position.x * 2.0 * iSize);
  vec2 p = iPos + local;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  vWp = p;
  vUv = position.xy * 2.0;
  vAlpha = iAlpha;
  vBokeh = iParam.x;
}
`;

const FLAKE_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vAlpha;
varying float vBokeh;
varying vec2 vWp;
${OCC_FRAG}
void main() {
  if (occluded(vWp)) discard;
  float d = length(vUv);
  if (d > 1.0) discard;
  // Far small flakes: compact bright dot with a faint halo.
  // Big near flakes: soft feathery puff — density falls off monotonically from the centre,
  // with no bright rim ring (the old bokeh ring looked like a donut once flakes got big).
  float body = pow(max(1.0 - d * d, 0.0), mix(2.2, 1.45, vBokeh));
  float core = exp(-d * d * mix(6.4, 3.0, vBokeh));
  float a = (body * 0.52 + core * 0.58) * mix(1.0, 0.80, vBokeh);
  a = clamp(a, 0.0, 1.0) * vAlpha;
  vec3 col = mix(vec3(0.86, 0.92, 1.0), vec3(1.0), clamp(core * 1.15, 0.0, 1.0));
  gl_FragColor = vec4(col * a, a);
}
`;

const PILE_VERT = /* glsl */ `
attribute float aT;
varying vec2 vP;
varying float vT;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0);
  vP = position.xy;
  vT = aT;
}
`;

const PILE_FRAG = /* glsl */ `
varying vec2 vP;
varying float vT;
${OCC_FRAG}
float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
void main() {
  if (occluded(vP)) discard;
  float grain = hash21(floor(vP / 1.6)) * 0.55 + hash21(floor(vP / 3.6) + 17.0) * 0.45;
  float topness = clamp(vT, 0.0, 1.0);
  vec3 col = mix(vec3(0.74, 0.83, 0.96), vec3(0.985, 0.992, 1.0), clamp(topness * 0.92 + grain * 0.18 - 0.06, 0.0, 1.0));
  // soft rim highlight along the crest
  col += vec3(0.05, 0.06, 0.07) * smoothstep(0.78, 1.0, topness);
  // tiny ice-crystal sparkles near the crest
  float sp = step(0.972, hash21(floor(vP / 1.4) + 53.0)) * smoothstep(0.2, 0.85, topness);
  col = mix(col, vec3(1.0), sp * 0.8);
  gl_FragColor = vec4(col, 1.0);
}
`;

const SHADOW_VERT = /* glsl */ `
attribute float aS;
varying float vS;
varying vec2 vP;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0);
  vP = position.xy;
  vS = aS;
}
`;

const SHADOW_FRAG = /* glsl */ `
varying float vS;
varying vec2 vP;
${OCC_FRAG}
void main() {
  if (occluded(vP)) discard;
  float a = vS * 0.72;
  vec3 col = vec3(0.55, 0.65, 0.84);
  gl_FragColor = vec4(col * a, a);
}
`;

const BALL_VERT = /* glsl */ `
attribute vec2 iCenter;
attribute float iRadius;
attribute float iRoll;
attribute float iSeed;
varying vec2 vUv;
varying float vRoll;
varying float vSeed;
varying float vRadiusPx;
varying vec2 vWp;
void main() {
  vec2 p = iCenter + position.xy * (2.0 * iRadius);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, p.y, 0.0, 1.0);
  vWp = p;
  vUv = vec2(position.x, position.y) * 2.0;
  vRoll = iRoll;
  vSeed = iSeed;
  vRadiusPx = iRadius;
}
`;

const BALL_FRAG = /* glsl */ `
varying vec2 vUv;
varying float vRoll;
varying float vSeed;
varying float vRadiusPx;
varying vec2 vWp;
${OCC_FRAG}
float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
void main() {
  if (occluded(vWp)) discard;
  vec2 uv = vUv;
  float d = length(uv);
  if (d > 1.0) discard;
  float aa = 1.0 - smoothstep(1.0 - 1.25 / max(vRadiusPx, 1.0), 1.0, d);
  float z = sqrt(max(1.0 - d * d, 0.0));
  vec3 n = normalize(vec3(uv.x, -uv.y, z));
  vec3 L = normalize(vec3(-0.42, 0.58, 0.7));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  // shaded snow: cool blue in the lower-right shadow, bright toward the upper-left light
  vec3 col = mix(vec3(0.62, 0.72, 0.90), vec3(1.0), 0.18 + 0.82 * diff);
  // soft rim light around the silhouette
  float edge = clamp(1.0 - z, 0.0, 1.0);
  col = mix(col, vec3(0.94, 0.97, 1.0), edge * edge * 0.5);
  // glossy specular
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 24.0);
  col = col + vec3(0.28) * spec;
  // snow specks that rotate as the ball rolls
  float ang = -vRoll;
  float c = cos(ang);
  float s = sin(ang);
  vec2 sp = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + vSeed * 13.7;
  // keep the grain size constant on screen no matter how big the ball grows
  float cells = max(3.1, vRadiusPx * 0.12);
  vec2 g = sp * cells;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(cell + vSeed * 5.1);
  vec2 off = (vec2(hash21(cell + 3.1), hash21(cell + 7.7)) - 0.5) * 0.62;
  float speck = step(0.58, h) * (1.0 - smoothstep(0.045, 0.11, length(f - off))) * smoothstep(0.05, 0.25, z);
  col = mix(col, vec3(0.78, 0.85, 0.96), speck * 0.55);
  gl_FragColor = vec4(col * aa, aa);
}
`;

const BULB_VERT = /* glsl */ `
attribute vec2 iCenter;
attribute vec3 iColor;
attribute float iSize;
attribute float iBright;
varying vec2 vUv;
varying vec3 vColor;
varying float vBright;
void main() {
  vec2 p = iCenter + position.xy * 2.0 * iSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
  vUv = position.xy * 2.0;
  vColor = iColor;
  vBright = iBright;
}
`;

const BULB_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vBright;
void main() {
  if (vBright <= 0.001) discard;
  float d = length(vUv);
  if (d > 1.0) discard;
  float edge = 1.0 - smoothstep(0.9, 1.0, d);
  float core = exp(-d * d * 30.0) * 1.5;
  float mid = exp(-d * d * 7.5) * 0.6;
  float halo = exp(-d * d * 2.3) * 0.26;
  float g = (core + mid + halo) * edge * vBright;
  vec3 col = mix(vColor, vec3(1.0), clamp(core * 0.55, 0.0, 0.85));
  gl_FragColor = vec4(col * g, g);
}
`;

// ------------------------------------------------------------------ pile mesh

class PileView {
  crest: THREE.Mesh;
  shadow: THREE.Mesh;
  /** frame mark used to release views of windows that disappeared without allocating a Set every frame */
  seen = 0;
  private cols = -1;
  private crestGeo!: THREE.BufferGeometry;
  private shadowGeo!: THREE.BufferGeometry;
  private crestMat: THREE.ShaderMaterial;
  private shadowMat: THREE.ShaderMaterial;
  private occVec: THREE.Vector4[] = [];
  private occRad: number[] = [];
  private lastX0 = NaN;
  private lastTopY = NaN;
  private lastW = NaN;
  private lastRad = NaN;
  private lastH: Float32Array | null = null;
  private occUniforms: {
    uOcc: { value: THREE.Vector4[] };
    uOccR: { value: number[] };
    uOccN: { value: number };
  };

  constructor() {
    for (let i = 0; i < MAX_OCCLUDERS; i++) {
      this.occVec.push(new THREE.Vector4(0, 0, 0, 0));
      this.occRad.push(0);
    }
    this.occUniforms = {
      uOcc: { value: this.occVec },
      uOccR: { value: this.occRad },
      uOccN: { value: 0 },
    };
    this.crestMat = new THREE.ShaderMaterial({
      vertexShader: PILE_VERT,
      fragmentShader: PILE_FRAG,
      uniforms: this.occUniforms,
      side: THREE.DoubleSide,
      // transparent so the pile takes part in renderOrder sorting and the far flake layer can sit behind it
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.shadowMat = new THREE.ShaderMaterial({
      vertexShader: SHADOW_VERT,
      fragmentShader: SHADOW_FRAG,
      uniforms: this.occUniforms,
      side: THREE.DoubleSide,
      ...premulBlend,
    });
    this.crest = new THREE.Mesh(new THREE.BufferGeometry(), this.crestMat);
    this.shadow = new THREE.Mesh(new THREE.BufferGeometry(), this.shadowMat);
    this.crest.frustumCulled = false;
    this.shadow.frustumCulled = false;
  }

  private rebuild(cols: number): void {
    this.cols = cols;
    const vCount = cols * 2;
    const idx: number[] = [];
    for (let i = 0; i < cols - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, b, c, b, d, c);
    }

    // crest strip: per column [crest vertex, base vertex]
    const cg = new THREE.BufferGeometry();
    cg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    cg.setAttribute("aT", new THREE.BufferAttribute(new Float32Array(vCount), 1));
    cg.setIndex(idx);
    this.crestGeo = cg;
    this.crest.geometry = cg;

    // shadow strip under the pile: per column [top vertex, bottom vertex]
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
    sg.setAttribute("aS", new THREE.BufferAttribute(new Float32Array(vCount), 1));
    sg.setIndex(idx.slice());
    this.shadowGeo = sg;
    this.shadow.geometry = sg;
  }

  update(p: Pile, frontOccluders?: ScreenRect[]): void {
    const colsChanged = p.cols !== this.cols;
    if (colsChanged) this.rebuild(p.cols);

    // exact per-fragment clipping against every window/dialog/popup in front of this pile
    const occ = frontOccluders ?? p.frontOccluders ?? [];
    const n = Math.min(occ.length, MAX_OCCLUDERS);
    for (let i = 0; i < n; i++) {
      const r = occ[i];
      this.occVec[i].set(r.l, r.t, r.r, r.b);
      this.occRad[i] = r.rad ?? 0;
    }
    this.occUniforms.uOccN.value = n;

    // The snow strip only moves when its height profile or the window rect changes. Skip rewriting and
    // re-uploading the vertex buffers for settled / saturated piles (and whenever snowfall is paused).
    let changed =
      colsChanged ||
      p.x0 !== this.lastX0 ||
      p.topY !== this.lastTopY ||
      p.w !== this.lastW ||
      p.rad !== this.lastRad ||
      !this.lastH ||
      this.lastH.length !== p.cols;
    if (!changed && this.lastH) {
      const h = p.h;
      for (let i = 0; i < p.cols; i++) {
        if (Math.abs(h[i] - this.lastH[i]) > 0.002) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;

    if (!this.lastH || this.lastH.length !== p.cols) this.lastH = new Float32Array(p.cols);
    this.lastH.set(p.h);
    this.lastX0 = p.x0;
    this.lastTopY = p.topY;
    this.lastW = p.w;
    this.lastRad = p.rad;

    const pc = this.crestGeo.getAttribute("position") as THREE.BufferAttribute;
    const tc = this.crestGeo.getAttribute("aT") as THREE.BufferAttribute;
    const ps = this.shadowGeo.getAttribute("position") as THREE.BufferAttribute;
    const ss = this.shadowGeo.getAttribute("aS") as THREE.BufferAttribute;
    const pa = pc.array as Float32Array;
    const ta = tc.array as Float32Array;
    const sa = ps.array as Float32Array;
    const as = ss.array as Float32Array;
    for (let i = 0; i < p.cols; i++) {
      const x = p.x0 + i * p.colW;
      // snow follows the window's rounded top corners: ledge drops along the curve and snow tapers away
      const corner = pileCorner(p, x);
      const baseY = p.topY + corner.drop;
      const hEff = p.h[i] * corner.fade;
      const crestY = baseY - hEff;
      const v = i * 2;

      // full snow strip; the shader discards fragments covered by front windows/dialogs/popups
      // (exact rect / rounded-corner edges, no per-column stepping or triangular cut-offs)
      pa[v * 3] = x;
      pa[v * 3 + 1] = crestY;
      pa[v * 3 + 2] = 0;
      ta[v] = 1;
      pa[(v + 1) * 3] = x;
      pa[(v + 1) * 3 + 1] = baseY;
      pa[(v + 1) * 3 + 2] = 0;
      ta[v + 1] = 0;

      sa[v * 3] = x;
      sa[v * 3 + 1] = baseY + 0.15;
      sa[v * 3 + 2] = 0;
      sa[(v + 1) * 3] = x;
      sa[(v + 1) * 3 + 1] = baseY + 2.3;
      sa[(v + 1) * 3 + 2] = 0;
      const show = Math.max(0, Math.min(1, (hEff - 0.15) / 1.4));
      as[v] = show;
      as[v + 1] = show;
    }
    pc.needsUpdate = true;
    tc.needsUpdate = true;
    ps.needsUpdate = true;
    ss.needsUpdate = true;
  }

  dispose(): void {
    this.crestGeo?.dispose();
    this.shadowGeo?.dispose();
    this.crestMat.dispose();
    this.shadowMat.dispose();
  }
}

// -------------------------------------------------------------- gl renderer

export class GlRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private W = 0;
  private H = 0;

  private flakeGeoBack: THREE.InstancedBufferGeometry;
  private flakeGeoFront: THREE.InstancedBufferGeometry;
  private flakeMat: THREE.ShaderMaterial;
  private ballMat: THREE.ShaderMaterial;
  private bulbMat: THREE.ShaderMaterial;
  private occVec: THREE.Vector4[] = [];
  private occRad: number[] = [];
  private burstGeo: THREE.InstancedBufferGeometry;

  private pileViews = new Map<string, PileView>();

  private ballGeo: THREE.InstancedBufferGeometry;
  private bulbGeo: THREE.InstancedBufferGeometry;

  private tmpBalls: Ball[] = [];
  private frameMark = 0;

  // attribute handles cached once (building these arrays every frame created avoidable garbage)
  private flakeBackAttrs: THREE.InstancedBufferAttribute[] = [];
  private flakeFrontAttrs: THREE.InstancedBufferAttribute[] = [];
  private burstAttrs: THREE.InstancedBufferAttribute[] = [];
  private ballAttrs: THREE.InstancedBufferAttribute[] = [];
  private bulbAttrs: THREE.InstancedBufferAttribute[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = true;
    this.camera = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);

    for (let i = 0; i < MAX_OCCLUDERS; i++) {
      this.occVec.push(new THREE.Vector4(0, 0, 0, 0));
      this.occRad.push(0);
    }
    const occUniforms = {
      uOcc: { value: this.occVec },
      uOccR: { value: this.occRad },
      uOccN: { value: 0 },
    };
    this.flakeMat = new THREE.ShaderMaterial({
      vertexShader: FLAKE_VERT,
      fragmentShader: FLAKE_FRAG,
      uniforms: occUniforms,
      side: THREE.DoubleSide,
      ...premulBlend,
    });

    const flakeAttrs = { iPos: 2, iSize: 1, iAlpha: 1, iVel: 2, iParam: 2 };
    this.flakeGeoBack = makeInstanced(MAX_FLAKES_BACK, flakeAttrs);
    const back = new THREE.Mesh(this.flakeGeoBack, this.flakeMat);
    back.frustumCulled = false;
    back.renderOrder = 1;
    this.scene.add(back);

    this.flakeGeoFront = makeInstanced(MAX_FLAKES_FRONT, flakeAttrs);
    const front = new THREE.Mesh(this.flakeGeoFront, this.flakeMat);
    front.frustumCulled = false;
    front.renderOrder = 4;
    this.scene.add(front);

    this.burstGeo = makeInstanced(MAX_BURSTS, flakeAttrs);
    const burst = new THREE.Mesh(this.burstGeo, this.flakeMat);
    burst.frustumCulled = false;
    burst.renderOrder = 5;
    this.scene.add(burst);

    this.ballGeo = makeInstanced(MAX_BALLS, { iCenter: 2, iRadius: 1, iRoll: 1, iSeed: 1 });
    this.ballMat = new THREE.ShaderMaterial({
      vertexShader: BALL_VERT,
      fragmentShader: BALL_FRAG,
      uniforms: occUniforms,
      // world-space quads wind clockwise on screen because the camera y axis points down
      side: THREE.DoubleSide,
      ...premulBlend,
    });
    const balls = new THREE.Mesh(this.ballGeo, this.ballMat);
    balls.frustumCulled = false;
    balls.renderOrder = 6;
    this.scene.add(balls);

    this.bulbGeo = makeInstanced(MAX_BULBS, { iCenter: 2, iColor: 3, iSize: 1, iBright: 1 });
    this.bulbMat = new THREE.ShaderMaterial({
      vertexShader: BULB_VERT,
      fragmentShader: BULB_FRAG,
      side: THREE.DoubleSide,
      ...additiveBlend,
    });
    const bulbs = new THREE.Mesh(this.bulbGeo, this.bulbMat);
    bulbs.frustumCulled = false;
    bulbs.renderOrder = 7;
    this.scene.add(bulbs);

    const attr5 = (g: THREE.InstancedBufferGeometry): THREE.InstancedBufferAttribute[] => [
      instAttr(g, "iPos"),
      instAttr(g, "iSize"),
      instAttr(g, "iAlpha"),
      instAttr(g, "iVel"),
      instAttr(g, "iParam"),
    ];
    this.flakeBackAttrs = attr5(this.flakeGeoBack);
    this.flakeFrontAttrs = attr5(this.flakeGeoFront);
    this.burstAttrs = attr5(this.burstGeo);
    this.ballAttrs = [instAttr(this.ballGeo, "iCenter"), instAttr(this.ballGeo, "iRadius"), instAttr(this.ballGeo, "iRoll"), instAttr(this.ballGeo, "iSeed")];
    this.bulbAttrs = [instAttr(this.bulbGeo, "iCenter"), instAttr(this.bulbGeo, "iColor"), instAttr(this.bulbGeo, "iSize"), instAttr(this.bulbGeo, "iBright")];
  }

  /** Upload only the `count` active instances instead of the whole max-sized buffer every frame. */
  private uploadInstances(attrs: THREE.InstancedBufferAttribute[], count: number): void {
    if (count <= 0) return;
    for (const a of attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  resize(W: number, H: number, dpr: number): void {
    this.W = W;
    this.H = H;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    this.camera.left = 0;
    this.camera.right = W;
    this.camera.top = 0;
    this.camera.bottom = H;
    this.camera.updateProjectionMatrix();
  }

  clear(): void {
    this.renderer.clear();
  }

  private writeFlake(buf: THREE.InstancedBufferAttribute[], idx: number, x: number, y: number, r: number, alpha: number, vx: number, vy: number, bokeh: number, stretch: number): void {
    const pos = buf[0].array as Float32Array;
    pos[idx * 2] = x;
    pos[idx * 2 + 1] = y;
    (buf[1].array as Float32Array)[idx] = r;
    (buf[2].array as Float32Array)[idx] = alpha;
    const vel = buf[3].array as Float32Array;
    vel[idx * 2] = vx;
    vel[idx * 2 + 1] = vy;
    const prm = buf[4].array as Float32Array;
    prm[idx * 2] = bokeh;
    prm[idx * 2 + 1] = stretch;
  }

  draw(world: World): void {
    if (world.W !== this.W || world.H !== this.H) this.resize(world.W, world.H, this.renderer.getPixelRatio());

    // ---- front windows / popups: flakes, powder bursts and snowballs are clipped out of them
    const occ = world.occluders;
    const nOcc = Math.min(occ.length, MAX_OCCLUDERS);
    for (let i = 0; i < nOcc; i++) {
      this.occVec[i].set(occ[i].l, occ[i].t, occ[i].r, occ[i].b);
      this.occRad[i] = occ[i].rad ?? 0;
    }
    this.flakeMat.uniforms.uOccN.value = nOcc;
    this.ballMat.uniforms.uOccN.value = nOcc;

    // ---- flakes (back = far layer, front = mid + near)
    const backAttrs = this.flakeBackAttrs;
    const frontAttrs = this.flakeFrontAttrs;
    let nb = 0;
    let nf = 0;
    for (const f of world.flakes) {
      if (f.layer === 0) {
        if (nb < MAX_FLAKES_BACK) this.writeFlake(backAttrs, nb++, f.x, f.y, f.r * 1.12, f.alpha, f.vx, f.vyCur, f.bokeh, f.stretch);
      } else if (nf < MAX_FLAKES_FRONT) {
        this.writeFlake(frontAttrs, nf++, f.x, f.y, f.r * 1.12, f.alpha, f.vx, f.vyCur, f.bokeh, f.stretch);
      }
    }
    this.uploadInstances(backAttrs, nb);
    this.uploadInstances(frontAttrs, nf);
    this.flakeGeoBack.instanceCount = nb;
    this.flakeGeoFront.instanceCount = nf;

    // ---- powder bursts
    const burstAttrs = this.burstAttrs;
    let nbu = 0;
    for (const b of world.bursts) {
      if (nbu >= MAX_BURSTS) break;
      const k = Math.max(0, Math.min(1, b.life / b.maxLife));
      this.writeFlake(burstAttrs, nbu++, b.x, b.y, b.r, b.alpha * (0.25 + 0.75 * k), b.vx, b.vy, 0.35, 0.0012);
    }
    this.uploadInstances(burstAttrs, nbu);
    this.burstGeo.instanceCount = nbu;

    // ---- snow piles behind mid/near flakes; later windows drawn first (front-to-back in world)
    const order = world.pilesOrder;
    const total = order.length;
    const mark = ++this.frameMark;
    for (let i = 0; i < total; i++) {
      const p = order[i];
      let v = this.pileViews.get(p.id);
      if (!v) {
        v = new PileView();
        this.pileViews.set(p.id, v);
        this.scene.add(v.shadow);
        this.scene.add(v.crest);
      }
      v.seen = mark;
      v.update(p, p.frontOccluders);
      // front-most pile drawn last (on top); keep z below 0.9 so piles always stay between
      // the far flake layer (1) and the mid/near flake layer (4)
      const z = Math.min(0.9, (total - 1 - i) * 0.01);
      v.shadow.renderOrder = 2 + z;
      v.crest.renderOrder = 3 + z;
    }
    for (const [id, v] of this.pileViews) {
      if (v.seen === mark) continue;
      this.scene.remove(v.shadow);
      this.scene.remove(v.crest);
      v.dispose();
      this.pileViews.delete(id);
    }

    // ---- snowballs
    const ba = this.ballAttrs;
    let nball = 0;
    // lower balls first, higher balls last: in a snowman the upper ball is painted over the
    // lower one at the overlap seam, so the stack reads as one sticky snow figure
    const ballList = this.tmpBalls;
    ballList.length = 0;
    for (const b of world.balls) if (b.alive) ballList.push(b);
    ballList.sort((a, b) => b.y + b.r - (a.y + a.r));
    for (const b of ballList) {
      if (nball >= MAX_BALLS) break;
      const c = ba[0].array as Float32Array;
      c[nball * 2] = b.x;
      c[nball * 2 + 1] = b.y;
      (ba[1].array as Float32Array)[nball] = b.r;
      (ba[2].array as Float32Array)[nball] = b.roll;
      (ba[3].array as Float32Array)[nball] = b.seed;
      nball++;
    }
    this.uploadInstances(ba, nball);
    this.ballGeo.instanceCount = nball;

    // ---- fairy light glow
    const la = this.bulbAttrs;
    let nlb = 0;
    if (world.lightsOn) {
      for (const p of order) {
        if (nlb >= MAX_BULBS) break;
        const ls = getLightString(p, world.time);
        if (!ls) continue;
        for (const b of ls.bulbs) {
          if (nlb >= MAX_BULBS) break;
          const c = la[0].array as Float32Array;
          c[nlb * 2] = b.x;
          c[nlb * 2 + 1] = b.y;
          const col = la[1].array as Float32Array;
          col[nlb * 3] = b.r;
          col[nlb * 3 + 1] = b.g;
          col[nlb * 3 + 2] = b.b;
          (la[2].array as Float32Array)[nlb] = 15 + 6 * b.bright;
          (la[3].array as Float32Array)[nlb] = b.bright;
          nlb++;
        }
      }
    }
    this.uploadInstances(la, nlb);
    this.bulbGeo.instanceCount = nlb;

    this.renderer.render(this.scene, this.camera);
  }
}
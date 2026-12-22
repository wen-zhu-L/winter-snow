import { listen } from "@tauri-apps/api/event";
import { api, type CursorState } from "./api";
import { World } from "./core/world";
import type { Amount } from "./core/config";
import { GlRenderer } from "./render/glRenderer";
import { FxRenderer } from "./render/fxRenderer";
import "./style.css";
import { updater } from "./updater";

const glCanvas = document.getElementById("gl") as HTMLCanvasElement;
const fxCanvas = document.getElementById("fx") as HTMLCanvasElement;

const world = new World();
const gl = new GlRenderer(glCanvas);
const fx = new FxRenderer(fxCanvas);

let W = 0;
let H = 0;
let dpr = 1;

function applySize(): void {
  W = window.innerWidth;
  H = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  gl.resize(W, H, dpr);
  fx.resize(W, H, dpr);
  world.resize(W, H);
}
applySize();
window.addEventListener("resize", applySize);

let paused = false;
let lights = localStorage.getItem("fairyLights") === "1";
const savedAmount = localStorage.getItem("amount");
let amount: Amount = savedAmount === "light" || savedAmount === "heavy" ? savedAmount : "medium";
world.setLights(lights);
world.setAmount(amount);

// ---------------------------------------------------------------- windows poll
let pollAcc = 0;
let pollBusy = false;
/** a fullscreen non-overlay window is up: desktop snow is clipped away by its occluder, only its own top light string stays visible */
let hiddenByFullscreen = false;
/** Alt+Tab / Task View switcher is open: hide the overlay briefly and keep the last good desktop snapshot */
let switcherOpen = false;

function setHidden(hide: boolean): void {
  hiddenByFullscreen = hide;
}

function setSwitcher(hide: boolean): void {
  if (hide === switcherOpen) return;
  switcherOpen = hide;
  // hide the whole transparent overlay while the system switcher covers the desktop; no stale/fragmented snow
  const v = hide ? "hidden" : "visible";
  glCanvas.style.visibility = v;
  fxCanvas.style.visibility = v;
}

async function pollWindows(): Promise<void> {
  if (pollBusy) return;
  pollBusy = true;
  try {
    const s = await api.snapshot();
    const sw = !!s.switching;
    setSwitcher(sw);
    if (sw) return; // keep the previous snapshot: Alt+Tab temporarily hides/moves windows and is not a desktop change
    if (s.width > 0 && (Math.abs(s.width - W) > 1 || Math.abs(s.height - H) > 1)) applySize();
    setHidden(!!s.fullscreen);
    world.applySnapshot(s);
  } catch {
    /* transient IPC failure: try again on the next poll */
  } finally {
    pollBusy = false;
  }
}
pollWindows();

// ---------------------------------------------------------- click-through
let catching = false;
function setCatching(on: boolean): void {
  if (on === catching) return;
  catching = on;
  api.setClickThrough(!on).catch(() => {});
}

window.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------------------------------------------------------------- main loop
const FRAME_MS_HIGH = 1000 / 60;
const FRAME_MS_LOW = 1000 / 30;
let last = performance.now();
let lastPaintTs = 0;
/** while the user is dragging / a ball is flying / something is wobbling we render at full 60fps;
 *  otherwise quiet snowfall renders at 30fps (half the GPU & CPU work, visually identical crispness) */
let busyUntil = 0;

function sceneBusy(cur: CursorState): boolean {
  if (cur.down || cur.rdown || cur.plus || cur.minus || (cur.wheel ?? 0) !== 0) return true;
  if (world.holding || world.rolling || world.draggingTree || world.slingPulling || world.slingDragging) return true;
  if (world.swingArc !== null) return true;
  if (world.bursts.length > 0 || world.bareTree.shake > 0) return true;
  for (const b of world.balls) {
    if (b.alive && (Math.abs(b.vx) > 6 || Math.abs(b.vy) > 6)) return true;
  }
  for (const l of world.loose) {
    if (!l.resting) return true;
  }
  for (const k of world.coalHeap) {
    if (Math.abs(k.vx) > 4 || Math.abs(k.vy) > 4) return true;
  }
  for (const t of world.christmasTrees) {
    if (Math.abs(t.tiltV) > 0.02) return true;
  }
  for (const s of world.slingshots) {
    if (Math.abs(s.tiltV) > 0.02) return true;
  }
  return false;
}

async function frame(): Promise<void> {
  try {
    const cur = await api.cursor();

    const pollAccNow = pollAcc + 1;
    const pollEvery = performance.now() < busyUntil ? 2 : 3;
    if (pollAccNow >= pollEvery) {
      pollAcc = 0;
      pollWindows();
    } else {
      pollAcc = pollAccNow;
    }

    const now = performance.now();
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    if (switcherOpen) {
      // Alt+Tab / Task View is up: system UI owns the screen; keep the simulation calm, capture nothing
      world.update(dt, -1, -1, false, false, false, false, 0);
      setCatching(false);
      return;
    }

    if (updater.cardOpen) {
      // update dialog is modal: freeze pointer interactions on the snow scene, keep rendering behind it
      world.update(dt, -1, -1, false, false, false, false, 0);
      if (!hiddenByFullscreen) {
        gl.draw(world);
        fx.draw(world);
      }
      setCatching(true);
      return;
    }

    if (hiddenByFullscreen) {
      // keep the simulation alive with neutral input (no grabbing / rolling), but keep drawing so the
      // fullscreen window's own top fairy lights remain visible; its occluder clips everything else away
      world.update(dt, -1, -1, false, false, false, false, 0);
      gl.draw(world);
      fx.draw(world);
      setCatching(false);
      return;
    }

    // NOTE: "暂停下雪" only stops the snow in the air (world.snowing = false);
    // snow piles, snowballs and fairy lights keep being updated and drawn.
    world.update(dt, cur.x, cur.y, cur.down, !!cur.rdown, !!cur.plus, !!cur.minus, cur.wheel ?? 0);
    if (sceneBusy(cur)) busyUntil = now + 280;
    gl.draw(world);
    fx.draw(world);

    const overProp = world.hoveringProp(cur.x, cur.y);
    const overBall = world.holding || world.hoveringBall(cur.x, cur.y);
    const overTree = world.hoveringTree(cur.x, cur.y);
    const overSling = world.hoveringSlingshot(cur.x, cur.y);
    // while right-button rolling or dragging the tree, keep mouse capture so the underlying window gets no clicks
    setCatching(overBall || overProp || overTree || overSling || world.rolling);
    // the mouse cursor always stays the normal arrow on purpose: grabbing an item never changes the
    // cursor shape, so you can always see what is in your hand from the item itself
  } catch {
    /* keep the loop alive even if one frame fails */
  }
}

function scheduleFrame(): void {
  requestAnimationFrame((ts) => {
    const minInterval = ts < busyUntil ? FRAME_MS_HIGH : FRAME_MS_LOW;
    // drop the extra display-refresh ticks instead of running IPC + physics + WebGL + Canvas2D on them
    if (lastPaintTs !== 0 && ts - lastPaintTs < minInterval - 2.5) {
      scheduleFrame();
      return;
    }
    lastPaintTs = ts;
    frame().finally(scheduleFrame);
  });
}

// ------------------------------------------------------------------- tray
function syncTray(): void {
  api.setTrayState(paused, world.lightsOn, amount).catch(() => {});
}

function onTray(id: string): void {
  switch (id) {
    case "pause":
      paused = !paused;
      world.setSnowing(!paused);
      if (!paused) {
        last = performance.now();
        pollWindows();
      }
      break;
    case "lights":
      lights = !lights;
      world.setLights(lights);
      localStorage.setItem("fairyLights", lights ? "1" : "0");
      break;
    case "light":
    case "medium":
    case "heavy":
      amount = id;
      world.setAmount(amount);
      localStorage.setItem("amount", id);
      break;
    case "clear":
      world.clearAll();
      break;
    case "prop:coal":
      world.restockProp("coal");
      break;
    case "prop:twig":
      world.restockProp("twig");
      break;
    case "prop:carrot":
      world.restockProp("carrot");
      break;
    case "prop:scarf":
      world.restockProp("scarf");
      break;
    case "prop:christmas":
      world.restockProp("christmas");
      break;
    case "prop:slingshot":
      world.restockProp("slingshot");
      break;
    case "guide":
      api.showGuide();
      break;
    case "update":
      void updater.checkForUpdates(true);
      break;
    default:
      return;
  }
  syncTray();
}

async function boot(): Promise<void> {
  try {
    await listen<string>("tray", (ev) => onTray(ev.payload));
  } catch {
    /* tray events unavailable: keep running */
  }
  syncTray();
  pollWindows();
  scheduleFrame();
}

// Debug / automation handle (lets an external script inspect the simulation state).
(window as unknown as { __ws: unknown }).__ws = { world, gl, fx, api, updater };

boot();
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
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
let last = performance.now();

async function frame(): Promise<void> {
  try {
    const cur = await api.cursor();

    pollAcc++;
    if (pollAcc >= 2) {
      pollAcc = 0;
      pollWindows();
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
  requestAnimationFrame(() => {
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